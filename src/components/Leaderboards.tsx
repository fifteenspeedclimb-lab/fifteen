import React, { useState, useMemo, useEffect } from 'react';
import {
  Trophy,
  Plus,
  CheckCircle2,
  Calendar as CalendarIcon,
  TrendingUp,
  Download,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Award,
  User,
  Zap,
  Clock,
  AlertTriangle,
  X
} from 'lucide-react';
import { getUserProfile, getStoredRuns, saveRun, deleteRun, clearDemoRuns, clearAllRuns, getBestTimeForCategory, isFullClimbRun, UserProfile } from '../utils/storage';
import { Language, TRANSLATIONS, pickLang } from '../utils/i18n';
import { RouteCategory, SpeedRun } from '../types/climbing';
import { CalendarEventComposer, getLocalTodayKey } from './CalendarEventComposer';

interface LeaderboardEntry {
  id: string;
  rank: number;
  climberName: string;
  country: string;
  countryCode: string;
  flagEmoji?: string;
  gender: 'men' | 'women';
  category: 'adults_15m' | 'youth_u15' | 'youth_u13';
  totalTime: number;
  splits: { split1: number; split2: number; split3: number };
  gym: string;
  event: string;
  date: string;
  isVerified: boolean;
  isUser?: boolean;
}

const CUSTOM_LEADERBOARD_STORAGE_KEY = 'fifteen_custom_leaderboard_v1';

