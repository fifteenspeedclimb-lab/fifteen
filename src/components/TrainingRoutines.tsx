import React, { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Timer,
  Check,
  RotateCcw,
  Sparkles,
  Loader2,
  X,
  Camera,
  Footprints,
  Hand,
  SlidersHorizontal,
  Play,
  Trash2,
  TrendingUp,
  Video,
  Download,
  Headphones,
} from 'lucide-react';
import { playSplitChime, playFinishFanfare } from '../utils/audio';
import { Language, pickLang } from '../utils/i18n';
import {
  RouteCategory,
  SegmentTriggerType,
  SpeedRun,
  WallSegmentConfig,
  WallSegmentId,
} from '../types/climbing';
import {
  DEFAULT_WALL_SEGMENT_CONFIG,
  deleteRun,
  isFullClimbRun,
} from '../utils/storage';
import {
  deleteVideoFromVault,
  getVaultRunIds,
  getVideoFromVault,
  markVideoDownloadedInVault,
  StoredPhoneVideo,
} from '../utils/videoVault';

interface TrainingRoutinesProps {
  lang?: Language;
  runs?: SpeedRun[];
  currentCategory?: RouteCategory;
  onSelectCategory?: (category: RouteCategory) => void;
  wallSegmentConfig?: WallSegmentConfig;
  onSelectSegment?: (config: WallSegmentConfig) => void;
  onLaunchSegmentTimer?: (config: WallSegmentConfig) => void;
  onOpenAnalysis?: (run: SpeedRun) => void;
  onRunsChanged?: (runs: SpeedRun[]) => void;
}

interface RoutineItem {
  id: string;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
  image: string;
  step1: Record<Language, string>;
  step2: Record<Language, string>;
  totalSets: number;
  restSec: number;
  setsLabel: Record<Language, string>;
}

interface SegmentPreset {
  segmentId: WallSegmentId;
  label: Record<Language, string>;
  shortTitle: Record<Language, string>;
  rangeLabel: Record<Language, string>;
  description: Record<Language, string>;
  defaultTrigger: SegmentTriggerType;
}

const SEGMENTS_15M: SegmentPreset[] = [
  {
    segmentId: 'full',
    label: {
      cs: 'Celá cesta (0–15m)',
      en: 'Full route (0–15m)',
      de: 'Komplette Route (0–15m)',
    },
    shortTitle: {
      cs: 'Celá 0–15 m',
      en: 'Full 0–15 m',
      de: 'Ganz 0–15 m',
    },
    rangeLabel: { cs: '0 → 15 m', en: '0 → 15 m', de: '0 → 15 m' },
    description: {
      cs: 'Kompletní trať se dvěma automatickými mezičasy (5 m a 10 m).',
      en: 'Complete route with two automatic splits (5 m and 10 m).',
      de: 'Komplette Route mit zwei automatischen Splits (5 m und 10 m).',
    },
    defaultTrigger: 'foot',
  },
  {
    segmentId: '0_5',
    label: {
      cs: 'Start + spodek (0–5m)',
      en: 'Start + lower (0–5m)',
      de: 'Start + unten (0–5m)',
    },
    shortTitle: {
      cs: 'Spodek 0–5 m',
      en: 'Lower 0–5 m',
      de: 'Unten 0–5 m',
    },
    rangeLabel: { cs: '0 → 5 m', en: '0 → 5 m', de: '0 → 5 m' },
    description: {
      cs: 'Výbušný start z podložky a prvních 4–5 kroků do 5m linie.',
      en: 'Explosive pad drive and first 4–5 moves to the 5 m line.',
      de: 'Explosiver Start vom Pad und die ersten 4–5 Züge bis zur 5-m-Linie.',
    },
    defaultTrigger: 'foot',
  },
  {
    segmentId: '0_10',
    label: {
      cs: 'Spodek + střed (0–10m)',
      en: 'Lower + middle (0–10m)',
      de: 'Unten + Mitte (0–10m)',
    },
    shortTitle: {
      cs: '0–10 m + 5m split',
      en: '0–10 m + 5m split',
      de: '0–10 m + 5m Split',
    },
    rangeLabel: { cs: '0 → 10 m', en: '0 → 10 m', de: '0 → 10 m' },
    description: {
      cs: 'Start ze země s automatickým 5m mezičasem po 10m metu.',
      en: 'Ground start with automatic 5 m split up to the 10 m mark.',
      de: 'Bodenstart mit automatischem 5-m-Split bis zur 10-m-Marke.',
    },
    defaultTrigger: 'foot',
  },
  {
    segmentId: '5_10',
    label: {
      cs: 'Střed stěny (5–10m)',
      en: 'Middle section (5–10m)',
      de: 'Wandmitte (5–10m)',
    },
    shortTitle: {
      cs: 'Střed 5–10 m',
      en: 'Middle 5–10 m',
      de: 'Mitte 5–10 m',
    },
    rangeLabel: { cs: '5 → 10 m', en: '5 → 10 m', de: '5 → 10 m' },
    description: {
      cs: 'Letmý start rukou přes spodní linii, Tomoa skip a dyno.',
      en: 'Flying hand trigger across lower line, Tomoa skip & dyno.',
      de: 'Fliegender Handstart über die untere Linie, Tomoa Skip & Dyno.',
    },
    defaultTrigger: 'hand',
  },
  {
    segmentId: '10_15',
    label: {
      cs: 'Vrch + dohmat (10–15m)',
      en: 'Top + finish pad (10–15m)',
      de: 'Oben + Zielpad (10–15m)',
    },
    shortTitle: {
      cs: 'Vrch 10–15 m',
      en: 'Top 10–15 m',
      de: 'Oben 10–15 m',
    },
    rangeLabel: { cs: '10 → 15 m', en: '10 → 15 m', de: '10 → 15 m' },
    description: {
      cs: 'Letmý start rukou přes 10m čáru až na cílovou desku.',
      en: 'Flying hand start from 10 m line to the finish pad.',
      de: 'Fliegender Handstart ab 10-m-Linie bis zum Zielpad.',
    },
    defaultTrigger: 'hand',
  },
  {
    segmentId: 'custom',
    label: {
      cs: 'Vlastní úsek',
      en: 'Custom segment',
      de: 'Eigener Abschnitt',
    },
    shortTitle: {
      cs: 'Vlastní úsek',
      en: 'Custom segment',
      de: 'Eigener Abschnitt',
    },
    rangeLabel: { cs: 'Volitelně', en: 'Custom', de: 'Frei wählbar' },
    description: {
      cs: 'V kameře posuňte jen spodní a horní čáru na libovolný chyt.',
      en: 'Drag only the bottom and top lines to any hold in the camera.',
      de: 'Nur untere und obere Linie in der Kamera auf beliebige Griffe ziehen.',
    },
    defaultTrigger: 'hand',
  },
];

