import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import ProjectHeader from './ProjectHeader';
import TabsNav from './TabsNav';
import OverviewTab from './OverviewTab';
import SCurveTab from './SCurveTab';
import ProgressSummaryTab from './ProgressSummaryTab';
import ProgressDetailTab from './ProgressDetailTab';
import ThisWeekTab from './ThisWeekTab';
import NextWeekTab from './NextWeekTab';
import ReportNotesTab from './ReportNotesTab';
import ExportModal from './ExportModal';
import ImportFileModal from './ImportFileModal';
import CreateProjectModal from './CreateProjectModal';
import DeleteProjectModal from './DeleteProjectModal';
import { projectsData } from '../data/dashboardData';
import {
  transformProject,
  transformWbsCategories,
  transformSCurve,
  transformSubcontractors,
  transformHseReport
} from '../utils/laravelAdapter';
import { apiRequest, getToken, getBaseApiUrl } from '../utils/api';
import { CheckCircle2, AlertTriangle, Download, X, Search } from 'lucide-react';

export default function DashboardView() {
  // Check for pre-injected data from Laravel Blade View (window.__LARAVEL_DATABASE_DATA__)
  const initialLaravelData = typeof window !== 'undefined' && window.__LARAVEL_DATABASE_DATA__;

  const [projectsList, setProjectsList] = useState(() => {
    if (initialLaravelData?.projects && initialLaravelData.projects.length > 0) {
      return initialLaravelData.projects.map(transformProject);
    }
    return projectsData;
  });

  const [selectedProjectId, setSelectedProjectId] = useState('proj-1');
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedWeek, setSelectedWeek] = useState('Week 12');
  const [availableWeeks, setAvailableWeeks] = useState(['Week 10', 'Week 11', 'Week 12']);
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('search') || '';
    }
    return '';
  });
  const [activeSearchFilter, setActiveSearchFilter] = useState(() => {
    if (typeof window !== 'undefined') {
      return (new URLSearchParams(window.location.search).get('search') || '').trim();
    }
    return '';
  });
  const [isDelayedDemo, setIsDelayedDemo] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isDeleteProjectOpen, setIsDeleteProjectOpen] = useState(false);
  const [successNotification, setSuccessNotification] = useState(null);
  const [rawConverterFlash, setRawConverterFlash] = useState(null);
  const [isSkippedModalOpen, setIsSkippedModalOpen] = useState(false);
  const [isFetchingWeek, setIsFetchingWeek] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Check for auto-save flash message from RawDataConverterPage
  useEffect(() => {
    try {
      const rawFlash = sessionStorage.getItem('raw_converter_flash');
      if (rawFlash) {
        sessionStorage.removeItem('raw_converter_flash');
        const parsed = JSON.parse(rawFlash);
        setRawConverterFlash(parsed);
        if (parsed.target_project_id) {
          setSelectedProjectId(`proj-${parsed.target_project_id}`);
        }
        if (parsed.target_week) {
          setSelectedWeek(parsed.target_week);
        }
        setRefreshKey((k) => k + 1);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleDownloadCleanedExcel = async () => {
    if (!rawConverterFlash?.ready_rows?.length) return;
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
          rows: rawConverterFlash.ready_rows,
          target_type: rawConverterFlash.target_type,
          format: 'xlsx',
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `FACENG_Cleaned_${rawConverterFlash.target_type}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  };

  // Database eager loaded records
  const [dbRelations, setDbRelations] = useState(() => {
    if (initialLaravelData?.selectedProject) {
      return initialLaravelData.selectedProject;
    }
    return null;
  });

  const [dataSource, setDataSource] = useState(
    initialLaravelData ? 'MySQL Database (Blade SSR)' : 'MySQL Multi-Week Ready'
  );

  // Active project selection
  const currentProject =
    projectsList.find((p) => p.id === selectedProjectId) ||
    projectsList[0] || {
      id: 'proj-none',
      name: 'Tidak ada proyek',
      code: '-',
      status: 'ontrack',
      statusLabel: 'N/A',
      location: '-',
      contractValue: '-',
    };

  // Live API Fetch Effect (Connects directly to Laravel Backend /api/dashboard with Sanctum Bearer token)
  useEffect(() => {
    if (!currentProject || !currentProject.id || currentProject.id === 'proj-none') {
      return;
    }
    const rawId = currentProject.rawId || currentProject.id?.replace('proj-', '');
    if (!rawId) return;
    const searchParam = activeSearchFilter ? `&search=${encodeURIComponent(activeSearchFilter)}` : '';
    const apiUrl = `/api/dashboard?project_id=${rawId}${selectedWeek ? `&week=${encodeURIComponent(selectedWeek)}` : ''}${searchParam}`;

    setIsFetchingWeek(true);
    const controller = new AbortController();

    apiRequest(apiUrl, {
      signal: controller.signal
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        const payload = json.data || json;
        if (payload?.projects) {
          setProjectsList(payload.projects.map(transformProject));
        }
        if (payload?.available_weeks && payload.available_weeks.length > 0) {
          setAvailableWeeks(payload.available_weeks);
        }
        if (payload?.selected_project !== undefined) {
          setDbRelations(payload.selected_project);
          if (payload.selected_project) {
            setDataSource(`MySQL Database (${payload.selected_week || selectedWeek})`);
          }
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          // Keep current fallback data
        }
      })
      .finally(() => {
        setIsFetchingWeek(false);
      });

    return () => controller.abort();
  }, [selectedProjectId, selectedWeek, refreshKey, activeSearchFilter]);

  // Transformed child data from MySQL for the selected week
  const dynamicWbsRows = dbRelations?.wbs_categories ? transformWbsCategories(dbRelations.wbs_categories) : null;
  const dynamicSCurve = dbRelations?.s_curve_metrics ? transformSCurve(dbRelations.s_curve_metrics) : null;
  const dynamicSubcontractors = dbRelations?.subcontractor_packages ? transformSubcontractors(dbRelations.subcontractor_packages) : null;
  const dynamicHse = dbRelations?.hse_reports && dbRelations.hse_reports[0] ? transformHseReport(dbRelations.hse_reports[0]) : null;
  const dynamicPhotos = dbRelations?.progress_photos || null;
  const dynamicActivities = dbRelations?.weekly_activities || null;

  // Handler for Excel / CSV Import (using authenticated apiRequest)
  const handleApplyImport = async (importData) => {
    const rawId = currentProject.rawId || currentProject.id?.replace('proj-', '') || 1;
    const res = await apiRequest(`/api/projects/${rawId}/import`, {
      method: 'POST',
      body: {
        week_label: importData.weekLabel,
        rows: importData.rows,
      },
    });

    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.message || 'Gagal menyimpan data import ke MySQL.');
    }

    // Switch selected week to newly imported week
    const newWeek = importData.weekLabel;
    if (!availableWeeks.includes(newWeek)) {
      setAvailableWeeks((prev) => [...prev, newWeek]);
    }
    setSelectedWeek(newWeek);
    setDataSource(`MySQL Database (Imported: ${newWeek})`);
  };

  // Handler when a new project is created / uploaded
  const handleProjectCreated = (newProject, allProjects) => {
    if (allProjects && allProjects.length > 0) {
      setProjectsList(allProjects.map(transformProject));
    } else if (newProject) {
      setProjectsList((prev) => [...prev, transformProject(newProject)]);
    }

    const newProjId = `proj-${newProject.id}`;
    setSelectedProjectId(newProjId);
    const initWk = newProject.current_week || 'Week 1';
    setSelectedWeek(initWk);
    setDataSource(`MySQL Database (${newProject.project_name})`);
    setSuccessNotification(`Proyek baru "${newProject.project_name}" (${newProject.project_code}) berhasil dibuat & dimuat.`);

    setTimeout(() => {
      setSuccessNotification(null);
    }, 6000);
  };

  // Handler for Hybrid Data Management: when a WBS row is manually edited / overridden
  const handleWbsUpdated = (updatedWbs, overallMetrics) => {
    // 1. Update project in projectsList (planProgress, actualProgress, deviation, status)
    if (overallMetrics) {
      setProjectsList((prev) =>
        prev.map((p) => {
          if (p.id === selectedProjectId) {
            const dev = Number(overallMetrics.deviation || 0);
            return {
              ...p,
              planProgress: Number(overallMetrics.plan_cumulative || p.planProgress),
              actualProgress: Number(overallMetrics.actual_cumulative || p.actualProgress),
              deviation: dev > 0 ? `+${dev.toFixed(2)}%` : `${dev.toFixed(2)}%`,
              rawDeviation: dev,
              status: dev > 0 ? 'ahead' : (dev < 0 ? 'delayed' : 'ontrack'),
              statusLabel: overallMetrics.status || (dev > 0 ? `+${dev.toFixed(2)}% Ahead` : 'On Track'),
            };
          }
          return p;
        })
      );
    }

    // 2. Update dbRelations WBS categories and SCurve metrics
    setDbRelations((prev) => {
      if (!prev) return prev;
      const updatedCategories = (prev.wbs_categories || []).map((cat) => {
        if (cat.id === updatedWbs.id || cat.code === updatedWbs.code) {
          return {
            ...cat,
            ...updatedWbs,
          };
        }
        return cat;
      });

      // Update S-Curve metric for current week
      const updatedSCurve = (prev.s_curve_metrics || []).map((m) => {
        if (m.week_label === selectedWeek) {
          return {
            ...m,
            cum_plan: overallMetrics ? overallMetrics.plan_cumulative : m.cum_plan,
            cum_actual: overallMetrics ? overallMetrics.actual_cumulative : m.cum_actual,
          };
        }
        return m;
      });

      return {
        ...prev,
        wbs_categories: updatedCategories,
        s_curve_metrics: updatedSCurve,
        plan_cumulative: overallMetrics?.plan_cumulative ?? prev.plan_cumulative,
        actual_cumulative: overallMetrics?.actual_cumulative ?? prev.actual_cumulative,
        deviation: overallMetrics?.deviation ?? prev.deviation,
        status: overallMetrics?.status ?? prev.status,
      };
    });

    setSuccessNotification(`Data "${updatedWbs.name}" berhasil diperbarui. Grafik S-Curve & seluruh KPI langsung tersinkronisasi.`);
    setTimeout(() => {
      setSuccessNotification(null);
    }, 6000);
  };

  // Handler when a project is permanently deleted (Cascade deletion)
  const handleDeleteSuccess = (deletedId, remainingProjects) => {
    let nextList = [];
    if (remainingProjects && remainingProjects.length > 0) {
      nextList = remainingProjects.map(transformProject);
    } else {
      nextList = projectsList.filter(
        (p) => (p.rawId || (typeof p.id === 'string' ? p.id.replace('proj-', '') : p.id)) != deletedId
      );
    }
    setProjectsList(nextList);

    const deletedName = currentProject?.name || 'Proyek';
    const deletedCode = currentProject?.code || '';

    if (nextList.length > 0) {
      const nextProj = nextList[0];
      setSelectedProjectId(nextProj.id);
      setSelectedWeek(nextProj.current_week || 'Week 12');
      setDataSource(`MySQL Database (${nextProj.name})`);
    } else {
      setSelectedProjectId(null);
      setDbRelations(null);
      setDataSource('Tidak ada proyek');
    }

    setSuccessNotification(
      `Proyek "${deletedName}" ${deletedCode ? `(${deletedCode}) ` : ''}beserta seluruh data progres & histori berhasil dihapus.`
    );
    setTimeout(() => {
      setSuccessNotification(null);
    }, 6000);
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex font-sans text-slate-800 antialiased">
      {/* 1. Sidebar Kiri (Executive Clean White & Border) */}
      <Sidebar
        projects={projectsList}
        selectedProjectId={selectedProjectId}
        onSelectProject={(id) => {
          setSelectedProjectId(id);
        }}
        isDelayedDemo={isDelayedDemo}
        onToggleStatusDemo={() => setIsDelayedDemo(!isDelayedDemo)}
        onOpenCreateProject={() => setIsCreateProjectOpen(true)}
      />

      {/* 2. Area Konten Utama */}
      <main className="flex-1 p-6 md:p-8 overflow-y-auto min-w-0 max-h-screen">
        <div className="max-w-7xl mx-auto space-y-4">
          {/* Top Bar with Breadcrumbs & Search & Notification Popover */}
          <TopBar
            projectName={currentProject.name}
            currentProjectId={currentProject.rawId || currentProject.id}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSubmitGlobalSearch={(q) => {
              const trimmed = (q || '').trim();
              setActiveSearchFilter(trimmed);
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                if (trimmed) {
                  url.searchParams.set('search', trimmed);
                } else {
                  url.searchParams.delete('search');
                }
                window.history.replaceState({}, '', url.toString());
              }
            }}
            onClearGlobalSearch={() => {
              setSearchQuery('');
              setActiveSearchFilter('');
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.delete('search');
                window.history.replaceState({}, '', url.toString());
              }
            }}
            onOpenCreateProject={() => setIsCreateProjectOpen(true)}
            onQuickJump={(targetProjectId, targetSectionKey) => {
              if (targetProjectId) {
                const target = projectsList.find(
                  (p) =>
                    (p.rawId || (typeof p.id === 'string' ? p.id.replace('proj-', '') : p.id)) == targetProjectId ||
                    p.id == targetProjectId ||
                    p.id === `proj-${targetProjectId}`
                );
                if (target) {
                  setSelectedProjectId(target.id);
                } else {
                  setSelectedProjectId(`proj-${targetProjectId}`);
                }
              }
              if (targetSectionKey) {
                setActiveTab(targetSectionKey);
              }
            }}
          />

          {/* Active Global Search Filter Banner */}
          {activeSearchFilter && (
            <div className="px-4 py-3 bg-indigo-50/90 border border-indigo-200 text-indigo-900 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2 shadow-xs animate-fadeIn">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Menampilkan hasil pencarian untuk: <strong className="font-bold text-indigo-950">"{activeSearchFilter}"</strong>
                </span>
                <span className="text-[11px] text-indigo-600 bg-white px-2 py-0.5 rounded-full border border-indigo-200 font-semibold">
                  {projectsList.length} Proyek Cocok
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveSearchFilter('');
                  if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('search');
                    window.history.replaceState({}, '', url.toString());
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white hover:bg-indigo-100/70 border border-indigo-200 text-indigo-700 font-bold text-[11px] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset Pencarian</span>
              </button>
            </div>
          )}

          {/* Raw Data Converter Auto-Sync Flash Banner */}
          {rawConverterFlash && (
            <div className="p-4 bg-blue-50/90 border border-blue-200 text-blue-900 rounded-2xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-fadeIn">
              <div className="flex items-start sm:items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <span className="font-bold">
                    {rawConverterFlash.saved_count} baris data siap pakai berhasil dikonversi &amp; disinkronkan ke database
                  </span>
                  {rawConverterFlash.synced_modules?.length > 0 && (
                    <span className="text-blue-700 block sm:inline sm:ml-1.5">
                      ({rawConverterFlash.synced_modules.join(', ')})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {rawConverterFlash.skipped_rows?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsSkippedModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-[11px] transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Lihat {rawConverterFlash.skipped_rows.length} Baris Bermasalah</span>
                  </button>
                )}

                {rawConverterFlash.ready_rows?.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadCleanedExcel}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-blue-200 text-blue-700 font-bold text-[11px] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel Bersih</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRawConverterFlash(null)}
                  className="text-blue-600 hover:text-blue-900 text-xs font-bold px-1"
                  aria-label="Tutup notifikasi"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Success Notification Banner */}
          {successNotification && (
            <div className="p-4 bg-emerald-50/90 border border-emerald-200/90 text-emerald-800 rounded-2xl text-xs font-semibold flex items-center justify-between shadow-xs animate-fadeIn">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{successNotification}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessNotification(null)}
                className="text-emerald-600 hover:text-emerald-800 text-xs font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {/* Project Header with Dynamic Week Selector, Template, Import & Export Actions */}
          <div key={`header-${selectedProjectId}`} className="animate-projectSwitch">
            <ProjectHeader
              project={currentProject}
              selectedWeek={selectedWeek}
              onSelectWeek={setSelectedWeek}
              availableWeeks={availableWeeks}
              onExportPdf={() => setIsExportOpen(true)}
              onOpenImportModal={() => setIsImportOpen(true)}
              onOpenDeleteModal={() => setIsDeleteProjectOpen(true)}
              isFetchingWeek={isFetchingWeek}
            />
          </div>

          {/* 3. Sistem Tab Navigasi (7 Tab Interaktif) */}
          <TabsNav activeTab={activeTab} onTabChange={setActiveTab} />

          {/* 4. Tab Content Area (Smooth transition on project or menu switch) */}
          <div
            key={`${selectedProjectId}-${activeTab}`}
            className={`pb-12 animate-tabEnter transition-opacity duration-200 ${
              isFetchingWeek ? 'opacity-70' : 'opacity-100'
            }`}
          >
            {activeTab === 'overview' && (
              <OverviewTab
                project={currentProject}
                wbsRows={dynamicWbsRows}
                hseData={dynamicHse}
                selectedWeek={selectedWeek}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onWbsChanged={(msg) => {
                  if (msg) setSuccessNotification(msg);
                  setRefreshKey((k) => k + 1);
                }}
              />
            )}

            {activeTab === 'scurve' && (
              <SCurveTab
                dbMetrics={dynamicSCurve}
                project={currentProject}
                selectedWeek={selectedWeek}
                projectId={currentProject.rawId || currentProject.id}
                onScheduleUpdated={() => setRefreshKey((k) => k + 1)}
              />
            )}

            {activeTab === 'summary' && (
              <ProgressSummaryTab
                initialRows={dynamicWbsRows}
                hseReportData={dynamicHse}
                selectedWeek={selectedWeek}
                onOpenImportModal={() => setIsImportOpen(true)}
                projectId={currentProject.rawId || currentProject.id}
                onWbsUpdated={handleWbsUpdated}
                onOpenDeleteModal={() => setIsDeleteProjectOpen(true)}
                onScheduleUpdated={() => setRefreshKey((k) => k + 1)}
              />
            )}

            {activeTab === 'detail' && (
              <ProgressDetailTab
                globalSearch={searchQuery}
                dbPackages={dynamicSubcontractors}
              />
            )}

            {activeTab === 'thisweek' && (
              <ThisWeekTab
                dbActivities={dynamicActivities}
                dbPhotos={dynamicPhotos}
                selectedWeek={selectedWeek}
                projectId={currentProject.rawId || currentProject.id}
                currentProject={currentProject}
                projectsList={projectsList}
                availableWeeks={availableWeeks}
                onPhotosUpdated={(newPhotos) => {
                  setDbRelations((prev) => (prev ? { ...prev, progress_photos: newPhotos } : prev));
                }}
              />
            )}

            {activeTab === 'nextweek' && (
              <NextWeekTab
                dbActivities={dynamicActivities}
                selectedWeek={selectedWeek}
                projectId={currentProject.rawId || currentProject.id}
                currentProject={currentProject}
                projectsList={projectsList}
                availableWeeks={availableWeeks}
                globalSearch={activeSearchFilter}
              />
            )}

            {activeTab === 'reportnotes' && (
              <ReportNotesTab
                projectId={currentProject.rawId || currentProject.id}
                selectedWeek={selectedWeek}
                currentProject={currentProject}
              />
            )}
          </div>
        </div>
      </main>

      {/* Export Report Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        projectId={currentProject.rawId || currentProject.id}
        projectName={currentProject.name}
        projectCode={currentProject.code}
        cutoffDate={currentProject.cutoffDate}
        activeWeek={selectedWeek}
        searchQuery={activeSearchFilter}
        sCurveData={dynamicSCurve}
      />

      {/* Import Excel / CSV Modal */}
      <ImportFileModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onApplyData={handleApplyImport}
        currentWeek={selectedWeek}
        currentFileName={`${currentProject.name}_${selectedWeek}.xlsx`}
      />

      {/* Create / Upload New Project Modal */}
      <CreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onProjectCreated={handleProjectCreated}
      />

      {/* Delete Project Confirmation Modal */}
      <DeleteProjectModal
        isOpen={isDeleteProjectOpen}
        onClose={() => setIsDeleteProjectOpen(false)}
        project={currentProject}
        onDeleteSuccess={handleDeleteSuccess}
      />

      {/* Skipped Rows Detail Modal (from Raw Converter Auto-Sync) */}
      {isSkippedModalOpen && rawConverterFlash?.skipped_rows?.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn"
          onClick={() => setIsSkippedModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/70">
              <div className="flex items-center gap-2 text-amber-900">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="text-sm font-bold">
                  Detail Baris Bermasalah / Dilewati ({rawConverterFlash.skipped_rows.length} Baris)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSkippedModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2 px-3">Baris Excel</th>
                    <th className="py-2 px-3">Alasan Dilewati</th>
                    <th className="py-2 px-3">Data Mentah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rawConverterFlash.skipped_rows.map((skip, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-mono font-bold text-amber-700">#{skip.row_number}</td>
                      <td className="py-2 px-3 font-semibold text-rose-700">{skip.reason}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                        {JSON.stringify(skip.raw_data)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
