import React, { useState, useEffect } from 'react';
import { X, Layers, Loader2, AlertCircle } from 'lucide-react';
import { apiRequest } from '../utils/api';

export default function WbsBreakdownModal({
  isOpen,
  onClose,
  projectId,
  weekLabel,
  editingRow = null,
  allRows = [],
  onSaved,
}) {
  const [level, setLevel] = useState(1);
  const [parentId, setParentId] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [weightFactor, setWeightFactor] = useState('');
  const [plan, setPlan] = useState('');
  const [actual, setActual] = useState('');
  const [reportDate, setReportDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingRow) {
      setLevel(editingRow.level || 1);
      setParentId(editingRow.parentId ? String(editingRow.parentId) : '');
      setCode(editingRow.code || '');
      setName(editingRow.item || '');
      setWeightFactor(String(editingRow.weight ?? 0));
      setPlan(String(editingRow.cumulative?.plan ?? 0));
      setActual(String(editingRow.cumulative?.actual ?? 0));
      setReportDate(editingRow.reportDate || '');
      setRemarks(editingRow.remarks || '');
    } else {
      setLevel(1);
      setParentId('');
      setCode('');
      setName('');
      setWeightFactor('');
      setPlan('');
      setActual('');
      setReportDate('');
      setRemarks('');
    }
  }, [isOpen, editingRow]);

  if (!isOpen) return null;

  // Dynamic parent options: Level 2 -> Level 1 parents; Level 3 -> Level 2 parents
  const parentOptions = allRows.filter((r) => {
    if (editingRow && r.rawId === editingRow.rawId) return false;
    return level === 2 ? r.level === 1 : level === 3 ? r.level === 2 : false;
  });

  const numWeight = parseFloat(weightFactor) || 0;
  const numPlan = parseFloat(plan) || 0;
  const numActual = parseFloat(actual) || 0;
  const previewVariance = (numActual - numPlan).toFixed(2);
  const previewIndProgress = numWeight > 0 ? ((numActual / numWeight) * 100).toFixed(2) : '0.00';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!code.trim() || !name.trim()) {
      setErrorMsg('WBS Code dan Nama / Deskripsi wajib diisi.');
      return;
    }
    if (level > 1 && !parentId) {
      setErrorMsg(level === 2 ? 'Pilih Parent Main Phase (Level 1).' : 'Pilih Parent Sub-Phase (Level 2).');
      return;
    }

    setIsSaving(true);
    try {
      const isEdit = Boolean(editingRow?.rawId);
      const endpoint = isEdit ? `/api/wbs-breakdown/${editingRow.rawId}` : '/api/wbs-breakdown';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await apiRequest(endpoint, {
        method,
        body: {
          project_id: projectId,
          week_label: weekLabel,
          level: Number(level),
          parent_id: level > 1 && parentId ? Number(parentId) : null,
          code: code.trim(),
          name: name.trim(),
          weight_factor: numWeight,
          plan: numPlan,
          actual: numActual,
          report_date: reportDate || null,
          remarks: remarks.trim() || null,
        },
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Gagal menyimpan data WBS Breakdown.');
      } else {
        if (onSaved) onSaved(data.message);
        onClose();
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat menyimpan WBS Breakdown.');
    } finally {
      setIsSaving(false);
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
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {editingRow ? 'Edit WBS Breakdown' : 'Tambah WBS Breakdown Manual'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Periode: <span className="font-semibold text-blue-600">{weekLabel}</span> • Auto-Recalculate Parent &amp; Total
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Level WBS *</label>
              <select
                value={level}
                onChange={(e) => {
                  setLevel(Number(e.target.value));
                  setParentId('');
                }}
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                <option value={1}>Level 1 (Main Phase)</option>
                <option value={2}>Level 2 (Sub-Phase)</option>
                <option value={3}>Level 3 (Detail Aktivitas)</option>
              </select>
            </div>

            {level > 1 ? (
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {level === 2 ? 'Parent Main Phase (L.1) *' : 'Parent Sub-Phase (L.2) *'}
                </label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  disabled={isSaving}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="">-- Pilih Parent --</option>
                  {parentOptions.map((p) => (
                    <option key={p.rawId || p.code} value={p.rawId}>
                      {p.code} — {p.item}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Report Date (Opsional)</label>
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  disabled={isSaving}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">WBS Code *</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="misal: 1.1.1"
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <div className="col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Nama / Deskripsi *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="misal: IFC Flowline Drawing"
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Weight Factor (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={weightFactor}
                onChange={(e) => setWeightFactor(e.target.value)}
                placeholder="0.00"
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Plan (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                placeholder="0.00"
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Actual (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                placeholder="0.00"
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          {level > 1 && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Report Date (Opsional)</label>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                disabled={isSaving}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Remarks / Plan Next Week (Opsional)</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Catatan progres atau rencana minggu depan..."
              disabled={isSaving}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Auto-Calculated Preview */}
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 flex items-center justify-between text-[11px]">
            <span className="text-slate-600">
              Variance: <strong className="font-mono text-slate-900">{Number(previewVariance) > 0 ? `+${previewVariance}` : previewVariance}%</strong>
            </span>
            <span className="text-slate-600">
              Individual Progress: <strong className="font-mono text-blue-700">{previewIndProgress}%</strong>
            </span>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Breakdown</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