const SEGMENTS_10M: SegmentPreset[] = [
  {
    segmentId: 'full',
    label: {
      cs: 'Celá cesta (0–10m)',
      en: 'Full route (0–10m)',
      de: 'Komplette Route (0–10m)',
    },
    shortTitle: {
      cs: 'Celá 0–10 m',
      en: 'Full 0–10 m',
      de: 'Ganz 0–10 m',
    },
    rangeLabel: { cs: '0 → 10 m', en: '0 → 10 m', de: '0 → 10 m' },
    description: {
      cs: 'Kompletní 10m trať s jedním automatickým mezičasem v 5 m.',
      en: 'Complete 10 m route with one automatic split at 5 m.',
      de: 'Komplette 10-m-Route mit einem automatischen Split bei 5 m.',
    },
    defaultTrigger: 'foot',
  },
  {
    segmentId: '0_5',
    label: {
      cs: 'Spodek stěny (0–5m)',
      en: 'Lower wall (0–5m)',
      de: 'Unterer Teil (0–5m)',
    },
    shortTitle: {
      cs: 'Spodek 0–5 m',
      en: 'Lower 0–5 m',
      de: 'Unten 0–5 m',
    },
    rangeLabel: { cs: '0 → 5 m', en: '0 → 5 m', de: '0 → 5 m' },
    description: {
      cs: 'Start nohou ze země a zrychlení do poloviny stěny.',
      en: 'Foot start from the pad and drive to mid-wall.',
      de: 'Fußstart vom Boden und Antritt bis zur Wandmitte.',
    },
    defaultTrigger: 'foot',
  },
  {
    segmentId: '5_10_top',
    label: {
      cs: 'Vrch + dohmat (5–10m)',
      en: 'Top + finish pad (5–10m)',
      de: 'Oben + Zielpad (5–10m)',
    },
    shortTitle: {
      cs: 'Vrch 5–10 m',
      en: 'Top 5–10 m',
      de: 'Oben 5–10 m',
    },
    rangeLabel: { cs: '5 → 10 m', en: '5 → 10 m', de: '5 → 10 m' },
    description: {
      cs: 'Letmý start rukou z poloviny stěny až na cílový pad.',
      en: 'Flying hand start from mid-wall up to the finish pad.',
      de: 'Fliegender Handstart ab Wandmitte bis zum Zielpad.',
    },
    defaultTrigger: 'hand',
  },
  {
    segmentId: 'custom',
    label: {
      cs: 'Vlastní úsek',
      en: 'Custom segment',
      de: 'Eigener Abschnitt',
    },
    shortTitle: {
      cs: 'Vlastní úsek',
      en: 'Custom segment',
      de: 'Eigener Abschnitt',
    },
    rangeLabel: { cs: 'Volitelně', en: 'Custom', de: 'Frei wählbar' },
    description: {
      cs: 'Libovolné 2 linie na 10m stěně s volbou nohy nebo ruky.',
      en: 'Any 2 lines on the 10 m wall with foot or hand trigger.',
      de: 'Beliebige 2 Linien an der 10-m-Wand mit Fuß- oder Handstart.',
    },
    defaultTrigger: 'hand',
  },
];

