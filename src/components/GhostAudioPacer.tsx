import React, { useState, useEffect, useRef } from 'react';
import {
  Headphones,
  Volume2,
  Play,
  Square,
  Check,
  Mic,
  Eye,
  Video,
  Zap,
  Timer,
  Sparkles,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  playIFSCPrepTone,
  playIFSCStartTone,
  playSplitChime,
  playFinishFanfare,
  speakCoachCue,
  speakIFSCCommand,
} from '../utils/audio';
import {
  getBestTimeForCategory,
  getStoredRuns,
  getUserProfile,
  AppSettings,
  saveAppSettings,
  SoloGhostConfig,
  SoloFeedbackLevel,
  SoloTargetId,
  saveSoloConfig,
} from '../utils/storage';
import { getVaultRunIds } from '../utils/videoVault';
import { VideoCoachModal } from './VideoCoachModal';
import { RouteCategory, SpeedRun } from '../types/climbing';
import { Language, pickLang } from '../utils/i18n';

interface GhostAudioPacerProps {
  lang?: Language;
  currentCategory?: RouteCategory;
  runs?: SpeedRun[];
  soloConfig: SoloGhostConfig;
  onSoloConfigChange: (config: SoloGhostConfig) => void;
  appSettings?: AppSettings;
  onAppSettingsChange?: (settings: AppSettings) => void;
  onStartSoloSession: (config: SoloGhostConfig) => void;
  onOpenAnalysis?: (run: SpeedRun) => void;
}