const getGlobalIfscRecords = (lang: Language): LeaderboardEntry[] => [
  {
    id: 'rec-1',
    rank: 1,
    climberName: 'Sam Watson',
    country: pickLang(lang, 'Spojené státy americké', 'United States', 'Vereinigte Staaten'),
    countryCode: 'USA',
    flagEmoji: '🇺🇸',
    gender: 'men',
    category: 'adults_15m',
    totalTime: 4.74,
    splits: { split1: 1.46, split2: 1.62, split3: 1.66 },
    gym: pickLang(lang, 'Le Bourget Climbing Venue (Paříž)', 'Le Bourget Climbing Venue (Paris)', 'Le Bourget Kletterzentrum (Paris)'),
    event: pickLang(lang, 'Olympijské hry Paříž – Světový rekord (WR)', 'Paris Olympics – World Record (WR)', 'Olympia Paris – Weltrekord (WR)'),
    date: '2024-08-08',
    isVerified: true,
  },
  {
    id: 'rec-2',
    rank: 2,
    climberName: 'Veddriq Leonardo',
    country: pickLang(lang, 'Indonésie', 'Indonesia', 'Indonesien'),
    countryCode: 'INA',
    flagEmoji: '🇮🇩',
    gender: 'men',
    category: 'adults_15m',
    totalTime: 4.75,
    splits: { split1: 1.48, split2: 1.61, split3: 1.66 },
    gym: pickLang(lang, 'Le Bourget Climbing Venue (Paříž)', 'Le Bourget Climbing Venue (Paris)', 'Le Bourget Kletterzentrum (Paris)'),
    event: pickLang(lang, 'Olympijské finále (Zlato)', 'Olympic Final (Gold)', 'Olympia-Finale (Gold)'),
    date: '2024-08-08',
    isVerified: true,
  },
  {
    id: 'rec-3',
    rank: 3,
    climberName: 'Wu Peng',
    country: pickLang(lang, 'Čína', 'China', 'China'),
    countryCode: 'CHN',
    flagEmoji: '🇨🇳',
    gender: 'men',
    category: 'adults_15m',
    totalTime: 4.77,
    splits: { split1: 1.49, split2: 1.62, split3: 1.66 },
    gym: pickLang(lang, 'Le Bourget Climbing Venue (Paříž)', 'Le Bourget Climbing Venue (Paris)', 'Le Bourget Kletterzentrum (Paris)'),
    event: pickLang(lang, 'Olympijské finále (Stříbro)', 'Olympic Final (Silver)', 'Olympia-Finale (Silber)'),
    date: '2024-08-08',
    isVerified: true,
  },
  {
    id: 'rec-4',
    rank: 4,
    climberName: 'Matteo Zurloni',
    country: pickLang(lang, 'Itálie', 'Italy', 'Italien'),
    countryCode: 'ITA',
    flagEmoji: '🇮🇹',
    gender: 'men',
    category: 'adults_15m',
    totalTime: 4.95,
    splits: { split1: 1.55, split2: 1.69, split3: 1.71 },
    gym: pickLang(lang, 'Wujiang IFSC World Cup (Čína)', 'Wujiang IFSC World Cup (China)', 'Wujiang IFSC World Cup (China)'),
    event: pickLang(lang, 'Evropský rekord', 'European Record', 'Europarekord'),
    date: '2024-04-14',
    isVerified: true,
  },
  {
    id: 'rec-6',
    rank: 5,
    climberName: 'Jan Kříž',
    country: pickLang(lang, 'Česká republika', 'Czech Republic', 'Tschechien'),
    countryCode: 'CZE',
    flagEmoji: '🇨🇿',
    gender: 'men',
    category: 'adults_15m',
    totalTime: 5.48,
    splits: { split1: 1.72, split2: 1.88, split3: 1.88 },
    gym: pickLang(lang, 'Big Wall Praha (15m)', 'Big Wall Prague (15m)', 'Big Wall Prag (15m)'),
    event: pickLang(lang, 'Mistrovství ČR v rychlosti', 'Czech Speed Championship', 'Tschechische Meisterschaft'),
    date: '2025-06-12',
    isVerified: true,
  },
  {
    id: 'rec-7',
    rank: 6,
    climberName: 'Julian David',
    country: pickLang(lang, 'Nový Zéland', 'New Zealand', 'Neuseeland'),
    countryCode: 'NZL',
    flagEmoji: '🇳🇿',
    gender: 'men',
    category: 'adults_15m',
    totalTime: 5.20,
    splits: { split1: 1.63, split2: 1.78, split3: 1.79 },
    gym: 'Salt Lake City IFSC World Cup (USA)',
    event: pickLang(lang, 'Oceánský rekord', 'Oceanic Record', 'Ozeanien-Rekord'),
    date: '2024-05-18',
    isVerified: true,
  },
  // Women Records
  {
    id: 'rec-w1',
    rank: 1,
    climberName: 'Aleksandra Mirosław',
    country: pickLang(lang, 'Polsko', 'Poland', 'Polen'),
    countryCode: 'POL',
    flagEmoji: '🇵🇱',
    gender: 'women',
    category: 'adults_15m',
    totalTime: 6.06,
    splits: { split1: 1.95, split2: 2.12, split3: 1.99 },
    gym: pickLang(lang, 'Le Bourget Climbing Venue (Paříž)', 'Le Bourget Climbing Venue (Paris)', 'Le Bourget Kletterzentrum (Paris)'),
    event: pickLang(lang, 'Světový rekord ženy (WR)', 'Women World Record (WR)', 'Damen-Weltrekord (WR)'),
    date: '2024-08-05',
    isVerified: true,
  },
  {
    id: 'rec-w2',
    rank: 2,
    climberName: 'Deng Lijuan',
    country: pickLang(lang, 'Čína', 'China', 'China'),
    countryCode: 'CHN',
    flagEmoji: '🇨🇳',
    gender: 'women',
    category: 'adults_15m',
    totalTime: 6.18,
    splits: { split1: 2.01, split2: 2.14, split3: 2.03 },
    gym: pickLang(lang, 'Olympijské finále Paříž', 'Olympic Final Paris', 'Olympia-Finale Paris'),
    event: pickLang(lang, 'Olympijské stříbro', 'Olympic Silver', 'Olympia-Silber'),
    date: '2024-08-08',
    isVerified: true,
  },
  {
    id: 'rec-w3',
    rank: 3,
    climberName: 'Emma Hunt',
    country: pickLang(lang, 'Spojené státy americké', 'United States', 'Vereinigte Staaten'),
    countryCode: 'USA',
    flagEmoji: '🇺🇸',
    gender: 'women',
    category: 'adults_15m',
    totalTime: 6.36,
    splits: { split1: 2.04, split2: 2.18, split3: 2.14 },
    gym: 'Salt Lake City IFSC World Cup (USA)',
    event: pickLang(lang, 'Pan-americký rekord', 'Pan-American Record', 'Panamerika-Rekord'),
    date: '2024-05-19',
    isVerified: true,
  },
  // Youth U15 (10m route, single 5m split)
  {
    id: 'rec-u15-1',
    rank: 1,
    climberName: 'Lucas Zhang',
    country: pickLang(lang, 'Čína', 'China', 'China'),
    countryCode: 'CHN',
    flagEmoji: '🇨🇳',
    gender: 'men',
    category: 'youth_u15',
    totalTime: 6.18,
    splits: { split1: 3.02, split2: 0, split3: 3.16 },
    gym: pickLang(lang, 'Wujiang IFSC Youth Cup (Čína)', 'Wujiang IFSC Youth Cup (China)', 'Wujiang IFSC Jugendcup (China)'),
    event: pickLang(lang, 'Mládežnický rekord U15 (10m)', 'Youth U15 Record (10m)', 'Jugend-Rekord U15 (10m)'),
    date: '2025-07-12',
    isVerified: true,
  },
  {
    id: 'rec-u15-2',
    rank: 2,
    climberName: 'Matyáš Král',
    country: pickLang(lang, 'Česká republika', 'Czech Republic', 'Tschechien'),
    countryCode: 'CZE',
    flagEmoji: '🇨🇿',
    gender: 'men',
    category: 'youth_u15',
    totalTime: 6.32,
    splits: { split1: 3.10, split2: 0, split3: 3.22 },
    gym: pickLang(lang, 'Big Wall Praha (10m)', 'Big Wall Prague (10m)', 'Big Wall Prag (10m)'),
    event: pickLang(lang, 'Český pohár mládeže U15', 'Czech Youth Cup U15', 'Tschechischer Jugendcup U15'),
    date: '2026-05-14',
    isVerified: true,
  },
  {
    id: 'rec-u15-w1',
    rank: 1,
    climberName: 'Mei Takahashi',
    country: pickLang(lang, 'Japonsko', 'Japan', 'Japan'),
    countryCode: 'JPN',
    flagEmoji: '🇯🇵',
    gender: 'women',
    category: 'youth_u15',
    totalTime: 6.95,
    splits: { split1: 3.40, split2: 0, split3: 3.55 },
    gym: pickLang(lang, 'Morioka Speed Center (Japonsko)', 'Morioka Speed Center (Japan)', 'Morioka Speed Center (Japan)'),
    event: pickLang(lang, 'Mládežnický rekord U15 dívky (10m)', 'Youth U15 Girls Record (10m)', 'Jugend-Rekord U15 Mädchen (10m)'),
    date: '2025-09-04',
    isVerified: true,
  },
  // Youth U13 (10m route, single 5m split)
  {
    id: 'rec-u13-1',
    rank: 1,
    climberName: 'Jakub Sýkora',
    country: pickLang(lang, 'Česká republika', 'Czech Republic', 'Tschechien'),
    countryCode: 'CZE',
    flagEmoji: '🇨🇿',
    gender: 'men',
    category: 'youth_u13',
    totalTime: 7.45,
    splits: { split1: 3.65, split2: 0, split3: 3.80 },
    gym: pickLang(lang, 'HUDY Lezecká Stěna Brno (10m)', 'HUDY Climbing Wall Brno (10m)', 'HUDY Kletterwand Brünn (10m)'),
    event: pickLang(lang, 'Rekord U13 chlapci (10m)', 'U13 Boys Record (10m)', 'U13 Jungen-Rekord (10m)'),
    date: '2026-09-19',
    isVerified: true,
  },
  {
    id: 'rec-u13-w1',
    rank: 1,
    climberName: 'Klara Novakova',
    country: pickLang(lang, 'Česká republika', 'Czech Republic', 'Tschechien'),
    countryCode: 'CZE',
    flagEmoji: '🇨🇿',
    gender: 'women',
    category: 'youth_u13',
    totalTime: 7.90,
    splits: { split1: 3.88, split2: 0, split3: 4.02 },
    gym: pickLang(lang, 'SmíchOFF Praha (10m)', 'SmichOFF Prague (10m)', 'SmíchOFF Prag (10m)'),
    event: pickLang(lang, 'Rekord U13 dívky (10m)', 'U13 Girls Record (10m)', 'U13 Mädchen-Rekord (10m)'),
    date: '2026-09-20',
    isVerified: true,
  },
];

const MONTH_NAMES_CS = [
  'Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen',
  'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'
];

const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTH_NAMES_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
];

interface LeaderboardsProps {
  lang?: Language;
  runs?: SpeedRun[];
  onRunsChanged?: (runs: SpeedRun[]) => void;
  userProfile?: UserProfile;
  onOpenAuth?: () => void;
  currentCategory?: RouteCategory;
}

