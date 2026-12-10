import React, { useState, useEffect, useMemo } from 'react';
import {
  Trash2,
  Trophy,
  Sparkles,
  Play,
  Calendar as CalendarIcon,
  List,
  ChevronLeft,
  ChevronRight,
  Flame,
  TrendingUp,
  Plus,
  X,
} from 'lucide-react';
import { RouteCategory, SpeedRun } from '../types/climbing';
import {
  deleteRun,
  removeRunVideo,
  clearAllRuns,
  isFullClimbRun,
} from '../utils/storage';
import {
  deleteVideoFromVault,
  clearVideoVault,
  getVaultRunIds,
} from '../utils/videoVault';
import { VideoCoachModal } from './VideoCoachModal';
import { Language, TRANSLATIONS, pickLang } from '../utils/i18n';
import { CalendarEventComposer, getLocalTodayKey } from './CalendarEventComposer';

const MONTH_NAMES_CS = [
  'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
  'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec',
];
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_NAMES_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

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
  const [logbookTab, setLogbookTab] = useState<'list' | 'calendar'>('list');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RouteCategory>(currentCategory);
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'full' | 'segments'>('all');
  const [activeVideoRun, setActiveVideoRun] = useState<SpeedRun | null>(null);
  const [vaultRunIds, setVaultRunIds] = useState<Set<string>>(new Set());
  const [deletingRunId, setDeletingRunId] = useState<string | null>(null);
  const [showConfirmClearAll, setShowConfirmClearAll] = useState<boolean>(false);

  const initialCalDate = useMemo(() => {
    const first = runs[0]?.date ? new Date(runs[0].date) : new Date();
    return !isNaN(first.getTime())
      ? { year: first.getFullYear(), month: first.getMonth() }
      : { year: new Date().getFullYear(), month: new Date().getMonth() };
  }, [runs]);
  const [calendarYear, setCalendarYear] = useState<number>(initialCalDate.year);
  const [calendarMonth, setCalendarMonth] = useState<number>(initialCalDate.month);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  // Outlook-style calendar event + batch multi-attempt composer state
  const [showCalendarEventForm, setShowCalendarEventForm] = useState<boolean>(false);
  const [eventDraftDate, setEventDraftDate] = useState<string>(() => getLocalTodayKey());
  const [calendarSaveBanner, setCalendarSaveBanner] = useState<string | null>(null);

  const categoryFilteredRuns = runs.filter((r) =>
    categoryFilter === 'all' ? true : r.routeCategory === categoryFilter
  );

  const filteredRuns = categoryFilteredRuns.filter((r) => {
    const segOk =
      segmentFilter === 'all'
        ? true
        : segmentFilter === 'full'
        ? isFullClimbRun(r)
        : !isFullClimbRun(r);
    return segOk;
  });

  const validCategoryRuns = categoryFilteredRuns.filter(
    (r) => !r.isFalseStart && r.totalTime > 0 && isFullClimbRun(r)
  );
  const bestTime = validCategoryRuns.length > 0 ? Math.min(...validCategoryRuns.map((r) => r.totalTime)) : 0;

  useEffect(() => {
    void getVaultRunIds().then((ids) => setVaultRunIds(ids));
  }, [runs]);

  const calendarData = useMemo(() => {
    const totalDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const firstDayIdx = new Date(calendarYear, calendarMonth, 1).getDay();
    const offsetDays = (firstDayIdx + 6) % 7;

    const runsByDate: Record<string, SpeedRun[]> = {};
    categoryFilteredRuns.forEach((r) => {
      const key = r.date.split('T')[0];
      if (!runsByDate[key]) runsByDate[key] = [];
      runsByDate[key].push(r);
    });

    const monthStr = String(calendarMonth + 1).padStart(2, '0');
    const validFull = categoryFilteredRuns.filter((r) => !r.isFalseStart && isFullClimbRun(r));
    const allTimeBest = validFull.length > 0 ? Math.min(...validFull.map((r) => r.totalTime)) : null;

    let activeDaysCount = 0;
    let totalRunsThisMonth = 0;
    const days = [];

    for (let day = 1; day <= totalDays; day++) {
      const dateKey = `${calendarYear}-${monthStr}-${String(day).padStart(2, '0')}`;
      const dayRuns = runsByDate[dateKey] || [];
      const validDayRuns = dayRuns.filter((r) => !r.isFalseStart && isFullClimbRun(r));
      const dayBest = validDayRuns.length > 0 ? Math.min(...validDayRuns.map((r) => r.totalTime)) : null;
      const isPB = Boolean(dayBest && allTimeBest && Math.abs(dayBest - allTimeBest) < 0.001);
      if (dayRuns.length > 0) {
        activeDaysCount++;
        totalRunsThisMonth += dayRuns.length;
      }
      days.push({
        day,
        dateKey,
        runs: dayRuns.length,
        best: dayBest ? `${dayBest.toFixed(2)}s` : null,
        isPB,
      });
    }
    return { offsetDays, days, activeDaysCount, totalRunsThisMonth };
  }, [calendarYear, calendarMonth, categoryFilteredRuns]);

  const selectedDateRuns = useMemo(() => {
    if (!selectedCalendarDate) return [];
    return categoryFilteredRuns.filter((r) => r.date.startsWith(selectedCalendarDate));
  }, [selectedCalendarDate, categoryFilteredRuns]);

  const reactionRuns = categoryFilteredRuns.filter((r) => r.reactionTime > 0.05);
  const avgReaction =
    reactionRuns.length > 0
      ? (reactionRuns.reduce((sum, r) => sum + r.reactionTime, 0) / reactionRuns.length).toFixed(3) + 's'
      : '—';
  const falseStartCount = categoryFilteredRuns.filter((r) => r.isFalseStart).length;
  const consistencyPct =
    categoryFilteredRuns.length > 0
      ? (((categoryFilteredRuns.length - falseStartCount) / categoryFilteredRuns.length) * 100).toFixed(1) + '%'
      : '100.0%';

  const monthLabel =
    lang === 'cs'
      ? `${MONTH_NAMES_CS[calendarMonth]} ${calendarYear}`
      : lang === 'de'
      ? `${MONTH_NAMES_DE[calendarMonth]} ${calendarYear}`
      : `${MONTH_NAMES_EN[calendarMonth]} ${calendarYear}`;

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

  const confirmDeleteVideo = (id: string) => {
    const updated = removeRunVideo(id);
    void deleteVideoFromVault(id);
    onRunsChanged(updated);
    if (activeVideoRun?.id === id) {
      setActiveVideoRun(null);
    }
  };

  const openCalendarEventForm = (dateKey?: string) => {
    const targetDate = dateKey || selectedCalendarDate || getLocalTodayKey();
    setEventDraftDate(targetDate);
    setSelectedCalendarDate(targetDate);
    const [yStr, mStr] = targetDate.split('-');
    const y = Number(yStr);
    const m = Number(mStr) - 1;
    if (!isNaN(y) && !isNaN(m) && m >= 0 && m <= 11) {
      setCalendarYear(y);
      setCalendarMonth(m);
    }
    setCalendarSaveBanner(null);
    setShowCalendarEventForm(true);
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

        {/* Main Sub-Tab Switcher: List vs Calendar & Stats */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => setLogbookTab('list')}
            className={`min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              logbookTab === 'list'
                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <List className="w-4 h-4 text-red-600" />
            <span>{pickLang(lang, 'Seznam pokusů & Videa', 'Attempts & Videos', 'Läufe & Videos')}</span>
          </button>
          <button
            type="button"
            onClick={() => setLogbookTab('calendar')}
            className={`min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              logbookTab === 'calendar'
                ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CalendarIcon className="w-4 h-4 text-amber-500" />
            <span>{pickLang(lang, 'Kalendář & Statistiky', 'Calendar & Stats', 'Kalender & Statistik')}</span>
          </button>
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
                onClick={() => {
                  setCategoryFilter(cat.id);
                  setSelectedCalendarDate(null);
                }}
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

        {logbookTab === 'list' && (
          <>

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
          </>
        )}

        {logbookTab === 'calendar' && (
          <div className="space-y-4">
            {/* Summary Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {pickLang(lang, 'Osobní rekord', 'Personal Best', 'Bestzeit')}
                </span>
                <span className="text-lg font-mono font-black text-red-600 dark:text-red-400 tabular-nums mt-0.5 block">
                  {bestTime > 0 ? `${bestTime.toFixed(3)}s` : '—'}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {pickLang(lang, 'Tréninků v měsíci', 'Monthly Days', 'Monatstage')}
                </span>
                <span className="text-lg font-mono font-black text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                  {calendarData.activeDaysCount}
                </span>
                <span className="text-[10px] text-slate-400">
                  {calendarData.totalRunsThisMonth} {pickLang(lang, 'výlezů', 'runs', 'Läufe')}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {pickLang(lang, 'Průměrná reakce', 'Avg Reaction', 'Ø Reaktion')}
                </span>
                <span className="text-lg font-mono font-black text-amber-500 tabular-nums mt-0.5 block">
                  {avgReaction}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {pickLang(lang, 'Konzistence', 'Consistency', 'Konstanz')}
                </span>
                <span className="text-lg font-mono font-black text-emerald-500 tabular-nums mt-0.5 block">
                  {consistencyPct}
                </span>
              </div>
            </div>

            {/* Interactive Monthly Calendar */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
                  <TrendingUp className="w-4 h-4 text-red-600" />
                  <span>{monthLabel}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openCalendarEventForm(selectedCalendarDate || getLocalTodayKey())}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Událost', 'Event', 'Termin')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (calendarMonth === 0) {
                        setCalendarMonth(11);
                        setCalendarYear((y) => y - 1);
                      } else {
                        setCalendarMonth((m) => m - 1);
                      }
                      setSelectedCalendarDate(null);
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (calendarMonth === 11) {
                        setCalendarMonth(0);
                        setCalendarYear((y) => y + 1);
                      } else {
                        setCalendarMonth((m) => m + 1);
                      }
                      setSelectedCalendarDate(null);
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {calendarSaveBanner && (
                <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
                  <span>{calendarSaveBanner}</span>
                  <button
                    type="button"
                    onClick={() => setCalendarSaveBanner(null)}
                    className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {(lang === 'cs'
                  ? ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']
                  : lang === 'de'
                  ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
                  : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
                ).map((d) => (
                  <div key={d} className="font-bold text-slate-400 py-1 text-[10px]">
                    {d}
                  </div>
                ))}
                {Array.from({ length: calendarData.offsetDays }).map((_, idx) => (
                  <div key={`b-${idx}`} className="min-h-[48px]" />
                ))}
                {calendarData.days.map((c) => {
                  const isSel = selectedCalendarDate === c.dateKey;
                  const isToday = c.dateKey === getLocalTodayKey();
                  return (
                    <button
                      key={c.dateKey}
                      type="button"
                      onClick={() => {
                        setCalendarSaveBanner(null);
                        if (c.runs === 0) {
                          openCalendarEventForm(c.dateKey);
                        } else {
                          setSelectedCalendarDate(isSel ? null : c.dateKey);
                          if (showCalendarEventForm) {
                            setEventDraftDate(c.dateKey);
                          }
                        }
                      }}
                      title={
                        c.runs === 0
                          ? pickLang(
                              lang,
                              'Kliknutím přidáte událost s časy',
                              'Click to add event & times',
                              'Klicken zum Hinzufügen'
                            )
                          : undefined
                      }
                      className={`group p-1 rounded-xl border flex flex-col items-center justify-center min-h-[48px] transition-all cursor-pointer ${
                        isSel
                          ? 'ring-2 ring-red-500 bg-red-100/70 dark:bg-red-950/70 border-red-500'
                          : c.isPB
                          ? 'bg-red-50 dark:bg-red-950/40 border-red-400'
                          : c.runs > 0
                          ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                          : isToday
                          ? 'bg-white/60 dark:bg-slate-900/60 border-dashed border-red-300 dark:border-red-900 text-slate-700 dark:text-slate-200 hover:border-red-500'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <span className="font-bold text-[11px]">{c.day}</span>
                      {c.best ? (
                        <span className="text-[9px] font-mono font-black text-red-600 dark:text-red-400 tabular-nums">
                          {c.best}
                        </span>
                      ) : c.runs > 0 ? (
                        <span className="text-[9px] text-slate-400">{c.runs}×</span>
                      ) : (
                        <span className="text-[10px] text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity leading-none">
                          +
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Outlook-Style Multi-Attempt Event Composer */}
              {showCalendarEventForm && (
                <CalendarEventComposer
                  lang={lang}
                  initialDate={eventDraftDate}
                  initialCategory={categoryFilter === 'all' ? currentCategory : categoryFilter}
                  onClose={() => setShowCalendarEventForm(false)}
                  onSaved={({ runs: updatedRuns, savedDate, savedCategory, savedCount, climberName }) => {
                    onRunsChanged(updatedRuns);
                    if (categoryFilter !== 'all' && categoryFilter !== savedCategory) {
                      setCategoryFilter(savedCategory);
                    }
                    const [yStr, mStr] = savedDate.split('-');
                    const y = Number(yStr);
                    const m = Number(mStr) - 1;
                    if (!isNaN(y) && !isNaN(m) && m >= 0 && m <= 11) {
                      setCalendarYear(y);
                      setCalendarMonth(m);
                    }
                    setSelectedCalendarDate(savedDate);
                    setShowCalendarEventForm(false);
                    setCalendarSaveBanner(
                      pickLang(
                        lang,
                        `✓ Uloženo ${savedCount} pokusů na ${savedDate} (${climberName})`,
                        `✓ Saved ${savedCount} attempts for ${savedDate} (${climberName})`,
                        `✓ ${savedCount} Versuche für ${savedDate} (${climberName}) gespeichert`
                      )
                    );
                  }}
                />
              )}

              {selectedCalendarDate && selectedDateRuns.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Flame className="w-3.5 h-3.5 text-red-600" />
                      <span>
                        {selectedCalendarDate} ({selectedDateRuns.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCalendarEventForm(selectedCalendarDate)}
                      className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-[11px] font-bold flex items-center gap-1 hover:bg-red-100 dark:hover:bg-red-950"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{pickLang(lang, 'Přidat pokusy', 'Add attempts', 'Hinzufügen')}</span>
                    </button>
                  </div>
                  {selectedDateRuns.map((run) => (
                    <div
                      key={run.id}
                      className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-black text-red-600 dark:text-red-400 tabular-nums shrink-0">
                          {run.totalTime.toFixed(3)}s
                        </span>
                        {run.flagEmoji && (
                          <span className="text-xs leading-none shrink-0">{run.flagEmoji}</span>
                        )}
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          {run.climberName ? `${run.climberName} · ` : ''}
                          {getCategoryShortLabel(run.routeCategory)}
                          {run.notes ? ` · ${run.notes}` : run.gym ? ` · ${run.gym}` : ''}
                          {!isFullClimbRun(run) && run.segmentLabel ? ` · ${run.segmentLabel}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {run.isFalseStart && (
                          <span className="px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-[9px] font-bold">
                            FS
                          </span>
                        )}
                        {(run.videoUrl || vaultRunIds.has(run.id)) && (
                          <button
                            type="button"
                            onClick={() => setActiveVideoRun(run)}
                            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold"
                          >
                            Video
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => confirmDeleteRun(run.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title={pickLang(lang, 'Smazat', 'Delete', 'Löschen')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Shared Coaching Video Player & Management Modal */}
      <VideoCoachModal
        run={activeVideoRun}
        lang={lang}
        onClose={() => setActiveVideoRun(null)}
        onOpenAnalysis={(run) => {
          onSelectRunForAnalysis(run);
          onClose();
        }}
        onDeleteVideo={(runId) => confirmDeleteVideo(runId)}
      />
    </div>
  );
};
