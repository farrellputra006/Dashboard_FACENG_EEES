<?php

namespace App\Services;

use App\Helpers\HtmlSanitizer;
use App\Models\Project;
use Carbon\Carbon;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;

class RawDataTransformer
{
    /**
     * Header alias mapping for Project Schedules (target: project_schedules)
     */
    protected array $scheduleAliases = [
        'project'          => ['project', 'proyek', 'project name', 'nama proyek', 'project code', 'kode proyek'],
        'week_label'       => ['week', 'minggu', 'week label', 'periode'],
        'task_name'        => ['task name', 'task', 'item description', 'item', 'description', 'uraian pekerjaan', 'nama pekerjaan', 'pekerjaan', 'activity', 'aktivitas'],
        'price'            => ['price', 'harga', 'nilai', 'cost', 'budget', 'contract value', 'nilai pekerjaan', 'biaya', 'amount', 'rp'],
        'weight'           => ['weight', 'bobot', 'weight factor', 'weight (%)', 'bobot (%)', 'bobot pekerjaan'],
        'duration'         => ['duration', 'durasi', 'hari', 'days', 'duration (days)', 'durasi (hari)'],
        'start_date'       => ['start date', 'start', 'mulai', 'tanggal mulai', 'tgl mulai', 'plan start', 'actual start'],
        'finish_date'      => ['finish date', 'finish', 'end date', 'end', 'selesai', 'tanggal selesai', 'tgl selesai', 'plan finish', 'actual finish'],
        'baseline_start'   => ['baseline start', 'bl start', 'baseline mulai', 'rencana mulai'],
        'baseline_finish'  => ['baseline finish', 'bl finish', 'baseline selesai', 'rencana selesai'],
        'plan_progress'    => ['plan progress', 'plan (%)', 'rencana (%)', 'cum plan', 'plan'],
        'actual_progress'  => ['actual progress', 'actual (%)', 'aktual (%)', 'cum actual', 'actual'],
        'pic'              => ['pic', 'penanggung jawab', 'owner', 'responsible', 'team'],
    ];

    /**
     * Header alias mapping for WBS Progress Summary (target: wbs_categories)
     */
    protected array $wbsAliases = [
        'project'          => ['project', 'proyek', 'project name', 'nama proyek', 'project code', 'kode proyek'],
        'week_label'       => ['week', 'minggu', 'week label', 'periode'],
        'code'             => ['wbs code', 'code', 'kode', 'kode wbs', 'wbs'],
        'name'             => ['item description', 'description', 'name', 'nama', 'uraian', 'pekerjaan', 'item'],
        'weight_factor'    => ['weight factor', 'weight factor (%)', 'weight', 'bobot', 'bobot (%)'],
        'prev_week_plan'   => ['prev week plan', 'prev week plan (%)', 'prev plan', 'rencana lalu'],
        'prev_week_actual' => ['prev week actual', 'prev week actual (%)', 'prev actual', 'aktual lalu'],
        'this_week_plan'   => ['this week plan', 'this week plan (%)', 'rencana minggu ini'],
        'this_week_actual' => ['this week actual', 'this week actual (%)', 'aktual minggu ini'],
        'cum_plan'         => ['cumulative plan', 'cumulative plan (%)', 'cum plan', 'kumulatif rencana'],
        'cum_actual'       => ['cumulative actual', 'cumulative actual (%)', 'cum actual', 'kumulatif aktual'],
        'variance'         => ['variance', 'variance (%)', 'deviasi', 'selisih'],
        'pic'              => ['pic', 'penanggung jawab', 'owner', 'team'],
    ];

    /**
     * Header alias mapping for Next Week Plan (target: next_week_plans)
     */
    protected array $nextWeekAliases = [
        'project'          => ['project', 'proyek', 'project name', 'nama proyek', 'project code', 'kode proyek'],
        'week'             => ['week', 'minggu', 'week label', 'periode'],
        'task_description' => ['task description', 'task', 'rencana kerja', 'item description', 'description', 'aktivitas', 'pekerjaan', 'kegiatan', 'uraian'],
        'pic'              => ['pic', 'penanggung jawab', 'owner', 'responsible', 'team'],
        'target_date'      => ['target date', 'target selesai', 'due date', 'deadline', 'tanggal', 'tgl target', 'finish date'],
        'is_completed'     => ['status', 'completed', 'is completed', 'selesai', 'done'],
    ];

