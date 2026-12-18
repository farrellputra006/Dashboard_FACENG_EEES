<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Laporan Dashboard FACENG</title>
    <style>
        @page {
            margin: 14mm 12mm 16mm 12mm;
        }

        body {
            font-family: DejaVu Sans, sans-serif;
            font-size: 9.5px;
            color: #1e293b;
            line-height: 1.4;
            margin: 0;
            padding: 0;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        /* Kop Laporan */
        .header-table {
            border-bottom: 2px solid #1d4ed8;
            margin-bottom: 10px;
            padding-bottom: 8px;
        }

        .header-table td {
            vertical-align: middle;
            padding-bottom: 8px;
        }

        .logo-img {
            max-height: 44px;
            width: auto;
        }

        .report-title {
            font-size: 15px;
            font-weight: bold;
            color: #0f172a;
            margin: 0;
            letter-spacing: 0.3px;
        }

        .report-subtitle {
            font-size: 9.5px;
            color: #475569;
            margin: 2px 0 0 0;
        }

        /* Info Metadata Bar */
        .meta-table {
            background-color: #f8fafc;
            border: 1px solid #cbd5e1;
            margin-bottom: 12px;
        }

        .meta-table td {
            padding: 5px 8px;
            font-size: 8.5px;
            border: 1px solid #e2e8f0;
        }

        .meta-label {
            color: #64748b;
            font-weight: bold;
            width: 13%;
        }

        .meta-val {
            color: #0f172a;
            width: 37%;
        }

        /* Section Title */
        .section-heading {
            font-size: 11px;
            font-weight: bold;
            color: #1e3a8a;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            border-left: 4px solid #3b6cf6;
            padding-left: 7px;
            margin: 10px 0 7px 0;
        }

        /* KPI Summary Cards */
        .kpi-table {
            margin-bottom: 12px;
        }

        .kpi-cell {
            width: 25%;
            padding-right: 8px;
            vertical-align: top;
        }

        .kpi-cell:last-child {
            padding-right: 0;
        }

        .kpi-box {
            border: 1px solid #cbd5e1;
            background-color: #ffffff;
            padding: 8px 10px;
        }

        .kpi-label {
            font-size: 8px;
            color: #64748b;
            text-transform: uppercase;
            font-weight: bold;
            margin-bottom: 3px;
        }

        .kpi-value {
            font-size: 15px;
            font-weight: bold;
            color: #0f172a;
        }

        .kpi-sub {
            font-size: 8px;
            color: #475569;
            margin-top: 2px;
        }

        .text-blue { color: #2563eb; }
        .text-green { color: #059669; }
        .text-red { color: #dc2626; }
        .text-amber { color: #d97706; }

        /* Charts Section */
        .charts-wrapper {
            page-break-inside: avoid;
            margin-bottom: 10px;
        }

        .chart-table td {
            vertical-align: top;
            padding: 4px;
        }

        .chart-card {
            border: 1px solid #cbd5e1;
            background-color: #ffffff;
            padding: 8px;
            page-break-inside: avoid;
        }

        .chart-title {
            font-size: 9px;
            font-weight: bold;
            color: #334155;
            margin-bottom: 5px;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 3px;
        }

        .chart-img {
            width: 100%;
            max-height: 250px;
            object-fit: contain;
        }

        /* Dynamic Data Table */
        .page-break {
            page-break-before: always;
        }

        .data-table {
            border: 1px solid #cbd5e1;
            margin-top: 4px;
        }

        .data-table thead {
            display: table-header-group;
        }

        .data-table th {
            background-color: #1e40af;
            color: #ffffff;
            font-size: 8.5px;
            font-weight: bold;
            text-align: left;
            padding: 6px 7px;
            border: 1px solid #1e3a8a;
        }

        .data-table td {
            padding: 5px 7px;
            border: 1px solid #e2e8f0;
            font-size: 8.5px;
            vertical-align: middle;
        }

        .data-table tr {
            page-break-inside: avoid;
        }

        .data-table tbody tr:nth-child(even) {
            background-color: #f8fafc;
        }

        .row-l1 {
            background-color: #eff6ff !important;
            font-weight: bold;
            color: #0f172a;
        }

        .text-right { text-align: right !important; }
        .text-center { text-align: center !important; }

        .badge {
            display: inline-block;
            padding: 2px 5px;
            font-size: 7.5px;
            font-weight: bold;
            border-radius: 3px;
        }

        .badge-ahead {
            background-color: #dcfce7;
            color: #166534;
        }

        .badge-behind {
            background-color: #fee2e2;
            color: #991b1b;
        }

        .badge-ontrack {
            background-color: #dbeafe;
            color: #1e40af;
        }

        .empty-box {
            border: 1px dashed #cbd5e1;
            background-color: #f8fafc;
            padding: 14px;
            text-align: center;
            color: #64748b;
            font-size: 9px;
        }

        .footer-note {
            position: fixed;
            bottom: -10mm;
            left: 0;
            right: 0;
            font-size: 8px;
            color: #64748b;
            border-top: 1px solid #e2e8f0;
            padding-top: 4px;
        }
    </style>
</head>
<body>
    {{-- Kop Laporan --}}
    <table class="header-table">
        <tr>
            <td style="width: 22%; text-align: left;">
                @if(!empty($logoEnergy))
                    <img src="{{ $logoEnergy }}" alt="Energy Equity" class="logo-img">
                @else
                    <strong style="color: #1e3a8a; font-size: 12px;">ENERGY EQUITY</strong>
                @endif
            </td>
            <td style="width: 56%; text-align: center;">
                <p class="report-title">LAPORAN DASHBOARD FACENG</p>
                <p class="report-subtitle">Project Control Executive Summary &amp; Progress Report — Energy Equity Epic (Sengkang)</p>
            </td>
            <td style="width: 22%; text-align: right;">
                @if(!empty($logoSkk))
                    <img src="{{ $logoSkk }}" alt="SKK Migas" class="logo-img">
                @endif
            </td>
        </tr>
    </table>

    {{-- Metadata Filter & Pencetak --}}
    <table class="meta-table">
        <tr>
            <td class="meta-label">Nama Proyek</td>
            <td class="meta-val"><strong>{{ $project->project_name ?? 'Belum ada proyek terpilih' }}</strong></td>
            <td class="meta-label">Tanggal Cetak</td>
            <td class="meta-val">{{ $printedAt }}</td>
        </tr>
        <tr>
            <td class="meta-label">Kode / Lokasi</td>
            <td class="meta-val">{{ $project->project_code ?? '-' }} {{ !empty($project->location) ? ' / ' . $project->location : '' }}</td>
            <td class="meta-label">Dicetak Oleh</td>
            <td class="meta-val">{{ $printedBy }}</td>
        </tr>
        <tr>
            <td class="meta-label">Periode / Cutoff</td>
            <td class="meta-val">{{ $selectedWeek }} @if(!empty($kpi['cutoff_date'])) (Cutoff: {{ $kpi['cutoff_date'] }}) @endif</td>
            <td class="meta-label">Filter Aktif</td>
            <td class="meta-val">{{ !empty($searchQuery) ? 'Pencarian: "' . $searchQuery . '"' : 'Semua Data (Tanpa Filter Pencarian)' }}</td>
        </tr>
    </table>

    {{-- Ringkasan Eksekutif (KPI Summary) --}}
    <div class="section-heading">Ringkasan Eksekutif (KPI Summary)</div>
    <table class="kpi-table">
        <tr>
            <td class="kpi-cell">
                <div class="kpi-box">
                    <div class="kpi-label">Plan Cumulative</div>
                    <div class="kpi-value text-blue">{{ number_format((float) ($kpi['plan'] ?? 0), 2) }}%</div>
                    <div class="kpi-sub">Target rencana s/d {{ $selectedWeek }}</div>
                </div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-box">
                    <div class="kpi-label">Actual Cumulative</div>
                    <div class="kpi-value text-green">{{ number_format((float) ($kpi['actual'] ?? 0), 2) }}%</div>
                    <div class="kpi-sub">Realisasi progres fisik</div>
                </div>
            </td>
            <td class="kpi-cell">
                @php
                    $varVal = (float) ($kpi['variance'] ?? 0);
                    $varClass = $varVal > 0 ? 'text-green' : ($varVal < 0 ? 'text-red' : 'text-blue');
                    $varPrefix = $varVal > 0 ? '+' : '';
                @endphp
                <div class="kpi-box">
                    <div class="kpi-label">Variance (Actual - Plan)</div>
                    <div class="kpi-value {{ $varClass }}">{{ $varPrefix }}{{ number_format($varVal, 2) }}%</div>
                    <div class="kpi-sub">Status: {{ strtoupper((string) ($kpi['status'] ?? 'ON TRACK')) }}</div>
                </div>
            </td>
            <td class="kpi-cell">
                <div class="kpi-box">
                    <div class="kpi-label">Cakupan Data WBS</div>
                    <div class="kpi-value">{{ (int) ($kpi['total_items'] ?? 0) }} Baris</div>
                    <div class="kpi-sub">Total Bobot L.1: {{ number_format((float) ($kpi['total_weight'] ?? 0), 2) }}%</div>
                </div>
            </td>
        </tr>
    </table>

    {{-- Visualisasi Grafik --}}
    <div class="section-heading">Visualisasi Grafik Dashboard</div>
    <div class="charts-wrapper">
        @if(!empty($charts))
            @php
                $chartEntries = array_values($charts);
                $chartKeys = array_keys($charts);
                $isMulti = count($chartEntries) > 1;
            @endphp
            <table class="chart-table">
                <tr>
                    @foreach($chartEntries as $idx => $chartImage)
                        @php
                            $keyName = $chartKeys[$idx] ?? 'chart';
                            $titleLabel = match($keyName) {
                                's_curve' => 'Grafik S-Curve Progress (Plan vs Actual vs Forecast)',
                                'forecast' => 'Grafik Proyeksi & Lookahead Forecast',
                                default => 'Visualisasi Grafik ' . ($idx + 1),
                            };
                        @endphp
                        <td style="width: {{ $isMulti ? '50%' : '100%' }};">
                            <div class="chart-card">
                                <div class="chart-title">{{ $titleLabel }}</div>
                                <img src="{{ $chartImage }}" alt="{{ $titleLabel }}" class="chart-img">
                            </div>
                        </td>
                        @if($isMulti && $idx % 2 === 1 && $idx + 1 < count($chartEntries))
                            </tr><tr>
                        @endif
                    @endforeach
                </tr>
            </table>
        @else
            <div class="empty-box">
                Grafik S-Curve belum tersedia atau belum memiliki data progres untuk proyek ini.
            </div>
        @endif
    </div>

    {{-- Tabel Data Dinamis --}}
    <div class="{{ !empty($charts) && $wbsRows->count() > 0 ? 'page-break' : '' }}">
        <div class="section-heading">Tabel Data Dinamis Progress Breakdown (WBS) — {{ $selectedWeek }}</div>

        @if($wbsRows->count() > 0)
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width: 7%;">Kode</th>
                        <th style="width: 34%;">Deskripsi Pekerjaan (WBS)</th>
                        <th style="width: 7%;" class="text-center">Level</th>
                        <th style="width: 9%;" class="text-right">Weight (%)</th>
                        <th style="width: 9%;" class="text-right">Plan (%)</th>
                        <th style="width: 9%;" class="text-right">Actual (%)</th>
                        <th style="width: 9%;" class="text-right">Variance (%)</th>
                        <th style="width: 8%;" class="text-right">Ind. Prog</th>
                        <th style="width: 8%;" class="text-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($wbsRows as $row)
                        @php
                            $lvl = (int) ($row->level ?? 1);
                            $weight = (float) ($row->weight_factor ?? 0);
                            $plan = (float) ($row->cum_plan ?? 0);
                            $actual = (float) ($row->cum_actual ?? 0);
                            $variance = (float) ($row->deviation ?? ($actual - $plan));
                            $indProg = $weight > 0 ? ($actual / $weight) * 100 : 0;
                            $badgeClass = $variance > 0 ? 'badge-ahead' : ($variance < 0 ? 'badge-behind' : 'badge-ontrack');
                            $statusText = $variance > 0 ? 'Ahead' : ($variance < 0 ? 'Behind' : 'On Track');
                            $indentPx = ($lvl - 1) * 10;
                        @endphp
                        <tr class="{{ $lvl === 1 ? 'row-l1' : '' }}">
                            <td>{{ $row->code ?? '-' }}</td>
                            <td style="padding-left: {{ 7 + $indentPx }}px;">{{ $row->name ?? '-' }}</td>
                            <td class="text-center">L.{{ $lvl }}</td>
                            <td class="text-right">{{ number_format($weight, 2) }}%</td>
                            <td class="text-right">{{ number_format($plan, 2) }}%</td>
                            <td class="text-right">{{ number_format($actual, 2) }}%</td>
                            <td class="text-right {{ $variance > 0 ? 'text-green' : ($variance < 0 ? 'text-red' : '') }}">
                                {{ $variance > 0 ? '+' : '' }}{{ number_format($variance, 2) }}%
                            </td>
                            <td class="text-right">{{ number_format($indProg, 2) }}%</td>
                            <td class="text-center">
                                <span class="badge {{ $badgeClass }}">{{ $statusText }}</span>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        @else
            <div class="empty-box">
                Belum ada data Progress Breakdown (WBS) hasil import Excel atau input manual untuk proyek dan periode ini.
            </div>
        @endif
    </div>

    {{-- Footer info --}}
    <div class="footer-note">
        Dashboard FACENG — Energy Equity Epic (Sengkang) | Dokumen digenerate otomatis pada {{ $printedAt }}
    </div>

    {{-- DomPDF Page Number Script --}}
    <script type="text/php">
        if (isset($pdf)) {
            $text = "Halaman {PAGE_NUM} dari {PAGE_COUNT}";
            $size = 8;
            $font = $fontMetrics->getFont("DejaVu Sans", "normal");
            $width = $fontMetrics->get_text_width($text, $font, $size);
            $x = $pdf->get_width() - $width - 34;
            $y = $pdf->get_height() - 26;
            $pdf->page_text($x, $y, $text, $font, $size, array(0.39, 0.45, 0.55));
        }
    </script>
</body>
</html>
