<?php

namespace App\Http\Controllers;

use App\Contracts\RawDataReaderInterface;
use App\Models\NextWeekPlan;
use App\Models\Project;
use App\Models\ProjectSchedule;
use App\Models\ProjectWeeklyMetric;
use App\Models\ScheduleWeeklyProgress;
use App\Models\SCurveMetric;
use App\Models\WbsCategory;
use App\Models\WeeklyActivity;
use App\Services\RawDataTransformer;
use App\Services\Readers\SpreadsheetReader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Csv;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RawDataConverterController extends Controller
{
    protected RawDataReaderInterface $reader;
    protected RawDataTransformer $transformer;

    public function __construct()
    {
        $this->reader = new SpreadsheetReader();
        $this->transformer = new RawDataTransformer();
    }

    /**
     * Resolve project ID from numeric or 'proj-1' format.
     */
    protected function resolveProjectId(mixed $projectId): ?int
    {
        if (is_string($projectId) && str_starts_with($projectId, 'proj-')) {
            return (int) substr($projectId, 5);
        }
        if (is_numeric($projectId)) {
            return (int) $projectId;
        }
        return null;
    }

    /**
     * Step 1: Upload raw Excel/CSV file -> Clean -> Auto-save ready_rows into main database tables -> Clear Cache.
     * POST /api/raw-converter/convert
     */
    public function convert(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'file' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:20480'],
            'target_type' => ['nullable', 'in:project_schedules,wbs_categories,next_week_plans'],
            'project_id' => ['nullable'],
            'week_label' => ['nullable', 'string', 'max:50'],
            'auto_save' => ['nullable'],
        ], [
            'file.required' => 'File data mentah wajib diunggah.',
            'file.mimes' => 'Format file harus berupa Excel (.xlsx, .xls) atau CSV (.csv).',
            'file.max' => 'Ukuran file maksimal 20 MB.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $targetType = $request->input('target_type', 'project_schedules');
        $defaultProjectId = $this->resolveProjectId($request->input('project_id'));
        $defaultWeek = trim((string) $request->input('week_label', 'Week 12')) ?: 'Week 12';
        $autoSave = filter_var($request->input('auto_save', true), FILTER_VALIDATE_BOOLEAN);

        $file = $request->file('file');
        $tempPath = $file->getRealPath();

        try {
            if ($this->reader instanceof SpreadsheetReader) {
                $this->reader->setOriginalFilename($file->getClientOriginalName());
            }
            $rawResult = $this->reader->read($tempPath);
            $transformed = $this->transformer->transform($rawResult, $targetType, $defaultProjectId, $defaultWeek);

            $user = $request->user();
            $canMutate = $user && in_array($user->role, ['admin', 'project_control']);

            $savedCount = 0;
            $syncedModules = [];
            $targetProjectId = $defaultProjectId;
            $targetWeek = $transformed['metadata']['week_label'] ?? $defaultWeek;
            $autoSaved = false;

            if ($autoSave && $canMutate && !empty($transformed['ready_rows'])) {
                $persistResult = $this->persistReadyRows(
                    $transformed['ready_rows'],
                    $transformed['target_type'],
                    $defaultProjectId,
                    $targetWeek,
                    $transformed['metadata'] ?? [],
                    $transformed['summary_total'] ?? null,
                    $transformed['scurve_daily'] ?? []
                );
                $savedCount = $persistResult['saved_count'];
                $syncedModules = $persistResult['synced_modules'];
                $targetProjectId = $persistResult['target_project_id'] ?? $defaultProjectId;
                $targetWeek = $persistResult['target_week'] ?? $targetWeek;
                $autoSaved = true;

                // Clear any application cache so dashboard displays fresh data immediately
                Cache::flush();
            }

            return response()->json([
                'success' => true,
                'auto_saved' => $autoSaved,
                'saved_count' => $savedCount,
                'synced_modules' => $syncedModules,
                'target_project_id' => $targetProjectId,
                'target_week' => $targetWeek,
                'file_name' => $file->getClientOriginalName(),
                'target_type' => $transformed['target_type'],
                'metadata' => $transformed['metadata'] ?? null,
                'summary_total' => $transformed['summary_total'] ?? null,
                'header_row_index' => $transformed['header_row_index'],
                'detected_headers' => $transformed['detected_headers'],
                'mapped_columns' => $transformed['mapped_columns'],
                'meta' => $transformed['meta'],
                'summary' => $transformed['summary'],
                'ready_rows' => $transformed['ready_rows'],
                'skipped_rows' => $transformed['skipped_rows'],
            ], 200);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Gagal membaca atau mengonversi file: ' . $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Persist ready_rows atomically via DB::transaction() and updateOrCreate() across all connected dashboard tables.
     */
    protected function persistReadyRows(
        array $rows,
        string $targetType,
        ?int $fallbackProjectId,
        string $defaultWeek,
        array $metadata = [],
        ?array $summaryTotal = null,
        array $scurveDaily = []
    ): array {
        $savedCount = 0;
        $affectedProjectWeeks = [];
        $syncedModules = [];
        $lastProjectId = $fallbackProjectId;
        $lastWeekLabel = $defaultWeek;

        DB::transaction(function () use (
            $rows,
            $targetType,
            $fallbackProjectId,
            $defaultWeek,
            $metadata,
            $summaryTotal,
            $scurveDaily,
            &$savedCount,
            &$affectedProjectWeeks,
            &$syncedModules,
            &$lastProjectId,
            &$lastWeekLabel
        ) {
            // Special handling for Progress Report Multi-Sheet (Single Source of Truth = Excel)
            if ($targetType === 'progress_report_multisheet') {
                $reportDate = $metadata['report_date'] ?? null; // From SUMMARY!E6 (never now())
                $excelProjectName = trim((string) ($metadata['project_name'] ?? ''));
                $weekLabel = $metadata['week_label'] ?? $defaultWeek;
                $weekNumber = (int) ($metadata['week_number'] ?? 1);

                $project = null;
                if (!empty($metadata['matched_project_id'])) {
                    $project = Project::find($metadata['matched_project_id']);
                }
                if (!$project && $excelProjectName !== '') {
                    // Create clean project from Excel without any fake PT contractor/location
                    $codeBase = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', substr($excelProjectName, 0, 18)));
                    $codeBase = trim($codeBase, '-') ?: 'EXCEL-PROJ';
                    $project = Project::create([
                        'project_code' => $codeBase . '-' . rand(10, 99),
                        'project_name' => $excelProjectName,
                        'location' => null,
                        'contractor_name' => null,
                        'current_week' => $weekLabel,
                        'cutoff_date' => $reportDate,
                    ]);
                }
                if (!$project && $fallbackProjectId) {
                    $project = Project::find($fallbackProjectId);
                }
                if (!$project) {
                    $project = Project::first();
                }

                if ($project) {
                    $lastProjectId = $project->id;
                    $lastWeekLabel = $weekLabel;

                    foreach ($rows as $index => $row) {
                        $code = $row['code'] ?? ('ITEM-' . ($index + 1));
                        $name = $row['name'] ?? $code;

                        WbsCategory::updateOrCreate(
                            [
                                'project_id' => $project->id,
                                'week_label' => $weekLabel,
                                'code' => $code,
                            ],
                            [
                                'name' => $name,
                                'weight_factor' => (float) ($row['weight_factor'] ?? 0),
                                'prev_week_plan' => (float) ($row['prev_week_plan'] ?? 0),
                                'prev_week_actual' => (float) ($row['prev_week_actual'] ?? 0),
                                'this_week_plan' => (float) ($row['this_week_plan'] ?? 0),
                                'this_week_actual' => (float) ($row['this_week_actual'] ?? 0),
                                'cum_plan' => (float) ($row['cum_plan'] ?? 0),
                                'cum_actual' => (float) ($row['cum_actual'] ?? 0),
                                'variance' => (float) ($row['variance'] ?? 0),
                                'sort_order' => $index + 1,
                            ]
                        );

                        if ((float) ($row['daily_actual'] ?? 0) > 0 || (float) ($row['weekly_actual'] ?? 0) > 0) {
                            WeeklyActivity::updateOrCreate(
                                [
                                    'project_id' => $project->id,
                                    'week_label' => $weekLabel,
                                    'activity_type' => 'this_week_actual',
                                    'description' => "[{$code}] {$name} (Daily: {$row['daily_actual']}%, Weekly: {$row['weekly_actual']}%)",
                                ],
                                [
                                    'discipline' => $row['discipline'] ?? 'General',
                                    'sort_order' => $index + 1,
                                ]
                            );
                        }

                        if (!empty($row['next_week_plan'])) {
                            NextWeekPlan::updateOrCreate(
                                [
                                    'project_id' => $project->id,
                                    'week' => $weekLabel,
                                    'task_description' => "[{$code}] {$row['next_week_plan']}",
                                ],
                                [
                                    'pic' => null,
                                    'target_date' => $reportDate,
                                    'is_completed' => false,
                                ]
                            );
                        }

                        $savedCount++;
                    }

                    // Save summary_total (TOTAL PROJECT row) into project_weekly_metrics & projects using SUMMARY!E6 date
                    $planCum = $summaryTotal
                        ? (float) ($summaryTotal['monthly_plan'] > 0 ? $summaryTotal['monthly_plan'] : $summaryTotal['weekly_plan'])
                        : round(min(100.0, array_sum(array_column($rows, 'cum_plan'))), 2);
                    $actCum = $summaryTotal
                        ? (float) ($summaryTotal['monthly_actual'] > 0 ? $summaryTotal['monthly_actual'] : $summaryTotal['weekly_actual'])
                        : round(min(100.0, array_sum(array_column($rows, 'cum_actual'))), 2);
                    $dev = round($actCum - $planCum, 2);
                    $status = $dev > 0 ? 'Ahead' : ($dev < 0 ? 'Delayed' : 'On Track');

                    ProjectWeeklyMetric::updateOrCreate(
                        ['project_id' => $project->id, 'week_label' => $weekLabel],
                        [
                            'week_number' => $weekNumber,
                            'cutoff_date' => $reportDate,
                            'plan_cumulative' => $planCum,
                            'actual_cumulative' => $actCum,
                            'deviation' => $dev,
                            'status' => $status,
                            'highlights' => $reportDate
                                ? "Laporan Progress Report Excel tanggal {$reportDate}"
                                : "Laporan Progress Report Excel",
                        ]
                    );

                    $project->update([
                        'current_week' => $weekLabel,
                        'cutoff_date' => $reportDate,
                        'plan_cumulative' => $planCum,
                        'actual_cumulative' => $actCum,
                        'deviation' => $dev,
                        'status' => $status,
                    ]);

                    // Save Curva S Daily points if present (preserving exact Excel dates from Row 6, no fake forecast)
                    if (!empty($scurveDaily)) {
                        $byWeek = [];
                        foreach ($scurveDaily as $pt) {
                            $dt = \Carbon\Carbon::parse($pt['date']);
                            $wNum = $dt->weekOfYear;
                            $byWeek[$wNum] = [
                                'week_number' => $wNum,
                                'week_label' => 'Week ' . $wNum,
                                'cutoff_date' => $pt['date'],
                                'cum_plan' => $pt['cum_plan'],
                                'cum_actual' => $pt['cum_actual'],
                            ];
                        }
                        foreach ($byWeek as $wPoint) {
                            SCurveMetric::updateOrCreate(
                                ['project_id' => $project->id, 'week_number' => $wPoint['week_number']],
                                [
                                    'week_label' => $wPoint['week_label'],
                                    'cutoff_date' => $wPoint['cutoff_date'],
                                    'cum_plan' => $wPoint['cum_plan'],
                                    'cum_actual' => $wPoint['cum_actual'],
                                    'cum_forecast' => null,
                                ]
                            );
                        }
                    } else {
                        SCurveMetric::updateOrCreate(
                            ['project_id' => $project->id, 'week_number' => $weekNumber],
                            [
                                'week_label' => $weekLabel,
                                'cutoff_date' => $reportDate,
                                'cum_plan' => $planCum,
                                'cum_actual' => $actCum,
                                'cum_forecast' => null,
                            ]
                        );
                    }

                    $syncedModules = ['SUMMARY WBS (0-100%)', 'Grafik S-Curve (Curva S Daily)', 'This Week Progress', 'Next Week Plan'];
                }

                return;
            }
            foreach ($rows as $index => $row) {
                $projectId = $row['project_id'] ?? $fallbackProjectId;
                if (!$projectId || !Project::where('id', $projectId)->exists()) {
                    continue;
                }
                $lastProjectId = (int) $projectId;
                $weekLabel = $row['week_label'] ?? $row['week'] ?? $defaultWeek;
                $lastWeekLabel = $weekLabel;
                preg_match('/(\d+)/', $weekLabel, $wm);
                $weekNumber = isset($row['week_number']) ? (int) $row['week_number'] : (!empty($wm) ? (int) $wm[1] : 12);
                $discipline = $row['discipline'] ?? 'General';

                $affectedProjectWeeks["{$projectId}|{$weekLabel}"] = [
                    'project_id' => (int) $projectId,
                    'week_label' => $weekLabel,
                    'week_number' => $weekNumber,
                ];

                if ($targetType === 'progress_report_multisheet') {
            $headers = [
                'NO', 'Description', 'Weight Factor (%)',
                'Daily Plan (%)', 'Daily Actual (%)', 'Daily Variance (%)',
                'Weekly Plan (%)', 'Weekly Actual (%)', 'Weekly Variance (%)',
                'Monthly Plan (%)', 'Monthly Actual (%)', 'Monthly Variance (%)',
                'Plan Next Week / Remarks', 'Report Date',
            ];
            $keys = [
                'code', 'name', 'weight_factor',
                'daily_plan', 'daily_actual', 'daily_variance',
                'weekly_plan', 'weekly_actual', 'weekly_variance',
                'monthly_plan', 'monthly_actual', 'monthly_variance',
                'next_week_plan', 'report_date',
            ];
        } elseif ($targetType === 'wbs_categories') {
                    $code = $row['code'] ?? ('ITEM-' . ($index + 1));
                    $name = $row['name'] ?? $code;
                    $weightFactor = (float) ($row['weight_factor'] ?? 0);
                    $cumActual = (float) ($row['cum_actual'] ?? 0);
                    $thisWeekActual = (float) ($row['this_week_actual'] ?? 0);
                    $thisWeekPlan = (float) ($row['this_week_plan'] ?? 0);

                    WbsCategory::updateOrCreate(
                        [
                            'project_id' => $projectId,
                            'week_label' => $weekLabel,
                            'code' => $code,
                        ],
                        [
                            'name' => $name,
                            'weight_factor' => $weightFactor,
                            'prev_week_plan' => (float) ($row['prev_week_plan'] ?? 0),
                            'prev_week_actual' => (float) ($row['prev_week_actual'] ?? 0),
                            'this_week_plan' => $thisWeekPlan,
                            'this_week_actual' => $thisWeekActual,
                            'cum_plan' => (float) ($row['cum_plan'] ?? 0),
                            'cum_actual' => $cumActual,
                            'variance' => (float) ($row['variance'] ?? 0),
                            'sort_order' => $index + 1,
                        ]
                    );

                    // Sinkronkan This Week Progress (weekly_activities) jika ada progres minggu ini
                    if ($thisWeekActual > 0 || $cumActual > 0) {
                        WeeklyActivity::updateOrCreate(
                            [
                                'project_id' => $projectId,
                                'week_label' => $weekLabel,
                                'activity_type' => 'this_week_actual',
                                'description' => "[{$code}] {$name} (Aktual: {$cumActual}%)",
                            ],
                            [
                                'discipline' => $discipline,
                                'sort_order' => $index + 1,
                            ]
                        );
                    }

                    // Sinkronkan Next Week Plan (next_week_plans) untuk item yang belum selesai 100% bobotnya
                    if ($weightFactor <= 0 || $cumActual < $weightFactor || $thisWeekPlan > 0) {
                        NextWeekPlan::updateOrCreate(
                            [
                                'project_id' => $projectId,
                                'week' => $weekLabel,
                                'task_description' => "Lanjutkan progres {$code} - {$name}",
                            ],
                            [
                                'pic' => $row['pic'] ?? 'Project Control FACENG',
                                'is_completed' => ($weightFactor > 0 && $cumActual >= $weightFactor),
                            ]
                        );
                    }

                    $savedCount++;
                } elseif ($targetType === 'next_week_plans') {
                    $taskDesc = trim((string) ($row['task_description'] ?? ''));
                    if ($taskDesc === '') {
                        continue;
                    }

                    NextWeekPlan::updateOrCreate(
                        [
                            'project_id' => $projectId,
                            'week' => $weekLabel,
                            'task_description' => $taskDesc,
                        ],
                        [
                            'pic' => $row['pic'] ?? null,
                            'target_date' => $row['target_date'] ?: null,
                            'is_completed' => (bool) ($row['is_completed'] ?? false),
                        ]
                    );

                    WeeklyActivity::updateOrCreate(
                        [
                            'project_id' => $projectId,
                            'week_label' => $weekLabel,
                            'activity_type' => 'next_week_plan',
                            'description' => $taskDesc,
                        ],
                        [
                            'discipline' => $discipline,
                            'sort_order' => $index + 1,
                        ]
                    );

                    $savedCount++;
                } else {
                    // project_schedules
                    $taskName = trim((string) ($row['task_name'] ?? ''));
                    if ($taskName === '') {
                        continue;
                    }

                    $schedule = ProjectSchedule::updateOrCreate(
                        [
                            'project_id' => $projectId,
                            'task_name' => $taskName,
                        ],
                        [
                            'price' => (float) ($row['price'] ?? 0),
                            'weight' => (float) ($row['weight'] ?? 0),
                            'duration' => isset($row['duration']) && $row['duration'] !== '' ? (int) $row['duration'] : null,
                            'start_date' => $row['start_date'] ?: null,
                            'finish_date' => $row['finish_date'] ?: null,
                            'baseline_start' => $row['baseline_start'] ?: ($row['start_date'] ?: null),
                            'baseline_finish' => $row['baseline_finish'] ?: ($row['finish_date'] ?: null),
                        ]
                    );

                    // Jika file mentah memiliki kolom plan_progress / actual_progress, sinkronkan schedule_weekly_progress
                    $hasPlan = isset($row['plan_progress']) && $row['plan_progress'] !== null;
                    $hasActual = isset($row['actual_progress']) && $row['actual_progress'] !== null;
                    if ($hasPlan || $hasActual) {
                        ScheduleWeeklyProgress::updateOrCreate(
                            [
                                'project_schedule_id' => $schedule->id,
                                'week' => $weekNumber,
                            ],
                            [
                                'plan_progress' => (float) ($row['plan_progress'] ?? 0),
                                'actual_progress' => (float) ($row['actual_progress'] ?? 0),
                                'forecast_progress' => (float) ($row['actual_progress'] ?? $row['plan_progress'] ?? 0),
                            ]
                        );
                    }

                    // Sinkronkan This Week Progress (weekly_activities)
                    WeeklyActivity::updateOrCreate(
                        [
                            'project_id' => $projectId,
                            'week_label' => $weekLabel,
                            'activity_type' => 'this_week_actual',
                            'description' => $taskName,
                        ],
                        [
                            'discipline' => $discipline,
                            'sort_order' => $index + 1,
                        ]
                    );

                    // Sinkronkan Next Week Plan (next_week_plans)
                    $isCompleted = $hasActual && $schedule->weight > 0 && (float) $row['actual_progress'] >= (float) $schedule->weight;
                    NextWeekPlan::updateOrCreate(
                        [
                            'project_id' => $projectId,
                            'week' => $weekLabel,
                            'task_description' => $taskName,
                        ],
                        [
                            'pic' => $row['pic'] ?? 'Project Control FACENG',
                            'target_date' => $row['finish_date'] ?: null,
                            'is_completed' => $isCompleted,
                        ]
                    );

                    $savedCount++;
                }
            }

            // Sinkronisasi agregat ke Grafik S-Curve, Weekly Metrics, dan Project Master
            if ($targetType === 'progress_report_multisheet') {
            $headers = [
                'NO', 'Description', 'Weight Factor (%)',
                'Daily Plan (%)', 'Daily Actual (%)', 'Daily Variance (%)',
                'Weekly Plan (%)', 'Weekly Actual (%)', 'Weekly Variance (%)',
                'Monthly Plan (%)', 'Monthly Actual (%)', 'Monthly Variance (%)',
                'Plan Next Week / Remarks', 'Report Date',
            ];
            $keys = [
                'code', 'name', 'weight_factor',
                'daily_plan', 'daily_actual', 'daily_variance',
                'weekly_plan', 'weekly_actual', 'weekly_variance',
                'monthly_plan', 'monthly_actual', 'monthly_variance',
                'next_week_plan', 'report_date',
            ];
        } elseif ($targetType === 'wbs_categories') {
                foreach ($affectedProjectWeeks as $pw) {
                    $pid = $pw['project_id'];
                    $wLabel = $pw['week_label'];
                    $wNum = $pw['week_number'];

                    $wbsItems = WbsCategory::where('project_id', $pid)->where('week_label', $wLabel)->get();
                    $finalCumPlan = round(min(100.0, (float) $wbsItems->sum('cum_plan')), 2);
                    $finalCumAct = round(min(100.0, (float) $wbsItems->sum('cum_actual')), 2);
                    $finalDeviation = round($finalCumAct - $finalCumPlan, 2);
                    $status = $finalDeviation > 0 ? 'Ahead' : ($finalDeviation < 0 ? 'Delayed' : 'On Track');

                    ProjectWeeklyMetric::updateOrCreate(
                        ['project_id' => $pid, 'week_label' => $wLabel],
                        [
                            'week_number' => $wNum,
                            'cutoff_date' => now()->toDateString(),
                            'plan_cumulative' => $finalCumPlan,
                            'actual_cumulative' => $finalCumAct,
                            'deviation' => $finalDeviation,
                            'status' => $status,
                            'highlights' => "Disinkronkan otomatis melalui Konversi Data Mentah pada " . now()->format('d M Y H:i WITA'),
                        ]
                    );

                    $existingSC = SCurveMetric::where('project_id', $pid)->where('week_number', $wNum)->first();
                    SCurveMetric::updateOrCreate(
                        ['project_id' => $pid, 'week_number' => $wNum],
                        [
                            'week_label' => $wLabel,
                            'cutoff_date' => now()->toDateString(),
                            'cum_plan' => $finalCumPlan,
                            'cum_actual' => $finalCumAct,
                            'cum_forecast' => ($existingSC && $existingSC->cum_forecast !== null) ? $existingSC->cum_forecast : $finalCumAct,
                        ]
                    );

                    $proj = Project::find($pid);
                    if ($proj) {
                        $proj->update([
                            'current_week' => $wLabel,
                            'cutoff_date' => now()->toDateString(),
                            'plan_cumulative' => $finalCumPlan,
                            'actual_cumulative' => $finalCumAct,
                            'deviation' => $finalDeviation,
                            'status' => $status,
                        ]);
                    }
                }
                $syncedModules = ['Progress Summary (WBS)', 'Grafik S-Curve', 'This Week Progress', 'Next Week Plan'];
            } elseif ($targetType === 'project_schedules') {
                $seenPids = [];
                foreach ($affectedProjectWeeks as $pw) {
                    $pid = $pw['project_id'];
                    if (!isset($seenPids[$pid])) {
                        ProjectScheduleController::recalculateWeights($pid);
                        $seenPids[$pid] = true;
                    }
                }
                $syncedModules = ['Project Schedule & Kurva S', 'Progress Summary', 'This Week Progress', 'Next Week Plan'];
            } else {
                $syncedModules = ['Next Week Plan', 'This Week / Weekly Activities'];
            }
        });

        return [
            'saved_count' => $savedCount,
            'synced_modules' => $syncedModules,
            'target_project_id' => $lastProjectId,
            'target_week' => $lastWeekLabel,
        ];
    }

    /**
     * Step 2A: Export cleaned ready_rows to downloadable .xlsx or .csv via PhpSpreadsheet.
     * POST /api/raw-converter/export
     */
    public function export(Request $request): StreamedResponse|JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'rows' => ['required', 'array', 'min:1'],
            'target_type' => ['required', 'in:project_schedules,wbs_categories,next_week_plans,progress_report_multisheet'],
            'format' => ['nullable', 'in:xlsx,csv'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Tidak ada data siap pakai untuk diunduh.',
            ], 422);
        }

        $rows = $request->input('rows');
        $targetType = $request->input('target_type');
        $format = $request->input('format', 'xlsx');

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Cleaned Ready Data');

        if ($targetType === 'progress_report_multisheet') {
            $headers = [
                'NO', 'Description', 'Weight Factor (%)',
                'Daily Plan (%)', 'Daily Actual (%)', 'Daily Variance (%)',
                'Weekly Plan (%)', 'Weekly Actual (%)', 'Weekly Variance (%)',
                'Monthly Plan (%)', 'Monthly Actual (%)', 'Monthly Variance (%)',
                'Plan Next Week / Remarks', 'Report Date',
            ];
            $keys = [
                'code', 'name', 'weight_factor',
                'daily_plan', 'daily_actual', 'daily_variance',
                'weekly_plan', 'weekly_actual', 'weekly_variance',
                'monthly_plan', 'monthly_actual', 'monthly_variance',
                'next_week_plan', 'report_date',
            ];
        } elseif ($targetType === 'wbs_categories') {
            $headers = [
                'Project Code', 'Week Label', 'WBS Code', 'Item Description',
                'Weight Factor (%)', 'Prev Week Plan (%)', 'Prev Week Actual (%)',
                'This Week Plan (%)', 'This Week Actual (%)',
                'Cumulative Plan (%)', 'Cumulative Actual (%)', 'Variance (%)',
            ];
            $keys = [
                'project_code', 'week_label', 'code', 'name',
                'weight_factor', 'prev_week_plan', 'prev_week_actual',
                'this_week_plan', 'this_week_actual',
                'cum_plan', 'cum_actual', 'variance',
            ];
        } elseif ($targetType === 'next_week_plans') {
            $headers = ['Project Code', 'Week', 'Task Description', 'PIC', 'Target Date', 'Completed'];
            $keys = ['project_code', 'week', 'task_description', 'pic', 'target_date', 'is_completed'];
        } else {
            $headers = [
                'Project Code', 'Week Label', 'Task Name', 'Price', 'Weight (%)',
                'Duration (Days)', 'Start Date', 'Finish Date',
                'Baseline Start', 'Baseline Finish', 'PIC', 'Discipline',
            ];
            $keys = [
                'project_code', 'week_label', 'task_name', 'price', 'weight',
                'duration', 'start_date', 'finish_date',
                'baseline_start', 'baseline_finish', 'pic', 'discipline',
            ];
        }

        $colIdx = 1;
        foreach ($headers as $h) {
            $cellCoord = Coordinate::stringFromColumnIndex($colIdx) . '1';
            $sheet->setCellValue($cellCoord, $h);
            $colIdx++;
        }

        $lastColLetter = Coordinate::stringFromColumnIndex(count($headers));
        $sheet->getStyle("A1:{$lastColLetter}1")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '1E3A8A'],
            ],
        ]);

        $rowNum = 2;
        foreach ($rows as $row) {
            $colIdx = 1;
            foreach ($keys as $key) {
                $cellCoord = Coordinate::stringFromColumnIndex($colIdx) . $rowNum;
                $sheet->setCellValue($cellCoord, $row[$key] ?? null);
                $colIdx++;
            }
            $rowNum++;
        }

        for ($c = 1; $c <= count($headers); $c++) {
            $colLetter = Coordinate::stringFromColumnIndex($c);
            $sheet->getColumnDimension($colLetter)->setAutoSize(true);
        }

        $filename = 'FACENG_Cleaned_' . $targetType . '_' . date('Ymd_His') . '.' . $format;
        $contentType = $format === 'csv'
            ? 'text/csv; charset=UTF-8'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

        return response()->streamDownload(function () use ($spreadsheet, $format) {
            $writer = $format === 'csv' ? new Csv($spreadsheet) : new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => $contentType,
            'Cache-Control' => 'max-age=0',
        ]);
    }

    /**
     * Step 2B: Manual save endpoint (kept for backward compatibility).
     * POST /api/raw-converter/save
     */
    public function save(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !in_array($user->role, ['admin', 'project_control'])) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin dan Project Control yang dapat menyimpan data ke database.',
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'rows' => ['required', 'array', 'min:1'],
            'target_type' => ['required', 'in:project_schedules,wbs_categories,next_week_plans'],
            'project_id' => ['nullable'],
            'week_label' => ['nullable', 'string', 'max:50'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Data yang dikirim tidak valid.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $result = $this->persistReadyRows(
            $request->input('rows'),
            $request->input('target_type'),
            $this->resolveProjectId($request->input('project_id')),
            trim((string) $request->input('week_label', 'Week 12')) ?: 'Week 12'
        );

        Cache::flush();

        return response()->json([
            'success' => true,
            'saved_count' => $result['saved_count'],
            'synced_modules' => $result['synced_modules'],
            'message' => "{$result['saved_count']} baris data siap pakai berhasil disimpan ke database ({$request->input('target_type')}) tanpa duplikasi.",
        ], 200);
    }
}