    /**
     * Indonesian to English month mapping for date parsing.
     */
    protected array $indonesianMonths = [
        'januari' => 'January', 'jan' => 'Jan',
        'februari' => 'February', 'feb' => 'Feb', 'pebruari' => 'February',
        'maret' => 'March', 'mar' => 'Mar',
        'april' => 'April', 'apr' => 'Apr',
        'mei' => 'May',
        'juni' => 'June', 'jun' => 'Jun',
        'juli' => 'July', 'jul' => 'Jul',
        'agustus' => 'August', 'agt' => 'Aug', 'agu' => 'Aug',
        'september' => 'September', 'sep' => 'Sep', 'sept' => 'Sep',
        'oktober' => 'October', 'okt' => 'Oct',
        'november' => 'November', 'nov' => 'Nov', 'nopember' => 'November', 'nop' => 'Nov',
        'desember' => 'December', 'des' => 'Dec',
    ];

    /**
     * Transform raw reader output into ready_rows and skipped_rows.
     */
    public function transform(
        array $readerResult,
        string $targetType = 'project_schedules',
        ?int $defaultProjectId = null,
        string $defaultWeek = 'Week 12'
    ): array {
        if (($readerResult['format'] ?? '') === 'progress_report_multisheet') {
            return $this->transformProgressReportMultiSheet($readerResult, $defaultProjectId);
        }

        $rawHeaders = $readerResult['headers'] ?? [];
        $rawRows = $readerResult['rows'] ?? [];

        $aliases = match ($targetType) {
            'wbs_categories' => $this->wbsAliases,
            'next_week_plans' => $this->nextWeekAliases,
            default => $this->scheduleAliases,
        };
        $columnMap = $this->mapHeaders($rawHeaders, $aliases);

        // Read-only master lookup cache for projects (case-insensitive)
        $projects = Project::select('id', 'project_code', 'project_name')->get();
        $projectLookup = [];
        foreach ($projects as $p) {
            $projectLookup[strtolower(trim($p->project_code))] = $p;
            $projectLookup[strtolower(trim($p->project_name))] = $p;
        }
        $defaultProject = $defaultProjectId ? $projects->firstWhere('id', $defaultProjectId) : $projects->first();

        $readyRows = [];
        $skippedRows = [];

        foreach ($rawRows as $rowItem) {
            $rowNumber = $rowItem['row_number'] ?? 0;
            $cells = $rowItem['cells'] ?? [];

            $mapped = $this->extractMappedValues($cells, $columnMap);

            // Resolve project via read-only lookup if 'project' column exists
            $resolvedProject = $defaultProject;
            if (!empty($mapped['project'])) {
                $lookupKey = strtolower($this->sanitizeText((string) $mapped['project']));
                if (isset($projectLookup[$lookupKey])) {
                    $resolvedProject = $projectLookup[$lookupKey];
                } else {
                    foreach ($projects as $p) {
                        if (str_contains(strtolower($p->project_name), $lookupKey) || str_contains(strtolower($p->project_code), $lookupKey)) {
                            $resolvedProject = $p;
                            break;
                        }
                    }
                }
            }

            if (!$resolvedProject) {
                $skippedRows[] = [
                    'row_number' => $rowNumber,
                    'reason' => 'Proyek target tidak ditemukan di database master.',
                    'raw_data' => $mapped,
                ];
                continue;
            }

            $result = match ($targetType) {
                'wbs_categories' => $this->transformWbsRow($mapped, $resolvedProject, $defaultWeek, $rowNumber),
                'next_week_plans' => $this->transformNextWeekRow($mapped, $resolvedProject, $defaultWeek, $rowNumber),
                default => $this->transformScheduleRow($mapped, $resolvedProject, $defaultWeek, $rowNumber),
            };

            if ($result['valid']) {
                $readyRows[] = $result['data'];
            } else {
                $skippedRows[] = [
                    'row_number' => $rowNumber,
                    'reason' => $result['reason'],
                    'raw_data' => $mapped,
                ];
            }
        }

        // Auto-recalculate weight for project_schedules if weights are all 0 and prices > 0
        if ($targetType === 'project_schedules' && !empty($readyRows)) {
            $readyRows = $this->normalizeScheduleWeights($readyRows);
        }

        return [
            'target_type' => $targetType,
            'detected_headers' => $rawHeaders,
            'mapped_columns' => array_keys($columnMap),
            'header_row_index' => $readerResult['header_row_index'] ?? 1,
            'meta' => $readerResult['meta'] ?? [],
            'summary' => [
                'total_read' => count($rawRows),
                'ready_count' => count($readyRows),
                'skipped_count' => count($skippedRows),
            ],
            'ready_rows' => $readyRows,
            'skipped_rows' => $skippedRows,
        ];
    }

