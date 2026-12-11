import React, { useState } from 'react';
import { X, UploadCloud, Download, Loader2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import { apiRequest, getToken, getBaseApiUrl } from '../utils/api';

export default function WbsBreakdownUploadModal({
  isOpen,
  onClose,
  projectId,
  weekLabel,
  onUploaded,
}) {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('merge'); // 'merge' | 'replace'
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleDownloadTemplate = async (format) => {
    try {
      const token = getToken();
      const baseUrl = getBaseApiUrl();
      const res = await fetch(`${baseUrl}/api/wbs-breakdown/template?format=${format}`, {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Template_WBS_Breakdown_FACENG.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Gagal mengunduh template.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg('Pilih file Excel (.xlsx/.xls) atau CSV terlebih dahulu.');
      return;
    }

    setIsUploading(true);
    setErrorMsg('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('project_id', projectId);
      formData.append('week_label', weekLabel);
      formData.append('mode', mode);

      const res = await apiRequest('/api/wbs-breakdown/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Gagal mengimpor file WBS Breakdown.');
      } else {
        setFile(null);
        if (onUploaded) onUploaded(data.message);
        onClose();
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat mengunggah file.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Upload Breakdown (Excel / CSV)</h3>
              <p className="text-[11px] text-slate-500">
                Import khusus struktur WBS L.1 / L.2 / L.3 untuk <span className="font-semibold text-blue-600">{weekLabel}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Template Download Bar */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-bold text-slate-800">Butuh format kolom yang pasti cocok?</p>
              <p className="text-[11px] text-slate-500">
                Kolom: wbs_code, level, parent_code, description, weight_factor, plan, actual, report_date, remarks
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-blue-700 font-bold text-[11px]"
              >
                <Download className="w-3 h-3" />
                <span>.xlsx</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-slate-700 font-bold text-[11px]"
              >
                <Download className="w-3 h-3" />
                <span>.csv</span>
              </button>
            </div>
          </div>

          {/* Mode Upload */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Mode Penyimpanan</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('merge')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  mode === 'merge'
                    ? 'bg-blue-50/80 border-blue-500 text-blue-900 ring-1 ring-blue-500/30'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold">Update / Merge</div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Tambah &amp; perbarui berdasarkan WBS Code tanpa menghapus data lain.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('replace')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  mode === 'replace'
                    ? 'bg-rose-50/80 border-rose-500 text-rose-900 ring-1 ring-rose-500/30'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold">Replace Breakdown</div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Ganti seluruh breakdown proyek pada minggu ini dengan isi file baru.
                </div>
              </button>
            </div>
          </div>

          {/* File Input */}
          <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl bg-slate-50/60 cursor-pointer transition-all">
            <UploadCloud className="w-8 h-8 text-blue-600 mb-1.5" />
            <span className="font-bold text-slate-800">
              {file ? file.name : 'Klik untuk memilih file .xlsx, .xls, atau .csv'}
            </span>
            <span className="text-[11px] text-slate-400 mt-0.5">Maksimal 20 MB</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                setErrorMsg('');
                setFile(e.target.files?.[0] || null);
              }}
              className="hidden"
            />
          </label>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isUploading || !file}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mengunggah...</span>
                </>
              ) : (
                <span>Upload &amp; Hitung Ulang</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
