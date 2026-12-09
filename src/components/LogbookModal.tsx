import React, { useState, useEffect } from 'react';
import { Download, Trash2, Trophy, Sparkles, Video, Play, X, Share2 } from 'lucide-react';
import { RouteCategory, SpeedRun } from '../types/climbing';
import { deleteRun, removeRunVideo, clearAllRuns, clearDemoRuns, isFullClimbRun } from '../utils/storage';
import {
  getVideoFromVault,
  deleteVideoFromVault,
  clearVideoVault,
  markVideoDownloadedInVault,
  getVaultRunIds,
  StoredPhoneVideo,
} from '../utils/videoVault';
import { Language, TRANSLATIONS, pickLang } from '../utils/i18n';

interface LogbookModalProps {
  runs: SpeedRun[];
  onClose: () => void;
  onSelectRunForAnalysis: (run: SpeedRun) => void;
  onRunsChanged: (runs: SpeedRun[]) => void;
  lang?: Language;
  currentCategory?: RouteCategory;
}

const getCategoryShortLabel = (cat: RouteCategory): string => {
  if (cat === 'youth_u15') return '10m U15';
  if (cat === 'youth_u13') return '10m U13';
  return '15m';
};

export const LogbookModal: React.FC<LogbookModalProps> = ({
  runs,
  onClose,
  onSelectRunForAnalysis,
  onRunsChanged,
  lang = 'cs',
  currentCategory = 'adults_15m',
}) => {
  const t = TRANSLATIONS[lang];
  const [categoryFilter, setCategoryFilter] = useState<'all' | RouteCategory>(currentCategory);
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'full' | 'segments'>('all');
  const [filterBeta, setFilterBeta] = useState<string>('all');
  const [activeVideoRun, setActiveVideoRun] = useState<SpeedRun | null>(null);
  const [vaultVideo, setVaultVideo] = useState<StoredPhoneVideo | null>(null);
  const [vaultObjectUrl, setVaultObjectUrl] = useState<string | null>(null);
  const [vaultRunIds, setVaultRunIds] = useState<Set<string>>(new Set());
  const [deletingRunId, setDeletingRunId] = useState<string | null>(null);
  const [confirmDeleteVideoId, setConfirmDeleteVideoId] = useState<string | null>(null);
  const [showConfirmClearAll, setShowConfirmClearAll] = useState<boolean>(false);

  const categoryFilteredRuns = runs.filter((r) =>
    categoryFilter === 'all' ? true : r.routeCategory === categoryFilter
  );

  const filteredRuns = categoryFilteredRuns.filter((r) => {
    const betaOk = filterBeta === 'all' ? true : r.betaUsed === filterBeta;
    const segOk =
      segmentFilter === 'all'
        ? true
        : segmentFilter === 'full'
        ? isFullClimbRun(r)
        : !isFullClimbRun(r);
    return betaOk && segOk;
  });

  const validCategoryRuns = categoryFilteredRuns.filter(
    (r) => !r.isFalseStart && r.totalTime > 0 && isFullClimbRun(r)
  );
  const bestTime = validCategoryRuns.length > 0 ? Math.min(...validCategoryRuns.map((r) => r.totalTime)) : 0;

  useEffect(() => {
    void getVaultRunIds().then((ids) => setVaultRunIds(ids));
  }, [runs]);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    if (!activeVideoRun) {
      setVaultVideo(null);
      setVaultObjectUrl(null);
      return;
    }
    void getVideoFromVault(activeVideoRun.id).then((entry) => {
      if (cancelled) return;
      setVaultVideo(entry);
      if (entry?.blob) {
        createdUrl = URL.createObjectURL(entry.blob);
        setVaultObjectUrl(createdUrl);
      } else {
        setVaultObjectUrl(null);
      }
    });
    return () => {
      cancelled = true;
      if (createdUrl) {
        setTimeout(() => URL.revokeObjectURL(createdUrl!), 5000);
      }
    };
  }, [activeVideoRun]);

  const handleDownloadFromLogbook = async () => {
    if (!activeVideoRun) return;
    if (vaultVideo?.blob) {
      const url = URL.createObjectURL(vaultVideo.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = vaultVideo.filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      void markVideoDownloadedInVault(activeVideoRun.id);
      return;
    }
    if (activeVideoRun.videoUrl) {
      const a = document.createElement('a');
      a.href = activeVideoRun.videoUrl;
      a.download = `fifteen_run_${activeVideoRun.totalTime.toFixed(3)}s.webm`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
    }
  };

  const handleShareFromLogbook = async () => {
    if (!activeVideoRun) return;
    let blob = vaultVideo?.blob;
    let filename = vaultVideo?.filename || `fifteen_run_${activeVideoRun.totalTime.toFixed(3)}s.webm`;
    let mimeType = vaultVideo?.mimeType || 'video/webm';
    if (!blob && activeVideoRun.videoUrl) {
      try {
        const resp = await fetch(activeVideoRun.videoUrl);
        blob = await resp.blob();
        mimeType = blob.type || mimeType;
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        filename = `fifteen_run_${activeVideoRun.totalTime.toFixed(3)}s.${ext}`;
      } catch {
        return;
      }
    }
    if (!blob) return;
    const file = new File([blob], filename, { type: mimeType });
    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `Fifteen Speed Climbing - ${activeVideoRun.totalTime.toFixed(3)}s`,
        });
        void markVideoDownloadedInVault(activeVideoRun.id);
        return;
      } catch {
        // cancelled
      }
    }
    void handleDownloadFromLogbook();
  };

  const confirmDeleteRun = (id: string) => {
    const updated = deleteRun(id);
    void deleteVideoFromVault(id);
    onRunsChanged(updated);
    setDeletingRunId(null);
    if (activeVideoRun?.id === id) {
      setActiveVideoRun(null);
    }
  };

  const handleClearAll = () => {
    const empty = clearAllRuns();
    void clearVideoVault();
    onRunsChanged(empty);
    setShowConfirmClearAll(false);
  };

  const handleClearDemoOnly = () => {
    const withoutDemo = clearDemoRuns();
    onRunsChanged(withoutDemo);
  };

  const confirmDeleteVideo = (id: string) => {
    const updated = removeRunVideo(id);
    void deleteVideoFromVault(id);
    onRunsChanged(updated);
    setConfirmDeleteVideoId(null);
    if (activeVideoRun?.id === id) {
      setActiveVideoRun((prev) => (prev ? { ...prev, videoUrl: undefined } : null));
    }
  };

  const exportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(runs, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `fifteen_runs_${new Date().toISOString().split('T')[0]}.json`);
    dlAnchor.click();
  };

  const exportCSV = () => {
    const headers = 'ID,Datum,Kategorie,CelkovyCas,Split1,Split2,Split3,Reakce,Beta,Stena,Poznamky\n';
    const rows = categoryFilteredRuns
      .map(
        (r) =>
          `"${r.id}","${r.date}","${r.routeCategory}",${r.totalTime},${r.splits.split1},${r.splits.split2},${r.splits.split3},${r.reactionTime},"${r.betaUsed}","${r.gym}","${(r.notes || '').replace(/"/g, '""')}"`
      )
      .join('\n');
    const dataStr = 'data:text/csv;charset=utf-8,' + encodeURIComponent(headers + rows);
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `fifteen_runs_${new Date().toISOString().split('T')[0]}.csv`);
    dlAnchor.click();
  };

  const sortedByDate = [...validCategoryRuns].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const chartPoints = sortedByDate.slice(-10);
  const minTime = chartPoints.length > 0 ? Math.min(...chartPoints.map((p) => p.totalTime)) : 5.0;
  const maxTime = chartPoints.length > 0 ? Math.max(...chartPoints.map((p) => p.totalTime)) : 7.0;
  const timeSpan = Math.max(0.5, maxTime - minTime);

  const categoryTitleLabel =
    categoryFilter === 'all'
      ? pickLang(lang, 'Všechny kategorie', 'All Categories', 'Alle Kategorien')
      : categoryFilter === 'adults_15m'
      ? pickLang(lang, '15m Dospělí', '15m Adults', '15m Erwachsene')
      : categoryFilter === 'youth_u15'
      ? '10m U15'
      : '10m U13';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display font-black text-xl text-slate-950 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>{t.logbookBtn} ({categoryTitleLabel})</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {categoryFilteredRuns.length}{' '}
              {pickLang(lang, 'zaznamenaných výlezů', 'recorded runs', 'gespeicherte Läufe')} ·{' '}
              {pickLang(lang, 'Osobák:', 'PB:', 'PB:')} {bestTime > 0 ? `${bestTime.toFixed(3)}s` : '—'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={exportCSV}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              CSV
            </button>
            <button
              onClick={exportJSON}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              JSON
            </button>
            <button
              onClick={onClose}
              aria-label={pickLang(lang, 'Zavřít', 'Close', 'Schließen')}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {([
            { id: 'adults_15m', label: pickLang(lang, '15m Dospělí', '15m Adults', '15m Erwachsene') },
            { id: 'youth_u15', label: '10m U15' },
            { id: 'youth_u13', label: '10m U13' },
            { id: 'all', label: pickLang(lang, 'Všechny', 'All', 'Alle') },
          ] as const).map((cat) => {
            const count = cat.id === 'all' ? runs.length : runs.filter((r) => r.routeCategory === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 border flex items-center gap-1.5 ${
                  categoryFilter === cat.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <span>{cat.label}</span>
                <span className="font-mono text-[10px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Segment vs Full Climb Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {([
            { id: 'all', label: pickLang(lang, 'Všechny pokusy', 'All Attempts', 'Alle Versuche') },
            { id: 'full', label: pickLang(lang, 'Celé cesty', 'Full Routes', 'Komplette Routen') },
            { id: 'segments', label: pickLang(lang, 'Tréninkové úseky', 'Training Segments', 'Trainingsabschnitte') },
          ] as const).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => setSegmentFilter(seg.id)}
              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold transition-colors shrink-0 border ${
                segmentFilter === seg.id
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        {/* Action Toolbar for Bulk Deletion and Data Management */}
        {runs.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <span className="text-slate-500 font-medium">
              {pickLang(
                lang,
                `Zobrazeno ${categoryFilteredRuns.length} z ${runs.length} výlezů`,
                `Showing ${categoryFilteredRuns.length} of ${runs.length} runs`,
                `Angezeigt ${categoryFilteredRuns.length} von ${runs.length} Läufen`
              )}
            </span>

            <div>
              {showConfirmClearAll ? (
              <div className="flex items-center gap-1.5 p-1 bg-red-100 dark:bg-red-950/60 rounded-xl border border-red-300 dark:border-red-900">
                <span className="text-[11px] text-red-700 dark:text-red-300 font-bold px-1">
                  {pickLang(
                    lang,
                    `Smazat všech ${runs.length} časů?`,
                    `Delete all ${runs.length} times?`,
                    `Alle ${runs.length} Zeiten löschen?`
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-[10px] font-bold hover:bg-red-700 shadow-sm"
                >
                  {pickLang(lang, 'Ano, smazat', 'Yes, delete', 'Ja, löschen')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfirmClearAll(false)}
                  className="px-2 py-1 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-[10px]"
                >
                  {pickLang(lang, 'Ne', 'No', 'Nein')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirmClearAll(true)}
                disabled={runs.length === 0}
                className="px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 font-bold hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors flex items-center gap-1 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{pickLang(lang, 'Smazat všechny výkony', 'Delete All Times', 'Alle Zeiten löschen')}</span>
              </button>
            )}
          </div>
        </div>
      )}

        {/* PR Trend */}
        {chartPoints.length >= 2 && (
          <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>
                {pickLang(lang, 'Vývoj rychlosti', 'Speed Progression', 'Tempoverlauf')} (
                {categoryFilter === 'adults_15m'
                  ? '15 m'
                  : categoryFilter === 'all'
                  ? pickLang(lang, 'všechny tratě', 'all routes', 'alle Routen')
                  : '10 m'}
                )
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                {pickLang(lang, 'Rekord:', 'Best:', 'Rekord:')} {minTime.toFixed(3)}s
              </span>
            </div>

            <div className="h-24 w-full relative pt-2">
              <svg className="w-full h-full overflow-visible">
                <polyline
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={chartPoints
                    .map((pt, idx) => {
                      const x = (idx / (chartPoints.length - 1)) * 100;
                      const y = 90 - ((maxTime - pt.totalTime) / timeSpan) * 80;
                      return `${x}%,${y}%`;
                    })
                    .join(' ')}
                />
                {chartPoints.map((pt, idx) => {
                  const x = (idx / (chartPoints.length - 1)) * 100;
                  const y = 90 - ((maxTime - pt.totalTime) / timeSpan) * 80;
                  return (
                    <circle
                      key={pt.id}
                      cx={`${x}%`}
                      cy={`${y}%`}
                      r="4.5"
                      className="fill-red-600 stroke-white dark:stroke-slate-950"
                      strokeWidth="2"
                    />
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {/* Runs List */}
        <div className="space-y-2.5">
          {filteredRuns.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
              <Trophy className="w-8 h-8 mx-auto mb-2 opacity-40 text-amber-500" />
              <p className="text-xs font-bold">{pickLang(lang, 'Žádné zaznamenané časy', 'No recorded times', 'Keine gespeicherten Zeiten')}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                {pickLang(
                  lang,
                  'Spusťte měření na stěně pro záznam vašeho prvního oficiálního času.',
                  'Start a timer run on the wall to record your first official time.',
                  'Starte eine Messung an der Wand, um deine erste offizielle Zeit zu speichern.'
                )}
              </p>
            </div>
          ) : (
            filteredRuns.map((run) => (
              <div
                key={run.id}
                className="p-3.5 bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-lg text-slate-950 dark:text-white tabular-nums">
                      {run.totalTime.toFixed(3)}s
                    </span>
                    {run.flagEmoji && (
                      <span className="text-sm leading-none" title={run.nationalityCode}>
                        {run.flagEmoji}
                      </span>
                    )}
                    {run.isPersonalBest && (
                      <span className="px-2 py-0.5 text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 rounded-md">
                        {isFullClimbRun(run) ? 'PR' : pickLang(lang, 'PB úseku', 'Segment PB', 'Sektor-PB')}
                      </span>
                    )}
                    {!isFullClimbRun(run) && run.segmentLabel && (
                      <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                        {run.segmentLabel}
                      </span>
                    )}
                    {(run.videoUrl || vaultRunIds.has(run.id)) && (
                      <button
                        type="button"
                        onClick={() => setActiveVideoRun(run)}
                        className="px-2 py-0.5 text-[10px] font-bold bg-red-100 hover:bg-red-200 text-red-800 dark:bg-red-950 dark:hover:bg-red-900 dark:text-red-300 rounded-md flex items-center gap-1 transition-colors"
                        title={pickLang(lang, 'Přehrát nebo uložit video výlezu do telefonu', 'Play or save climb video to phone', 'Video abspielen oder auf Handy speichern')}
                      >
                        <Play className="w-2.5 h-2.5 fill-current text-red-600" />
                        <span>Video</span>
                      </button>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {new Date(run.date).toLocaleDateString()} · {getCategoryShortLabel(run.routeCategory)} · {run.climberName || pickLang(lang, 'Lezec', 'Climber', 'Kletterer')} · {run.gym}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 mt-1 tabular-nums">
                    {!isFullClimbRun(run) && run.segmentId !== '0_10'
                      ? `${pickLang(lang, 'Úsek:', 'Segment:', 'Abschnitt:')} ${run.segmentLabel || run.segmentId}`
                      : ((run.routeCategory !== 'adults_15m' && run.splits.split2 === 0) ||
                          run.segmentId === '0_10')
                      ? `0–5m: ${run.splits.split1.toFixed(2)}s · 5–10m: ${run.splits.split3.toFixed(2)}s`
                      : run.routeCategory === 'adults_15m'
                      ? `0–5m: ${run.splits.split1.toFixed(2)}s · 5–10m: ${run.splits.split2.toFixed(2)}s · 10–15m: ${run.splits.split3.toFixed(2)}s`
                      : `0–3.3m: ${run.splits.split1.toFixed(2)}s · 3.3–6.6m: ${run.splits.split2.toFixed(2)}s · 6.6–10m: ${run.splits.split3.toFixed(2)}s`}
                  </div>
                </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onSelectRunForAnalysis(run);
                    onClose();
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Rozbor', 'Analysis', 'Analyse')}</span>
                </button>

                {deletingRunId === run.id ? (
                  <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/60 p-1 rounded-xl border border-red-200 dark:border-red-900">
                    <span className="text-[10px] text-red-600 dark:text-red-400 font-bold px-1">
                      {pickLang(lang, 'Smazat?', 'Delete?', 'Löschen?')}
                    </span>
                    <button
                      type="button"
                      onClick={() => confirmDeleteRun(run.id)}
                      className="px-2 py-0.5 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-700"
                    >
                      {pickLang(lang, 'Ano', 'Yes', 'Ja')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingRunId(null)}
                      className="px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded text-[10px]"
                    >
                      {pickLang(lang, 'Ne', 'No', 'Nein')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeletingRunId(run.id)}
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600"
                    title={pickLang(lang, 'Smazat záznam', 'Delete entry', 'Eintrag löschen')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )))}
        </div>
      </div>

      {/* Floating Video Preview & Management Modal */}
      {activeVideoRun && (vaultObjectUrl || activeVideoRun.videoUrl) && (
        <div className="fixed inset-0 z-60 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-lg w-full p-4 sm:p-5 text-white space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-red-500" />
                  <span className="font-bold text-sm">
                    {pickLang(lang, 'Záznam', 'Clip', 'Aufnahme')} {activeVideoRun.totalTime.toFixed(3)}s · {activeVideoRun.gym || activeVideoRun.climberName}
                  </span>
                </div>
                <div className="text-[10px] text-emerald-400 font-medium mt-0.5">
                  📱 {pickLang(lang, 'Uloženo lokálně v paměti telefonu (neodesílá se na server)', 'Stored locally on device (never uploaded)', 'Lokal auf dem Gerät gespeichert (kein Server-Upload)')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideoRun(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-slate-800">
              <video
                src={vaultObjectUrl || activeVideoRun.videoUrl}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadFromLogbook()}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Uložit do telefonu', 'Save to Phone', 'Auf Handy speichern')}</span>
                </button>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => void handleShareFromLogbook()}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Do Galerie / Sdílet', 'Gallery / Share', 'Galerie / Teilen')}</span>
                  </button>
                )}
              </div>

              {confirmDeleteVideoId === activeVideoRun.id ? (
                <div className="flex items-center gap-1.5 p-1 bg-red-950/70 rounded-xl border border-red-900">
                  <span className="text-[11px] text-red-300 px-1 font-bold">
                    {pickLang(lang, 'Opravdu smazat?', 'Delete video?', 'Wirklich löschen?')}
                  </span>
                  <button
                    type="button"
                    onClick={() => confirmDeleteVideo(activeVideoRun.id)}
                    className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold"
                  >
                    {pickLang(lang, 'Ano, smazat', 'Yes, delete', 'Ja, löschen')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteVideoId(null)}
                    className="px-2 py-1 bg-slate-800 text-slate-300 hover:bg-slate-700 rounded-lg text-[11px]"
                  >
                    {pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteVideoId(activeVideoRun.id)}
                  className="px-3 py-1.5 rounded-xl bg-red-950/50 hover:bg-red-900/60 text-red-400 font-bold flex items-center gap-1.5 transition-colors border border-red-900/50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Smazat video', 'Delete Video', 'Video löschen')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