    /**
     * Transform Multi-Sheet Progress Report (SUMMARY + Curva S Daily) into 0-100% scaled ready_rows.
     */
    protected function transformProgressReportMultiSheet(array $readerResult, ?int $defaultProjectId = null): array
    {
        $metadata = $readerResult['metadata'] ?? [];
        $rawRows = $readerResult['rows'] ?? [];
        $rawSummaryTotal = $readerResult['summary_total'] ?? null;
        $rawScurveDaily = $readerResult['scurve_daily'] ?? [];

        $projectNameFromExcel = $this->sanitizeText((string) ($metadata['project_name'] ?? ''));
        $reportDate = $metadata['report_date'] ?? null; // From SUMMARY!E6 / Format Progressive!O4 / filename (NEVER now())
        $weekNo = $metadata['week_no'] ?? null;
        $weekLabel = $weekNo ? ('Week ' . (int) preg_replace('/\D/', '', (string) $weekNo)) : 'Week 1';
        if ($weekLabel === 'Week 0' || $weekLabel === 'Week ') {
            $weekLabel = $reportDate ? ('Week ' . Carbon::parse($reportDate)->weekOfYear) : 'Week 1';
        }
        $weekNumber = $this->extractWeekNumber($weekLabel);

        // Read-only lookup for matching project by name from SUMMARY!B3
        $projects = Project::select('id', 'project_code', 'project_name')->get();
        $matchedProject = null;
        if ($projectNameFromExcel !== '') {
            $needle = strtolower($projectNameFromExcel);
            foreach ($projects as $p) {
                if (strtolower(trim($p->project_name)) === $needle || str_contains(strtolower($p->project_name), $needle) || str_contains($needle, strtolower($p->project_name))) {
                    $matchedProject = $p;
                    break;
                }
            }
        }
        if (!$matchedProject && $defaultProjectId) {
            $matchedProject = $projects->firstWhere('id', $defaultProjectId);
        }

        $readyRows = [];
        $skippedRows = [];

        foreach ($rawRows as $rowItem) {
            $rowNumber = $rowItem['row_number'] ?? 0;
            $cells = $rowItem['cells'] ?? [];

            $no = $this->sanitizeText((string) ($cells[0] ?? ''));
            $desc = $this->sanitizeText((string) ($cells[1] ?? ''));

            if ($desc === '') {
                $skippedRows[] = [
                    'row_number' => $rowNumber,
                    'reason' => 'Description item pekerjaan kosong.',
                    'raw_data' => $cells,
                ];
                continue;
            }

            $weightFactor = $this->toPercentScale($cells[2] ?? 0);
            $dailyPlan = $this->toPercentScale($cells[3] ?? 0);
            $dailyActual = $this->toPercentScale($cells[4] ?? 0);
            $dailyVar = $this->toPercentScale($cells[5] ?? 0);

            $weeklyPlan = $this->toPercentScale($cells[6] ?? 0);
            $weeklyActual = $this->toPercentScale($cells[7] ?? 0);
            $weeklyVar = $this->toPercentScale($cells[8] ?? 0);

            $monthlyPlan = $this->toPercentScale($cells[9] ?? 0);
            $monthlyActual = $this->toPercentScale($cells[10] ?? 0);
            $monthlyVar = $this->toPercentScale($cells[11] ?? 0);

            $remarks = $this->sanitizeText((string) ($cells[12] ?? ''));

            // Map accurately to WbsCategory schema (0-100 scale)
            $cumPlan = $monthlyPlan > 0 ? $monthlyPlan : $weeklyPlan;
            $cumActual = $monthlyActual > 0 ? $monthlyActual : $weeklyActual;
            $prevPlan = round(max(0.0, $weeklyPlan - $dailyPlan), 2);
            $prevActual = round(max(0.0, $weeklyActual - $dailyActual), 2);

            $readyRows[] = [
                'source_row' => $rowNumber,
                'project_id' => $matchedProject?->id,
                'project_code' => $matchedProject?->project_code ?? 'EXCEL-IMPORT',
                'project_name' => $projectNameFromExcel ?: ($matchedProject?->project_name ?? 'Imported Project'),
                'report_date' => $reportDate,
                'week_label' => $weekLabel,
                'week_number' => $weekNumber,
                'code' => $no ?: ('ITEM-' . $rowNumber),
                'name' => $desc,
                'weight_factor' => $weightFactor,
                'daily_plan' => $dailyPlan,
                'daily_actual' => $dailyActual,
                'daily_variance' => $dailyVar,
                'weekly_plan' => $weeklyPlan,
                'weekly_actual' => $weeklyActual,
                'weekly_variance' => $weeklyVar,
                'monthly_plan' => $monthlyPlan,
                'monthly_actual' => $monthlyActual,
                'monthly_variance' => $monthlyVar,
                'prev_week_plan' => $prevPlan,
                'prev_week_actual' => $prevActual,
                'this_week_plan' => $weeklyPlan,
                'this_week_actual' => $weeklyActual,
                'cum_plan' => $cumPlan,
                'cum_actual' => $cumActual,
                'variance' => $weeklyVar,
                'next_week_plan' => $remarks,
                'discipline' => $this->inferDiscipline($desc),
            ];
        }

        // Convert summary_total (TOTAL PROJECT row) separately (never mixed into ready_rows)
        $summaryTotal = null;
        if ($rawSummaryTotal) {
            $summaryTotal = [
                'label' => $rawSummaryTotal['label'] ?? 'TOTAL PROJECT',
                'weight_factor' => $this->toPercentScale($rawSummaryTotal['weight_factor'] ?? 0),
                'daily_plan' => $this->toPercentScale($rawSummaryTotal['daily_plan'] ?? 0),
                'daily_actual' => $this->toPercentScale($rawSummaryTotal['daily_actual'] ?? 0),
                'daily_variance' => $this->toPercentScale($rawSummaryTotal['daily_variance'] ?? 0),
                'weekly_plan' => $this->toPercentScale($rawSummaryTotal['weekly_plan'] ?? 0),
                'weekly_actual' => $this->toPercentScale($rawSummaryTotal['weekly_actual'] ?? 0),
                'weekly_variance' => $this->toPercentScale($rawSummaryTotal['weekly_variance'] ?? 0),
                'monthly_plan' => $this->toPercentScale($rawSummaryTotal['monthly_plan'] ?? 0),
                'monthly_actual' => $this->toPercentScale($rawSummaryTotal['monthly_actual'] ?? 0),
                'monthly_variance' => $this->toPercentScale($rawSummaryTotal['monthly_variance'] ?? 0),
            ];
        }

        // Convert Curva S Daily points to 0-100% scale preserving exact Excel dates
        $scurveSeries = [];
        foreach ($rawScurveDaily as $pt) {
            $scurveSeries[] = [
                'date' => $pt['date'],
                'cum_plan' => $pt['cum_plan'] !== null ? $this->toPercentScale($pt['cum_plan']) : null,
                'cum_actual' => $pt['cum_actual'] !== null ? $this->toPercentScale($pt['cum_actual']) : null,
            ];
        }

        return [
            'target_type' => 'progress_report_multisheet',
            'detected_headers' => $readerResult['headers'] ?? [],
            'mapped_columns' => ['code', 'name', 'weight_factor', 'daily', 'weekly', 'monthly', 'next_week_plan'],
            'header_row_index' => 10,
            'metadata' => [
                ...$metadata,
                'week_label' => $weekLabel,
                'week_number' => $weekNumber,
                'matched_project_id' => $matchedProject?->id,
            ],
            'summary_total' => $summaryTotal,
            'scurve_daily' => $scurveSeries,
            'meta' => $readerResult['meta'] ?? [],
            'summary' => [
                'total_read' => count($rawRows),
                'ready_count' => count($readyRows),
                'skipped_count' => count($skippedRows),
            ],
            'ready_rows' => $readyRows,
            'skipped_rows' => $skippedRows,
        ];
    }

