import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Loader2,
  FolderKanban,
  CalendarCheck2,
  CalendarClock,
  TrendingUp,
  FileSpreadsheet,
  CornerDownLeft
} from 'lucide-react';
import { apiRequest } from '../utils/api';

function HighlightText({ text, query }) {
  if (!text) return null;
  const keywords = String(query || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (keywords.length === 0) return <>{text}</>;

  const escaped = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = String(text).split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        keywords.some((k) => k.toLowerCase() === part.toLowerCase()) ? (
          <mark key={idx} className="bg-amber-200/80 text-slate-900 rounded-xs px-0.5 font-semibold">
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

export default function LiveSearchBox({
  searchQuery,
  onSearchChange,
  onSubmitGlobalSearch,
  onClearGlobalSearch,
  onQuickJump,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState(null);

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  // Keyboard shortcut: Ctrl+K or '/' focuses search input; Esc closes dropdown
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
        return;
      }

      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };

    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 300ms Debounced Live Search
  useEffect(() => {
    const trimmed = (searchQuery || '').trim();
    if (!trimmed) {
      setResults(null);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest(`/api/search-projects?q=${encodeURIComponent(trimmed)}&limit=5`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setResults(data);
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setResults(null);
        }
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setIsOpen(false);
      if (onSubmitGlobalSearch) {
        onSubmitGlobalSearch(searchQuery);
      }
    }
  };

  const handleSelectItem = (projectId, sectionKey) => {
    setIsOpen(false);
    if (onQuickJump) {
      onQuickJump(projectId, sectionKey);
    }
  };

  const handleClear = () => {
    onSearchChange('');
    setResults(null);
    setIsOpen(false);
    if (onClearGlobalSearch) {
      onClearGlobalSearch();
    }
    inputRef.current?.focus();
  };

  const groups = results?.groups || {};
  const hasQuery = (searchQuery || '').trim().length > 0;
  const totalCount = results?.total_count ?? 0;

  return (
    <div className="relative w-full sm:w-80" ref={containerRef}>
      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

      <input
        ref={inputRef}
        type="text"
        value={searchQuery}
        onChange={(e) => {
          onSearchChange(e.target.value);
          setIsOpen(true);
        }}
        onFocus={() => {
          if (hasQuery) setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Cari project, plan, WBS... (Ctrl+K)"
        aria-label="Search Project"
        className="w-full bg-white border border-slate-200/80 rounded-2xl pl-10 pr-16 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-xs transition-all"
      />

      {/* Right controls inside input: loading spinner, clear (×), or shortcut hint */}
      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {isSearching && <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin" />}

        {hasQuery ? (
          <button
            type="button"
            onClick={handleClear}
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            title="Hapus pencarian"
            aria-label="Hapus pencarian"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded-md">
            /
          </kbd>
        )}
      </div>

      {/* Live Search Dropdown */}
      {isOpen && hasQuery && (
        <div className="absolute right-0 mt-2 w-full sm:w-[440px] bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden animate-scaleUp">
          {/* Header hint */}
          <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {isSearching ? 'Mencari di seluruh modul...' : `Hasil cepat (${totalCount})`}
            </span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                if (onSubmitGlobalSearch) onSubmitGlobalSearch(searchQuery);
              }}
              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-bold"
            >
              <span>Filter Dashboard</span>
              <CornerDownLeft className="w-3 h-3" />
            </button>
          </div>

          {/* Results Body */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
            {isSearching && !results ? (
              <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>Mencari "{searchQuery}"...</span>
              </div>
            ) : totalCount === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Tidak ditemukan hasil untuk <strong className="text-slate-800">"{searchQuery}"</strong>.
              </div>
            ) : (
              <>
                {/* 1. Projects */}
                {groups.projects?.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <FolderKanban className="w-3 h-3 text-blue-600" />
                      <span>Projects ({groups.projects.length})</span>
                    </div>
                    {groups.projects.map((p) => (
                      <button
                        key={`proj-${p.id}`}
                        type="button"
                        onClick={() => handleSelectItem(p.project_id, 'overview')}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">
                            <HighlightText text={p.project_name} query={searchQuery} />
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            <span className="font-mono text-blue-600">
                              <HighlightText text={p.project_code} query={searchQuery} />
                            </span>
                            {' • '}
                            <HighlightText text={p.contractor_name} query={searchQuery} />
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                          {p.status}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* 2. This Week Plan */}
                {groups.this_week_plans?.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <CalendarCheck2 className="w-3 h-3 text-emerald-600" />
                      <span>This Week Progress ({groups.this_week_plans.length})</span>
                    </div>
                    {groups.this_week_plans.map((w) => (
                      <button
                        key={`tw-${w.id}`}
                        type="button"
                        onClick={() => handleSelectItem(w.project_id, 'thisweek')}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-emerald-50/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-800 line-clamp-1">
                          <HighlightText text={w.description} query={searchQuery} />
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-blue-600">{w.project_code}</span>
                          <span>•</span>
                          <span>{w.week_label}</span>
                          <span>•</span>
                          <span><HighlightText text={w.discipline} query={searchQuery} /></span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* 3. Next Week Plan */}
                {groups.next_week_plans?.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <CalendarClock className="w-3 h-3 text-indigo-600" />
                      <span>Next Week Plan ({groups.next_week_plans.length})</span>
                    </div>
                    {groups.next_week_plans.map((n) => (
                      <button
                        key={`nw-${n.id}`}
                        type="button"
                        onClick={() => handleSelectItem(n.project_id, 'nextweek')}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-indigo-50/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-800 line-clamp-1">
                          <HighlightText text={n.task_description} query={searchQuery} />
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-blue-600">{n.project_code}</span>
                          <span>•</span>
                          <span>{n.week}</span>
                          {n.pic && (
                            <>
                              <span>•</span>
                              <span>PIC: <HighlightText text={n.pic} query={searchQuery} /></span>
                            </>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* 4. Schedule / S-Curve Items */}
                {groups.schedules?.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <TrendingUp className="w-3 h-3 text-blue-600" />
                      <span>Schedule &amp; S-Curve ({groups.schedules.length})</span>
                    </div>
                    {groups.schedules.map((s) => (
                      <button
                        key={`sch-${s.id}`}
                        type="button"
                        onClick={() => handleSelectItem(s.project_id, 'scurve')}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-800 line-clamp-1">
                          <HighlightText text={s.task_name} query={searchQuery} />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-blue-600">{s.project_code}</span>
                          {' • Bobot: '}
                          {s.weight}%
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* 5. WBS Items */}
                {groups.wbs_items?.length > 0 && (
                  <div className="p-2">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3 h-3 text-amber-600" />
                      <span>Progress Summary WBS ({groups.wbs_items.length})</span>
                    </div>
                    {groups.wbs_items.map((c) => (
                      <button
                        key={`wbs-${c.id}`}
                        type="button"
                        onClick={() => handleSelectItem(c.project_id, 'summary')}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-amber-50/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-800 line-clamp-1">
                          <HighlightText text={`${c.code} — ${c.name}`} query={searchQuery} />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono text-blue-600">{c.project_code}</span>
                          {` • ${c.week_label} • Aktual: ${c.cum_actual}%`}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