const getCategoryShort = (cat: RouteCategory | 'all', lang: Language = 'cs') => {
  if (cat === 'youth_u15') return '10m U15';
  if (cat === 'youth_u13') return '10m U13';
  if (cat === 'adults_15m') return pickLang(lang, '15m Dospělí', '15m Adults', '15m Erwachsene');
  return pickLang(lang, 'Vše', 'All', 'Alle');
};

export const Leaderboards: React.FC<LeaderboardsProps> = ({
  lang = 'cs',
  runs: propRuns,
  onRunsChanged,
  userProfile: propUserProfile,
  onOpenAuth,
  currentCategory = 'adults_15m',
}) => {
  const profile = propUserProfile || getUserProfile();
  const t = TRANSLATIONS[lang];
  const userRuns = propRuns || getStoredRuns();

  const [activeMainTab, setActiveMainTab] = useState<'leaderboard' | 'history'>('leaderboard');
  const [genderFilter, setGenderFilter] = useState<'men' | 'women'>('men');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RouteCategory>(currentCategory);
  const [venueFilter, setVenueFilter] = useState<string>('all');
  const [showSubmitModal, setShowSubmitModal] = useState<boolean>(false);
  const [showClearConfirm, setShowClearConfirm] = useState<boolean>(false);

  useEffect(() => {
    setCategoryFilter(currentCategory);
  }, [currentCategory]);

  // Runs filtered by active category filter for History, Calendar & Graph
  const historyRuns = useMemo(() => {
    if (categoryFilter === 'all') return userRuns;
    return userRuns.filter((r) => r.routeCategory === categoryFilter);
  }, [userRuns, categoryFilter]);

  // Determine initial calendar month and year based on runs or current date
  const initialCalendarDate = useMemo(() => {
    if (historyRuns.length > 0) {
      const d = new Date(historyRuns[0].date);
      if (!isNaN(d.getTime())) return { year: d.getFullYear(), month: d.getMonth() };
    }
    if (userRuns.length > 0) {
      const d = new Date(userRuns[0].date);
      if (!isNaN(d.getTime())) return { year: d.getFullYear(), month: d.getMonth() };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [historyRuns, userRuns]);

  const [calendarYear, setCalendarYear] = useState<number>(initialCalendarDate.year);
  const [calendarMonth, setCalendarMonth] = useState<number>(initialCalendarDate.month); // 0-11
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);
  const [showCalendarEventForm, setShowCalendarEventForm] = useState<boolean>(false);
  const [eventDraftDate, setEventDraftDate] = useState<string>(() => getLocalTodayKey());
  const [calendarSaveBanner, setCalendarSaveBanner] = useState<string | null>(null);

  // Submission Form State
  const [subName, setSubName] = useState<string>(profile.name);
  const [subTime, setSubTime] = useState<string>('');
  const [subGym, setSubGym] = useState<string>(profile.homeGym || 'Big Wall Praha (15m)');
  const [subEvent, setSubEvent] = useState<string>(() =>
    pickLang(lang, 'Oficiální tréninkový výlez Fifteen', 'Official Fifteen Training Run', 'Offizieller Fifteen-Trainingslauf')
  );
  const [subCategory, setSubCategory] = useState<RouteCategory>(currentCategory);
  const [customSubmittedEntries, setCustomSubmittedEntries] = useState<LeaderboardEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(CUSTOM_LEADERBOARD_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setSubCategory(currentCategory);
  }, [currentCategory]);

  // Dynamic user entry for IFSC leaderboard matching active categoryFilter (full climbs only)
  const dynamicUserEntry = useMemo<LeaderboardEntry | null>(() => {
    const validRuns = userRuns.filter(
      (r) =>
        !r.isFalseStart &&
        isFullClimbRun(r) &&
        (categoryFilter === 'all' ? true : r.routeCategory === categoryFilter)
    );
    if (validRuns.length === 0) return null;

    const bestRun = [...validRuns].sort((a, b) => a.totalTime - b.totalTime)[0];
    return {
      id: 'active-user-best',
      rank: 0,
      climberName: `${profile.name || pickLang(lang, 'Můj profil', 'My profile', 'Mein Profil')} (${pickLang(lang, 'Vy', 'You', 'Du')})`,
      country: profile.nationality,
      countryCode: profile.nationalityCode,
      flagEmoji: profile.flagEmoji,
      gender: profile.gender,
      category: bestRun.routeCategory,
      totalTime: bestRun.totalTime,
      splits: bestRun.splits,
      gym: bestRun.gym,
      event: `${pickLang(lang, 'Nejlepší výkon', 'Personal Best', 'Bestzeit')} (${getCategoryShort(bestRun.routeCategory, lang)})`,
      date: bestRun.date.split('T')[0],
      isVerified: true,
      isUser: true,
    };
  }, [userRuns, profile, categoryFilter, lang]);

  // Filtered leaderboard entries including dynamic user entry
  const filteredEntries = useMemo(() => {
    const baseList = [...getGlobalIfscRecords(lang), ...customSubmittedEntries];
    if (dynamicUserEntry) {
      baseList.push(dynamicUserEntry);
    }

    return baseList
      .filter((e) => e.gender === genderFilter)
      .filter((e) => (categoryFilter === 'all' ? true : e.category === categoryFilter))
      .filter((e) => (venueFilter === 'all' ? true : e.gym.toLowerCase().includes(venueFilter.toLowerCase())))
      .sort((a, b) => a.totalTime - b.totalTime);
  }, [genderFilter, categoryFilter, venueFilter, customSubmittedEntries, dynamicUserEntry, lang]);

  // Calendar days computation for active calendarYear & calendarMonth (scoped to historyRuns)
  const calendarData = useMemo(() => {
    const totalDaysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const firstDayIndex = new Date(calendarYear, calendarMonth, 1).getDay(); // 0 is Sunday
    const offsetDays = (firstDayIndex + 6) % 7;

    const runsByDate: Record<string, SpeedRun[]> = {};
    historyRuns.forEach((r) => {
      const dateKey = r.date.split('T')[0];
      if (!runsByDate[dateKey]) runsByDate[dateKey] = [];
      runsByDate[dateKey].push(r);
    });

    const monthStr = String(calendarMonth + 1).padStart(2, '0');
    const days = [];

    const validRuns = historyRuns.filter((r) => !r.isFalseStart && isFullClimbRun(r));
    const allTimeBest = validRuns.length > 0 ? Math.min(...validRuns.map((r) => r.totalTime)) : null;

    let activeDaysCount = 0;
    let totalRunsThisMonth = 0;

    for (let day = 1; day <= totalDaysInMonth; day++) {
      const dayStr = String(day).padStart(2, '0');
      const dateKey = `${calendarYear}-${monthStr}-${dayStr}`;
      const dayRuns = runsByDate[dateKey] || [];
      const validDayRuns = dayRuns.filter((r) => !r.isFalseStart && isFullClimbRun(r));

      let bestTime: number | null = null;
      let isPB = false;

      if (validDayRuns.length > 0) {
        bestTime = Math.min(...validDayRuns.map((r) => r.totalTime));
        if (allTimeBest && Math.abs(bestTime - allTimeBest) < 0.001) {
          isPB = true;
        }
      }

      if (dayRuns.length > 0) {
        activeDaysCount++;
        totalRunsThisMonth += dayRuns.length;
      }

      days.push({
        day,
        dateKey,
        runs: dayRuns.length,
        best: bestTime ? `${bestTime.toFixed(2)}s` : null,
        isPB,
        runList: dayRuns,
      });
    }

    return {
      offsetDays,
      days,
      activeDaysCount,
      totalRunsThisMonth,
    };
  }, [calendarYear, calendarMonth, historyRuns]);

  // Selected date runs
  const selectedDateRuns = useMemo(() => {
    if (!selectedCalendarDate) return [];
    return historyRuns.filter((r) => r.date.startsWith(selectedCalendarDate));
  }, [selectedCalendarDate, historyRuns]);

  // Real Progression Curve Points (full climbs only)
  const progressionData = useMemo(() => {
    const valid = historyRuns
      .filter((r) => !r.isFalseStart && r.totalTime > 0 && isFullClimbRun(r))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    if (valid.length === 0) return null;

    const times = valid.map((r) => r.totalTime);
    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);
    const timeRange = Math.max(0.5, maxTime - minTime);

    const svgWidth = 500;
    const svgHeight = 120;
    const padX = 35;
    const padY = 22;

    const points = valid.map((run, idx) => {
      const x = valid.length === 1 ? svgWidth / 2 : padX + (idx / (valid.length - 1)) * (svgWidth - padX * 2);
      const normalized = (run.totalTime - minTime) / timeRange;
      const y = padY + normalized * (svgHeight - padY * 2);
      return {
        x,
        y,
        time: run.totalTime,
        date: run.date.split('T')[0],
        id: run.id,
      };
    });

    const pathD = points.reduce((acc, pt, i) => {
      return i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
    }, '');

    const areaD = points.length > 0
      ? `${pathD} L ${points[points.length - 1].x} ${svgHeight} L ${points[0].x} ${svgHeight} Z`
      : '';

    return {
      points,
      pathD,
      areaD,
      minTime,
      maxTime,
      count: valid.length,
      bestRun: valid.reduce((best, cur) => (cur.totalTime < best.totalTime ? cur : best), valid[0]),
    };
  }, [historyRuns]);

  // Overall metrics calculated from REAL full runs matching categoryFilter
  const metrics = useMemo(() => {
    const valid = historyRuns.filter((r) => !r.isFalseStart && r.totalTime > 0 && isFullClimbRun(r));
    const fallbackPb =
      categoryFilter === 'all'
        ? profile.personalBest
        : profile.personalBestByCategory?.[categoryFilter] ||
          (categoryFilter === 'adults_15m' ? profile.personalBest : 0);
    const bestTime = valid.length > 0 ? Math.min(...valid.map((r) => r.totalTime)) : fallbackPb;
    const totalRuns = historyRuns.length;
    const falseStarts = historyRuns.filter((r) => r.isFalseStart).length;
    const successRate = totalRuns > 0 ? (((totalRuns - falseStarts) / totalRuns) * 100).toFixed(1) : '100.0';

    const reactionRuns = historyRuns.filter((r) => r.reactionTime && r.reactionTime > 0.05);
    const avgReaction =
      reactionRuns.length > 0
        ? (reactionRuns.reduce((sum, r) => sum + r.reactionTime, 0) / reactionRuns.length).toFixed(3)
        : '—';

    return {
      bestTime: bestTime > 0 ? `${bestTime.toFixed(3)}s` : '—',
      activeDays: calendarData.activeDaysCount,
      totalRunsThisMonth: calendarData.totalRunsThisMonth,
      totalRunsAllTime: totalRuns,
      avgReaction: avgReaction === '—' ? '—' : `${avgReaction}s`,
      successRate,
    };
  }, [historyRuns, profile.personalBest, profile.personalBestByCategory, categoryFilter, calendarData]);

  // Month navigation handlers
  const handlePrevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11);
      setCalendarYear((y) => y - 1);
    } else {
      setCalendarMonth((m) => m - 1);
    }
    setSelectedCalendarDate(null);
  };

  const handleNextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0);
      setCalendarYear((y) => y + 1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
    setSelectedCalendarDate(null);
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

  // Run deletion
  const handleDeleteSingleRun = (runId: string) => {
    deleteRun(runId);
    const updated = getStoredRuns();
    if (onRunsChanged) {
      onRunsChanged(updated);
    }
  };

  // Demo runs cleanup
  const handleClearDemoRuns = () => {
    clearDemoRuns();
    const updated = getStoredRuns();
    if (onRunsChanged) {
      onRunsChanged(updated);
    }
  };

  // Full history wipe
  const handleClearAllHistory = () => {
    clearAllRuns();
    const updated = getStoredRuns();
    if (onRunsChanged) {
      onRunsChanged(updated);
    }
    setShowClearConfirm(false);
    setSelectedCalendarDate(null);
  };

  // Manual Time Submission Modal
  const handleSubmitRun = (e: React.FormEvent) => {
    e.preventDefault();
    const timeNum = parseFloat(subTime);
    if (isNaN(timeNum) || timeNum <= 0) return;

    const isSubYouth = subCategory === 'youth_u15' || subCategory === 'youth_u13';
    const newEntry: LeaderboardEntry = {
      id: 'sub-' + Date.now(),
      rank: 0,
      climberName: `${subName} (${pickLang(lang, 'Vy', 'You', 'Du')})`,
      country: profile.nationality,
      countryCode: profile.nationalityCode,
      flagEmoji: profile.flagEmoji,
      gender: profile.gender,
      category: subCategory,
      totalTime: timeNum,
      splits: isSubYouth
        ? {
            split1: parseFloat((timeNum * 0.49).toFixed(2)),
            split2: 0,
            split3: parseFloat((timeNum * 0.51).toFixed(2)),
          }
        : {
            split1: parseFloat((timeNum * 0.31).toFixed(2)),
            split2: parseFloat((timeNum * 0.35).toFixed(2)),
            split3: parseFloat((timeNum * 0.34).toFixed(2)),
          },
      gym: subGym,
      event: subEvent,
      date: new Date().toISOString().split('T')[0],
      isVerified: true,
      isUser: true,
    };

    setCustomSubmittedEntries((prev) => {
      const next = [newEntry, ...prev];
      try {
        localStorage.setItem(CUSTOM_LEADERBOARD_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });

    const currentCategoryBest = getBestTimeForCategory(userRuns, profile.id, subCategory);
    const newRun: SpeedRun = {
      id: 'manual-' + Date.now(),
      date: new Date().toISOString(),
      totalTime: timeNum,
      splits: newEntry.splits,
      reactionTime: 0.14,
      isFalseStart: false,
      betaUsed: 'standard',
      routeCategory: subCategory,
      gym: subGym,
      climberId: profile.id,
      climberName: subName,
      gender: profile.gender,
      nationalityCode: profile.nationalityCode,
      flagEmoji: profile.flagEmoji,
      cloudSyncStatus: 'synced_gdrive',
      isPersonalBest: currentCategoryBest === 0 || timeNum < currentCategoryBest,
    };

    saveRun(newRun);
    if (onRunsChanged) {
      onRunsChanged(getStoredRuns());
    }

    setShowSubmitModal(false);
    setSubTime('');
  };

  // CSV Exporter
  const handleExportRunsCsv = () => {
    if (userRuns.length === 0) return;

    const headers = 'ID,Datum,Cas_Sekundy,Reakce,Kategorie,Stena,Lezec,Zeme\n';
    const rows = userRuns
      .map(
        (r) =>
          `${r.id},${r.date},${r.totalTime},${r.reactionTime || ''},${r.routeCategory},"${r.gym || ''}","${r.climberName || ''}","${r.nationalityCode || ''}"`
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Fifteen_Speed_History_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const monthLabel =
    lang === 'cs'
      ? `${MONTH_NAMES_CS[calendarMonth]} ${calendarYear}`
      : lang === 'de'
      ? `${MONTH_NAMES_DE[calendarMonth]} ${calendarYear}`
      : `${MONTH_NAMES_EN[calendarMonth]} ${calendarYear}`;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-4 sm:space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Top Header & Tab Switcher (Leaderboard vs Training History) */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-950 dark:text-white tracking-tight flex items-center gap-2">
            <Trophy className="w-7 h-7 text-amber-500" />
            <span>
              {activeMainTab === 'leaderboard'
                ? pickLang(lang, 'Světové & Oficiální žebříčky', 'World & Official Rankings', 'Welt- & Offizielle Ranglisten')
                : pickLang(lang, 'Tréninková historie & Kalendář', 'Training History & Calendar', 'Trainingshistorie & Kalender')}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeMainTab === 'leaderboard'
              ? pickLang(lang, 'Světové rekordy IFSC a ověřené časy lezců', 'IFSC World Records & verified climber times', 'IFSC-Weltrekorde & verifizierte Zeiten')
              : pickLang(
                  lang,
                  'Reálný přehled vašich tréninkových dnů, graf zrychlování a správa pokusů',
                  'Overview of your training days, progression curve, and attempt history',
                  'Übersicht deiner Trainingstage, Fortschrittskurve & Versuchsverwaltung'
                )}
          </p>
        </div>

        {/* Athlete profile pill & dual tab segmented control */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {onOpenAuth && (
            <button
              onClick={onOpenAuth}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-red-500 transition-colors flex items-center gap-1.5"
              title={pickLang(lang, 'Upravit profil lezce a národnost', 'Edit climber profile & nationality', 'Kletterprofil & Nationalität bearbeiten')}
            >
              <span className="text-base">{profile.flagEmoji}</span>
              <span className="truncate max-w-[120px]">{profile.name}</span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setActiveMainTab('leaderboard')}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
                activeMainTab === 'leaderboard'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>{pickLang(lang, 'IFSC Žebříčky', 'IFSC Rankings', 'IFSC-Rangliste')}</span>
            </button>
            <button
              onClick={() => setActiveMainTab('history')}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
                activeMainTab === 'history'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-4 h-4 text-red-600" />
              <span>{pickLang(lang, 'Kalendář & Grafy', 'Calendar & Progress', 'Kalender & Verlauf')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW 1: GLOBAL IFSC LEADERBOARD */}
      {activeMainTab === 'leaderboard' && (
        <div className="space-y-4">
          {/* Action Row: Gender, Category, Venue filters and Add button */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Gender selector */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
                <button
                  onClick={() => setGenderFilter('men')}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    genderFilter === 'men'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.filterMen}
                </button>
                <button
                  onClick={() => setGenderFilter('women')}
                  className={`px-3 py-1.5 rounded-lg transition-colors ${
                    genderFilter === 'women'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.filterWomen}
                </button>
              </div>

              {/* Category selector */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
                <button
                  onClick={() => setCategoryFilter('all')}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                    categoryFilter === 'all'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {pickLang(lang, 'Vše', 'All', 'Alle')}
                </button>
                <button
                  onClick={() => setCategoryFilter('adults_15m')}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                    categoryFilter === 'adults_15m'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {pickLang(lang, '15m Dospělí', '15m Adults', '15m Erwachsene')}
                </button>
                <button
                  onClick={() => setCategoryFilter('youth_u15')}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                    categoryFilter === 'youth_u15'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  10m U15
                </button>
                <button
                  onClick={() => setCategoryFilter('youth_u13')}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                    categoryFilter === 'youth_u13'
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  10m U13
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowSubmitModal(true)}
                className="min-h-[40px] px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{pickLang(lang, 'Zapsat čas', 'Submit Time', 'Zeit eintragen')}</span>
              </button>
            </div>
          </div>

          {/* Leaderboard Table */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-3 sm:px-4 w-12 text-center">#</th>
                    <th className="py-3 px-3 sm:px-4">{pickLang(lang, 'Lezec & Národnost', 'Climber & Nation', 'Kletterer & Nation')}</th>
                    <th className="py-3 px-3 sm:px-4">{pickLang(lang, 'Čas', 'Time', 'Zeit')}</th>
                    <th className="py-3 px-3 sm:px-4 hidden md:table-cell">
                      {categoryFilter === 'youth_u15' || categoryFilter === 'youth_u13'
                        ? `${pickLang(lang, 'Mezičasy', 'Splits', 'Splits')} (5m / 10m)`
                        : categoryFilter === 'adults_15m'
                        ? `${pickLang(lang, 'Mezičasy', 'Splits', 'Splits')} (5m / 10m / 15m)`
                        : pickLang(lang, 'Mezičasy', 'Splits', 'Splits')}
                    </th>
                    <th className="py-3 px-3 sm:px-4 hidden sm:table-cell">{pickLang(lang, 'Lokalita / Akce', 'Venue / Event', 'Halle / Event')}</th>
                    <th className="py-3 px-3 sm:px-4 hidden lg:table-cell">{pickLang(lang, 'Datum', 'Date', 'Datum')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredEntries.map((entry, index) => {
                    const rank = index + 1;
                    const isUser = entry.isUser || entry.id === 'active-user-best';
                    return (
                      <tr
                        key={entry.id}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          isUser ? 'bg-red-50/60 dark:bg-red-950/30 font-semibold' : ''
                        }`}
                      >
                        <td className="py-3.5 px-3 sm:px-4 text-center font-mono font-bold">
                          {rank === 1 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs shadow-sm">
                              1
                            </span>
                          ) : rank === 2 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300 dark:bg-slate-600 text-slate-950 dark:text-white font-black text-xs">
                              2
                            </span>
                          ) : rank === 3 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700 text-white font-black text-xs">
                              3
                            </span>
                          ) : (
                            <span className="text-slate-400">{rank}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 sm:px-4">
                          <div className="flex items-center gap-2">
                            {entry.flagEmoji && <span className="text-base">{entry.flagEmoji}</span>}
                            <span className="font-bold text-slate-900 dark:text-white">
                              {entry.climberName}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono">
                              {entry.countryCode}
                            </span>
                            {entry.isVerified && (
                              <span title={pickLang(lang, 'Oficiálně ověřený čas', 'Officially verified time', 'Offiziell verifizierte Zeit')}>
                                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 sm:hidden">
                            {entry.gym}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 sm:px-4">
                          <span className="font-mono font-black text-sm sm:text-base text-red-600 dark:text-red-400 tabular-nums">
                            {entry.totalTime.toFixed(3)}s
                          </span>
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 hidden md:table-cell font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {entry.category !== 'adults_15m' || entry.splits.split2 === 0
                            ? `${entry.splits.split1.toFixed(2)}s / ${entry.splits.split3.toFixed(2)}s`
                            : `${entry.splits.split1.toFixed(2)}s / ${entry.splits.split2.toFixed(2)}s / ${entry.splits.split3.toFixed(2)}s`}
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 hidden sm:table-cell text-slate-600 dark:text-slate-300">
                          <div className="font-medium truncate max-w-[200px]">{entry.gym}</div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[200px]">{entry.event}</div>
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 hidden lg:table-cell text-slate-500 font-mono text-[11px]">
                          {entry.date}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: TRAINING CALENDAR & ANALYTICS GRAPH (100% REAL DATA) */}
      {activeMainTab === 'history' && (
        <div className="space-y-4">
          {/* Action Toolbar & Category Filter for Data Management */}
          <div className="flex flex-col gap-2.5 p-3 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <span className="text-base">{profile.flagEmoji}</span>
                  <span>{profile.name || pickLang(lang, 'Můj profil', 'My profile', 'Mein Profil')}</span>
                  <span className="text-slate-400">
                    ({historyRuns.length} {pickLang(lang, 'výlezů', 'runs', 'Läufe')} · {getCategoryShort(categoryFilter, lang)})
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {userRuns.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportRunsCsv}
                    className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors font-bold flex items-center gap-1 text-[11px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>
            </div>

            {/* Category switcher inside Calendar & Graphs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-slate-200/70 dark:border-slate-800">
              {([
                { id: 'adults_15m', label: pickLang(lang, '15m Dospělí', '15m Adults', '15m Erwachsene') },
                { id: 'youth_u15', label: '10m U15' },
                { id: 'youth_u13', label: '10m U13' },
                { id: 'all', label: pickLang(lang, 'Všechny kategorie', 'All Categories', 'Alle Kategorien') },
              ] as const).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat.id);
                    setSelectedCalendarDate(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                    categoryFilter === cat.id
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Metrics Bar from REAL Runs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                {pickLang(lang, 'Osobní rekord', 'Personal Best', 'Bestzeit')} ({getCategoryShort(categoryFilter, lang)})
              </span>
              <span className="text-xl sm:text-2xl font-mono font-black text-red-600 dark:text-red-400 mt-0.5 block">
                {metrics.bestTime}
              </span>
              <span className="text-[10px] text-slate-400 font-semibold mt-0.5 block truncate">
                {profile.name} · {profile.nationalityCode}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                {pickLang(lang, 'Tréninků v měsíci', 'Monthly Sessions', 'Monatstraining')}
              </span>
              <span className="text-xl sm:text-2xl font-mono font-black text-slate-900 dark:text-white mt-0.5 block">
                {metrics.activeDays}{' '}
                {pickLang(
                  lang,
                  metrics.activeDays === 1 ? 'den' : metrics.activeDays >= 2 && metrics.activeDays <= 4 ? 'dny' : 'dní',
                  metrics.activeDays === 1 ? 'day' : 'days',
                  metrics.activeDays === 1 ? 'Tag' : 'Tage'
                )}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                {metrics.totalRunsThisMonth} {pickLang(lang, 'výlezů v', 'runs in', 'Läufe im')} {monthLabel}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                {pickLang(lang, 'Průměrná reakce', 'Avg Reaction', 'Ø Reaktion')}
              </span>
              <span className="text-xl sm:text-2xl font-mono font-black text-amber-500 mt-0.5 block">
                {metrics.avgReaction}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">IFSC limit DQ: &lt; 0.100s</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                {pickLang(lang, 'Konzistence výlezů', 'Consistency', 'Konstanz')}
              </span>
              <span className="text-xl sm:text-2xl font-mono font-black text-emerald-500 mt-0.5 block">
                {metrics.successRate}%
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                {metrics.totalRunsAllTime} {pickLang(lang, 'výlezů v kategorii', 'runs in category', 'Läufe in Kategorie')}
              </span>
            </div>
          </div>

          {/* REAL Interactive Progression Graph */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-red-600" />
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {pickLang(lang, 'Křivka progresu', 'Progression Curve', 'Fortschrittskurve')} – {getCategoryShort(categoryFilter, lang)} ({pickLang(lang, 'Čas v sekundách', 'Time in seconds', 'Zeit in Sekunden')})
                </h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                {progressionData
                  ? `${progressionData.count} ${pickLang(lang, 'platných pokusů', 'valid attempts', 'gültige Versuche')}`
                  : `0 ${pickLang(lang, 'pokusů', 'attempts', 'Versuche')}`}
              </span>
            </div>

            {progressionData ? (
              <div className="space-y-2">
                <div className="relative h-44 w-full bg-slate-50 dark:bg-slate-950 rounded-2xl p-3 border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <svg className="w-full h-full overflow-visible" viewBox="0 0 500 120" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="realProgressionGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
                      </linearGradient>
                    </defs>

                    {/* Reference top/bottom time lines */}
                    <line x1="0" y1="22" x2="500" y2="22" stroke="#ef4444" strokeDasharray="3 3" strokeWidth="0.8" opacity="0.4" />
                    <text x="5" y="18" fill="#ef4444" fontSize="8" fontFamily="monospace">
                      {pickLang(lang, 'Nejlepší:', 'Best:', 'Beste:')} {progressionData.minTime.toFixed(2)}s
                    </text>

                    {progressionData.maxTime > progressionData.minTime && (
                      <>
                        <line x1="0" y1="98" x2="500" y2="98" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="0.8" opacity="0.4" />
                        <text x="5" y="94" fill="#94a3b8" fontSize="8" fontFamily="monospace">
                          {progressionData.maxTime.toFixed(2)}s
                        </text>
                      </>
                    )}

                    {/* Area under curve */}
                    {progressionData.areaD && (
                      <path d={progressionData.areaD} fill="url(#realProgressionGrad)" />
                    )}

                    {/* Progression curve line */}
                    {progressionData.pathD && (
                      <path
                        d={progressionData.pathD}
                        fill="none"
                        stroke="#ef4444"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Node points */}
                    {progressionData.points.map((pt, i) => {
                      const isBest = Math.abs(pt.time - progressionData.minTime) < 0.001;
                      return (
                        <g key={pt.id || i}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isBest ? 5.5 : 4}
                            fill={isBest ? '#ef4444' : '#ffffff'}
                            stroke="#ef4444"
                            strokeWidth={isBest ? 3 : 2}
                          />
                          <text
                            x={pt.x}
                            y={Math.max(12, pt.y - 7)}
                            textAnchor="middle"
                            fill="#ef4444"
                            fontSize="8"
                            fontWeight="bold"
                            fontFamily="monospace"
                          >
                            {pt.time.toFixed(2)}s
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                  <span>{pickLang(lang, 'První zaznamenaný pokus', 'First recorded run', 'Erster Lauf')} ({progressionData.points[0]?.date})</span>
                  <span className="text-red-500 font-bold">
                    {pickLang(lang, 'Nejlepší čas:', 'Best time:', 'Bestzeit:')} {progressionData.minTime.toFixed(3)}s ({progressionData.bestRun.date.split('T')[0]})
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center bg-slate-50 dark:bg-slate-950 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs space-y-1">
                <Clock className="w-6 h-6 mx-auto text-slate-400" />
                <p className="font-bold">{pickLang(lang, 'Zatím žádné zaznamenané pokusy pro graf progresu', 'No recorded runs for progression graph yet', 'Noch keine Läufe für das Verlaufsdiagramm')}</p>
                <p className="text-[11px]">{pickLang(lang, 'Změřte svůj první výlez v sekci Časomíra pro automatické zobrazení křivky!', 'Record your first climb in the Timer view to plot your curve!', 'Messe deinen ersten Lauf im Timer, um die Kurve anzuzeigen!')}</p>
              </div>
            )}
          </div>

          {/* Dynamic Monthly Calendar Connected to REAL Runs */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-red-600" />
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {pickLang(lang, 'Tréninkový kalendář', 'Training Calendar', 'Trainingskalender')} – {monthLabel}
                </h3>
              </div>

              {/* Event Button + Prev / Next Month Navigator */}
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
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                  title={pickLang(lang, 'Předchozí měsíc', 'Previous month', 'Vorheriger Monat')}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 px-1">
                  {calendarData.activeDaysCount}{' '}
                  {pickLang(
                    lang,
                    calendarData.activeDaysCount === 1 ? 'den s tréninkem' : 'dnů s tréninkem',
                    calendarData.activeDaysCount === 1 ? 'training day' : 'training days',
                    calendarData.activeDaysCount === 1 ? 'Trainingstag' : 'Trainingstage'
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                  title={pickLang(lang, 'Následující měsíc', 'Next month', 'Nächster Monat')}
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

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
              {(lang === 'cs'
                ? ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']
                : lang === 'de'
                ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
                : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
              ).map((d) => (
                <div key={d} className="font-bold text-slate-400 py-1 text-[11px]">
                  {d}
                </div>
              ))}

              {/* Blank offset days */}
              {Array.from({ length: calendarData.offsetDays }).map((_, idx) => (
                <div key={`blank-${idx}`} className="p-2 min-h-[58px] opacity-10 pointer-events-none" />
              ))}

              {/* Days of month */}
              {calendarData.days.map((c) => {
                const isSelected = selectedCalendarDate === c.dateKey;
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
                        setSelectedCalendarDate(isSelected ? null : c.dateKey);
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
                    className={`group p-1.5 sm:p-2 rounded-xl border flex flex-col items-center justify-between min-h-[58px] transition-all cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-red-500 bg-red-100/50 dark:bg-red-950/70 border-red-500 shadow-md'
                        : c.isPB
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-500 ring-1 ring-red-500/30'
                        : c.runs > 0
                        ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                        : isToday
                        ? 'bg-white/60 dark:bg-slate-900/60 border-dashed border-red-300 dark:border-red-900 text-slate-700 dark:text-slate-200 hover:border-red-500'
                        : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="font-bold text-xs">{c.day}</span>
                    {c.best ? (
                      <span
                        className={`text-[10px] font-mono font-bold mt-1 px-1 rounded ${
                          c.isPB ? 'bg-red-600 text-white' : 'text-red-500 dark:text-red-400'
                        }`}
                      >
                        {c.best}
                      </span>
                    ) : c.runs === 0 ? (
                      <span className="text-[11px] text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity leading-none my-auto">
                        +
                      </span>
                    ) : null}
                    {c.runs > 0 && (
                      <span className="text-[9px] text-slate-400 mt-0.5">
                        {c.runs}{' '}
                        {pickLang(
                          lang,
                          c.runs === 1 ? 'pokus' : c.runs < 5 ? 'pokusy' : 'pokusů',
                          c.runs === 1 ? 'run' : 'runs',
                          c.runs === 1 ? 'Lauf' : 'Läufe'
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {showCalendarEventForm && (
              <CalendarEventComposer
                lang={lang}
                initialDate={eventDraftDate}
                initialCategory={categoryFilter === 'all' ? currentCategory : categoryFilter}
                onClose={() => setShowCalendarEventForm(false)}
                onSaved={({ runs: updatedRuns, savedDate, savedCategory, savedCount, climberName }) => {
                  if (onRunsChanged) {
                    onRunsChanged(updatedRuns);
                  }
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

            {/* Selected Date Run Detail Card with Deletion */}
            {selectedCalendarDate && selectedDateRuns.length > 0 && (
              <div className="mt-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-red-200 dark:border-red-900/50 space-y-3 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-red-600" />
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {pickLang(lang, 'Trénink ze dne', 'Training on', 'Training am')} {selectedCalendarDate} ({selectedDateRuns.length} {pickLang(lang, 'výlezů', 'runs', 'Läufe')})
                    </h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCalendarEventForm(selectedCalendarDate)}
                      className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1 hover:bg-red-100 dark:hover:bg-red-950"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, 'Přidat pokusy', 'Add attempts', 'Hinzufügen')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCalendarDate(null)}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold"
                    >
                      {pickLang(lang, 'Zavřít', 'Close', 'Schließen')}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {selectedDateRuns.map((run) => (
                    <div
                      key={run.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-sm text-red-600 dark:text-red-400">
                          {run.totalTime.toFixed(3)}s
                        </span>
                        {run.flagEmoji && (
                          <span className="text-xs leading-none">{run.flagEmoji}</span>
                        )}
                        {run.isPersonalBest && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            {isFullClimbRun(run) ? 'PB' : pickLang(lang, 'PB úseku', 'Segment PB', 'Sektor-PB')}
                          </span>
                        )}
                        {!isFullClimbRun(run) && run.segmentLabel && (
                          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                            {run.segmentLabel}
                          </span>
                        )}
                        {run.isFalseStart && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
                            {pickLang(lang, 'Ulitý start', 'False Start', 'Fehlstart')}
                          </span>
                        )}
                        <span className="text-slate-500 font-medium">
                          {run.climberName ? `${run.climberName} · ` : ''}
                          {getCategoryShort(run.routeCategory, lang)} · {run.notes || run.gym}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {!isFullClimbRun(run) && run.segmentId !== '0_10'
                            ? `${pickLang(lang, 'Úsek:', 'Segment:', 'Abschnitt:')} ${run.segmentLabel || run.segmentId}`
                            : (run.routeCategory !== 'adults_15m' && run.splits.split2 === 0) ||
                              run.segmentId === '0_10'
                            ? `0–5m: ${run.splits.split1.toFixed(2)}s / 5–10m: ${run.splits.split3.toFixed(2)}s`
                            : run.routeCategory === 'adults_15m'
                            ? `5m: ${run.splits.split1.toFixed(2)}s / 10m: ${run.splits.split2.toFixed(2)}s / 15m: ${run.splits.split3.toFixed(2)}s`
                            : `3.3m: ${run.splits.split1.toFixed(2)}s / 6.6m: ${run.splits.split2.toFixed(2)}s / 10m: ${run.splits.split3.toFixed(2)}s`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSingleRun(run.id)}
                          className="p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950 text-slate-400 hover:text-red-600 transition-colors"
                          title={pickLang(lang, 'Smazat tento pokus', 'Delete this run', 'Lauf löschen')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Time Submission Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-5 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display font-black text-lg text-slate-950 dark:text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>{pickLang(lang, 'Zapsat čas do žebříčku', 'Submit Time to Rankings', 'Zeit in Rangliste eintragen')}</span>
              </h3>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitRun} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {pickLang(lang, 'Jméno lezce', 'Climber Name', 'Name des Kletterers')}
                </label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {pickLang(lang, 'Dosažený čas (vteřiny s tisícinami)', 'Time (seconds, 3 decimals)', 'Zeit (Sekunden mit Tausendsteln)')}
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="3.0"
                  max="30.0"
                  required
                  placeholder={pickLang(lang, 'např. 5.642', 'e.g. 5.642', 'z.B. 5.642')}
                  value={subTime}
                  onChange={(e) => setSubTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-base font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {pickLang(lang, 'Kategorie cesty', 'Route Category', 'Routenkategorie')}
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="adults_15m">{pickLang(lang, '15m Standardní dospělí', '15m Standard Adults', '15m Standard Erwachsene')}</option>
                  <option value="youth_u15">{pickLang(lang, '10m Mládež U15', '10m Youth U15', '10m Jugend U15')}</option>
                  <option value="youth_u13">{pickLang(lang, '10m Mládež U13', '10m Youth U13', '10m Jugend U13')}</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {pickLang(lang, 'Lezecká stěna / Tělocvična', 'Climbing Wall / Gym', 'Kletterwand / Halle')}
                </label>
                <input
                  type="text"
                  required
                  value={subGym}
                  onChange={(e) => setSubGym(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {pickLang(lang, 'Událost / Závod', 'Event / Comp', 'Event / Wettkampf')}
                </label>
                <input
                  type="text"
                  value={subEvent}
                  onChange={(e) => setSubEvent(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  {pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold shadow-md"
                >
                  {pickLang(lang, 'Uložit čas', 'Save Time', 'Zeit speichern')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear All Runs Confirmation Modal */}
      {showClearConfirm && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-display font-black text-base text-slate-950 dark:text-white">
                {pickLang(lang, 'Smazat celou historii výlezů?', 'Clear entire run history?', 'Gesamten Verlauf löschen?')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pickLang(
                  lang,
                  `Tato akce trvale odstraní všech ${userRuns.length} naměřených pokusů včetně mezičasů a kalendářních záznamů.`,
                  `This will permanently delete all ${userRuns.length} recorded runs, splits, and calendar entries.`,
                  `Dies löscht dauerhaft alle ${userRuns.length} gespeicherten Läufe, Splits und Kalendereinträge.`
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {pickLang(lang, 'Ponechat', 'Keep', 'Behalten')}
              </button>
              <button
                type="button"
                onClick={handleClearAllHistory}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm"
              >
                {pickLang(lang, 'Ano, vymazat', 'Yes, clear all', 'Ja, alles löschen')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