    /**
     * Convert Excel decimal percentage (e.g. 0.140758 -> 14.08, 1.0 -> 100.00) to 0-100 scale.
     */
    public function toPercentScale(mixed $value): float
    {
        if ($this->isEmptyInput($value)) {
            return 0.0;
        }

        $str = trim((string) $value);
        $hasPercentSign = str_contains($str, '%');

        $num = (float) $this->normalizeNumber($value, 0.0);
        if (!$hasPercentSign && abs($num) <= 1.5 && $num != 0.0) {
            $num = $num * 100.0;
        }

        return round($num, 2);
    }

    /**
     * Transform a single row to ProjectSchedule + Weekly Progress + Activities ready format.
     */
    protected function transformScheduleRow(array $mapped, Project $project, string $defaultWeek, int $rowNumber): array
    {
        $taskName = $this->sanitizeText((string) ($mapped['task_name'] ?? ''));
        if ($taskName === '') {
            return [
                'valid' => false,
                'reason' => 'Nama pekerjaan (task_name) kosong.',
            ];
        }

        $price = $this->normalizeNumber($mapped['price'] ?? 0, 0.0);
        $weight = $this->normalizeNumber($mapped['weight'] ?? 0, 0.0);

        $startDate = $this->normalizeDate($mapped['start_date'] ?? null);
        $finishDate = $this->normalizeDate($mapped['finish_date'] ?? null);
        $baselineStart = $this->normalizeDate($mapped['baseline_start'] ?? null);
        $baselineFinish = $this->normalizeDate($mapped['baseline_finish'] ?? null);

        if (!$this->isEmptyInput($mapped['start_date'] ?? null) && $startDate === null) {
            return [
                'valid' => false,
                'reason' => "Format Start Date tidak valid: '{$mapped['start_date']}'.",
            ];
        }
        if (!$this->isEmptyInput($mapped['finish_date'] ?? null) && $finishDate === null) {
            return [
                'valid' => false,
                'reason' => "Format Finish Date tidak valid: '{$mapped['finish_date']}'.",
            ];
        }

        if ($startDate && $finishDate && $finishDate < $startDate) {
            return [
                'valid' => false,
                'reason' => "Finish Date ({$finishDate}) lebih awal dari Start Date ({$startDate}).",
            ];
        }

        $durationRaw = $mapped['duration'] ?? null;
        $duration = !$this->isEmptyInput($durationRaw) ? (int) round($this->normalizeNumber($durationRaw, 0)) : null;
        if (($duration === null || $duration <= 0) && $startDate && $finishDate) {
            $duration = max(1, Carbon::parse($startDate)->diffInDays(Carbon::parse($finishDate)) + 1);
        }

        $weekLabel = $this->normalizeWeekLabel($mapped['week_label'] ?? $defaultWeek);
        $weekNumber = $this->extractWeekNumber($weekLabel);

        $planProgress = !$this->isEmptyInput($mapped['plan_progress'] ?? null)
            ? round((float) $this->normalizeNumber($mapped['plan_progress'], 0.0), 2)
            : null;
        $actualProgress = !$this->isEmptyInput($mapped['actual_progress'] ?? null)
            ? round((float) $this->normalizeNumber($mapped['actual_progress'], 0.0), 2)
            : null;

        $pic = $this->sanitizeText((string) ($mapped['pic'] ?? '')) ?: 'Project Control FACENG';
        $discipline = $this->inferDiscipline($taskName);

        return [
            'valid' => true,
            'data' => [
                'source_row' => $rowNumber,
                'project_id' => $project->id,
                'project_code' => $project->project_code,
                'week_label' => $weekLabel,
                'week_number' => $weekNumber,
                'task_name' => $taskName,
                'price' => round((float) $price, 2),
                'weight' => round((float) $weight, 2),
                'duration' => $duration,
                'start_date' => $startDate,
                'finish_date' => $finishDate,
                'baseline_start' => $baselineStart ?? $startDate,
                'baseline_finish' => $baselineFinish ?? $finishDate,
                'plan_progress' => $planProgress,
                'actual_progress' => $actualProgress,
                'pic' => $pic,
                'discipline' => $discipline,
            ],
        ];
    }

