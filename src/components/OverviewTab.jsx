import React, { useState } from 'react';
import {
  TrendingUp,
  Percent,
  CheckCircle2,
  AlertCircle,
  Building2,
  MapPin,
  Clock,
  ShieldCheck,
  Cpu,
  Layers,
  Wrench,
  Zap,
  Coins,
  Plus,
  UploadCloud,
  Edit3,
  Trash2
} from 'lucide-react';
import { kpiOverview } from '../data/dashboardData';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import WbsBreakdownModal from './WbsBreakdownModal';
import WbsBreakdownUploadModal from './WbsBreakdownUploadModal';

export default function OverviewTab({ project, wbsRows, hseData, selectedWeek, onNavigateTab, onWbsChanged }) {
  const { user } = useAuth();
  const canMutate = user && ['admin', 'project_control'].includes(user.role);

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const categoryIcons = {
    Preparation: Clock,
    Engineering: Cpu,
    Procurement: Layers,
    Construction: Wrench,
    Commissioning: Zap,
    'Pre-Commissioning': Zap,
  };

  const planVal = Number(project?.planProgress || 0).toFixed(2);
  const actVal = Number(project?.actualProgress || 0).toFixed(2);
  const devNum = Number(project?.rawDeviation !== undefined ? project.rawDeviation : (actVal - planVal));
  const isAhead = devNum > 0;
  const isNeutral = devNum === 0;

  const [expandedPhaseIds, setExpandedPhaseIds] = useState({});

  const togglePhaseExpand = (idOrCode) => {
    setExpandedPhaseIds((prev) => ({
      ...prev,
      [idOrCode]: !prev[idOrCode],
    }));
  };

  // Dynamic WBS categories breakdown strictly from MySQL (no fake static fallback)
  const allWbsList = wbsRows && wbsRows.length > 0 ? wbsRows : [];
  const mainPhaseRows = allWbsList.filter((r) => (r.level || 1) === 1);
  const phaseCardsSource = mainPhaseRows.length > 0 ? mainPhaseRows : allWbsList;

  const categoriesList = phaseCardsSource.map((r) => ({
    id: r.rawId || r.code,
    code: r.code,
    name: r.item,
    weight: `${Number(r.weight || 0).toFixed(2)}%`,
    plan: `${Number(r.cumulative?.plan || 0).toFixed(2)}%`,
    act: `${Number(r.cumulative?.actual || 0).toFixed(2)}%`,
    dev: `${Number(r.variance || 0) > 0 ? '+' : ''}${Number(r.variance || 0).toFixed(2)}%`,
    indProg: r.weight > 0 ? `${((Number(r.cumulative?.actual || 0) / Number(r.weight)) * 100).toFixed(2)}%` : '0.00%',
    rawDev: Number(r.variance || 0),
    status: r.status,
  }));

  // Build ordered hierarchical list: L.1 -> L.2 -> L.3
  // If any Phase card is expanded, show L.2 & L.3 for expanded phases (or all if none specifically toggled)
  const hasAnyExpanded = Object.values(expandedPhaseIds).some(Boolean);
  const orderedHierarchyRows = [];
  const addedIds = new Set();
  const l1Rows = allWbsList.filter((r) => (r.level || 1) === 1);
  l1Rows.forEach((l1) => {
    const l1Key = l1.rawId || l1.code;
    if (hasAnyExpanded && !expandedPhaseIds[l1Key]) {
      return;
    }
    orderedHierarchyRows.push(l1);
    addedIds.add(l1Key);
    const l2Children = allWbsList.filter((r) => r.level === 2 && r.parentId === l1.rawId);
    l2Children.forEach((l2) => {
      orderedHierarchyRows.push(l2);
      addedIds.add(l2.rawId || l2.code);
      const l3Children = allWbsList.filter((r) => r.level === 3 && r.parentId === l2.rawId);
      l3Children.forEach((l3) => {
        orderedHierarchyRows.push(l3);
        addedIds.add(l3.rawId || l3.code);
      });
    });
  });
  if (!hasAnyExpanded) {
    allWbsList.forEach((r) => {
      if (!addedIds.has(r.rawId || r.code)) {
        orderedHierarchyRows.push(r);
      }
    });
  }

  const handleDeleteWbs = async (row) => {
    if (!row?.rawId) return;
    if (!window.confirm(`Hapus WBS "${row.code} — ${row.item}" beserta sub-aktivitasnya?`)) return;
    setDeletingId(row.rawId);
    try {
      const res = await apiRequest(`/api/wbs-breakdown/${row.rawId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success && onWbsChanged) {
        onWbsChanged(data.message);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const activeWeekLabel = selectedWeek || project?.currentWeek || 'Week 12';
  const rawProjectId = project?.rawId || (typeof project?.id === 'string' ? project.id.replace('proj-', '') : project?.id);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* 3 Main KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* KPI 1: Contract Value / Base Cost */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200/80 flex flex-col justify-between hover:shadow-sm transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Contract Value / Base Cost
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-extrabold text-sm border border-emerald-200/80 font-mono tracking-tight shadow-xs">
              Rp
            </div>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-baseline gap-1.5 tabular-nums">
              <span>{project?.contractValue || "Rp 25,33 Miliar"}</span>
            </div>
            <p className="text-xs font-semibold text-emerald-600 mt-2 flex items-center gap-1.5">
              <span>↑</span>
              <span>100% Fixed Lump-Sum Budget</span>
              <span className="text-[10px] text-slate-400 font-normal">• Nilai Kontrak (IDR)</span>
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Funding: {project?.client || "Energy Equity Epic"}</span>
            <span className="font-mono font-medium text-slate-700">Kode: {project?.code || "#GBKB-55"}</span>
          </div>
        </div>

        {/* KPI 2: Plan vs Actual */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200/80 flex flex-col justify-between hover:shadow-sm transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Plan vs Actual ({project?.currentWeek || 'Selected Week'})
            </span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-base border border-blue-100/80 shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-baseline gap-2 tabular-nums">
              <span className="text-slate-400 text-2xl font-semibold">{planVal}%</span>
              <span className="text-slate-300 font-light">/</span>
              <span className={`text-3xl font-black ${isAhead ? 'text-emerald-600' : isNeutral ? 'text-blue-600' : 'text-rose-600'}`}>
                {actVal}%
              </span>
            </div>
            <p className={`text-xs font-semibold mt-2 flex items-center gap-1.5 ${isAhead ? 'text-emerald-600' : isNeutral ? 'text-blue-600' : 'text-rose-600'}`}>
              {isAhead ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Physical progress ahead of schedule</span>
                </>
              ) : isNeutral ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Physical progress on track with plan</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-500" />
                  <span className="text-rose-600">Physical progress behind planned schedule</span>
                </>
              )}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Cutoff: {project?.lastUpdate || '29 Aug 2025'}</span>
            <span className="text-blue-600 font-bold cursor-pointer hover:underline" onClick={() => onNavigateTab('scurve')}>
              Lihat di S-Curve →
            </span>
          </div>
        </div>

        {/* KPI 3: Deviation */}
        <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200/80 flex flex-col justify-between hover:shadow-sm transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Deviation Status
            </span>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-base border shadow-xs ${
              isAhead ? 'bg-emerald-50 text-emerald-600 border-emerald-100/80' : isNeutral ? 'bg-blue-50 text-blue-600 border-blue-100/80' : 'bg-rose-50 text-rose-600 border-rose-100/80'
            }`}>
              <Percent className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4">
            <div className={`text-3xl font-extrabold tracking-tight tabular-nums ${isAhead ? 'text-emerald-600' : isNeutral ? 'text-slate-800' : 'text-rose-600'}`}>
              {project?.deviation || `${devNum > 0 ? '+' : ''}${devNum.toFixed(2)}%`}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                isAhead ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : isNeutral ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}>
                {project?.statusLabel || (isAhead ? 'Ahead of Schedule' : isNeutral ? 'On Track' : 'Delayed')}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Variance Status</span>
            <span className={`font-semibold ${isAhead ? 'text-emerald-700' : isNeutral ? 'text-blue-700' : 'text-rose-700'}`}>
              {isAhead ? 'Positive Variance (+)' : isNeutral ? 'Zero Variance (0.00%)' : 'Negative Variance (-)'}
            </span>
          </div>
        </div>
      </div>

      {/* Mini Breakdown Cards by Phase */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Progress Breakdown by Phase ({activeWeekLabel})
            </h3>
            <span className="text-xs text-slate-400 font-medium">Weighted Cumulative Progress (Hirarki L.1 → L.2 → L.3)</span>
          </div>

          {canMutate && rawProjectId && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingRow(null);
                  setIsFormModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Breakdown Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold shadow-xs transition-all"
              >
                <UploadCloud className="w-3.5 h-3.5 text-blue-600" />
                <span>Upload Breakdown (Excel/CSV)</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categoriesList.map((cat, idx) => {
            const Icon = categoryIcons[cat.name] || Layers;
            const catDevNum = Number(cat.rawDev !== undefined ? cat.rawDev : parseFloat(cat.dev));
            const catAhead = catDevNum > 0;
            const catNeutral = catDevNum === 0;
            const hasChildren = allWbsList.some((r) => r.parentId === cat.id);
            const isExpanded = Boolean(expandedPhaseIds[cat.id]);

            return (
              <div
                key={cat.id || idx}
                onClick={() => hasChildren && togglePhaseExpand(cat.id)}
                className={`bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-sm hover:border-blue-300 transition-all flex flex-col justify-between ${
                  hasChildren ? 'cursor-pointer' : ''
                } ${isExpanded ? 'ring-2 ring-blue-500/20 border-blue-400' : ''}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-start gap-1.5" title={cat.name}>
                      <Icon className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{cat.code ? `${cat.code}. ` : ''}{cat.name}</span>
                    </span>
                    <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200/70 shrink-0">
                      {cat.weight}
                    </span>
                  </div>

                  <div className="space-y-2 mt-3 text-xs tabular-nums">
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Plan</span>
                      <span className="font-mono font-semibold text-slate-700">{cat.plan}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Actual</span>
                      <span className="font-mono font-bold text-slate-900">{cat.act}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Variance</span>
                      <span
                        className={`font-mono font-bold ${
                          catAhead
                            ? 'text-emerald-600'
                            : catNeutral
                            ? 'text-slate-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {cat.dev}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-500 font-medium">Indiv. Progress</span>
                      <span className="font-mono font-bold text-blue-600">{cat.indProg}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-medium">
                    {hasChildren ? (isExpanded ? 'Klik untuk tutup detail' : 'Klik untuk Sub-Phase') : 'Status'}
                  </span>
                  <span
                    className={`font-bold ${
                      catAhead
                        ? 'text-emerald-600'
                        : catNeutral
                        ? 'text-slate-600'
                        : 'text-rose-600'
                    }`}
                  >
                    {catAhead ? 'Ahead' : catNeutral ? 'On Track' : 'Behind'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Hierarchical WBS Table (L.1 -> L.2 -> L.3) */}
        {orderedHierarchyRows.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">WBS Code</th>
                    <th className="py-2.5 px-4">Level</th>
                    <th className="py-2.5 px-4">Phase / Sub-Phase / Detail Aktivitas</th>
                    <th className="py-2.5 px-4 text-right">Weight (%)</th>
                    <th className="py-2.5 px-4 text-right">Plan (%)</th>
                    <th className="py-2.5 px-4 text-right">Actual (%)</th>
                    <th className="py-2.5 px-4 text-right">Variance</th>
                    <th className="py-2.5 px-4 text-right">Indiv. Progress</th>
                    <th className="py-2.5 px-4">Remarks</th>
                    {canMutate && <th className="py-2.5 px-4 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orderedHierarchyRows.map((row, idx) => {
                    const lvl = row.level || 1;
                    const indProg = row.weight > 0 ? ((row.cumulative.actual / row.weight) * 100).toFixed(2) : '0.00';
                    const varNum = Number(row.variance || 0);
                    return (
                      <tr key={row.rawId || idx} className={lvl === 1 ? 'bg-slate-50/70 font-semibold' : 'hover:bg-slate-50/50'}>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                          <span style={{ paddingLeft: `${(lvl - 1) * 14}px` }}>{row.code}</span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {lvl === 1 ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              L.1 Phase
                            </span>
                          ) : lvl === 2 ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              L.2 Sub-Phase
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                              L.3 Detail Aktivitas
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800">
                          <span style={{ paddingLeft: `${(lvl - 1) * 14}px` }}>{row.item}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{Number(row.weight || 0).toFixed(2)}%</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{Number(row.cumulative?.plan || 0).toFixed(2)}%</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">{Number(row.cumulative?.actual || 0).toFixed(2)}%</td>
                        <td className={`py-2.5 px-4 text-right font-mono font-bold tabular-nums ${varNum >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {varNum > 0 ? `+${varNum.toFixed(2)}%` : `${varNum.toFixed(2)}%`}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-blue-700 font-semibold tabular-nums">
                          {row.individualProgress ? Number(row.individualProgress).toFixed(2) : indProg}%
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 max-w-[180px] truncate" title={row.remarks || ''}>
                          {row.remarks || '-'}
                        </td>
                        {canMutate && (
                          <td className="py-2.5 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRow(row);
                                  setIsFormModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                title="Edit WBS Breakdown"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWbs(row)}
                                disabled={deletingId === row.rawId}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-40"
                                title="Hapus WBS Breakdown"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modals for Manual Input & Upload WBS Breakdown */}
      <WbsBreakdownModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        projectId={rawProjectId}
        weekLabel={activeWeekLabel}
        editingRow={editingRow}
        allRows={allWbsList}
        onSaved={onWbsChanged}
      />

      <WbsBreakdownUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        projectId={rawProjectId}
        weekLabel={activeWeekLabel}
        onUploaded={onWbsChanged}
      />

      {/* Project Executive Highlights Banner */}
      <div className="bg-white text-slate-800 rounded-2xl p-6 shadow-xs border border-slate-200/80">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold border border-blue-200/80">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              Enterprise Project Control Overview • {project?.currentWeek}
            </div>
            <h4 className="text-xl font-extrabold text-slate-900 tracking-tight">
              {project?.name}
            </h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              EPC facility installation to augment gas intake compression capacity for Sengkang Power Plant. All critical path procurement items monitored; engineering & construction milestones updated per weekly cutoff.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6 text-xs tabular-nums">
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-400 block text-[10px] font-bold uppercase">Client</span>
              <span className="font-bold text-slate-800">{project?.client || 'Energy Equity Epic'}</span>
            </div>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-400 block text-[10px] font-bold uppercase">Location</span>
              <span className="font-bold text-slate-800">{project?.location || 'Sengkang, Wajo'}</span>
            </div>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-400 block text-[10px] font-bold uppercase">Contractor</span>
              <span className="font-bold text-slate-800 truncate block">{project?.contractorName || '-'}</span>
            </div>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-400 block text-[10px] font-bold uppercase">Safe Manhours</span>
              <span className="font-bold text-emerald-600 font-mono">
                {hseData?.totalManhours || '186,056 hrs'}
              </span>
            </div>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-400 block text-[10px] font-bold uppercase">Current Period</span>
              <span className="font-bold text-blue-600 font-mono">{project?.currentWeek}</span>
            </div>
            <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
              <span className="text-slate-400 block text-[10px] font-bold uppercase">Cutoff Update</span>
              <span className="font-bold text-slate-800">{project?.lastUpdate || '29 Aug 2025'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
