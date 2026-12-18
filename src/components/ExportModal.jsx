import React, { useRef, useState } from 'react';
import { FileText, Download, X, Loader2, AlertCircle, BarChart3 } from 'lucide-react';
import { captureDashboardCharts } from '../utils/chartCapture';
import { getBaseApiUrl, getToken } from '../utils/api';

export default function ExportModal({
  isOpen,
  onClose,
  projectId,
  projectName,
  projectCode,
  cutoffDate,
  activeWeek,
  searchQuery = '',
  sCurveData = [],
}) {
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const hiddenFormRef = useRef(null);

  if (!isOpen) return null;

  const getXsrfToken = () => {
    if (typeof document === 'undefined' || !document.cookie) return '';
    const match = document.cookie
      .split('; ')
      .find((row) => row.startsWith('XSRF-TOKEN='));
    if (!match) return '';
    try {
      return decodeURIComponent(match.split('=')[1]);
    } catch {
      return '';
    }
  };

  const handleExportPdf = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);

    try {
      // 1. Tangkap seluruh chart dashboard sebagai Base64 PNG
      const charts = await captureDashboardCharts({
        sCurveData,
        selectedWeek: activeWeek,
      });

      // 2. Siapkan hidden <form> & FormData dengan filter aktif + gambar chart Base64
      const formEl = hiddenFormRef.current;
      const formData = formEl ? new FormData(formEl) : new FormData();

      formData.set('project_id', projectId ? String(projectId) : '');
      formData.set('week', activeWeek || '');
      formData.set('search', searchQuery || '');

      Object.entries(charts).forEach(([key, base64]) => {
        if (base64) {
          formData.set(`charts[${key}]`, base64);
        }
      });

      const token = getToken();
      const baseUrl = getBaseApiUrl();
      const xsrf = getXsrfToken();

      const res = await fetch(`${baseUrl}/api/dashboard/export-pdf`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Accept': 'application/pdf, application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
        },
        body: formData,
      });

      if (!res.ok) {
        let message = 'Gagal membuat laporan PDF. Silakan coba lagi.';
        try {
          const errJson = await res.json();
          if (errJson?.message) message = errJson.message;
        } catch {
          // fallback message
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      const fallbackDate = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, (m) => (m === 'T' ? '_' : m === '-' ? '-' : ''));
      const filename = filenameMatch?.[1] || `Laporan_FACENG_${fallbackDate}.pdf`;

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Terjadi kesalahan saat generate PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-5 animate-scaleUp">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">Export Laporan PDF</h4>
              <p className="text-xs text-slate-500">Dokumen Eksekutif FACENG (A4 Landscape)</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-100 font-mono">
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Proyek:</span>
            <span className="font-semibold text-slate-800 text-right truncate max-w-[220px]">{projectName || '-'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Kode Proyek:</span>
            <span className="font-semibold text-slate-800">{projectCode || '-'}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Periode Aktif:</span>
            <span className="font-semibold text-slate-800">
              {activeWeek || '-'}{cutoffDate ? ` (${cutoffDate})` : ''}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-400">Konten PDF:</span>
            <span className="font-semibold text-blue-700 text-right">Kop, KPI, Grafik &amp; Tabel WBS</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-blue-50/60 border border-blue-100 rounded-xl p-3">
          <BarChart3 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <span>
            Grafik S-Curve, ringkasan KPI, dan seluruh baris tabel progres akan otomatis dirender ke file PDF siap cetak.
          </span>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Hidden Form untuk menampung parameter filter & CSRF */}
        <form ref={hiddenFormRef} method="POST" action="/api/dashboard/export-pdf" className="hidden">
          <input type="hidden" name="project_id" value={projectId || ''} />
          <input type="hidden" name="week" value={activeWeek || ''} />
          <input type="hidden" name="search" value={searchQuery || ''} />
        </form>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportPdf}
            className="flex-1 px-4 py-2.5 bg-[#3B6CF6] hover:bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition-colors disabled:opacity-70"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Membuat PDF...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