    /**
     * Transform a single row to WbsCategory + S-Curve + Weekly Activities ready format.
     */
    protected function transformWbsRow(array $mapped, Project $project, string $defaultWeek, int $rowNumber): array
    {
        $code = $this->sanitizeText((string) ($mapped['code'] ?? ''));
        $name = $this->sanitizeText((string) ($mapped['name'] ?? ''));

        if ($code === '' && $name === '') {
            return [
                'valid' => false,
                'reason' => 'WBS Code dan Item Description kosong.',
            ];
        }

        if ($name === '') {
            return [
                'valid' => false,
                'reason' => "Item Description kosong untuk WBS Code '{$code}'.",
            ];
        }

        $weekLabel = $this->normalizeWeekLabel($mapped['week_label'] ?? $defaultWeek);
        $weekNumber = $this->extractWeekNumber($weekLabel);

        $weight = round((float) $this->normalizeNumber($mapped['weight_factor'] ?? 0, 0.0), 2);
        $prevPlan = round((float) $this->normalizeNumber($mapped['prev_week_plan'] ?? 0, 0.0), 2);
        $prevActual = round((float) $this->normalizeNumber($mapped['prev_week_actual'] ?? 0, 0.0), 2);
        $thisPlan = round((float) $this->normalizeNumber($mapped['this_week_plan'] ?? 0, 0.0), 2);
        $thisActual = round((float) $this->normalizeNumber($mapped['this_week_actual'] ?? 0, 0.0), 2);

        $cumPlan = !$this->isEmptyInput($mapped['cum_plan'] ?? null)
            ? round((float) $this->normalizeNumber($mapped['cum_plan'], 0.0), 2)
            : round($prevPlan + $thisPlan, 2);

        $cumActual = !$this->isEmptyInput($mapped['cum_actual'] ?? null)
            ? round((float) $this->normalizeNumber($mapped['cum_actual'], 0.0), 2)
            : round($prevActual + $thisActual, 2);

        $variance = !$this->isEmptyInput($mapped['variance'] ?? null)
            ? round((float) $this->normalizeNumber($mapped['variance'], 0.0), 2)
            : round($cumActual - $cumPlan, 2);

        $status = 'On Track';
        if ($weight > 0 && $cumActual >= $weight) {
            $status = 'Completed';
        } elseif ($variance > 0) {
            $status = 'Ahead';
        } elseif ($variance < 0) {
            $status = 'Delayed';
        }

        return [
            'valid' => true,
            'data' => [
                'source_row' => $rowNumber,
                'project_id' => $project->id,
                'project_code' => $project->project_code,
                'week_label' => $weekLabel,
                'week_number' => $weekNumber,
                'code' => $code ?: ('ITEM-' . $rowNumber),
                'name' => $name,
                'weight_factor' => $weight,
                'prev_week_plan' => $prevPlan,
                'prev_week_actual' => $prevActual,
                'this_week_plan' => $thisPlan,
                'this_week_actual' => $thisActual,
                'cum_plan' => $cumPlan,
                'cum_actual' => $cumActual,
                'variance' => $variance,
                'status' => $status,
                'discipline' => $this->inferDiscipline($name),
                'pic' => $this->sanitizeText((string) ($mapped['pic'] ?? '')) ?: 'Project Control FACENG',
            ],
        ];
    }