const SPEED_ROUTINES: RoutineItem[] = [
  {
    id: 'campus-1-4-7',
    title: {
      cs: 'Campusboard 1-4-7 Power Pull',
      en: 'Campus Board 1-4-7 Power Pull',
      de: 'Campusboard 1-4-7 Power Pull',
    },
    subtitle: {
      cs: 'Explozivní síla paží a zádových svalů (RFD)',
      en: 'Explosive upper-body pulling power (RFD)',
      de: 'Explosive Zugkraft der Arme und Rückenmuskulatur (RFD)',
    },
    image: '/src/assets/images/training_campusboard_1794239288932.jpg',
    step1: {
      cs: 'Ze šprušle 1 proveďte maximální explozivní skok do šprušle 4.',
      en: 'From rung 1, perform a maximum explosive latch to rung 4.',
      de: 'Von Leiste 1 maximal explosiv an Leiste 4 schnellen.',
    },
    step2: {
      cs: 'Bez zhoupnutí v bocích okamžitě dotáhněte druhou rukou na šprušli 7.',
      en: 'Without hip swing, immediately pull through with the opposite hand to rung 7.',
      de: 'Ohne Hüftschwung sofort mit der anderen Hand an Leiste 7 weiterziehen.',
    },
    totalSets: 5,
    restSec: 120,
    setsLabel: {
      cs: '5 sérií (střídat vedoucí ruku)',
      en: '5 sets (alternate lead hand)',
      de: '5 Sätze (Führungshand wechseln)',
    },
  },
  {
    id: 'start-pad-reaction',
    title: {
      cs: 'Odraz ze startovní podložky',
      en: 'Start Pad Reactive Drive',
      de: 'Absprung vom Startpad',
    },
    subtitle: {
      cs: 'Zkrácení reakční doby nohy pod 0.12 sekundy',
      en: 'Cut foot ground contact reaction under 0.12s',
      de: 'Fuß-Reaktionszeit unter 0,12 Sekunden senken',
    },
    image: '/src/assets/images/training_start_pad_1794239289237.jpg',
    step1: {
      cs: 'Seskok z 40cm bedny přímo na startovní desku pro maximální předpětí lýtka.',
      en: 'Drop from a 40 cm box onto the start pad for maximum calf stretch-reflex.',
      de: 'Von 40-cm-Box auf das Startpad springen für maximale Wadenvorspannung.',
    },
    step2: {
      cs: 'Okamžitý bleskový odraz nahoru bez prodlevy (amortizace pod 120 ms).',
      en: 'Instant rebound drive upward with minimal ground contact (< 120 ms).',
      de: 'Sofortiger explosiver Absprung nach oben (< 120 ms Bodenkontakt).',
    },
    totalSets: 4,
    restSec: 90,
    setsLabel: {
      cs: '4 série po 4 skocích',
      en: '4 sets × 4 jumps',
      de: '4 Sätze à 4 Sprünge',
    },
  },
  {
    id: 'tomoa-skip-dyno',
    title: {
      cs: 'Tomoa Skip (Chyt 9 do 12)',
      en: 'Tomoa Skip (Hold 9 to 12)',
      de: 'Tomoa Skip (Griff 9 auf 12)',
    },
    subtitle: {
      cs: 'Plynulý skok bez zaváhání uprostřed stěny',
      en: 'Smooth mid-wall dyno transition without hesitation',
      de: 'Flüssiger Sprung ohne Zögern in der Wandmitte',
    },
    image: '/src/assets/images/training_tomoa_dyno_1794239289109.jpg',
    step1: {
      cs: 'Z chytu 9 vynechte chyty 10 i 11 a vyrazte pánví přímo ke stěně.',
      en: 'Skip holds 10 and 11 from hold 9, driving hips close into the wall.',
      de: 'Griffe 10 & 11 von Griff 9 auslassen und Hüfte eng zur Wand ziehen.',
    },
    step2: {
      cs: 'Dynamicky zalepte chyt 12 oběma rukama v pevném zámku.',
      en: 'Stick hold 12 dynamically with both hands locked tight.',
      de: 'Griff 12 dynamisch mit beiden Händen sicher fixieren.',
    },
    totalSets: 5,
    restSec: 120,
    setsLabel: {
      cs: '5 sérií po 2 opakováních',
      en: '5 sets × 2 reps',
      de: '5 Sätze à 2 Wdh.',
    },
  },
  {
    id: 'wall-sprint-5m',
    title: {
      cs: '0–5m Startovní sprint',
      en: '0–5m Start Sprint',
      de: '0–5m Startsprint',
    },
    subtitle: {
      cs: 'První 3 kroky z automatické svalové paměti',
      en: 'First 3 steps drilled into automatic muscle memory',
      de: 'Die ersten 3 Züge aus dem automatischen Muskelgedächtnis',
    },
    image: '/src/assets/images/training_wall_sprint_1794239290588.jpg',
    step1: {
      cs: 'Výbušný start z podložky na první 3 stupy bez dívání se na ruce.',
      en: 'Explosive pad launch onto the first 3 footholds without looking at hands.',
      de: 'Explosiver Start vom Pad auf die ersten 3 Tritte ohne Handblick.',
    },
    step2: {
      cs: 'Maximální zrychlení přes chyt 7 k laserové 5m metě pod 1.50 s.',
      en: 'Accelerate hard through hold 7 past the 5 m mark under 1.50 s.',
      de: 'Maximale Beschleunigung über Griff 7 durch die 5-m-Marke unter 1,50 s.',
    },
    totalSets: 6,
    restSec: 120,
    setsLabel: {
      cs: '6 ostrých startů',
      en: '6 full-intensity starts',
      de: '6 volle Starts',
    },
  },
];

