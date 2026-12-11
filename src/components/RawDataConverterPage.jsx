import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Download,
  Database,
  Loader2,
  Sparkles,
  FileWarning,
  RefreshCw
} from 'lucide-react';
import { apiRequest, getToken, getBaseApiUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';

export default function RawDataConverterPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canMutate = user && ['admin', 'project_control'].includes(user.role);

  const [projects, setProjects] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [targetType, setTargetType] = useState('project_schedules');
  const [projectId, setProjectId] = useState('');
  const [weekLabel, setWeekLabel] = useState('Week 12');

  const [isConverting, setIsConverting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const res = await apiRequest('/api/projects');
        if (res.ok) {
          const data = await res.json();
          const list = data.projects || data.data || (Array.isArray(data) ? data : []);
          setProjects(list);
          if (list.length > 0 && !projectId) {
            setProjectId(String(list[0].id));
          }
        }
      } catch {
        // silent fallback
      }
    };
    loadProjects();
  }, []);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setErrorMsg('');
    setSuccessMsg('');
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setErrorMsg('Format file tidak didukung. Harap unggah file .xlsx, .xls, atau .csv.');
      setSelectedFile(null);
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('Ukuran file melebihi batas maksimal 20 MB.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleConvert = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Silakan pilih file data mentah terlebih dahulu.');
      return;
    }

    setIsConverting(true);
    setErrorMsg('');
    setSuccessMsg('');
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('target_type', targetType);
      formData.append('auto_save', canMutate ? '1' : '0');
      if (projectId) formData.append('project_id', projectId);
      if (weekLabel) formData.append('week_label', weekLabel);

      const res = await apiRequest('/api/raw-converter/convert', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Gagal mengonversi file data mentah.');
      } else if (data.auto_saved) {
        // Simpan flash summary untuk ditampilkan di Dashboard utama dan langsung redirect
        try {
          sessionStorage.setItem(
            'raw_converter_flash',
            JSON.stringify({
              file_name: data.file_name,
              target_type: data.target_type,
              saved_count: data.saved_count,
              synced_modules: data.synced_modules || [],
              summary: data.summary,
              skipped_rows: data.skipped_rows || [],
              ready_rows: data.ready_rows || [],
              target_project_id: data.target_project_id,
              target_week: data.target_week,
            })
          );
        } catch {
          // ignore storage quota errors
        }
        navigate('/', { replace: true });
      } else {
        setResult(data);
      }
    } catch {
      setErrorMsg('Terjadi kesalahan koneksi ke server saat mengonversi file.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleExport = async (format) => {
    if (!result?.ready_rows?.length) return;
    setIsExporting(true);
    setErrorMsg('');

    try {
      const token = getToken();
      const baseUrl = getBaseApiUrl();
      const res = await fetch(`${baseUrl}/api/raw-converter/export`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/octet-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          rows: result.ready_rows,
          target_type: result.target_type,
          format,
        }),
      });

      if (!res.ok) {
        setErrorMsg('Gagal mengunduh file hasil konversi.');
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `FACENG_Ready_${result.target_type}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Terjadi kesalahan saat mengunduh file.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveToDatabase = async () => {
    if (!result?.ready_rows?.length || !canMutate) return;
    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await apiRequest('/api/raw-converter/save', {
        method: 'POST',
        body: {
          rows: result.ready_rows,
          target_type: result.target_type,
          project_id: projectId || null,
        },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Gagal menyimpan data ke database.');
      } else {
        setSuccessMsg(data.message || 'Data berhasil disimpan ke database.');
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat menyimpan ke database.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 flex flex-col">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Dashboard</span>
            </Link>
            <div className="h-6 w-px bg-slate-200 hidden sm:block" />
            <div className="flex items-center gap-2.5">
              <img
                src="/images/logo-energy-equity.png"
                alt="Energy Equity"
                className="h-8 w-auto object-contain hidden sm:block"
              />
              <div>
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  Import &amp; Konversi Data Mentah
                </h1>
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  Pembersihan Otomatis Excel (.xlsx/.xls) &amp; CSV menjadi Data Terstruktur Siap Pakai
                </p>
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Standalone Converter</span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 flex-1">
        {/* Upload & Configuration Card */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
          <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Unggah File Data Mentah</h2>
              <p className="text-xs text-slate-500">
                Mendukung deteksi header otomatis (baris 1–15), pemecahan merged cells, normalisasi tanggal campur aduk, dan format mata uang/angka.
              </p>
            </div>
          </div>

          <form onSubmit={handleConvert} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Target Format */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Format Target Output
                </label>
                <select
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="project_schedules">Project Schedule (MS Project / Kurva S)</option>
                  <option value="wbs_categories">Progress Summary (WBS Categories &amp; S-Curve)</option>
                  <option value="next_week_plans">Next Week Plan (To-Do List Mingguan)</option>
                </select>
              </div>

              {/* Default Project */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Proyek Default (Jika Kolom Proyek Tidak Ada)
                </label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  {projects.length === 0 ? (
                    <option value="">Otomatis Proyek Pertama</option>
                  ) : (
                    projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} — {p.project_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Week Label if WBS */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Week Label Default {targetType === 'project_schedules' ? '(Opsional)' : ''}
                </label>
                <input
                  type="text"
                  value={weekLabel}
                  onChange={(e) => setWeekLabel(e.target.value)}
                  placeholder="misal: Week 12"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>

            {/* File Dropzone */}
            <label className="flex flex-col items-center justify-center w-full p-8 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl bg-slate-50/70 hover:bg-blue-50/40 cursor-pointer transition-all">
              <UploadCloud className="w-10 h-10 text-blue-600 mb-2" />
              <span className="text-sm font-bold text-slate-800">
                {selectedFile ? selectedFile.name : 'Klik untuk memilih file Excel (.xlsx, .xls) atau CSV (.csv)'}
              </span>
              <span className="text-xs text-slate-500 mt-1">
                {selectedFile
                  ? `Ukuran: ${(selectedFile.size / 1024).toFixed(1)} KB — Siap dikonversi`
                  : 'Maksimal 20 MB • Aman, tidak mengubah data eksisting sebelum Anda klik Simpan'}
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              {result && (
                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setSelectedFile(null);
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="submit"
                disabled={isConverting || !selectedFile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3B6CF6] hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50"
              >
                {isConverting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{canMutate ? 'Mengonversi & Menyimpan ke Dashboard...' : 'Membaca & Mengonversi...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{canMutate ? 'Konversi & Update Dashboard Otomatis' : 'Konversi Sekarang'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Conversion Output Section */}
        {result && (
          <section className="space-y-6 animate-fadeIn">
            {/* Summary Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Baris Dibaca</p>
                <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {result.summary?.total_read ?? 0}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Header terdeteksi di baris #{result.header_row_index}
                </p>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Data Siap Pakai</p>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {result.summary?.ready_count ?? 0}
                </p>
                <p className="text-[11px] text-emerald-600/80 mt-1">Lolos validasi &amp; normalisasi</p>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">Baris Bermasalah</p>
                <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                  {result.summary?.skipped_count ?? 0}
                </p>
                <p className="text-[11px] text-amber-600/80 mt-1">Dilewati dengan catatan error</p>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-blue-200/80 shadow-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Merged Cells Diselesaikan</p>
                <p className="text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">
                  {result.meta?.merged_cells_resolved ?? 0}
                </p>
                <p className="text-[11px] text-blue-600/80 mt-1">Forward-fill otomatis</p>
              </div>
            </div>

            {/* Action Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">2. Output Data Siap Pakai</h3>
                <p className="text-xs text-slate-500">
                  Unduh hasil bersih sebagai Excel/CSV atau simpan langsung ke tabel <code className="font-mono text-blue-600">{result.target_type}</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('xlsx')}
                  disabled={isExporting || !result.ready_rows?.length}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold shadow-xs transition-all disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Download .xlsx</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  disabled={isExporting || !result.ready_rows?.length}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold shadow-xs transition-all disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>Download .csv</span>
                </button>

                {canMutate && (
                  <button
                    type="button"
                    onClick={handleSaveToDatabase}
                    disabled={isSaving || !result.ready_rows?.length}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Database className="w-3.5 h-3.5" />
                        <span>Simpan ke Database</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Ready Rows Preview Table */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Tabel Data Siap Pakai ({result.ready_rows?.length ?? 0} Baris)
                </h4>
                <span className="text-[11px] font-mono text-slate-500">
                  Kolom terpetakan: {result.mapped_columns?.join(', ')}
                </span>
              </div>

              {result.ready_rows?.length > 0 ? (
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-slate-600 font-bold uppercase text-[10px] sticky top-0">
                      {result.target_type === 'wbs_categories' ? (
                        <tr>
                          <th className="py-2.5 px-3">Row</th>
                          <th className="py-2.5 px-3">Proyek</th>
                          <th className="py-2.5 px-3">Week</th>
                          <th className="py-2.5 px-3">Code</th>
                          <th className="py-2.5 px-3">Item Description</th>
                          <th className="py-2.5 px-3 text-right">Weight (%)</th>
                          <th className="py-2.5 px-3 text-right">Cum Plan (%)</th>
                          <th className="py-2.5 px-3 text-right">Cum Actual (%)</th>
                          <th className="py-2.5 px-3 text-right">Variance (%)</th>
                        </tr>
                      ) : (
                        <tr>
                          <th className="py-2.5 px-3">Row</th>
                          <th className="py-2.5 px-3">Proyek</th>
                          <th className="py-2.5 px-3">Task Name</th>
                          <th className="py-2.5 px-3 text-right">Price</th>
                          <th className="py-2.5 px-3 text-right">Weight (%)</th>
                          <th className="py-2.5 px-3 text-right">Duration</th>
                          <th className="py-2.5 px-3">Start Date</th>
                          <th className="py-2.5 px-3">Finish Date</th>
                        </tr>
                      )}
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.ready_rows.map((row, idx) =>
                        result.target_type === 'wbs_categories' ? (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-slate-400">#{row.source_row}</td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{row.project_code}</td>
                            <td className="py-2.5 px-3">{row.week_label}</td>
                            <td className="py-2.5 px-3 font-mono font-bold">{row.code}</td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">{row.name}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{row.weight_factor}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{row.cum_plan}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{row.cum_actual}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{row.variance}</td>
                          </tr>
                        ) : (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono text-slate-400">#{row.source_row}</td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{row.project_code}</td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">{row.task_name}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {Number(row.price || 0).toLocaleString('id-ID')}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{row.weight}%</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{row.duration ?? '-'} hari</td>
                            <td className="py-2.5 px-3 font-mono">{row.start_date || '-'}</td>
                            <td className="py-2.5 px-3 font-mono">{row.finish_date || '-'}</td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-400">
                  Tidak ada baris yang memenuhi kriteria validasi.
                </div>
              )}
            </div>

            {/* Skipped Rows Table (if any) */}
            {result.skipped_rows?.length > 0 && (
              <div className="bg-white rounded-2xl border border-amber-200 shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-amber-100 bg-amber-50/70 flex items-center gap-2">
                  <FileWarning className="w-4 h-4 text-amber-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    Daftar Baris Bermasalah ({result.skipped_rows.length} Baris Dilewati)
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-amber-50/40 text-amber-900 font-bold text-[10px] uppercase">
                      <tr>
                        <th className="py-2.5 px-4">Baris Excel</th>
                        <th className="py-2.5 px-4">Alasan Dilewati</th>
                        <th className="py-2.5 px-4">Cuplikan Data Mentah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {result.skipped_rows.map((skip, i) => (
                        <tr key={i} className="hover:bg-amber-50/30">
                          <td className="py-2.5 px-4 font-mono font-bold text-amber-700">Baris #{skip.row_number}</td>
                          <td className="py-2.5 px-4 font-semibold text-rose-700">{skip.reason}</td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                            {JSON.stringify(skip.raw_data)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
