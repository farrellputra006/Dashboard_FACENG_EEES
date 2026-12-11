<?php

namespace App\Http\Controllers;

use App\Helpers\HtmlSanitizer;
use App\Models\Project;
use App\Models\ProjectWeeklyMetric;
use App\Models\SCurveMetric;
use App\Models\WbsCategory;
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

class WbsBreakdownController extends Controller
{
    protected function authorizeMutation(Request $request): ?JsonResponse
    {
        $user = $request->user();
        if (!$user || !in_array($user->role, ['admin', 'project_control'])) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya Admin dan Project Control yang dapat mengubah Progress Breakdown WBS.',
            ], 403);
        }
        return null;
    }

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
     * GET /api/wbs-breakdown?project_id={id}&week={week}
     */
    public function index(Request $request): JsonResponse
    {
        $projectId = $this->resolveProjectId($request->query('project_id'));
        $project = $projectId ? Project::find($projectId) : Project::first();
        if (!$project) {
            return response()->json(['success' => false, 'message' => 'Proyek tidak ditemukan.'], 404);
        }

        $weekLabel = trim((string) $request->query('week', $project->current_week ?: 'Week 12'));

        $rows = WbsCategory::where('project_id', $project->id)
            ->where('week_label', $weekLabel)
            ->orderBy('level', 'asc')
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        return response()->json([
            'success' => true,
            'project_id' => $project->id,
            'week_label' => $weekLabel,
            'rows' => $rows,
        ], 200);
    }

    /**
     * POST /api/wbs-breakdown
     * Tambah Manual WBS (L.1 Main Phase / L.2 Sub-Phase / L.3 Detail Aktivitas)
     */
    public function store(Request $request): JsonResponse
    {
        if ($deny = $this->authorizeMutation($request)) {
            return $deny;
        }

        $validator = Validator::make($request->all(), [
            'project_id' => ['required'],
            'week_label' => ['required', 'string', 'max:50'],
            'level' => ['required', 'integer', 'in:1,2,3'],
            'parent_id' => ['nullable', 'integer', 'exists:wbs_categories,id'],
            'code' => ['required', 'string', 'max:20'],
            'name' => ['required', 'string', 'max:255'],
            'weight_factor' => ['required', 'numeric', 'min:0', 'max:100'],
            'plan' => ['required', 'numeric', 'min:0', 'max:100'],
            'actual' => ['required', 'numeric', 'min:0', 'max:100'],
            'report_date' => ['nullable', 'date'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ], [
            'code.required' => 'WBS Code wajib diisi.',
            'name.required' => 'Nama / Deskripsi WBS wajib diisi.',
            'weight_factor.max' => 'Weight Factor maksimal 100%.',
            'plan.max' => 'Plan (%) maksimal 100%.',
            'actual.max' => 'Actual (%) maksimal 100%.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $projectId = $this->resolveProjectId($request->input('project_id'));
        $project = $projectId ? Project::find($projectId) : null;
        if (!$project) {
            return response()->json(['success' => false, 'message' => 'Proyek tidak ditemukan.'], 404);
        }

        $level = (int) $request->input('level');
        $parentId = $request->input('parent_id') ? (int) $request->input('parent_id') : null;
        if ($level > 1 && !$parentId) {
            return response()->json([
                'success' => false,
                'message' => $level === 2
                    ? 'Sub-Phase (Level 2) wajib memilih Parent Main Phase (Level 1).'
                    : 'Detail Aktivitas (Level 3) wajib memilih Parent Sub-Phase (Level 2).',
            ], 422);
        }
        if ($level === 1) {
            $parentId = null;
        }

        $weekLabel = HtmlSanitizer::cleanPlainText($request->input('week_label'));
        $code = HtmlSanitizer::cleanPlainText($request->input('code'));
        $name = HtmlSanitizer::cleanPlainText($request->input('name'));
        $weight = round((float) $request->input('weight_factor'), 2);
        $plan = round((float) $request->input('plan'), 2);
        $actual = round((float) $request->input('actual'), 2);
        $variance = round($actual - $plan, 2);
        $indProg = $weight > 0 ? round(($actual / $weight) * 100, 2) : 0.00;
        $reportDate = $request->input('report_date') ?: null;
        $remarks = $request->input('remarks') ? HtmlSanitizer::cleanPlainText($request->input('remarks')) : null;

        $created = null;
        DB::transaction(function () use (
            $project, $weekLabel, $level, $parentId, $code, $name,
            $weight, $plan, $actual, $variance, $indProg, $reportDate, $remarks, &$created
        ) {
            $nextSort = (int) WbsCategory::where('project_id', $project->id)
                ->where('week_label', $weekLabel)
                ->max('sort_order') + 1;

            $created = WbsCategory::updateOrCreate(
                [
                    'project_id' => $project->id,
                    'week_label' => $weekLabel,
                    'code' => $code,
                ],
                [
                    'level' => $level,
                    'parent_id' => $parentId,
                    'name' => $name,
                    'weight_factor' => $weight,
                    'this_week_plan' => $plan,
                    'this_week_actual' => $actual,
                    'cum_plan' => $plan,
                    'cum_actual' => $actual,
                    'variance' => $variance,
                    'individual_progress' => $indProg,
                    'report_date' => $reportDate,
                    'remarks' => $remarks,
                    'sort_order' => $nextSort,
                ]
            );

            self::recalculateHierarchy($project->id, $weekLabel, $reportDate);
        });

        Cache::flush();

        return response()->json([
            'success' => true,
            'message' => "WBS '{$code} - {$name}' berhasil disimpan & agregasi parent diperbarui.",
            'wbs' => $created?->fresh(),
        ], 201);
    }

    /**
     * PUT /api/wbs-breakdown/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if ($deny = $this->authorizeMutation($request)) {
            return $deny;
        }

        $wbs = WbsCategory::find($id);
        if (!$wbs) {
            return response()->json(['success' => false, 'message' => 'Data WBS tidak ditemukan.'], 404);
        }

        $validator = Validator::make($request->all(), [
            'level' => ['sometimes', 'integer', 'in:1,2,3'],
            'parent_id' => ['nullable', 'integer', 'exists:wbs_categories,id'],
            'code' => ['required', 'string', 'max:20'],
            'name' => ['required', 'string', 'max:255'],
            'weight_factor' => ['required', 'numeric', 'min:0', 'max:100'],
            'plan' => ['required', 'numeric', 'min:0', 'max:100'],
            'actual' => ['required', 'numeric', 'min:0', 'max:100'],
            'report_date' => ['nullable', 'date'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $level = (int) $request->input('level', $wbs->level ?? 1);
        $parentId = $level === 1 ? null : ($request->input('parent_id') ? (int) $request->input('parent_id') : $wbs->parent_id);

        if ($parentId === $wbs->id) {
            return response()->json(['success' => false, 'message' => 'Parent tidak boleh merujuk ke dirinya sendiri.'], 422);
        }

        $weight = round((float) $request->input('weight_factor'), 2);
        $plan = round((float) $request->input('plan'), 2);
        $actual = round((float) $request->input('actual'), 2);
        $variance = round($actual - $plan, 2);
        $indProg = $weight > 0 ? round(($actual / $weight) * 100, 2) : 0.00;
        $reportDate = $request->input('report_date') ?: $wbs->report_date?->format('Y-m-d');
        $remarks = $request->has('remarks')
            ? ($request->input('remarks') ? HtmlSanitizer::cleanPlainText($request->input('remarks')) : null)
            : $wbs->remarks;

        DB::transaction(function () use ($wbs, $request, $level, $parentId, $weight, $plan, $actual, $variance, $indProg, $reportDate, $remarks) {
            $wbs->update([
                'level' => $level,
                'parent_id' => $parentId,
                'code' => HtmlSanitizer::cleanPlainText($request->input('code')),
                'name' => HtmlSanitizer::cleanPlainText($request->input('name')),
                'weight_factor' => $weight,
                'this_week_plan' => $plan,
                'this_week_actual' => $actual,
                'cum_plan' => $plan,
                'cum_actual' => $actual,
                'variance' => $variance,
                'individual_progress' => $indProg,
                'report_date' => $reportDate,
                'remarks' => $remarks,
            ]);

            self::recalculateHierarchy($wbs->project_id, $wbs->week_label, $reportDate);
        });

        Cache::flush();

        return response()->json([
            'success' => true,
            'message' => "WBS '{$wbs->code} - {$wbs->name}' berhasil diperbarui & parent teragregasi otomatis.",
            'wbs' => $wbs->fresh(),
        ], 200);
    }

    /**
     * DELETE /api/wbs-breakdown/{id}
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        if ($deny = $this->authorizeMutation($request)) {
            return $deny;
        }

        $wbs = WbsCategory::find($id);
        if (!$wbs) {
            return response()->json(['success' => false, 'message' => 'Data WBS tidak ditemukan.'], 404);
        }

        $projectId = $wbs->project_id;
        $weekLabel = $wbs->week_label;
        $label = "{$wbs->code} - {$wbs->name}";

        DB::transaction(function () use ($wbs, $projectId, $weekLabel) {
            // Delete grandchildren (L.3) and children (L.2) safely
            $childIds = WbsCategory::where('parent_id', $wbs->id)->pluck('id');
            if ($childIds->isNotEmpty()) {
                WbsCategory::whereIn('parent_id', $childIds)->delete();
                WbsCategory::whereIn('id', $childIds)->delete();
            }
            $wbs->delete();

            self::recalculateHierarchy($projectId, $weekLabel);
        });

        Cache::flush();

        return response()->json([
            'success' => true,
            'message' => "WBS '{$label}' berhasil dihapus dan total progres proyek telah dihitung ulang.",
        ], 200);
    }

    /**
     * GET /api/wbs-breakdown/template?format=xlsx|csv
     */
    public function downloadTemplate(Request $request): StreamedResponse
    {
        $format = $request->query('format', 'xlsx') === 'csv' ? 'csv' : 'xlsx';

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('WBS Breakdown Template');

        $headers = [
            'wbs_code', 'level', 'parent_code', 'description',
            'weight_factor', 'plan', 'actual', 'report_date', 'remarks',
        ];

        $sampleRows = [
            ['1', 1, '', 'ENGINEERING', 20.00, 15.00, 14.50, '2026-12-02', 'Main Phase Engineering'],
            ['1.1', 2, '1', 'Process & Piping Engineering', 12.00, 9.00, 8.80, '2026-12-02', 'Sub-Phase Process'],
            ['1.1.1', 3, '1.1', 'IFC Flowline Isometric Drawing', 6.00, 5.00, 5.00, '2026-12-02', 'Completed IFC'],
            ['1.1.2', 3, '1.1', 'Stress Analysis & Pipe Support', 6.00, 4.00, 3.80, '2026-12-02', 'In Progress'],
            ['1.2', 2, '1', 'Civil & Structural Engineering', 8.00, 6.00, 5.70, '2026-12-02', 'Sub-Phase Civil'],
            ['2', 1, '', 'CONSTRUCTION', 80.00, 26.51, 24.50, '2026-12-02', 'Main Phase Construction'],
        ];

        foreach ($headers as $i => $h) {
            $coord = Coordinate::stringFromColumnIndex($i + 1) . '1';
            $sheet->setCellValue($coord, $h);
        }

        $sheet->getStyle('A1:I1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E3A8A']],
        ]);

        foreach ($sampleRows as $rIdx => $row) {
            foreach ($row as $cIdx => $val) {
                $coord = Coordinate::stringFromColumnIndex($cIdx + 1) . ($rIdx + 2);
                $sheet->setCellValue($coord, $val);
            }
        }

        for ($c = 1; $c <= count($headers); $c++) {
            $sheet->getColumnDimension(Coordinate::stringFromColumnIndex($c))->setAutoSize(true);
        }

        $filename = 'Template_WBS_Breakdown_FACENG.' . $format;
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
     * POST /api/wbs-breakdown/upload
     * Upload file Excel/CSV khusus WBS Breakdown (mode: merge | replace)
     */
    public function upload(Request $request): JsonResponse
    {
        if ($deny = $this->authorizeMutation($request)) {
            return $deny;
        }

        $validator = Validator::make($request->all(), [
            'file' => ['required', 'file', 'mimes:xlsx,xls,csv,txt', 'max:20480'],
            'project_id' => ['required'],
            'week_label' => ['required', 'string', 'max:50'],
            'mode' => ['nullable', 'in:merge,replace'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $projectId = $this->resolveProjectId($request->input('project_id'));
        $project = $projectId ? Project::find($projectId) : null;
        if (!$project) {
            return response()->json(['success' => false, 'message' => 'Proyek tidak ditemukan.'], 404);
        }

        $weekLabel = HtmlSanitizer::cleanPlainText($request->input('week_label'));
        $mode = $request->input('mode', 'merge');

        $reader = new SpreadsheetReader();
        $rawResult = $reader->read($request->file('file')->getRealPath());
        $headers = array_map(fn ($h) => strtolower(trim(preg_replace('/\s+/', '_', (string) $h))), $rawResult['headers'] ?? []);
        $rows = $rawResult['rows'] ?? [];

        if (empty($rows)) {
            return response()->json(['success' => false, 'message' => 'File tidak memiliki baris data WBS.'], 422);
        }

        $colIdx = function (array $candidates) use ($headers): ?int {
            foreach ($candidates as $cand) {
                $idx = array_search($cand, $headers, true);
                if ($idx !== false) {
                    return (int) $idx;
                }
            }
            return null;
        };

        $iCode = $colIdx(['wbs_code', 'code', 'kode', 'wbs']);
        $iLevel = $colIdx(['level', 'lvl']);
        $iParent = $colIdx(['parent_code', 'parent']);
        $iDesc = $colIdx(['description', 'name', 'nama', 'deskripsi', 'item_description']);
        $iWeight = $colIdx(['weight_factor', 'weight', 'bobot']);
        $iPlan = $colIdx(['plan', 'cum_plan', 'plan_(%)']);
        $iActual = $colIdx(['actual', 'cum_actual', 'actual_(%)']);
        $iDate = $colIdx(['report_date', 'tanggal', 'date']);
        $iRemarks = $colIdx(['remarks', 'catatan', 'plan_next_week']);

        if ($iCode === null || $iDesc === null) {
            return response()->json([
                'success' => false,
                'message' => 'Kolom wajib "wbs_code" dan "description" tidak ditemukan. Gunakan tombol Download Template untuk format standar.',
            ], 422);
        }

        $transformer = new RawDataTransformer();
        $parsedItems = [];
        foreach ($rows as $rItem) {
            $cells = $rItem['cells'] ?? [];
            $code = HtmlSanitizer::cleanPlainText((string) ($cells[$iCode] ?? ''));
            $desc = HtmlSanitizer::cleanPlainText((string) ($cells[$iDesc] ?? ''));
            if ($code === '' || $desc === '') {
                continue;
            }

            $level = $iLevel !== null ? (int) ($cells[$iLevel] ?? 1) : (substr_count($code, '.') + 1);
            $level = max(1, min(3, $level));
            $parentCode = $iParent !== null ? HtmlSanitizer::cleanPlainText((string) ($cells[$iParent] ?? '')) : '';

            $weight = $iWeight !== null ? $transformer->toPercentScale($cells[$iWeight] ?? 0) : 0.0;
            $plan = $iPlan !== null ? $transformer->toPercentScale($cells[$iPlan] ?? 0) : 0.0;
            $actual = $iActual !== null ? $transformer->toPercentScale($cells[$iActual] ?? 0) : 0.0;
            $reportDate = $iDate !== null ? $transformer->normalizeDate($cells[$iDate] ?? null) : null;
            $remarks = $iRemarks !== null ? HtmlSanitizer::cleanPlainText((string) ($cells[$iRemarks] ?? '')) : null;

            $parsedItems[] = [
                'code' => $code,
                'level' => $level,
                'parent_code' => $parentCode,
                'name' => $desc,
                'weight_factor' => $weight,
                'plan' => $plan,
                'actual' => $actual,
                'variance' => round($actual - $plan, 2),
                'individual_progress' => $weight > 0 ? round(($actual / $weight) * 100, 2) : 0.0,
                'report_date' => $reportDate,
                'remarks' => $remarks ?: null,
            ];
        }

        if (empty($parsedItems)) {
            return response()->json(['success' => false, 'message' => 'Tidak ada baris WBS valid di dalam file.'], 422);
        }

        // Sort Level 1 -> Level 2 -> Level 3 so parents exist before children
        usort($parsedItems, fn ($a, $b) => $a['level'] <=> $b['level']);

        $savedCount = 0;
        $latestReportDate = null;

        DB::transaction(function () use ($project, $weekLabel, $mode, $parsedItems, &$savedCount, &$latestReportDate) {
            if ($mode === 'replace') {
                WbsCategory::where('project_id', $project->id)
                    ->where('week_label', $weekLabel)
                    ->delete();
            }

            $codeToId = WbsCategory::where('project_id', $project->id)
                ->where('week_label', $weekLabel)
                ->pluck('id', 'code')
                ->toArray();

            $sortOrder = (int) WbsCategory::where('project_id', $project->id)
                ->where('week_label', $weekLabel)
                ->max('sort_order');

            foreach ($parsedItems as $item) {
                $parentId = null;
                if ($item['level'] > 1 && $item['parent_code'] !== '' && isset($codeToId[$item['parent_code']])) {
                    $parentId = $codeToId[$item['parent_code']];
                }

                if ($item['report_date']) {
                    $latestReportDate = $item['report_date'];
                }

                $sortOrder++;
                $wbs = WbsCategory::updateOrCreate(
                    [
                        'project_id' => $project->id,
                        'week_label' => $weekLabel,
                        'code' => $item['code'],
                    ],
                    [
                        'level' => $item['level'],
                        'parent_id' => $parentId,
                        'name' => $item['name'],
                        'weight_factor' => $item['weight_factor'],
                        'this_week_plan' => $item['plan'],
                        'this_week_actual' => $item['actual'],
                        'cum_plan' => $item['plan'],
                        'cum_actual' => $item['actual'],
                        'variance' => $item['variance'],
                        'individual_progress' => $item['individual_progress'],
                        'report_date' => $item['report_date'],
                        'remarks' => $item['remarks'],
                        'sort_order' => $sortOrder,
                    ]
                );

                $codeToId[$item['code']] = $wbs->id;
                $savedCount++;
            }

            self::recalculateHierarchy($project->id, $weekLabel, $latestReportDate);
        });

        Cache::flush();

        return response()->json([
            'success' => true,
            'saved_count' => $savedCount,
            'mode' => $mode,
            'message' => "{$savedCount} baris Progress Breakdown WBS berhasil diimpor ({$mode}) & total proyek terhitung ulang.",
        ], 200);
    }

    /**
     * Bottom-up hierarchy aggregation:
     * L.3 -> L.2 -> L.1 -> Project Total (KPI, S-Curve, Weekly Metric)
     */
    public static function recalculateHierarchy(int $projectId, string $weekLabel, ?string $reportDate = null): void
    {
        $all = WbsCategory::where('project_id', $projectId)
            ->where('week_label', $weekLabel)
            ->get();

        if ($all->isEmpty()) {
            return;
        }

        // 1. Ensure leaf nodes have accurate variance & individual_progress
        foreach ($all as $node) {
            $node->variance = round((float) $node->cum_actual - (float) $node->cum_plan, 2);
            $w = (float) $node->weight_factor;
            $node->individual_progress = $w > 0 ? round(((float) $node->cum_actual / $w) * 100, 2) : 0.00;
            $node->save();
        }

        // 2. Aggregate Level 3 -> Level 2
        $level2Nodes = $all->where('level', 2);
        foreach ($level2Nodes as $l2) {
            $childrenL3 = $all->where('parent_id', $l2->id);
            if ($childrenL3->isNotEmpty()) {
                $sumWeight = round((float) $childrenL3->sum('weight_factor'), 2);
                $sumPlan = round((float) $childrenL3->sum('cum_plan'), 2);
                $sumActual = round((float) $childrenL3->sum('cum_actual'), 2);

                $l2->weight_factor = $sumWeight > 0 ? $sumWeight : $l2->weight_factor;
                $l2->cum_plan = $sumPlan;
                $l2->cum_actual = $sumActual;
                $l2->this_week_plan = $sumPlan;
                $l2->this_week_actual = $sumActual;
                $l2->variance = round($sumActual - $sumPlan, 2);
                $w2 = (float) $l2->weight_factor;
                $l2->individual_progress = $w2 > 0 ? round(($sumActual / $w2) * 100, 2) : 0.00;
                $l2->save();
            }
        }

        // Refresh collection after L2 updates
        $all = WbsCategory::where('project_id', $projectId)
            ->where('week_label', $weekLabel)
            ->get();

        // 3. Aggregate Level 2 -> Level 1
        $level1Nodes = $all->where('level', 1);
        foreach ($level1Nodes as $l1) {
            $childrenL2 = $all->where('parent_id', $l1->id);
            if ($childrenL2->isNotEmpty()) {
                $sumWeight = round((float) $childrenL2->sum('weight_factor'), 2);
                $sumPlan = round((float) $childrenL2->sum('cum_plan'), 2);
                $sumActual = round((float) $childrenL2->sum('cum_actual'), 2);

                $l1->weight_factor = $sumWeight > 0 ? $sumWeight : $l1->weight_factor;
                $l1->cum_plan = $sumPlan;
                $l1->cum_actual = $sumActual;
                $l1->this_week_plan = $sumPlan;
                $l1->this_week_actual = $sumActual;
                $l1->variance = round($sumActual - $sumPlan, 2);
                $w1 = (float) $l1->weight_factor;
                $l1->individual_progress = $w1 > 0 ? round(($sumActual / $w1) * 100, 2) : 0.00;
                $l1->save();
            }
        }

        // 4. Aggregate Level 1 -> Project Total (KPI, ProjectWeeklyMetric, SCurveMetric)
        $l1Final = WbsCategory::where('project_id', $projectId)
            ->where('week_label', $weekLabel)
            ->where('level', 1)
            ->get();

        $totalPlan = round(min(100.0, (float) $l1Final->sum('cum_plan')), 2);
        $totalActual = round(min(100.0, (float) $l1Final->sum('cum_actual')), 2);
        $deviation = round($totalActual - $totalPlan, 2);
        $status = $deviation > 0 ? 'Ahead' : ($deviation < 0 ? 'Delayed' : 'On Track');

        preg_match('/(\d+)/', $weekLabel, $wm);
        $weekNumber = !empty($wm) ? (int) $wm[1] : 12;

        $project = Project::find($projectId);
        $effectiveDate = $reportDate ?: ($project?->cutoff_date?->format('Y-m-d'));

        ProjectWeeklyMetric::updateOrCreate(
            ['project_id' => $projectId, 'week_label' => $weekLabel],
            [
                'week_number' => $weekNumber,
                'cutoff_date' => $effectiveDate,
                'plan_cumulative' => $totalPlan,
                'actual_cumulative' => $totalActual,
                'deviation' => $deviation,
                'status' => $status,
            ]
        );

        if ($project) {
            $project->update([
                'plan_cumulative' => $totalPlan,
                'actual_cumulative' => $totalActual,
                'deviation' => $deviation,
                'status' => $status,
                'cutoff_date' => $effectiveDate ?? $project->cutoff_date,
            ]);
        }

        $existingSC = SCurveMetric::where('project_id', $projectId)
            ->where('week_number', $weekNumber)
            ->first();

        SCurveMetric::updateOrCreate(
            ['project_id' => $projectId, 'week_number' => $weekNumber],
            [
                'week_label' => $weekLabel,
                'cutoff_date' => $effectiveDate,
                'cum_plan' => $totalPlan,
                'cum_actual' => $totalActual,
                'cum_forecast' => $existingSC?->cum_forecast,
            ]
        );
    }
}
