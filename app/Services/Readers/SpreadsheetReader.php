<?php

namespace App\Services\Readers;

use App\Contracts\RawDataReaderInterface;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class SpreadsheetReader implements RawDataReaderInterface
{
    protected array $headerKeywords = [
        'task', 'task name', 'item', 'item description', 'description', 'pekerjaan',
        'uraian', 'price', 'harga', 'nilai', 'cost', 'budget', 'weight', 'bobot',
        'duration', 'durasi', 'start', 'start date', 'finish', 'finish date',
        'end date', 'baseline', 'baseline start', 'baseline finish', 'mulai', 'selesai',
        'wbs', 'wbs code', 'code', 'kode', 'weight factor', 'prev', 'prev week',
        'this week', 'cum', 'cumulative', 'plan', 'actual', 'variance', 'status',
        'pic', 'penanggung jawab', 'target date', 'target selesai', 'rencana kerja', 'completed',
        'no', 'project', 'project code', 'project name', 'proyek', 'week', 'minggu',
    ];

    protected array $footerKeywords = [
        'total', 'grand total', 'sub total', 'subtotal', 'jumlah', 'ringkasan',
        'catatan', 'note:', 'notes:', 'dipersiapkan oleh', 'disetujui oleh',
        'prepared by', 'approved by', 'checked by', 'mengetahui',
    ];

    protected ?string $originalFilename = null;

    public function setOriginalFilename(?string $filename): self
    {
        $this->originalFilename = $filename;
        return $this;
    }

    /**
     * {@inheritdoc}
     */
    public function read(string $filePath): array
    {
        if (!file_exists($filePath)) {
            throw new \InvalidArgumentException("File tidak ditemukan: {$filePath}");
        }

        // 1. Optimized reader: ReadDataOnly + selective sheet loading
        $reader = IOFactory::createReaderForFile($filePath);
        if (method_exists($reader, 'setReadDataOnly')) {
            $reader->setReadDataOnly(true);
        }

        $sheetNames = method_exists($reader, 'listWorksheetNames')
            ? $reader->listWorksheetNames($filePath)
            : [];

        $summarySheetName = $this->findSheetName($sheetNames, ['SUMMARY']);
        $curvaSheetName = $this->findSheetName($sheetNames, ['Curva S Daily', 'CURVA S DAILY', 'S-Curve Daily']);
        $formatProgSheetName = $this->findSheetName($sheetNames, ['Format Progressive', 'FORMAT PROGRESSIVE']);
        $progressWeekSheetName = $this->findSheetName($sheetNames, ['PROGRESS REPORT WEEK']);

        if ($summarySheetName !== null) {
            // Load ONLY the required sheets (skip heavy formula sheets like PLAN DAILY)
            $sheetsToLoad = array_values(array_filter([
                $summarySheetName,
                $curvaSheetName,
                $formatProgSheetName,
                $progressWeekSheetName,
            ]));

            if (method_exists($reader, 'setLoadSheetsOnly') && !empty($sheetsToLoad)) {
                $reader->setLoadSheetsOnly($sheetsToLoad);
            }

            $spreadsheet = $reader->load($filePath);
            return $this->readProgressReportMultiSheet(
                $spreadsheet,
                $summarySheetName,
                $curvaSheetName,
                $formatProgSheetName,
                $filePath
            );
        }

        if (method_exists($reader, 'setLoadSheetsOnly') && !empty($sheetNames)) {
            $reader->setLoadSheetsOnly([$sheetNames[0]]);
        }

        $spreadsheet = $reader->load($filePath);
        return $this->readStandardSingleSheet($spreadsheet->getActiveSheet());
    }

    protected function readProgressReportMultiSheet(
        \PhpOffice\PhpSpreadsheet\Spreadsheet $spreadsheet,
        string $summarySheetName,
        ?string $curvaSheetName,
        ?string $formatProgSheetName,
        string $filePath
    ): array {
        $summarySheet = $spreadsheet->getSheetByName($summarySheetName) ?? $spreadsheet->getActiveSheet();

        $projectName = trim((string) ($this->getCachedCellValue($summarySheet, 'B3') ?? ''));

        $rawReportDate = $this->getCachedCellValue($summarySheet, 'E6');
        if (($rawReportDate === null || trim((string) $rawReportDate) === '') && $formatProgSheetName) {
            $fpSheet = $spreadsheet->getSheetByName($formatProgSheetName);
            if ($fpSheet) {
                $rawReportDate = $this->getCachedCellValue($fpSheet, 'O4');
            }
        }
        $reportDate = $this->parseExcelOrStringDate($rawReportDate);
        if ($reportDate === null) {
            $reportDate = $this->parseDateFromFilename($this->originalFilename ?? basename($filePath));
        }

        $weekNo = $this->getCachedCellValue($summarySheet, 'E7');
        $weekPeriod = $this->getCachedCellValue($summarySheet, 'F7');
        $monthNo = $this->getCachedCellValue($summarySheet, 'E8');
        $monthName = $this->getCachedCellValue($summarySheet, 'F8');

        $highestRow = min(150, $summarySheet->getHighestDataRow());
        $items = [];
        $summaryTotal = null;

        for ($r = 12; $r <= $highestRow; $r++) {
            $colB = trim((string) ($this->getCachedCellValue($summarySheet, "B{$r}") ?? ''));
            $colC = trim((string) ($this->getCachedCellValue($summarySheet, "C{$r}") ?? ''));

            $combinedCheck = strtoupper($colB . ' ' . $colC);

            if (str_contains($combinedCheck, 'TOTAL PROJECT') || str_contains($combinedCheck, 'GRAND TOTAL')) {
                $summaryTotal = [
                    'row_number' => $r,
                    'label' => $colC !== '' ? $colC : $colB,
                    'weight_factor' => $this->getCachedCellValue($summarySheet, "D{$r}"),
                    'daily_plan' => $this->getCachedCellValue($summarySheet, "E{$r}"),
                    'daily_actual' => $this->getCachedCellValue($summarySheet, "F{$r}"),
                    'daily_variance' => $this->getCachedCellValue($summarySheet, "G{$r}"),
                    'weekly_plan' => $this->getCachedCellValue($summarySheet, "H{$r}"),
                    'weekly_actual' => $this->getCachedCellValue($summarySheet, "I{$r}"),
                    'weekly_variance' => $this->getCachedCellValue($summarySheet, "J{$r}"),
                    'monthly_plan' => $this->getCachedCellValue($summarySheet, "K{$r}"),
                    'monthly_actual' => $this->getCachedCellValue($summarySheet, "L{$r}"),
                    'monthly_variance' => $this->getCachedCellValue($summarySheet, "M{$r}"),
                ];
                break;
            }

            if (str_contains($combinedCheck, 'CARA PAKAI')) {
                break;
            }

            if ($colB === '' && $colC === '') {
                continue;
            }

            $items[] = [
                'row_number' => $r,
                'cells' => [
                    $colB,
                    $colC,
                    $this->getCachedCellValue($summarySheet, "D{$r}"),
                    $this->getCachedCellValue($summarySheet, "E{$r}"),
                    $this->getCachedCellValue($summarySheet, "F{$r}"),
                    $this->getCachedCellValue($summarySheet, "G{$r}"),
                    $this->getCachedCellValue($summarySheet, "H{$r}"),
                    $this->getCachedCellValue($summarySheet, "I{$r}"),
                    $this->getCachedCellValue($summarySheet, "J{$r}"),
                    $this->getCachedCellValue($summarySheet, "K{$r}"),
                    $this->getCachedCellValue($summarySheet, "L{$r}"),
                    $this->getCachedCellValue($summarySheet, "M{$r}"),
                    $this->getCachedCellValue($summarySheet, "N{$r}"),
                ],
            ];
        }

        $scurveDaily = [];
        if ($curvaSheetName !== null) {
            $curvaSheet = $spreadsheet->getSheetByName($curvaSheetName);
            if ($curvaSheet) {
                $highestColIndex = min(400, Coordinate::columnIndexFromString($curvaSheet->getHighestDataColumn()));
                for ($c = 1; $c <= $highestColIndex; $c++) {
                    $colLetter = Coordinate::stringFromColumnIndex($c);
                    $rawDate = $this->getCachedCellValue($curvaSheet, "{$colLetter}6");
                    $parsedDate = $this->parseExcelOrStringDate($rawDate);
                    if ($parsedDate === null) {
                        continue;
                    }

                    $cumPlan = $this->getCachedCellValue($curvaSheet, "{$colLetter}8");
                    $cumActual = $this->getCachedCellValue($curvaSheet, "{$colLetter}9");

                    if ($cumPlan === null && $cumActual === null) {
                        continue;
                    }

                    $scurveDaily[] = [
                        'date' => $parsedDate,
                        'cum_plan' => $cumPlan,
                        'cum_actual' => $cumActual,
                    ];
                }
            }
        }

        return [
            'format' => 'progress_report_multisheet',
            'headers' => [
                'NO', 'Description', 'Weight Factor',
                'Daily Plan', 'Daily Actual', 'Daily Variance',
                'Weekly Plan', 'Weekly Actual', 'Weekly Variance',
                'Monthly Plan', 'Monthly Actual', 'Monthly Variance',
                'Plan Next Week / Remarks',
            ],
            'header_row_index' => 10,
            'metadata' => [
                'project_name' => $projectName,
                'report_date' => $reportDate,
                'week_no' => $weekNo,
                'week_period' => $weekPeriod ? trim((string) $weekPeriod) : null,
                'month_no' => $monthNo,
                'month_name' => $monthName ? trim((string) $monthName) : null,
            ],
            'summary_total' => $summaryTotal,
            'scurve_daily' => $scurveDaily,
            'rows' => $items,
            'meta' => [
                'sheet_name' => $summarySheetName,
                'total_raw_rows' => count($items),
                'scurve_points_read' => count($scurveDaily),
                'merged_cells_resolved' => 0,
            ],
        ];
    }

    protected function readStandardSingleSheet(Worksheet $worksheet): array
    {
        $highestRow = $worksheet->getHighestDataRow();
        $highestColLetter = $worksheet->getHighestDataColumn();
        $highestColIndex = Coordinate::columnIndexFromString($highestColLetter);

        $mergedMap = $this->buildMergedCellsMap($worksheet);

        $rawMatrix = [];
        for ($r = 1; $r <= $highestRow; $r++) {
            $rowCells = [];
            for ($c = 1; $c <= $highestColIndex; $c++) {
                $colLetter = Coordinate::stringFromColumnIndex($c);
                $coord = $colLetter . $r;

                if (isset($mergedMap[$coord])) {
                    $rowCells[] = $mergedMap[$coord];
                } else {
                    $rowCells[] = $this->getCachedCellValue($worksheet, $coord);
                }
            }
            $rawMatrix[$r] = $rowCells;
        }

        $headerRowIndex = $this->detectHeaderRow($rawMatrix);
        $headers = array_map(fn ($v) => trim((string) ($v ?? '')), $rawMatrix[$headerRowIndex] ?? []);

        while (!empty($headers) && end($headers) === '') {
            array_pop($headers);
        }
        $colCount = count($headers);

        $dataRows = [];
        foreach ($rawMatrix as $rowNum => $cells) {
            if ($rowNum <= $headerRowIndex) {
                continue;
            }

            $sliced = array_slice($cells, 0, $colCount);
            if ($this->isEmptyRow($sliced) || $this->isFooterRow($sliced)) {
                continue;
            }

            $dataRows[] = [
                'row_number' => $rowNum,
                'cells' => $sliced,
            ];
        }

        return [
            'format' => 'standard_single_sheet',
            'headers' => $headers,
            'header_row_index' => $headerRowIndex,
            'rows' => $dataRows,
            'meta' => [
                'sheet_name' => $worksheet->getTitle(),
                'total_raw_rows' => count($dataRows),
                'merged_cells_resolved' => count($mergedMap),
            ],
        ];
    }

    /**
     * Read cached value from Excel cell WITHOUT recalculating formulas in PHP.
     */
    protected function getCachedCellValue(Worksheet $worksheet, string $coord): mixed
    {
        $cell = $worksheet->getCell($coord);
        if ($cell->isFormula()) {
            $value = $cell->getOldCalculatedValue();
            if ($value === null || $value === '') {
                $value = $cell->getValue();
            }
        } else {
            $value = $cell->getValue();
        }

        if ($value === null) {
            return null;
        }

        if (is_string($value)) {
            return trim($value);
        }

        return $value;
    }

    protected function findSheetName(array $sheetNames, array $candidates): ?string
    {
        foreach ($candidates as $cand) {
            foreach ($sheetNames as $name) {
                if (strcasecmp(trim($name), trim($cand)) === 0) {
                    return $name;
                }
            }
        }
        return null;
    }

    protected function parseExcelOrStringDate(mixed $val): ?string
    {
        if ($val === null || trim((string) $val) === '') {
            return null;
        }

        if (is_numeric($val)) {
            $num = (float) $val;
            if ($num > 20000 && $num < 80000) {
                try {
                    return ExcelDate::excelToDateTimeObject($num)->format('Y-m-d');
                } catch (\Throwable) {
                    return null;
                }
            }
            return null;
        }

        $idMonths = [
            'januari' => 'January', 'jan' => 'Jan', 'februari' => 'February', 'feb' => 'Feb',
            'maret' => 'March', 'mar' => 'Mar', 'april' => 'April', 'apr' => 'Apr',
            'mei' => 'May', 'juni' => 'June', 'jun' => 'Jun', 'juli' => 'July', 'jul' => 'Jul',
            'agustus' => 'August', 'agt' => 'Aug', 'agu' => 'Aug', 'september' => 'September', 'sep' => 'Sep',
            'oktober' => 'October', 'okt' => 'Oct', 'november' => 'November', 'nov' => 'Nov',
            'desember' => 'December', 'des' => 'Dec',
        ];
        $str = strtolower(trim((string) $val));
        foreach ($idMonths as $id => $en) {
            $str = preg_replace('/\b' . preg_quote($id, '/') . '\b/i', $en, $str);
        }

        foreach (['Y-m-d', 'd/m/Y', 'd-m-Y', 'd M Y', 'd F Y', 'd-M-Y'] as $fmt) {
            try {
                $dt = \Carbon\Carbon::createFromFormat($fmt, $str);
                if ($dt !== false && $dt->year >= 1990 && $dt->year <= 2100) {
                    return $dt->format('Y-m-d');
                }
            } catch (\Throwable) {
                // continue
            }
        }

        try {
            $dt = \Carbon\Carbon::parse($str);
            if ($dt->year >= 1990 && $dt->year <= 2100) {
                return $dt->format('Y-m-d');
            }
        } catch (\Throwable) {
            return null;
        }

        return null;
    }

    protected function parseDateFromFilename(string $filename): ?string
    {
        if (preg_match('/(\d{1,2})[_\-\s]([a-zA-Z]{3,9})[_\-\s](\d{4})/', $filename, $m)) {
            return $this->parseExcelOrStringDate("{$m[1]} {$m[2]} {$m[3]}");
        }
        return null;
    }

    protected function buildMergedCellsMap(Worksheet $worksheet): array
    {
        $map = [];
        foreach ($worksheet->getMergeCells() as $mergeRange) {
            [$startCoord, $endCoord] = explode(':', $mergeRange);
            $startParts = Coordinate::coordinateFromString($startCoord);
            $endParts = Coordinate::coordinateFromString($endCoord);

            $startCol = Coordinate::columnIndexFromString($startParts[0]);
            $startRow = (int) $startParts[1];
            $endCol = Coordinate::columnIndexFromString($endParts[0]);
            $endRow = (int) $endParts[1];

            $masterValue = $this->getCachedCellValue($worksheet, $startCoord);

            for ($r = $startRow; $r <= $endRow; $r++) {
                for ($c = $startCol; $c <= $endCol; $c++) {
                    $coord = Coordinate::stringFromColumnIndex($c) . $r;
                    $map[$coord] = $masterValue;
                }
            }
        }

        return $map;
    }

    protected function detectHeaderRow(array $rawMatrix): int
    {
        $bestRow = 1;
        $bestScore = -1;

        $limit = min(15, count($rawMatrix));
        $checked = 0;

        foreach ($rawMatrix as $rowNum => $cells) {
            if ($checked >= $limit) {
                break;
            }
            $checked++;

            $score = 0;
            $nonEmptyStrings = 0;

            foreach ($cells as $cellVal) {
                $normalized = strtolower(trim(preg_replace('/\s+/', ' ', (string) ($cellVal ?? ''))));
                if ($normalized === '') {
                    continue;
                }

                if (!is_numeric($normalized)) {
                    $nonEmptyStrings++;
                }

                foreach ($this->headerKeywords as $kw) {
                    if ($normalized === $kw || str_contains($normalized, $kw)) {
                        $score += ($normalized === $kw) ? 3 : 1;
                        break;
                    }
                }
            }

            if ($nonEmptyStrings >= 2 && $score > $bestScore) {
                $bestScore = $score;
                $bestRow = $rowNum;
            }
        }

        if ($bestScore <= 0) {
            foreach ($rawMatrix as $rowNum => $cells) {
                $nonEmpty = count(array_filter($cells, fn ($v) => trim((string) ($v ?? '')) !== ''));
                if ($nonEmpty >= 2) {
                    return $rowNum;
                }
            }
        }

        return $bestRow;
    }

    protected function isEmptyRow(array $cells): bool
    {
        foreach ($cells as $val) {
            if (trim((string) ($val ?? '')) !== '') {
                return false;
            }
        }
        return true;
    }

    protected function isFooterRow(array $cells): bool
    {
        $nonEmpty = [];
        foreach ($cells as $val) {
            $s = strtolower(trim(preg_replace('/\s+/', ' ', (string) ($val ?? ''))));
            if ($s !== '') {
                $nonEmpty[] = $s;
            }
        }

        if (empty($nonEmpty)) {
            return true;
        }

        $firstTwo = array_slice($nonEmpty, 0, 2);
        foreach ($firstTwo as $text) {
            foreach ($this->footerKeywords as $kw) {
                if ($text === $kw || str_starts_with($text, $kw . ' ') || str_starts_with($text, $kw . ':')) {
                    return true;
                }
            }
        }

        return false;
    }
}
