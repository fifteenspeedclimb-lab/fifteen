import React, { useState, useEffect, useRef } from 'react';
import { Plus, Clock, Check, X } from 'lucide-react';
import { RouteCategory, SpeedRun } from '../types/climbing';
import {
  getAllProfiles,
  getUserProfile,
  saveRun,
  getStoredRuns,
  computeSplitsForTime,
  UserProfile,
} from '../utils/storage';
import { Language, pickLang } from '../utils/i18n';

export interface CalendarAttemptDraft {
  id: string;
  timeStr: string;
  falseStart: boolean;
  note: string;
}

export const getLocalTodayKey = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

const createAttemptDraft = (idx: number, timeStr = ''): CalendarAttemptDraft => ({
  id: `att-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
  timeStr,
  falseStart: false,
  note: '',
});

interface CalendarEventComposerProps {
  lang: Language;
  initialDate: string;
  initialCategory: RouteCategory;
  onClose: () => void;
  onSaved: (payload: {
    runs: SpeedRun[];
    savedDate: string;
    savedCategory: RouteCategory;
    savedCount: number;
    climberName: string;
  }) => void;
}

export const CalendarEventComposer: React.FC<CalendarEventComposerProps> = ({
  lang,
  initialDate,
  initialCategory,
  onClose,
  onSaved,
}) => {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>(() => getAllProfiles());
  const [eventDate, setEventDate] = useState<string>(initialDate || getLocalTodayKey());
  const [eventTitle, setEventTitle] = useState<string>('');
  const [eventClimberId, setEventClimberId] = useState<string>(() => getUserProfile().id);
  const [eventCategory, setEventCategory] = useState<RouteCategory>(() => {
    const active = getUserProfile();
    return active.defaultCategory || initialCategory || 'adults_15m';
  });
  const [eventAttempts, setEventAttempts] = useState<CalendarAttemptDraft[]>(() => [
    createAttemptDraft(0),
    createAttemptDraft(1),
    createAttemptDraft(2),
  ]);
  const [eventFormError, setEventFormError] = useState<string | null>(null);

  useEffect(() => {
    setEventDate(initialDate || getLocalTodayKey());
  }, [initialDate]);

  useEffect(() => {
    const profiles = getAllProfiles();
    setAllProfiles(profiles);
    const active = getUserProfile();
    setEventClimberId(active.id);
    setEventCategory(active.defaultCategory || initialCategory || 'adults_15m');
    // Scroll form gently into view on mobile/modals
    const timer = setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
    return () => clearTimeout(timer);
  }, [initialCategory]);

  const handleEventClimberChange = (nextId: string) => {
    setEventClimberId(nextId);
    const found = allProfiles.find((p) => p.id === nextId);
    if (found?.defaultCategory) {
      setEventCategory(found.defaultCategory);
    }
  };

  const handleAttemptTimeChange = (idx: number, rawValue: string) => {
    setEventFormError(null);
    // Support pasting multiple times separated by whitespace/newline/semicolon e.g. "5.82 5.64 5.71"
    const tokens = rawValue
      .trim()
      .split(/[\s;\n]+/)
      .filter(Boolean);
    if (tokens.length > 1) {
      const parsedTokens = tokens.filter((tok) => {
        const val = parseFloat(tok.replace(',', '.'));
        return !isNaN(val) && val > 0 && val <= 120;
      });
      if (parsedTokens.length > 1) {
        setEventAttempts((prev) => {
          const next = [...prev];
          parsedTokens.forEach((tok, offset) => {
            const targetIdx = idx + offset;
            if (targetIdx < next.length) {
              next[targetIdx] = { ...next[targetIdx], timeStr: tok };
            } else {
              next.push(createAttemptDraft(targetIdx, tok));
            }
          });
          return next;
        });
        return;
      }
    }

    setEventAttempts((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, timeStr: rawValue } : row))
    );
  };

  const validCount = eventAttempts.filter((r) => {
    const v = parseFloat(r.timeStr.trim().replace(',', '.'));
    return !isNaN(v) && v > 0 && v <= 120;
  }).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = eventAttempts
      .map((row) => ({
        ...row,
        parsed: parseFloat(row.timeStr.trim().replace(',', '.')),
      }))
      .filter((r) => !isNaN(r.parsed) && r.parsed > 0 && r.parsed <= 120);

    if (validRows.length === 0) {
      setEventFormError(
        pickLang(
          lang,
          'Zadejte alespoň jeden platný čas pokusu (např. 5.84).',
          'Enter at least one valid attempt time (e.g. 5.84).',
          'Mindestens eine gültige Zeit eingeben (z. B. 5.84).'
        )
      );
      return;
    }

    const climber = allProfiles.find((p) => p.id === eventClimberId) || getUserProfile();
    const safeDate = eventDate || getLocalTodayKey();
    const trimmedTitle = eventTitle.trim();
    const gymLabel =
      trimmedTitle ||
      climber.homeGym ||
      pickLang(lang, 'Kalendářní zápis', 'Calendar Entry', 'Kalendereintrag');

    validRows.forEach((row, idx) => {
      const min = String(Math.floor(idx / 60)).padStart(2, '0');
      const sec = String(idx % 60).padStart(2, '0');
      const isoDate = `${safeDate}T12:${min}:${sec}.000Z`;
      const combinedNote = [trimmedTitle, row.note.trim()].filter(Boolean).join(' · ');

      saveRun({
        id: `run-cal-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: isoDate,
        totalTime: parseFloat(row.parsed.toFixed(3)),
        splits: computeSplitsForTime(row.parsed, eventCategory, 'full'),
        reactionTime: 0,
        isFalseStart: row.falseStart,
        betaUsed: climber.favoriteBeta || 'standard',
        routeCategory: eventCategory,
        segmentId: 'full',
        gym: gymLabel,
        climberId: climber.id,
        climberName: climber.name,
        flagEmoji: climber.flagEmoji,
        nationalityCode: climber.nationalityCode,
        gender: climber.gender,
        notes: combinedNote || undefined,
      });
    });

    const updatedRuns = getStoredRuns();
    onSaved({
      runs: updatedRuns,
      savedDate: safeDate,
      savedCategory: eventCategory,
      savedCount: validRows.length,
      climberName: climber.name,
    });
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-red-500/50 shadow-md space-y-3"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-red-600" />
          <h4 className="font-bold text-sm text-slate-900 dark:text-white">
            {pickLang(
              lang,
              'Nová tréninková událost',
              'New Training Event',
              'Neuer Trainingstermin'
            )}
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label={pickLang(lang, 'Zavřít', 'Close', 'Schließen')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {pickLang(lang, 'Datum', 'Date', 'Datum')}
          </label>
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            required
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-red-500"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {pickLang(lang, 'Název události / Stěna', 'Event / Gym', 'Titel / Halle')}
          </label>
          <input
            type="text"
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            placeholder={pickLang(
              lang,
              'např. Odpolední sprinty, ČP Kladno',
              'e.g. Sprint session, Kladno',
              'z. B. Sprinttraining'
            )}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-red-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {pickLang(lang, 'Lezec', 'Climber', 'Kletterer')}
          </label>
          <select
            value={eventClimberId}
            onChange={(e) => handleEventClimberChange(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-red-500"
          >
            {allProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.flagEmoji} {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            {pickLang(lang, 'Délka stěny', 'Wall Length', 'Wandlänge')}
          </label>
          <div className="grid grid-cols-3 gap-1">
            {([
              { id: 'adults_15m', label: '15m' },
              { id: 'youth_u15', label: '10m U15' },
              { id: 'youth_u13', label: '10m U13' },
            ] as const).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setEventCategory(cat.id)}
                className={`py-2 px-1 rounded-xl text-[11px] font-bold border transition-colors ${
                  eventCategory === cat.id
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Multiple Attempts Batch Input */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {pickLang(
              lang,
              'Pokusy v události (vteřiny · lze vložit i více časů najednou)',
              'Attempts in event (seconds · paste multiple values at once)',
              'Versuche im Termin (Sekunden · mehrere Werte einfügbar)'
            )}
          </span>
          <button
            type="button"
            onClick={() =>
              setEventAttempts((prev) => [...prev, createAttemptDraft(prev.length)])
            }
            className="text-[11px] font-bold text-red-600 hover:text-red-700 flex items-center gap-0.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{pickLang(lang, 'Další pokus', 'Add attempt', 'Weiterer Versuch')}</span>
          </button>
        </div>

        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
          {eventAttempts.map((row, idx) => (
            <div key={row.id} className="flex items-center gap-1.5">
              <span className="w-6 text-center text-[11px] font-mono font-bold text-slate-400 shrink-0">
                #{idx + 1}
              </span>
              <input
                type="text"
                inputMode="decimal"
                data-cal-attempt-idx={idx}
                value={row.timeStr}
                onChange={(e) => handleAttemptTimeChange(idx, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (idx === eventAttempts.length - 1) {
                      setEventAttempts((prev) => [...prev, createAttemptDraft(prev.length)]);
                    }
                    setTimeout(() => {
                      const nextEl = formRef.current?.querySelector<HTMLInputElement>(
                        `input[data-cal-attempt-idx="${idx + 1}"]`
                      );
                      nextEl?.focus();
                    }, 15);
                  }
                }}
                placeholder={idx === 0 ? '5.84' : idx === 1 ? '5.72' : '5.69'}
                className="w-24 sm:w-28 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono font-black text-xs text-slate-900 dark:text-white outline-none focus:border-red-500 tabular-nums"
              />
              <input
                type="text"
                value={row.note}
                onChange={(e) =>
                  setEventAttempts((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r))
                  )
                }
                placeholder={pickLang(lang, 'Poznámka...', 'Note...', 'Notiz...')}
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 outline-none focus:border-red-500"
              />
              <button
                type="button"
                onClick={() =>
                  setEventAttempts((prev) =>
                    prev.map((r, i) =>
                      i === idx ? { ...r, falseStart: !r.falseStart } : r
                    )
                  )
                }
                className={`px-2 py-2 rounded-xl text-[10px] font-bold border shrink-0 transition-colors ${
                  row.falseStart
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
                title={pickLang(lang, 'Ulitý start', 'False start', 'Fehlstart')}
              >
                FS
              </button>
              {eventAttempts.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setEventAttempts((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="p-1.5 text-slate-400 hover:text-red-600 shrink-0"
                  title={pickLang(lang, 'Odebrat řádek', 'Remove row', 'Zeile entfernen')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {eventFormError && (
        <p className="text-[11px] font-bold text-red-600 dark:text-red-400">
          {eventFormError}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          {pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')}
        </button>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
        >
          <Check className="w-4 h-4" />
          <span>
            {pickLang(
              lang,
              `Uložit do kalendáře (${validCount})`,
              `Save to Calendar (${validCount})`,
              `Speichern (${validCount})`
            )}
          </span>
        </button>
      </div>
    </form>
  );
};