export const TrainingRoutines: React.FC<TrainingRoutinesProps> = ({
  lang = 'cs',
  runs = [],
  currentCategory = 'adults_15m',
  onSelectCategory,
  wallSegmentConfig = DEFAULT_WALL_SEGMENT_CONFIG,
  onSelectSegment,
  onLaunchSegmentTimer,
  onOpenAnalysis,
  onRunsChanged,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'segments' | 'drills'>('segments');
  const [historyFilter, setHistoryFilter] = useState<'selected' | 'all_segments'>('all_segments');
  const [customTitle, setCustomTitle] = useState<string>(
    wallSegmentConfig.segmentId === 'custom' &&
      wallSegmentConfig.label !== 'Vlastní úsek' &&
      wallSegmentConfig.label !== 'Custom segment' &&
      wallSegmentConfig.label !== 'Eigener Abschnitt'
      ? wallSegmentConfig.label
      : ''
  );

  // Vault video modal for quick segment coaching replay
  const [vaultRunIds, setVaultRunIds] = useState<Set<string>>(new Set());
  const [activeVideoRun, setActiveVideoRun] = useState<SpeedRun | null>(null);
  const [vaultVideo, setVaultVideo] = useState<StoredPhoneVideo | null>(null);
  const [vaultObjectUrl, setVaultObjectUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Explosive drills state
  const [completedSets, setCompletedSets] = useState<Record<string, number>>({});
  const [restSecondsRemaining, setRestSecondsRemaining] = useState<number | null>(null);
  const [restIntervalRef, setRestIntervalRef] = useState<ReturnType<typeof setInterval> | null>(null);

  // AI workout modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [targetGoal, setTargetGoal] = useState('Sub 5.5s');
  const [aiResult, setAiResult] = useState<string | null>(null);

  const isYouthWall = currentCategory === 'youth_u15' || currentCategory === 'youth_u13';
  const presets = isYouthWall ? SEGMENTS_10M : SEGMENTS_15M;
  const activePreset =
    presets.find((p) => p.segmentId === wallSegmentConfig.segmentId) || presets[0];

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

  useEffect(() => {
    return () => {
      if (restIntervalRef) clearInterval(restIntervalRef);
    };
  }, [restIntervalRef]);

  const defaultCustomName = pickLang(lang, 'Vlastní úsek', 'Custom segment', 'Eigener Abschnitt');

  const handleChoosePreset = (preset: SegmentPreset) => {
    const nextConfig: WallSegmentConfig = {
      segmentId: preset.segmentId,
      label:
        preset.segmentId === 'custom' && customTitle.trim()
          ? customTitle.trim()
          : preset.label[lang],
      startTrigger: preset.defaultTrigger,
      headphoneStart: Boolean(wallSegmentConfig.headphoneStart),
    };
    onSelectSegment?.(nextConfig);
  };

  const handleToggleCustomTrigger = (trigger: SegmentTriggerType) => {
    const nextConfig: WallSegmentConfig = {
      ...wallSegmentConfig,
      segmentId: 'custom',
      label: customTitle.trim() || defaultCustomName,
      startTrigger: trigger,
      headphoneStart: Boolean(wallSegmentConfig.headphoneStart),
    };
    onSelectSegment?.(nextConfig);
  };

  const handleToggleHeadphoneStart = () => {
    onSelectSegment?.({
      ...wallSegmentConfig,
      headphoneStart: !wallSegmentConfig.headphoneStart,
    });
  };

  const handleCustomTitleChange = (val: string) => {
    setCustomTitle(val);
    if (wallSegmentConfig.segmentId === 'custom') {
      onSelectSegment?.({
        ...wallSegmentConfig,
        label: val.trim() || defaultCustomName,
      });
    }
  };

  // Compute Ideal Segment Sum vs Real Full-Wall PB for current wall category
  const idealStats = useMemo(() => {
    const validCatRuns = runs.filter(
      (r) => !r.isFalseStart && r.totalTime > 0 && r.routeCategory === currentCategory
    );
    const fullRuns = validCatRuns.filter((r) => isFullClimbRun(r));
    const realPb = fullRuns.length > 0 ? Math.min(...fullRuns.map((r) => r.totalTime)) : null;

    if (isYouthWall) {
      const candidates05: number[] = [];
      const candidates510: number[] = [];
      validCatRuns.forEach((r) => {
        if (r.segmentId === '0_5') candidates05.push(r.totalTime);
        if (r.segmentId === '5_10_top') candidates510.push(r.totalTime);
        if (isFullClimbRun(r) && r.splits.split2 === 0 && r.splits.split1 > 0 && r.splits.split3 > 0) {
          candidates05.push(r.splits.split1);
          candidates510.push(r.splits.split3);
        }
      });
      const best05 = candidates05.length > 0 ? Math.min(...candidates05) : null;
      const best510 = candidates510.length > 0 ? Math.min(...candidates510) : null;
      const idealSum = best05 !== null && best510 !== null ? best05 + best510 : null;
      return {
        isYouth: true,
        sectors: [
          { id: '0_5', title: '0–5 m', best: best05 },
          { id: '5_10_top', title: '5–10 m', best: best510 },
        ],
        idealSum,
        realPb,
      };
    }

    const c05: number[] = [];
    const c510: number[] = [];
    const c1015: number[] = [];
    validCatRuns.forEach((r) => {
      if (r.segmentId === '0_5') c05.push(r.totalTime);
      if (r.segmentId === '0_10' && r.splits.split1 > 0) c05.push(r.splits.split1);
      if (r.segmentId === '5_10') c510.push(r.totalTime);
      if (r.segmentId === '10_15') c1015.push(r.totalTime);
      if (isFullClimbRun(r)) {
        if (r.splits.split1 > 0) c05.push(r.splits.split1);
        if (r.splits.split2 > 0) c510.push(r.splits.split2);
        if (r.splits.split3 > 0) c1015.push(r.splits.split3);
      }
    });
    const best05 = c05.length > 0 ? Math.min(...c05) : null;
    const best510 = c510.length > 0 ? Math.min(...c510) : null;
    const best1015 = c1015.length > 0 ? Math.min(...c1015) : null;
    const idealSum =
      best05 !== null && best510 !== null && best1015 !== null
        ? best05 + best510 + best1015
        : null;

    return {
      isYouth: false,
      sectors: [
        { id: '0_5', title: '0–5 m', best: best05 },
        { id: '5_10', title: '5–10 m', best: best510 },
        { id: '10_15', title: '10–15 m', best: best1015 },
      ],
      idealSum,
      realPb,
    };
  }, [runs, currentCategory, isYouthWall]);

  const segmentAttempts = useMemo(() => {
    return runs.filter((r) => {
      if (r.routeCategory !== currentCategory) return false;
      if (historyFilter === 'selected') {
        return (r.segmentId || 'full') === wallSegmentConfig.segmentId;
      }
      return !isFullClimbRun(r);
    });
  }, [runs, currentCategory, historyFilter, wallSegmentConfig.segmentId]);

  const bestForSelectedSegment = useMemo(() => {
    const valid = runs.filter(
      (r) =>
        !r.isFalseStart &&
        r.totalTime > 0 &&
        r.routeCategory === currentCategory &&
        (r.segmentId || 'full') === wallSegmentConfig.segmentId
    );
    if (valid.length === 0) return null;
    return Math.min(...valid.map((r) => r.totalTime));
  }, [runs, currentCategory, wallSegmentConfig.segmentId]);

  const startRestTimer = (seconds: number) => {
    if (restIntervalRef) clearInterval(restIntervalRef);
    setRestSecondsRemaining(seconds);

    const intv = setInterval(() => {
      setRestSecondsRemaining((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(intv);
          playSplitChime();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    setRestIntervalRef(intv);
  };

  const handleToggleSet = (routineId: string, setIndex: number, restSec: number, total: number) => {
    const current = completedSets[routineId] || 0;
    if (setIndex === current + 1) {
      setCompletedSets((prev) => ({ ...prev, [routineId]: setIndex }));
      playSplitChime();
      startRestTimer(restSec);
      if (setIndex === total) {
        setTimeout(() => playFinishFanfare(), 400);
      }
    } else if (setIndex <= current) {
      setCompletedSets((prev) => ({ ...prev, [routineId]: setIndex - 1 }));
    }
  };

  const handleResetSets = (routineId: string) => {
    setCompletedSets((prev) => ({ ...prev, [routineId]: 0 }));
  };

  const handleGenerateAiPlan = async () => {
    setIsGenerating(true);
    try {
      const res = await fetch('/api/ai/generate-workout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetGoal,
          currentPb: idealStats.realPb ? `${idealStats.realPb.toFixed(2)}s` : '5.64s',
          focusArea: wallSegmentConfig.label || 'Start 0-5m',
          sessionsPerWeek: 3,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setAiResult(data.data.programTitle + ': ' + data.data.overview);
      }
    } catch {
      setAiResult(
        pickLang(
          lang,
          'Cílený plán výbušnosti: 3 tréninky týdně se zaměřením na reaktivní odraz z desky a náběh do dyna 9-12.',
          'Targeted power plan: 3 sessions/week focusing on reactive start pad drive and transition into holds 9-12 dyno.',
          'Gezielter Schnellkraft-Plan: 3 Einheiten/Woche mit Fokus auf Startpad-Antritt und Übergang in den 9-12-Dyno.'
        )
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadSegmentVideo = async () => {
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
      a.download = `fifteen_${activeVideoRun.segmentId || 'climb'}_${activeVideoRun.totalTime.toFixed(3)}s.webm`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
    }
  };

  const handleDeleteAttempt = (runId: string) => {
    const updated = deleteRun(runId);
    void deleteVideoFromVault(runId);
    onRunsChanged?.(updated);
    setConfirmDeleteId(null);
    if (activeVideoRun?.id === runId) {
      setActiveVideoRun(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-4 w-full max-w-full overflow-x-hidden">
      {/* Header + Sub-Tabs Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white flex items-center gap-2">
            <Flame className="w-5 h-5 text-red-600 shrink-0" />
            <span>{pickLang(lang, 'Trénink Fifteen', 'Fifteen Training', 'Fifteen Training')}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeSubTab === 'segments'
              ? pickLang(
                  lang,
                  `Úseky na ${isYouthWall ? '10m' : '15m'} stěně · v kameře kalibrujete jen spodní a horní čáru`,
                  `Segments on ${isYouthWall ? '10m' : '15m'} wall · calibrate only bottom and top line in camera`,
                  `Abschnitte an der ${isYouthWall ? '10m' : '15m'}-Wand · nur untere & obere Linie kalibrieren`
                )
              : pickLang(
                  lang,
                  '4 klíčová cvičení pro výbušnost a reakci',
                  '4 key drills for explosive power & reaction',
                  '4 Schlüsselübungen für Explosivkraft & Reaktion'
                )}
          </p>
        </div>

        <div className="flex items-center gap-2 justify-between sm:justify-end">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveSubTab('segments')}
              className={`min-h-[44px] px-3.5 rounded-xl transition-all flex items-center gap-1.5 ${
                activeSubTab === 'segments'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-red-600" />
              <span>{pickLang(lang, 'Trénink úseků', 'Segment Training', 'Abschnitte')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('drills')}
              className={`min-h-[44px] px-3.5 rounded-xl transition-all flex items-center gap-1.5 ${
                activeSubTab === 'drills'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Flame className="w-4 h-4 text-amber-500" />
              <span>{pickLang(lang, 'Silová cvičení', 'Strength Drills', 'Kraftübungen')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAiModal(true);
              if (!aiResult) void handleGenerateAiPlan();
            }}
            className="min-h-[44px] px-3.5 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-red-400" />
            <span className="hidden xs:inline">{pickLang(lang, 'AI Plán', 'AI Plan', 'KI-Plan')}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: SEGMENT TRAINING HUB                                       */}
      {/* ================================================================= */}
      {activeSubTab === 'segments' && (
        <div className="space-y-4">
          {/* Category Switcher (15m vs 10m) & Active Segment Summary */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {([
                  {
                    id: 'adults_15m',
                    label: pickLang(lang, '15m Dospělí', '15m Adults', '15m Erw.'),
                  },
                  { id: 'youth_u15', label: '10m U15' },
                  { id: 'youth_u13', label: '10m U13' },
                ] as const).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onSelectCategory?.(cat.id)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold transition-colors border ${
                      currentCategory === cat.id
                        ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 border-slate-950 dark:border-white'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="text-right">
                <span className="text-[11px] font-bold text-slate-500 block">
                  {pickLang(lang, 'Rekord zvoleného režimu', 'Best in selected mode', 'Rekord im Modus')}
                </span>
                <span className="text-lg font-mono font-black text-red-600 dark:text-red-400 tabular-nums">
                  {bestForSelectedSegment !== null ? `${bestForSelectedSegment.toFixed(3)}s` : '—'}
                </span>
              </div>
            </div>

            {/* Segment Preset Selector Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {presets.map((preset) => {
                const isSelected = wallSegmentConfig.segmentId === preset.segmentId;
                const triggerToShow =
                  isSelected && preset.segmentId === 'custom'
                    ? wallSegmentConfig.startTrigger
                    : preset.defaultTrigger;

                return (
                  <button
                    key={preset.segmentId}
                    type="button"
                    onClick={() => handleChoosePreset(preset)}
                    className={`min-h-[82px] p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-red-50/70 dark:bg-red-950/35 border-red-500 ring-1 ring-red-500/40'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div>
                        <span className="text-xs font-black text-slate-950 dark:text-white block leading-snug">
                          {preset.shortTitle[lang]}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block leading-snug">
                          {preset.description[lang]}
                        </span>
                      </div>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-bold w-full">
                      <span className="font-mono text-slate-500 tabular-nums">{preset.rangeLabel[lang]}</span>
                      <span
                        className={`flex items-center gap-1 ${
                          triggerToShow === 'hand'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {triggerToShow === 'hand' ? (
                          <>
                            <Hand className="w-3.5 h-3.5" />
                            <span>{pickLang(lang, 'Letmo rukou', 'Flying hand', 'Fliegend Hand')}</span>
                          </>
                        ) : (
                          <>
                            <Footprints className="w-3.5 h-3.5" />
                            <span>{pickLang(lang, 'Start nohou', 'Foot start', 'Fußstart')}</span>
                          </>
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Segment Options */}
            {wallSegmentConfig.segmentId === 'custom' && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                    {pickLang(lang, 'Spoušť spodní čáry v kameře', 'Bottom line camera trigger', 'Auslöser untere Kameralinie')}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleCustomTrigger('foot')}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                        wallSegmentConfig.startTrigger === 'foot'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <Footprints className="w-4 h-4" />
                      <span>{pickLang(lang, 'Noha (ze země)', 'Foot (ground)', 'Fuß (Boden)')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCustomTrigger('hand')}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
                        wallSegmentConfig.startTrigger === 'hand'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <Hand className="w-4 h-4" />
                      <span>{pickLang(lang, 'Ruka (letmo)', 'Hand (flying)', 'Hand (fliegend)')}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                    {pickLang(lang, 'Pojmenování úseku (volitelné)', 'Segment name (optional)', 'Abschnittsname (optional)')}
                  </label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => handleCustomTitleChange(e.target.value)}
                    placeholder={pickLang(lang, 'např. Chyt 9–14 nebo Dyno skok', 'e.g. Hold 9–14 or Dyno', 'z. B. Griff 9–14 oder Dyno')}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-red-500"
                  />
                </div>
              </div>
            )}

            {/* Start kliknutím na sluchátko — Headphone Remote Trigger Toggle */}
            <button
              type="button"
              onClick={handleToggleHeadphoneStart}
              aria-pressed={Boolean(wallSegmentConfig.headphoneStart)}
              className={`w-full min-h-[52px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${
                wallSegmentConfig.headphoneStart
                  ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-500 ring-1 ring-emerald-500/30 text-slate-950 dark:text-white'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    wallSegmentConfig.headphoneStart
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  <Headphones className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black leading-snug">
                    {pickLang(
                      lang,
                      'Startování kliknutím na sluchátko',
                      'Start via earbud button click',
                      'Start per Klick am Kopfhörer'
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {pickLang(
                      lang,
                      '1× klepnutí na sluchátko spustí přípravu a odpočet (nebo aktivuje letmý start)',
                      '1 earbud tap triggers walk-in delay & start countdown (or arms flying trigger)',
                      '1× Tippen am Kopfhörer startet Vorlauf & Countdown (bzw. schaltet Linien-Trigger scharf)'
                    )}
                  </div>
                </div>
              </div>
              <span
                className={`min-h-[32px] px-3 rounded-lg text-[11px] font-black flex items-center shrink-0 ${
                  wallSegmentConfig.headphoneStart
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                }`}
              >
                {wallSegmentConfig.headphoneStart
                  ? pickLang(lang, 'ZAP', 'ON', 'AN')
                  : pickLang(lang, 'VYP', 'OFF', 'AUS')}
              </span>
            </button>

            {/* Primary 1-Tap Launch CTA */}
            <button
              type="button"
              onClick={() => onLaunchSegmentTimer?.(wallSegmentConfig)}
              className="w-full min-h-[52px] px-5 py-3 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-black text-sm shadow-lg shadow-red-600/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2.5"
            >
              <Camera className="w-5 h-5" />
              <span>
                {pickLang(
                  lang,
                  `Měřit vybraný úsek kamerou (${activePreset.shortTitle.cs})`,
                  `Time segment with AI camera (${activePreset.shortTitle.en})`,
                  `Abschnitt per KI-Kamera messen (${activePreset.shortTitle.de})`
                )}
              </span>
              {wallSegmentConfig.headphoneStart && <Headphones className="w-4 h-4 text-emerald-200 shrink-0" />}
            </button>
          </div>

          {/* Ideal Segment Sum vs Real Full-Wall PB */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                <h2 className="font-bold text-sm text-slate-950 dark:text-white">
                  {pickLang(
                    lang,
                    `Ideální součet úseků (${isYouthWall ? '10 m' : '15 m'})`,
                    `Ideal Segment Sum (${isYouthWall ? '10 m' : '15 m'})`,
                    `Ideale Abschnittssumme (${isYouthWall ? '10 m' : '15 m'})`
                  )}
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                {pickLang(
                  lang,
                  'Porovnání nejlepších úseků vůči celé cestě',
                  'Best isolated sections vs full-route PB',
                  'Vergleich bester Teilzeiten mit Gesamt-PB'
                )}
              </span>
            </div>

            <div className={`grid gap-2.5 ${idealStats.isYouth ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-5'}`}>
              {idealStats.sectors.map((sec) => (
                <div
                  key={sec.id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
                >
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {pickLang(lang, `Nejlepší ${sec.title}`, `Best ${sec.title}`, `Beste ${sec.title}`)}
                  </span>
                  <span className="text-lg font-mono font-black text-slate-950 dark:text-white tabular-nums mt-0.5 block">
                    {sec.best !== null ? `${sec.best.toFixed(2)}s` : '—'}
                  </span>
                </div>
              ))}

              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 block">
                  {pickLang(lang, 'Ideální součet', 'Ideal Sum', 'Idealsumme')}
                </span>
                <span className="text-lg font-mono font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5 block">
                  {idealStats.idealSum !== null ? `${idealStats.idealSum.toFixed(2)}s` : '—'}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-bold text-slate-500 block">
                  {pickLang(lang, 'Reálné PB celá', 'Real Full PB', 'Echte Gesamt-PB')}
                </span>
                <span className="text-lg font-mono font-black text-red-600 dark:text-red-400 tabular-nums mt-0.5 block">
                  {idealStats.realPb !== null ? `${idealStats.realPb.toFixed(2)}s` : '—'}
                </span>
                {idealStats.idealSum !== null && idealStats.realPb !== null && (
                  <span className="text-[10px] font-mono font-bold text-slate-500 block">
                    {pickLang(lang, 'Rezerva', 'Reserve', 'Reserve')}: {Math.max(0, idealStats.realPb - idealStats.idealSum).toFixed(2)}s
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Segment Attempt History */}
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h2 className="font-bold text-sm text-slate-950 dark:text-white">
                {pickLang(lang, 'Historie pokusů úseků', 'Segment Attempt History', 'Abschnitts-Verlauf')}
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setHistoryFilter('all_segments')}
                  className={`min-h-[36px] px-2.5 rounded-lg transition-colors ${
                    historyFilter === 'all_segments'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {pickLang(lang, 'Všechny úseky', 'All segments', 'Alle Abschnitte')}
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter('selected')}
                  className={`min-h-[36px] px-2.5 rounded-lg transition-colors ${
                    historyFilter === 'selected'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {pickLang(lang, 'Jen zvolený', 'Selected only', 'Nur gewählt')}
                </button>
              </div>
            </div>

            {segmentAttempts.length === 0 ? (
              <div className="py-8 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 text-xs space-y-1">
                <p className="font-bold text-slate-700 dark:text-slate-300">
                  {pickLang(
                    lang,
                    'Zatím žádné změřené pokusy pro tento filtr',
                    'No timed attempts for this filter yet',
                    'Noch keine gemessenen Versuche für diesen Filter'
                  )}
                </p>
                <p>
                  {pickLang(
                    lang,
                    'Vyberte úsek výše a klepněte na „Měřit vybraný úsek kamerou“. Úseky se nepočítají do rekordu celé stěny.',
                    'Choose a segment above and tap “Time segment with AI camera”. Segment runs stay separate from full-wall PRs.',
                    'Oben einen Abschnitt wählen und auf „Abschnitt per KI-Kamera messen“ tippen. Teilzeiten bleiben von Gesamt-PBs getrennt.'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {segmentAttempts.slice(0, 15).map((run) => {
                  const hasVideo = Boolean(run.videoUrl || vaultRunIds.has(run.id));
                  return (
                    <div
                      key={run.id}
                      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-base text-slate-950 dark:text-white tabular-nums">
                            {run.totalTime.toFixed(3)}s
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            {run.segmentLabel || pickLang(lang, 'Celá cesta', 'Full route', 'Komplette Route')}
                          </span>
                          {run.isPersonalBest && (
                            <span className="text-[11px] font-black text-amber-600 dark:text-amber-400">
                              {pickLang(lang, 'PB úseku', 'Segment PB', 'Abschnitts-PB')}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {new Date(run.date).toLocaleDateString()} · {run.climberName || pickLang(lang, 'Lezec', 'Climber', 'Kletterer')}
                          {run.segmentId === '0_10' && run.splits.split1 > 0
                            ? ` · 0–5m: ${run.splits.split1.toFixed(2)}s · 5–10m: ${run.splits.split3.toFixed(2)}s`
                            : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {hasVideo && (
                          <button
                            type="button"
                            onClick={() => setActiveVideoRun(run)}
                            className="min-h-[40px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Video</span>
                          </button>
                        )}
                        {onOpenAnalysis && (
                          <button
                            type="button"
                            onClick={() => onOpenAnalysis(run)}
                            className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-red-500 transition-colors flex items-center gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-red-500" />
                            <span>AI</span>
                          </button>
                        )}
                        {confirmDeleteId === run.id ? (
                          <div className="flex items-center gap-1 bg-red-100 dark:bg-red-950/70 p-1 rounded-xl border border-red-300 dark:border-red-900">
                            <button
                              type="button"
                              onClick={() => handleDeleteAttempt(run.id)}
                              className="min-h-[32px] px-2.5 bg-red-600 text-white rounded-lg text-[11px] font-bold"
                            >
                              {pickLang(lang, 'Smazat', 'Delete', 'Löschen')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[32px] px-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-[11px]"
                            >
                              {pickLang(lang, 'Ne', 'No', 'Nein')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(run.id)}
                            className="min-h-[40px] w-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-red-600 transition-colors"
                            title={pickLang(lang, 'Smazat pokus', 'Delete attempt', 'Versuch löschen')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: EXPLOSIVE STRENGTH DRILLS                                  */}
      {/* ================================================================= */}
      {activeSubTab === 'drills' && (
        <div className="space-y-4">
          {restSecondsRemaining !== null && (
            <div className="sticky top-18 z-30 p-3 sm:p-3.5 rounded-2xl bg-emerald-950 text-emerald-300 border border-emerald-800 flex items-center justify-between shadow-2xl animate-in slide-in-from-top-2">
              <div className="flex items-center gap-2.5">
                <Timer className="w-4 h-4 text-emerald-400 animate-spin" />
                <div>
                  <span className="text-xs font-bold block text-white">
                    {pickLang(lang, 'Pauza mezi sériemi', 'Rest between sets', 'Satzpause')}
                  </span>
                  <span className="text-[11px] text-emerald-400">
                    {pickLang(lang, 'Obnova výbušnosti svalů', 'Muscle ATP-PC recovery', 'Muskel-Regeneration')}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-mono font-black text-white tabular-nums">
                  {restSecondsRemaining}s
                </span>
                <button
                  type="button"
                  onClick={() => setRestSecondsRemaining(null)}
                  className="min-h-[40px] px-3 text-xs bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-bold"
                >
                  {pickLang(lang, 'Přeskočit', 'Skip', 'Überspringen')}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SPEED_ROUTINES.map((routine) => {
              const done = completedSets[routine.id] || 0;
              const isComplete = done >= routine.totalSets;

              return (
                <div
                  key={routine.id}
                  className={`rounded-3xl bg-white dark:bg-slate-900 border transition-all overflow-hidden flex flex-col justify-between shadow-sm ${
                    isComplete
                      ? 'border-emerald-500/80 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="relative h-44 w-full bg-slate-950 overflow-hidden">
                    <img
                      src={routine.image}
                      alt={routine.title[lang]}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 right-3 text-white">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-red-400 block font-mono">
                        {routine.setsLabel[lang]}
                      </span>
                      <h3 className="font-display font-black text-lg leading-tight text-white drop-shadow">
                        {routine.title[lang]}
                      </h3>
                    </div>
                  </div>

                  <div className="p-3.5 sm:p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <div className="flex items-start gap-2">
                        <span className="w-4 h-4 rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <p className="leading-snug">{routine.step1[lang]}</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-4 h-4 rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <p className="leading-snug">{routine.step2[lang]}</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs mb-1.5 font-bold">
                        <span className="text-slate-500">
                          {pickLang(lang, 'Zaznamenat sérii (klepněte):', 'Log set (tap):', 'Satz erfassen (tippen):')}
                        </span>
                        {done > 0 && (
                          <button
                            type="button"
                            onClick={() => handleResetSets(routine.id)}
                            className="text-[10px] text-slate-400 hover:text-red-500 transition-colors flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        {Array.from({ length: routine.totalSets }).map((_, i) => {
                          const setNum = i + 1;
                          const isDone = setNum <= done;
                          return (
                            <button
                              key={setNum}
                              type="button"
                              onClick={() =>
                                handleToggleSet(routine.id, setNum, routine.restSec, routine.totalSets)
                              }
                              className={`min-h-[44px] rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 ${
                                isDone
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : setNum === done + 1
                                  ? 'bg-red-600 text-white animate-pulse shadow-md'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              {isDone ? <Check className="w-3.5 h-3.5" /> : setNum}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Video Coaching Modal for Segment Attempts */}
      {activeVideoRun && (vaultObjectUrl || activeVideoRun.videoUrl) && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-lg w-full p-4 sm:p-5 text-white space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-red-500" />
                <span className="font-bold text-sm tabular-nums">
                  {activeVideoRun.totalTime.toFixed(3)}s · {activeVideoRun.segmentLabel || pickLang(lang, 'Úsek', 'Segment', 'Abschnitt')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideoRun(null)}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:text-white"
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

            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => void handleDownloadSegmentVideo()}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{pickLang(lang, 'Uložit do telefonu', 'Save to phone', 'Auf Handy speichern')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveVideoRun(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold"
              >
                {pickLang(lang, 'Zavřít', 'Close', 'Schließen')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-black text-base text-slate-950 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-red-600" />
                <span>
                  {pickLang(lang, 'AI Doporučení pro trénink', 'AI Training Recommendation', 'KI-Trainingsempfehlung')}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {pickLang(lang, 'Cílový čas:', 'Target time:', 'Zielzeit:')}
                </span>
                <select
                  value={targetGoal}
                  onChange={(e) => setTargetGoal(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold"
                >
                  <option value="Sub 6.0s">Sub 6.0s</option>
                  <option value="Sub 5.5s">Sub 5.5s</option>
                  <option value="Sub 5.0s">
                    {pickLang(lang, 'Sub 5.0s (Světová špička)', 'Sub 5.0s (World class)', 'Sub 5.0s (Weltklasse)')}
                  </option>
                </select>
              </div>

              {isGenerating ? (
                <div className="p-4 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                  <span>{pickLang(lang, 'Sestavuji doporučení...', 'Generating recommendation...', 'Erstelle Empfehlung...')}</span>
                </div>
              ) : (
                aiResult && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 leading-relaxed text-slate-700 dark:text-slate-300">
                    {aiResult}
                  </div>
                )
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="min-h-[40px] px-4 bg-red-600 text-white rounded-xl font-bold text-xs"
              >
                {pickLang(lang, 'Rozumím', 'Got it', 'Verstanden')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