    /**
     * Transform a single row to NextWeekPlan + WeeklyActivity ready format.
     */
    protected function transformNextWeekRow(array $mapped, Project $project, string $defaultWeek, int $rowNumber): array
    {
        $taskDescription = $this->sanitizeText((string) ($mapped['task_description'] ?? ''));
        if ($taskDescription === '') {
            return [
                'valid' => false,
                'reason' => 'Deskripsi rencana kerja (task_description) kosong.',
            ];
        }

        $weekLabel = $this->normalizeWeekLabel($mapped['week'] ?? $defaultWeek);
        $weekNumber = $this->extractWeekNumber($weekLabel);
        $pic = $this->sanitizeText((string) ($mapped['pic'] ?? '')) ?: null;

        $targetDate = $this->normalizeDate($mapped['target_date'] ?? null);
        if (!$this->isEmptyInput($mapped['target_date'] ?? null) && $targetDate === null) {
            return [
                'valid' => false,
                'reason' => "Format Target Date tidak valid: '{$mapped['target_date']}'.",
            ];
        }

        $statusRaw = strtolower($this->sanitizeText((string) ($mapped['is_completed'] ?? '')));
        $isCompleted = in_array($statusRaw, ['1', 'true', 'yes', 'ya', 'done', 'selesai', 'completed'], true);

        return [
            'valid' => true,
            'data' => [
                'source_row' => $rowNumber,
                'project_id' => $project->id,
                'project_code' => $project->project_code,
                'week' => $weekLabel,
                'week_number' => $weekNumber,
                'task_description' => $taskDescription,
                'pic' => $pic,
                'target_date' => $targetDate,
                'is_completed' => $isCompleted,
                'discipline' => $this->inferDiscipline($taskDescription),
            ],
        ];
    }