export const GhostAudioPacer: React.FC<GhostAudioPacerProps> = ({
  lang = 'cs',
  currentCategory = 'adults_15m',
  runs: runsProp,
  soloConfig,
  onSoloConfigChange,
  appSettings,
  onAppSettingsChange,
  onStartSoloSession,
  onOpenAnalysis,
}) => {
  const profile = getUserProfile();
  const runs = runsProp || getStoredRuns();
  const isYouth = currentCategory === 'youth_u13' || currentCategory === 'youth_u15';

  const [vaultRunIds, setVaultRunIds] = useState<Set<string>>(new Set());
  const [activeCoachVideoRun, setActiveCoachVideoRun] = useState<SpeedRun | null>(null);

  // Collapsible advanced options & dry-run simulator state
  const [showAdvancedAudio, setShowAdvancedAudio] = useState<boolean>(false);
  const [showDrySimulator, setShowDrySimulator] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simElapsedMs, setSimElapsedMs] = useState<number>(0);
  const simRafRef = useRef<number | null>(null);
  const simStartRef = useRef<number>(0);
  const metronomeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    void getVaultRunIds().then((ids) => setVaultRunIds(ids));
  }, [runs.length]);

  const isVideoRecordingEnabled = appSettings
    ? appSettings.recordVideoOnRun
    : soloConfig.autoRecordVideo;

  const updateConfig = (partial: Partial<SoloGhostConfig>) => {
    const next: SoloGhostConfig = { ...soloConfig, ...partial };
    saveSoloConfig(next);
    onSoloConfigChange(next);
  };

  const handleToggleSoloVideoRecording = () => {
    const nextVal = !isVideoRecordingEnabled;
    updateConfig({ autoRecordVideo: nextVal });
    if (appSettings) {
      const nextSettings: AppSettings = { ...appSettings, recordVideoOnRun: nextVal };
      saveAppSettings(nextSettings);
      onAppSettingsChange?.(nextSettings);
    }
  };

  const categoryPb =
    getBestTimeForCategory(runs, profile.id, currentCategory) ||
    profile.personalBestByCategory?.[currentCategory] ||
    (currentCategory === 'adults_15m' ? profile.personalBest : 0);

  const safePbTime =
    categoryPb > 0
      ? categoryPb
      : currentCategory === 'adults_15m'
      ? 6.0
      : currentCategory === 'youth_u15'
      ? 6.5
      : 7.5;

  const opponents: { id: SoloTargetId; label: string; timeNum: number }[] =
    currentCategory === 'youth_u15'
      ? [
          {
            id: 'pb',
            label:
              categoryPb > 0
                ? pickLang(lang, 'Můj osobák (U15)', 'My PB (U15)', 'Meine PB (U15)')
                : pickLang(lang, 'Výchozí U15', 'Default U15', 'Standard U15'),
            timeNum: safePbTime,
          },
          { id: 'sam', label: pickLang(lang, 'Rekord U15 (Chlapci)', 'U15 Record (Boys)', 'U15-Rekord (Jungen)'), timeNum: 6.18 },
          { id: 'ola', label: pickLang(lang, 'Rekord U15 (Dívky)', 'U15 Record (Girls)', 'U15-Rekord (Mädchen)'), timeNum: 6.95 },
          { id: 'target55', label: pickLang(lang, 'Vlastní cíl', 'Custom target', 'Eigenes Ziel'), timeNum: soloConfig.customTargetTime || 6.5 },
        ]
      : currentCategory === 'youth_u13'
      ? [
          {
            id: 'pb',
            label:
              categoryPb > 0
                ? pickLang(lang, 'Můj osobák (U13)', 'My PB (U13)', 'Meine PB (U13)')
                : pickLang(lang, 'Výchozí U13', 'Default U13', 'Standard U13'),
            timeNum: safePbTime,
          },
          { id: 'sam', label: pickLang(lang, 'Rekord U13 (Chlapci)', 'U13 Record (Boys)', 'U13-Rekord (Jungen)'), timeNum: 7.45 },
          { id: 'ola', label: pickLang(lang, 'Rekord U13 (Dívky)', 'U13 Record (Girls)', 'U13-Rekord (Mädchen)'), timeNum: 7.9 },
          { id: 'target55', label: pickLang(lang, 'Vlastní cíl', 'Custom target', 'Eigenes Ziel'), timeNum: soloConfig.customTargetTime || 7.5 },
        ]
      : [
          {
            id: 'pb',
            label:
              categoryPb > 0
                ? pickLang(lang, 'Můj osobák (15m)', 'My PB (15m)', 'Meine PB (15m)')
                : pickLang(lang, 'Výchozí 15m', 'Default 15m', 'Standard 15m'),
            timeNum: safePbTime,
          },
          { id: 'sam', label: 'Sam Watson (WR)', timeNum: 4.74 },
          { id: 'ola', label: 'Mirosław (WR)', timeNum: 6.06 },
          { id: 'target55', label: pickLang(lang, 'Vlastní cíl', 'Custom target', 'Eigenes Ziel'), timeNum: soloConfig.customTargetTime || 6.5 },
        ];

  const targetTime = Math.max(
    1.0,
    opponents.find((o) => o.id === soloConfig.ghostTarget)?.timeNum || safePbTime
  );

  const targetSplits = {
    s1: parseFloat((targetTime * 0.31).toFixed(2)),
    s2: parseFloat((targetTime * 0.35).toFixed(2)),
    s3: parseFloat((targetTime * 0.34).toFixed(2)),
  };

  const toggleTriggerMethod = (field: 'headphoneButtonTrigger' | 'voiceCommandTrigger' | 'autoCameraTrigger') => {
    const nextVal = !soloConfig[field];
    const next: SoloGhostConfig = { ...soloConfig, [field]: nextVal };
    if (!next.headphoneButtonTrigger && !next.voiceCommandTrigger && !next.autoCameraTrigger) {
      next.headphoneButtonTrigger = true;
    }
    updateConfig(next);
  };

  const clearAllScheduled = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    if (simRafRef.current) {
      cancelAnimationFrame(simRafRef.current);
      simRafRef.current = null;
    }
    if (metronomeIntervalRef.current) {
      clearInterval(metronomeIntervalRef.current);
      metronomeIntervalRef.current = null;
    }
  };

  const stopGhostSimulation = () => {
    setIsSimulating(false);
    clearAllScheduled();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const startGhostSimulation = () => {
    if (isSimulating) return;
    clearAllScheduled();
    const useVoice = soloConfig.feedbackLevel !== 'silent';

    if (useVoice) speakIFSCCommand('marks');
    timersRef.current.push(setTimeout(() => { if (useVoice) speakIFSCCommand('ready'); }, 1200));
    timersRef.current.push(setTimeout(() => playIFSCPrepTone(), 2200));
    timersRef.current.push(setTimeout(() => playIFSCPrepTone(), 3200));
    timersRef.current.push(setTimeout(() => playIFSCPrepTone(), 4200));

    timersRef.current.push(
      setTimeout(() => {
        playIFSCStartTone();
        setIsSimulating(true);
        setSimElapsedMs(0);
        simStartRef.current = performance.now();

        if (soloConfig.enableMetronome) {
          const intervalMs = (60 / soloConfig.cadenceBpm) * 1000;
          metronomeIntervalRef.current = setInterval(() => {
            playSplitChime();
          }, intervalMs);
        }

        if (isYouth) {
          timersRef.current.push(
            setTimeout(() => {
              if (useVoice && soloConfig.liveSplitCues) {
                speakCoachCue(
                  pickLang(lang, 'Pět metrů, půlka stěny!', 'Five meters, halfway!', 'Fünf Meter, Halbzeit!'),
                  lang
                );
              }
            }, targetTime * 0.48 * 1000)
          );
        } else {
          timersRef.current.push(
            setTimeout(() => {
              if (useVoice && soloConfig.liveSplitCues) {
                speakCoachCue(
                  pickLang(lang, 'Pět metrů!', 'Five meters!', 'Fünf Meter!'),
                  lang
                );
              }
            }, targetSplits.s1 * 1000)
          );

          timersRef.current.push(
            setTimeout(() => {
              if (useVoice && soloConfig.liveSplitCues) {
                speakCoachCue(
                  pickLang(lang, 'Deset metrů, dyno!', 'Ten meters, dyno!', 'Zehn Meter, Dyno!'),
                  lang
                );
              }
            }, (targetSplits.s1 + targetSplits.s2) * 1000)
          );
        }

        timersRef.current.push(
          setTimeout(() => {
            playFinishFanfare();
            if (useVoice) {
              speakCoachCue(
                pickLang(
                  lang,
                  `Cíl, čas ${targetTime.toFixed(2)}!`,
                  `Finish, time ${targetTime.toFixed(2)}!`,
                  `Ziel, Zeit ${targetTime.toFixed(2)}!`
                ),
                lang
              );
            }
            setIsSimulating(false);
            if (simRafRef.current) cancelAnimationFrame(simRafRef.current);
            if (metronomeIntervalRef.current) clearInterval(metronomeIntervalRef.current);
          }, targetTime * 1000)
        );

        const updateSim = () => {
          const elapsed = performance.now() - simStartRef.current;
          setSimElapsedMs(elapsed);
          if (elapsed < targetTime * 1000) {
            simRafRef.current = requestAnimationFrame(updateSim);
          }
        };
        simRafRef.current = requestAnimationFrame(updateSim);
      }, 5200)
    );
  };

  useEffect(() => {
    return () => {
      clearAllScheduled();
    };
  }, []);

  const recentVideoRuns = runs
    .filter((r) => Boolean(r.videoUrl) || vaultRunIds.has(r.id))
    .slice(0, 6);

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-4 w-full overflow-x-hidden">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-lg sm:text-2xl font-black text-slate-950 dark:text-white flex items-center gap-2">
          <Headphones className="w-5 h-5 text-red-600 shrink-0" />
          <span>{pickLang(lang, 'Sólo kouč (Ghost)', 'Solo Coach (Ghost)', 'Solo-Coach (Ghost)')}</span>
        </h1>

        <span className="px-3 py-1 bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 rounded-xl text-xs font-mono font-bold shrink-0">
          {pickLang(lang, 'Cíl:', 'Target:', 'Ziel:')} {targetTime.toFixed(2)}s
        </span>
      </div>

      {/* STEP 1: Simple Workout Type */}
      <div className="p-3 sm:p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
          {pickLang(lang, '1. Co trénuješ?', '1. Workout type', '1. Training')}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => updateConfig({ mode: 'full_climb' })}
            className={`min-h-[52px] p-3 rounded-2xl border text-left transition-all ${
              soloConfig.mode === 'full_climb'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500 ring-2 ring-red-500/20 text-slate-950 dark:text-white'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-red-600 shrink-0" />
                {pickLang(lang, 'Celý výlez', 'Full Climb', 'Ganzer Lauf')}
              </span>
              {soloConfig.mode === 'full_climb' && <Check className="w-4 h-4 text-red-600 shrink-0" />}
            </div>
            <p className="hidden sm:block text-[11px] text-slate-500 mt-1">
              {pickLang(
                lang,
                'Měří celý čas, hlásí mezičasy do uší a natáčí video',
                'Times full climb, speaks splits to earbuds & records video',
                'Misst Gesamtzeit, sagt Splits ins Ohr & nimmt Video auf'
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => updateConfig({ mode: 'reaction_drill', restTimerSec: soloConfig.restTimerSec === 0 ? 20 : soloConfig.restTimerSec })}
            className={`min-h-[52px] p-3 rounded-2xl border text-left transition-all ${
              soloConfig.mode === 'reaction_drill'
                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500 ring-2 ring-amber-500/20 text-slate-950 dark:text-white'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                {pickLang(lang, 'Startovní reakce', 'Reaction Drill', 'Startreaktion')}
              </span>
              {soloConfig.mode === 'reaction_drill' && <Check className="w-4 h-4 text-amber-500 shrink-0" />}
            </div>
            <p className="hidden sm:block text-[11px] text-slate-500 mt-1">
              {pickLang(
                lang,
                'Ostrý IFSC start na 3–4 kroky, hlásí reakci v ms',
                'Sharp IFSC launch for 3–4 moves, announces reaction in ms',
                'Scharfer IFSC-Start auf 3–4 Züge, sagt Reaktion in ms an'
              )}
            </p>
          </button>
        </div>
      </div>

      {/* STEP 2: How to start hands-free from the wall */}
      <div className="p-3 sm:p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
          {pickLang(lang, '2. Jak odstartovat?', '2. Start trigger', '2. Start-Auslöser')}
        </span>

        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => toggleTriggerMethod('headphoneButtonTrigger')}
            className={`min-h-[48px] p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-1.5 ${
              soloConfig.headphoneButtonTrigger
                ? 'bg-blue-50 dark:bg-blue-950/35 border-blue-500 text-slate-950 dark:text-white'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-black flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span className="truncate">{pickLang(lang, 'Sluchátko', 'Earbud', 'Kopfhörer')}</span>
              </div>
              <div className="hidden sm:block text-[10px] text-slate-500 mt-0.5">
                {pickLang(lang, 'Klepnutí na sluchátku', 'Tap earbud Play/Pause', 'Am Kopfhörer tippen')}
              </div>
            </div>
            {soloConfig.headphoneButtonTrigger && <Check className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => toggleTriggerMethod('voiceCommandTrigger')}
            className={`min-h-[48px] p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-1.5 ${
              soloConfig.voiceCommandTrigger
                ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-500 text-slate-950 dark:text-white'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-black flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">{pickLang(lang, 'Hlas „Start“', 'Voice', 'Sprache')}</span>
              </div>
              <div className="hidden sm:block text-[10px] text-slate-500 mt-0.5">
                {pickLang(lang, 'Řekneš „Start“ na stěně', 'Say "Start" on the holds', 'Sag „Start“ an der Wand')}
              </div>
            </div>
            {soloConfig.voiceCommandTrigger && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => toggleTriggerMethod('autoCameraTrigger')}
            className={`min-h-[48px] p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-1.5 ${
              soloConfig.autoCameraTrigger
                ? 'bg-purple-50 dark:bg-purple-950/35 border-purple-500 text-slate-950 dark:text-white'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <div className="min-w-0">
              <div className="text-xs font-black flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                <span className="truncate">{pickLang(lang, 'Kamera', 'Camera', 'Kamera')}</span>
              </div>
              <div className="hidden sm:block text-[10px] text-slate-500 mt-0.5">
                {pickLang(lang, 'Stoupnutí na startovní blok', 'Step onto start pad', 'Auf Startpad treten')}
              </div>
            </div>
            {soloConfig.autoCameraTrigger && <Check className="w-3.5 h-3.5 text-purple-500 shrink-0" />}
          </button>
        </div>

        {soloConfig.headphoneButtonTrigger && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 text-xs border-t border-slate-100 dark:border-slate-800">
            <span className="text-slate-600 dark:text-slate-400 font-semibold">
              {pickLang(lang, 'Čas na nástup:', 'Walk-up:', 'Vorlauf:')}
            </span>
            <div className="flex items-center gap-1">
              {([
                { val: 0, label: '0s' },
                { val: 4, label: '4s' },
                { val: 6, label: '6s' },
              ] as const).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updateConfig({ prepWalkDelaySec: opt.val })}
                  className={`min-h-[34px] px-3 py-1 rounded-xl font-bold transition-all ${
                    soloConfig.prepWalkDelaySec === opt.val
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* STEP 3: Target Pace, Headphones Speech, Rest & Mandatory Coaching Video */}
      <div className="p-3.5 sm:p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
          {pickLang(lang, '3. Tempo, pauza & video pro koučing', '3. Pace, Rest & Coaching Video', '3. Tempo, Pause & Coaching-Video')}
        </span>

        {/* Opponent / Pace Target */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {opponents.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => updateConfig({ ghostTarget: item.id })}
              className={`p-2.5 rounded-2xl border text-left transition-all ${
                soloConfig.ghostTarget === item.id
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-500 ring-2 ring-red-500/20 text-slate-950 dark:text-white'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 truncate">
                {item.label}
              </div>
              <div className="text-base font-black font-mono mt-0.5">{item.timeNum.toFixed(2)}s</div>
            </button>
          ))}
        </div>

        {soloConfig.ghostTarget === 'target55' && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <span className="font-bold text-slate-600 dark:text-slate-300">
              {pickLang(lang, 'Nastavit vlastní cílový čas:', 'Set custom target time:', 'Eigene Zielzeit festlegen:')}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateConfig({ customTargetTime: Math.max(3.5, Number((soloConfig.customTargetTime - 0.1).toFixed(2))) })
                }
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 font-black text-base"
              >
                -
              </button>
              <span className="font-mono font-black text-sm min-w-[4.2rem] text-center">
                {soloConfig.customTargetTime.toFixed(2)}s
              </span>
              <button
                type="button"
                onClick={() =>
                  updateConfig({ customTargetTime: Math.min(20, Number((soloConfig.customTargetTime + 0.1).toFixed(2))) })
                }
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 font-black text-base"
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* Rest Interval + Video Coaching Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
          <span className="font-bold text-slate-600 dark:text-slate-400 text-[11px]">
            {pickLang(lang, 'Pauza:', 'Rest:', 'Pause:')}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {([
              { sec: 0, label: pickLang(lang, 'Vyp', 'Off', 'Aus') },
              ...(soloConfig.mode === 'reaction_drill' ? [{ sec: 20 as const, label: '20s' }] : []),
              { sec: 60, label: '1m' },
              { sec: 90, label: '1:30' },
              { sec: 120, label: '2m' },
              { sec: 180, label: '3m' },
            ] as const).map((r) => (
              <button
                key={r.sec}
                type="button"
                onClick={() => updateConfig({ restTimerSec: r.sec })}
                className={`min-h-[34px] px-2.5 py-1 rounded-xl font-bold transition-all ${
                  soloConfig.restTimerSec === r.sec
                    ? 'bg-red-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Video Recording for Coaching Switch (compact on mobile) */}
        <button
          type="button"
          onClick={handleToggleSoloVideoRecording}
          className={`w-full min-h-[48px] p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${
            isVideoRecordingEnabled
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 text-emerald-900 dark:text-emerald-200'
              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isVideoRecordingEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
              }`}
            >
              <Video className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black truncate">
                {pickLang(lang, 'Natáčet video pro koučing', 'Record coaching video', 'Coaching-Video aufnehmen')}
              </div>
              <div className="hidden sm:block text-[11px] opacity-80">
                {pickLang(
                  lang,
                  'Automaticky se uloží do telefonu pro slow-mo rozbor',
                  'Saves locally for slow-mo review',
                  'Speichert lokal für Slow-Mo-Analyse'
                )}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-black/10 dark:bg-white/10 shrink-0">
            {isVideoRecordingEnabled ? pickLang(lang, 'ZAP', 'ON', 'EIN') : pickLang(lang, 'VYP', 'OFF', 'AUS')}
          </span>
        </button>

        {/* Collapsible Advanced Audio & Pace Settings */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
          <button
            type="button"
            onClick={() => setShowAdvancedAudio((prev) => !prev)}
            className="w-full min-h-[38px] px-2 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <span>
              {pickLang(
                lang,
                'Další nastavení (hlas, mezičasy, metronom)',
                'More options (voice, splits, metronome)',
                'Weitere Optionen (Sprache, Splits, Metronom)'
              )}
            </span>
            {showAdvancedAudio ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showAdvancedAudio && (
            <div className="pt-2 space-y-2.5 text-xs">
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-bold text-slate-600 dark:text-slate-400 text-[11px]">
                  {pickLang(lang, 'Hlášení do sluchátek:', 'Earbud feedback:', 'Kopfhörer-Ansagen:')}
                </div>
                <div className="flex items-center gap-1">
                  {([
                    { id: 'coach', label: pickLang(lang, 'Plný kouč', 'Full Coach', 'Voll-Coach') },
                    { id: 'minimal', label: pickLang(lang, 'Jen čas', 'Time Only', 'Nur Zeit') },
                    { id: 'silent', label: pickLang(lang, 'Jen tóny', 'Tones Only', 'Nur Töne') },
                  ] as { id: SoloFeedbackLevel; label: string }[]).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => updateConfig({ feedbackLevel: lvl.id })}
                      className={`flex-1 py-1.5 px-2 rounded-xl font-bold transition-all ${
                        soloConfig.feedbackLevel === lvl.id
                          ? 'bg-red-600 text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateConfig({ liveSplitCues: !soloConfig.liveSplitCues })}
                  className={`px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5 transition-all ${
                    soloConfig.liveSplitCues
                      ? 'bg-red-50 dark:bg-red-950/30 border-red-500 text-red-700 dark:text-red-300'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  <span>{pickLang(lang, 'Živé mezičasy', 'Live Splits', 'Live-Zwischenzeiten')} ({isYouth ? '5m' : '5 / 10m'})</span>
                  <span className="text-[10px] font-black">
                    {soloConfig.liveSplitCues ? pickLang(lang, 'ZAP', 'ON', 'EIN') : pickLang(lang, 'VYP', 'OFF', 'AUS')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => updateConfig({ enableMetronome: !soloConfig.enableMetronome })}
                  className={`px-3 py-2 rounded-xl border font-bold flex items-center gap-1.5 transition-all ${
                    soloConfig.enableMetronome
                      ? 'bg-red-50 dark:bg-red-950/30 border-red-500 text-red-700 dark:text-red-300'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  <span>{pickLang(lang, 'Metronom', 'Metronome', 'Metronom')} ({soloConfig.cadenceBpm})</span>
                  <span className="text-[10px] font-black">
                    {soloConfig.enableMetronome ? pickLang(lang, 'ZAP', 'ON', 'EIN') : pickLang(lang, 'VYP', 'OFF', 'AUS')}
                  </span>
                </button>

                {soloConfig.enableMetronome && (
                  <div className="flex items-center gap-1">
                    {([195, 210, 225] as const).map((bpm) => (
                      <button
                        key={bpm}
                        type="button"
                        onClick={() => updateConfig({ cadenceBpm: bpm })}
                        className={`px-2 py-1 rounded-lg font-bold ${
                          soloConfig.cadenceBpm === bpm
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {bpm}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Main Launch CTA */}
        <button
          type="button"
          onClick={() => {
            const next: SoloGhostConfig = { ...soloConfig, enabled: true };
            saveSoloConfig(next);
            onSoloConfigChange(next);
            onStartSoloSession(next);
          }}
          className="w-full py-3.5 px-5 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white font-black text-sm sm:text-base shadow-lg shadow-red-600/30 flex items-center justify-center gap-2.5 transition-all"
        >
          <Headphones className="w-5 h-5" />
          <span>{pickLang(lang, 'Spustit sólo trénink s kamerou', 'Start Solo Training with Camera', 'Solo-Training mit Kamera starten')}</span>
        </button>
      </div>

      {/* Recent Coaching Videos from Solo / Camera Runs */}
      <div className="p-3.5 sm:p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Video className="w-4 h-4 text-red-600" />
            {pickLang(lang, 'Videa z tréninku pro zpětný koučing', 'Training Videos for Coaching Review', 'Trainingsvideos für Coaching-Analyse')} ({recentVideoRuns.length})
          </span>
          <span className="text-[10px] text-slate-500">
            {pickLang(lang, 'Slow-mo rozbor & uložení', 'Slow-mo review & save', 'Slow-Mo-Analyse & Speichern')}
          </span>
        </div>

        {recentVideoRuns.length === 0 ? (
          <div className="p-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
            {pickLang(
              lang,
              'Po prvním sólo pokusu s kamerou se zde hned objeví video pro zpětný koučing.',
              'After your first solo camera run, the coaching video will appear here right away.',
              'Nach dem ersten Solo-Versuch mit Kamera erscheint hier sofort dein Coaching-Video.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {recentVideoRuns.map((run) => (
              <div
                key={run.id}
                className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono font-black text-sm text-slate-950 dark:text-white flex items-center gap-1.5">
                    <span>{run.totalTime.toFixed(3)}s</span>
                    {run.isFalseStart ? (
                      <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-black">
                        {pickLang(lang, 'ULITÝ', 'FALSE START', 'FEHLSTART')}
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-500 font-bold">⚡ {run.reactionTime.toFixed(3)}s</span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {new Date(run.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {run.climberName || pickLang(lang, 'Lezec', 'Climber', 'Kletterer')}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveCoachVideoRun(run)}
                    className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{pickLang(lang, 'Přehrát', 'Play', 'Abspielen')}</span>
                  </button>
                  {onOpenAnalysis && (
                    <button
                      type="button"
                      onClick={() => onOpenAnalysis(run)}
                      className="p-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300"
                      title={pickLang(lang, 'Otevřít AI rozbor', 'Open AI analysis', 'KI-Analyse öffnen')}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Dry Earbuds Test */}
      <div className="rounded-3xl bg-slate-950 text-white border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDrySimulator((prev) => !prev)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-300 hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-red-500" />
            {pickLang(lang, 'Rychlý test hlasitosti & tempa sluchátek (bez kamery)', 'Quick Earbud Volume & Pace Test (No Camera)', 'Schnelltest Kopfhörer-Lautstärke & Tempo (ohne Kamera)')}
          </span>
          {showDrySimulator ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showDrySimulator && (
          <div className="px-4 pb-4 space-y-3 border-t border-slate-800 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                {pickLang(lang, 'Simulovaný čas cíle', 'Simulated target time', 'Simulierte Zielzeit')}
              </span>
              <span className="font-mono font-bold text-slate-300">
                {(simElapsedMs / 1000).toFixed(2)}s / {targetTime.toFixed(2)}s
              </span>
            </div>

            <div className="h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
              <div
                className="h-full bg-red-600 rounded-full transition-all duration-75"
                style={{ width: `${Math.min(100, (simElapsedMs / (targetTime * 1000)) * 100)}%` }}
              />
            </div>

            <div className="flex justify-end">
              {isSimulating ? (
                <button
                  type="button"
                  onClick={stopGhostSimulation}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{pickLang(lang, 'Zastavit', 'Stop', 'Stopp')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startGhostSimulation}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{pickLang(lang, 'Otestovat zvuk sluchátek', 'Test Earbud Audio', 'Kopfhörer-Audio testen')}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Shared Coaching Slow-Mo Video Review Modal */}
      <VideoCoachModal
        run={activeCoachVideoRun}
        lang={lang}
        onClose={() => setActiveCoachVideoRun(null)}
        onOpenAnalysis={onOpenAnalysis}
      />
    </div>
  );
};