    /**
     * Normalize week label to 'Week X' format matching DashboardController queries.
     */
    protected function normalizeWeekLabel(?string $raw): string
    {
        $clean = $this->sanitizeText((string) $raw);
        if ($clean === '') {
            return 'Week 12';
        }
        if (preg_match('/(\d+)/', $clean, $m)) {
            return 'Week ' . (int) $m[1];
        }
        return $clean;
    }

    protected function extractWeekNumber(string $weekLabel): int
    {
        if (preg_match('/(\d+)/', $weekLabel, $m)) {
            return (int) $m[1];
        }
        return 12;
    }

    /**
     * Infer discipline enum matching weekly_activities.discipline:
     * ['Engineering & QC', 'Procurement', 'Construction', 'HSE', 'General']
     */
    protected function inferDiscipline(string $text): string
    {
        $lower = strtolower($text);
        if (preg_match('/(hse|safety|permit|jsa|loto|induction|k3)/', $lower)) {
            return 'HSE';
        }
        if (preg_match('/(procure|material|po\b|purchase|vendor|delivery|pengadaan|spool|valve|pipe|pipa)/', $lower)) {
            return 'Procurement';
        }
        if (preg_match('/(construct|install|erection|civil|welding|fabri|site|field|rig|mobilisasi|pemasangan)/', $lower)) {
            return 'Construction';
        }
        if (preg_match('/(engineer|design|drawing|qc|qa|inspect|test|hydrotest|ndt|commiss)/', $lower)) {
            return 'Engineering & QC';
        }
        return 'General';
    }

    /**
     * Auto-calculate weights from price if all weights are 0 and total price > 0.
     */
    protected function normalizeScheduleWeights(array $rows): array
    {
        $totalWeight = array_sum(array_column($rows, 'weight'));
        $totalPrice = array_sum(array_column($rows, 'price'));

        if ($totalWeight <= 0 && $totalPrice > 0) {
            foreach ($rows as &$row) {
                $row['weight'] = round(($row['price'] / $totalPrice) * 100, 2);
            }
            unset($row);
        }

        return $rows;
    }

    /**
     * Map normalized raw headers to canonical target column names.
     *
     * @return array<string, int> targetField => columnIndex
     */
    protected function mapHeaders(array $rawHeaders, array $aliases): array
    {
        $map = [];

        foreach ($rawHeaders as $idx => $header) {
            $norm = strtolower(trim(preg_replace('/\s+/', ' ', str_replace(["\r", "\n", '_'], ' ', (string) $header))));
            if ($norm === '') {
                continue;
            }

            foreach ($aliases as $targetField => $candidateList) {
                if (isset($map[$targetField])) {
                    continue;
                }

                if (in_array($norm, $candidateList, true)) {
                    $map[$targetField] = $idx;
                    break;
                }
            }
        }

        foreach ($rawHeaders as $idx => $header) {
            if (in_array($idx, $map, true)) {
                continue;
            }
            $norm = strtolower(trim(preg_replace('/\s+/', ' ', str_replace(["\r", "\n", '_'], ' ', (string) $header))));
            if ($norm === '') {
                continue;
            }

            foreach ($aliases as $targetField => $candidateList) {
                if (isset($map[$targetField])) {
                    continue;
                }

                foreach ($candidateList as $alias) {
                    if (str_contains($norm, $alias)) {
                        $map[$targetField] = $idx;
                        break 2;
                    }
                }
            }
        }

        return $map;
    }

    protected function extractMappedValues(array $cells, array $columnMap): array
    {
        $out = [];
        foreach ($columnMap as $field => $idx) {
            $out[$field] = $cells[$idx] ?? null;
        }
        return $out;
    }

    public function normalizeDate(mixed $value): ?string
    {
        if ($this->isEmptyInput($value)) {
            return null;
        }

        if (is_numeric($value)) {
            $num = (float) $value;
            if ($num > 20000 && $num < 80000) {
                try {
                    return ExcelDate::excelToDateTimeObject($num)->format('Y-m-d');
                } catch (\Throwable) {
                    return null;
                }
            }
            return null;
        }

        $str = trim(preg_replace('/\s+/', ' ', (string) $value));
        $lower = strtolower($str);
        foreach ($this->indonesianMonths as $id => $en) {
            $lower = preg_replace('/\b' . preg_quote($id, '/') . '\b/i', $en, $lower);
        }

        $explicitFormats = [
            'Y-m-d', 'Y/m/d',
            'd/m/Y', 'd-m-Y', 'd.m.Y',
            'd/m/y', 'd-m-y',
            'd M Y', 'd F Y', 'd-M-Y', 'd-F-Y',
            'M d, Y', 'F d, Y',
        ];

        foreach ($explicitFormats as $fmt) {
            try {
                $dt = Carbon::createFromFormat($fmt, $lower);
                if ($dt !== false && $dt->year >= 1990 && $dt->year <= 2100) {
                    return $dt->format('Y-m-d');
                }
            } catch (\Throwable) {
                // continue
            }
        }

        try {
            $dt = Carbon::parse($lower);
            if ($dt->year >= 1990 && $dt->year <= 2100) {
                return $dt->format('Y-m-d');
            }
        } catch (\Throwable) {
            return null;
        }

        return null;
    }

    public function normalizeNumber(mixed $value, ?float $default = 0.0): ?float
    {
        if ($this->isEmptyInput($value)) {
            return $default;
        }

        if (is_int($value) || is_float($value)) {
            return (float) $value;
        }

        $str = trim((string) $value);
        $str = preg_replace('/(rp\.?|idr|usd|\$|%)/i', '', $str);
        $str = preg_replace('/\s+/', '', $str);

        if ($str === '' || $str === '-' || strtolower($str) === 'n/a' || strtolower($str) === 'na') {
            return $default;
        }

        $isNegative = false;
        if (str_starts_with($str, '(') && str_ends_with($str, ')')) {
            $isNegative = true;
            $str = substr($str, 1, -1);
        }

        $hasComma = str_contains($str, ',');
        $hasDot = str_contains($str, '.');

        if ($hasComma && $hasDot) {
            $lastComma = strrpos($str, ',');
            $lastDot = strrpos($str, '.');
            if ($lastComma > $lastDot) {
                $str = str_replace('.', '', $str);
                $str = str_replace(',', '.', $str);
            } else {
                $str = str_replace(',', '', $str);
            }
        } elseif ($hasComma) {
            if (substr_count($str, ',') > 1) {
                $str = str_replace(',', '', $str);
            } else {
                $parts = explode(',', $str);
                if (strlen($parts[1]) === 3 && strlen($parts[0]) >= 1 && (int)$parts[0] > 0) {
                    $str = str_replace(',', '', $str);
                } else {
                    $str = str_replace(',', '.', $str);
                }
            }
        } elseif ($hasDot && substr_count($str, '.') > 1) {
            $str = str_replace('.', '', $str);
        }

        if (!is_numeric($str)) {
            $str = preg_replace('/[^0-9.\-]/', '', $str);
        }

        if ($str === '' || !is_numeric($str)) {
            return $default;
        }

        $num = (float) $str;
        return $isNegative ? -$num : $num;
    }

    public function sanitizeText(string $text): string
    {
        $clean = HtmlSanitizer::cleanPlainText($text);
        return trim(preg_replace('/\s+/', ' ', $clean));
    }

    protected function isEmptyInput(mixed $val): bool
    {
        if ($val === null) {
            return true;
        }
        $s = trim((string) $val);
        return $s === '' || $s === '-' || strtolower($s) === 'n/a' || strtolower($s) === 'null';
    }
}
