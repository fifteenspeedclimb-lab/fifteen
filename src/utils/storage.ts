import { RouteCategory, SpeedRun, WallSegmentConfig, WallSegmentId } from '../types/climbing';

const STORAGE_KEY = 'speedpeak_runs_v1';
const PROFILE_KEY = 'speedpeak_profile_v1';
const PROFILES_LIST_KEY = 'fifteen_profiles_list_v2';
const ACTIVE_PROFILE_ID_KEY = 'fifteen_active_profile_id_v2';

export const isFullClimbRun = (run: Pick<SpeedRun, 'segmentId'>): boolean =>
  !run.segmentId || run.segmentId === 'full';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  avatarColor?: string; // hex or tailwind color
  gender: 'men' | 'women';
  defaultCategory?: RouteCategory;
  homeGym: string;
  personalBest: number;
  personalBestByCategory?: Partial<Record<RouteCategory, number>>;
  targetGoal: number;
  favoriteBeta: 'standard' | 'tomoa-skip' | 'modern-dyno' | 'youth-flow';
  nationality: string;
  nationalityCode: string;
  flagEmoji: string;
  isAuthenticated: boolean;
  isDemoUser?: boolean;
}

export const DEFAULT_PROFILE: UserProfile = {
  id: 'athlete-main',
  name: 'Lezec 1',
  email: '',
  avatarColor: '#ef4444',
  gender: 'men',
  defaultCategory: 'adults_15m',
  homeGym: '',
  personalBest: 0,
  personalBestByCategory: {},
  targetGoal: 5.500,
  favoriteBeta: 'standard',
  nationality: 'Česká republika',
  nationalityCode: 'CZE',
  flagEmoji: '🇨🇿',
  isAuthenticated: true,
  isDemoUser: false,
};

export function getBestTimeForCategory(
  runs: SpeedRun[],
  climberIdOrName: string,
  category: RouteCategory
): number {
  const valid = runs.filter(
    (r) =>
      !r.isFalseStart &&
      r.totalTime > 0 &&
      isFullClimbRun(r) &&
      r.routeCategory === category &&
      (!climberIdOrName || r.climberId === climberIdOrName || r.climberName === climberIdOrName)
  );
  if (valid.length === 0) return 0;
  return Math.min(...valid.map((r) => r.totalTime));
}

export function getStoredRuns(): SpeedRun[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      return [];
    }
    const runs: SpeedRun[] = JSON.parse(raw);
    // Automatically purge any legacy Alex Novak runs
    const cleaned = runs.filter(
      (r) =>
        !r.id.startsWith('run-seed-') &&
        r.climberName !== 'Alex Novak' &&
        r.climberName !== 'Alex Novák'
    );
    if (cleaned.length !== runs.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch (err) {
    console.warn('Failed to parse stored runs:', err);
    return [];
  }
}

export function computeSplitsForTime(
  totalSeconds: number,
  category: RouteCategory,
  segmentId: WallSegmentId = 'full'
): { split1: number; split2: number; split3: number } {
  if (segmentId !== 'full' && segmentId !== '0_10') {
    return {
      split1: parseFloat(totalSeconds.toFixed(2)),
      split2: 0,
      split3: 0,
    };
  }
  if (category === 'youth_u15' || category === 'youth_u13' || segmentId === '0_10') {
    const s1 = parseFloat((totalSeconds * 0.49).toFixed(2));
    const s3 = parseFloat(Math.max(0.01, totalSeconds - s1).toFixed(2));
    return { split1: s1, split2: 0, split3: s3 };
  }
  const s1 = parseFloat((totalSeconds * 0.31).toFixed(2));
  const s2 = parseFloat((totalSeconds * 0.35).toFixed(2));
  const s3 = parseFloat(Math.max(0.01, totalSeconds - s1 - s2).toFixed(2));
  return { split1: s1, split2: s2, split3: s3 };
}

export function saveRun(run: SpeedRun): SpeedRun[] {
  const currentRuns = getStoredRuns();
  const profile = getUserProfile();

  const climberId = run.climberId || profile.id;
  const climberName = run.climberName || profile.name || 'Lezec';
  const flagEmoji = run.flagEmoji || profile.flagEmoji || '🇨🇿';
  const nationalityCode = run.nationalityCode || profile.nationalityCode || 'CZE';
  const targetSegment: WallSegmentId = run.segmentId || 'full';

  // Calculate if it is a personal best for THIS climber, THIS route category, AND THIS segment/full-route scope
  const validRuns = currentRuns.filter(
    (r) =>
      !r.isFalseStart &&
      r.totalTime > 0 &&
      r.routeCategory === run.routeCategory &&
      (r.segmentId || 'full') === targetSegment &&
      (r.climberId === climberId || r.climberName === climberName)
  );
  const currentBest =
    validRuns.length > 0
      ? validRuns.reduce((best, r) => (r.totalTime < best ? r.totalTime : best), 999)
      : 999;

  const isPb = !run.isFalseStart && run.totalTime > 0 && run.totalTime < currentBest;
  const updatedRun: SpeedRun = {
    ...run,
    climberId,
    climberName,
    flagEmoji,
    nationalityCode,
    isPersonalBest: isPb,
  };

  const updatedList = [updatedRun, ...currentRuns];
  if (typeof window !== 'undefined') {
    const serializableList = updatedList.map((r) => {
      if (!r.poseTimeline) return r;
      const copy = { ...r };
      delete copy.poseTimeline;
      return copy;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializableList));
    if (isPb && targetSegment === 'full') {
      updateProfilePB(run.totalTime, run.routeCategory, climberId);
    }
  }
  return updatedList;
}

export function deleteRun(id: string): SpeedRun[] {
  const current = getStoredRuns();
  const updated = current.filter((r) => r.id !== id);
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function clearAllRuns(): SpeedRun[] {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
  }
  return [];
}

export function clearDemoRuns(): SpeedRun[] {
  return clearAllRuns();
}

export function resetDemoRuns(): SpeedRun[] {
  return clearAllRuns();
}

export function updateRunAnalysis(runId: string, analysis: SpeedRun['aiAnalysis']): SpeedRun[] {
  const runs = getStoredRuns();
  const updated = runs.map((r) => (r.id === runId ? { ...r, aiAnalysis: analysis } : r));
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function updateRunVideo(runId: string, videoUrl: string): SpeedRun[] {
  const runs = getStoredRuns();
  const updated = runs.map((r) => (r.id === runId ? { ...r, videoUrl } : r));
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function removeRunVideo(runId: string): SpeedRun[] {
  const runs = getStoredRuns();
  const updated = runs.map((r) => {
    if (r.id === runId) {
      const copy = { ...r };
      delete copy.videoUrl;
      return copy;
    }
    return r;
  });
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function getAllProfiles(): UserProfile[] {
  if (typeof window === 'undefined') return [DEFAULT_PROFILE];
  try {
    const raw = localStorage.getItem(PROFILES_LIST_KEY);
    if (!raw) {
      // Migrate from single profile if exists
      const singleRaw = localStorage.getItem(PROFILE_KEY);
      let initial: UserProfile[] = [DEFAULT_PROFILE];
      if (singleRaw) {
        try {
          const parsedSingle = JSON.parse(singleRaw);
          if (parsedSingle.name && parsedSingle.name !== 'Alex Novak') {
            initial = [{ ...DEFAULT_PROFILE, ...parsedSingle, id: parsedSingle.id || 'athlete-1' }];
          }
        } catch {
          // ignore
        }
      }
      localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(initial));
      localStorage.setItem(ACTIVE_PROFILE_ID_KEY, initial[0].id);
      return initial;
    }
    const parsed: UserProfile[] = JSON.parse(raw);
    const cleaned = parsed.filter(
      (p) => p.name !== 'Alex Novak' && p.name !== 'Alex Novák' && p.email !== 'fifteen.speedclimb@gmail.com'
    );
    if (cleaned.length === 0) {
      localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify([DEFAULT_PROFILE]));
      localStorage.setItem(ACTIVE_PROFILE_ID_KEY, DEFAULT_PROFILE.id);
      return [DEFAULT_PROFILE];
    }
    if (cleaned.length !== parsed.length) {
      localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [DEFAULT_PROFILE];
  }
}

export function getUserProfile(): UserProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE;
  const profiles = getAllProfiles();
  const activeId = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
  const found = profiles.find((p) => p.id === activeId);
  if (found) return found;
  if (profiles.length > 0) {
    localStorage.setItem(ACTIVE_PROFILE_ID_KEY, profiles[0].id);
    return profiles[0];
  }
  return DEFAULT_PROFILE;
}

export function setActiveProfileId(id: string): UserProfile {
  if (typeof window !== 'undefined') {
    localStorage.setItem(ACTIVE_PROFILE_ID_KEY, id);
    const current = getUserProfile();
    localStorage.setItem(PROFILE_KEY, JSON.stringify(current));
    return current;
  }
  return DEFAULT_PROFILE;
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === 'undefined') return;
  const profiles = getAllProfiles();
  const idx = profiles.findIndex((p) => p.id === profile.id);
  let updatedProfiles: UserProfile[];
  if (idx >= 0) {
    updatedProfiles = profiles.map((p) => (p.id === profile.id ? profile : p));
  } else {
    updatedProfiles = [...profiles, profile];
  }
  localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(updatedProfiles));
  localStorage.setItem(ACTIVE_PROFILE_ID_KEY, profile.id);
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

const PROFILE_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

export function createProfile(data: Partial<UserProfile>): UserProfile {
  const profiles = getAllProfiles();
  const nextNum = profiles.length + 1;
  const color = PROFILE_COLORS[(nextNum - 1) % PROFILE_COLORS.length];
  const newProfile: UserProfile = {
    ...DEFAULT_PROFILE,
    id: `climber-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: data.name?.trim() || `Lezec ${nextNum}`,
    avatarColor: color,
    nationality: data.nationality || 'Česká republika',
    nationalityCode: data.nationalityCode || 'CZE',
    flagEmoji: data.flagEmoji || '🇨🇿',
    gender: data.gender || 'men',
    defaultCategory: data.defaultCategory || 'adults_15m',
    homeGym: data.homeGym || '',
    targetGoal: data.targetGoal || 5.5,
    personalBest: data.personalBest || 0,
    favoriteBeta: data.favoriteBeta || 'standard',
    isAuthenticated: true,
    isDemoUser: false,
    ...data,
  };
  saveUserProfile(newProfile);
  return newProfile;
}

export function deleteProfile(profileId: string): UserProfile[] {
  if (typeof window === 'undefined') return [];
  const profiles = getAllProfiles();
  if (profiles.length <= 1) {
    // If only one profile left, reset it instead of empty array
    const reset = [{ ...DEFAULT_PROFILE, id: 'athlete-main', name: 'Lezec 1' }];
    localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(reset));
    localStorage.setItem(ACTIVE_PROFILE_ID_KEY, reset[0].id);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(reset[0]));
    return reset;
  }
  const filtered = profiles.filter((p) => p.id !== profileId);
  localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(filtered));
  const activeId = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
  if (activeId === profileId) {
    localStorage.setItem(ACTIVE_PROFILE_ID_KEY, filtered[0].id);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(filtered[0]));
  }
  return filtered;
}

export function loginUserProfile(info: Partial<UserProfile>): UserProfile {
  const current = getUserProfile();
  const updated: UserProfile = {
    ...current,
    ...info,
    isAuthenticated: true,
    isDemoUser: false,
  };
  saveUserProfile(updated);
  return updated;
}

export function logoutUserProfile(): UserProfile {
  const current = getUserProfile();
  const updated: UserProfile = {
    ...current,
    isAuthenticated: false,
  };
  saveUserProfile(updated);
  return updated;
}

function updateProfilePB(newPb: number, category: RouteCategory, targetClimberId?: string): void {
  if (typeof window === 'undefined') return;
  const profiles = getAllProfiles();
  const activeId = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
  const targetId = targetClimberId || activeId || profiles[0]?.id;
  const target = profiles.find((p) => p.id === targetId);
  if (!target) return;

  const updatedProfile: UserProfile = { ...target };
  const byCat = { ...(updatedProfile.personalBestByCategory || {}) };
  const prevCatPb = byCat[category] || 0;
  let changed = false;

  if (prevCatPb === 0 || newPb < prevCatPb) {
    byCat[category] = newPb;
    updatedProfile.personalBestByCategory = byCat;
    changed = true;
  }

  if (category === 'adults_15m' && (updatedProfile.personalBest === 0 || newPb < updatedProfile.personalBest)) {
    updatedProfile.personalBest = newPb;
    changed = true;
  } else if (updatedProfile.personalBest === 0) {
    updatedProfile.personalBest = newPb;
    changed = true;
  }

  if (changed) {
    const nextProfiles = profiles.map((p) => (p.id === updatedProfile.id ? updatedProfile : p));
    localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(nextProfiles));
    if (updatedProfile.id === activeId) {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(updatedProfile));
    }
  }
}

export type VideoTimeOverlayMode = 'running' | 'final' | 'none';
export type AiSensitivityPreset = 'low' | 'medium' | 'high';
export type CameraFitMode = 'contain' | 'cover';
export type DefaultStartMode = 'manual' | 'ifsc_countdown' | 'camera_motion' | 'sound_trigger';

export interface AppSettings {
  recordVideoOnRun: boolean;
  videoTimeMode: VideoTimeOverlayMode;
  videoFps: 30 | 60;
  includePoseInVideo: boolean;
  videoTrimMarginSec: 0 | 1 | 3;
  autoSaveVideoOnFinish: boolean;

  defaultStartMode: DefaultStartMode;
  ifscStartWithCamera: boolean;
  sensitivityPreset: AiSensitivityPreset;
  showGuides: boolean;
  cameraFit: CameraFitMode;
  maxCameraFov: boolean;
  defaultFacingMode: 'environment' | 'user';
  showTimerHints: boolean;
  showPoseTelemetry: boolean;
  autoAdvanceClimber: boolean;
}

const APP_SETTINGS_KEY = 'fifteen_app_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  recordVideoOnRun: true,
  videoTimeMode: 'running',
  videoFps: 60,
  includePoseInVideo: false,
  videoTrimMarginSec: 3,
  autoSaveVideoOnFinish: false,

  defaultStartMode: 'manual',
  ifscStartWithCamera: false,
  sensitivityPreset: 'medium',
  showGuides: true,
  cameraFit: 'contain',
  maxCameraFov: true,
  defaultFacingMode: 'environment',
  showTimerHints: false,
  showPoseTelemetry: false,
  autoAdvanceClimber: false,
};

export function getAppSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_APP_SETTINGS;
  try {
    const raw = localStorage.getItem(APP_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_APP_SETTINGS,
        ...parsed,
        videoFps: parsed.videoFps === 30 ? 30 : 60,
        videoTrimMarginSec:
          parsed.videoTrimMarginSec === 0 || parsed.videoTrimMarginSec === 1 ? parsed.videoTrimMarginSec : 3,
        videoTimeMode:
          parsed.videoTimeMode === 'final' || parsed.videoTimeMode === 'none' ? parsed.videoTimeMode : 'running',
        sensitivityPreset:
          parsed.sensitivityPreset === 'low' || parsed.sensitivityPreset === 'high'
            ? parsed.sensitivityPreset
            : 'medium',
        maxCameraFov: parsed.maxCameraFov === false ? false : true,
        cameraFit: parsed.maxCameraFov === false && parsed.cameraFit === 'cover' ? 'cover' : 'contain',
        defaultFacingMode: parsed.defaultFacingMode === 'user' ? 'user' : 'environment',
        defaultStartMode:
          parsed.defaultStartMode === 'ifsc_countdown' ||
          parsed.defaultStartMode === 'camera_motion' ||
          parsed.defaultStartMode === 'sound_trigger'
            ? parsed.defaultStartMode
            : 'manual',
        showPoseTelemetry: parsed.showPoseTelemetry === true,
        autoAdvanceClimber: parsed.autoAdvanceClimber === true,
      };
    }
    const legacyIfsc = localStorage.getItem('fifteen_ai_cam_ifsc_v1') === 'true';
    const initial = { ...DEFAULT_APP_SETTINGS, ifscStartWithCamera: legacyIfsc };
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(initial));
    return initial;
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(settings));
    localStorage.setItem('fifteen_ai_cam_ifsc_v1', settings.ifscStartWithCamera ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export type SoloWorkoutMode = 'full_climb' | 'reaction_drill';
export type SoloTargetId = 'pb' | 'sam' | 'ola' | 'target55';
export type SoloFeedbackLevel = 'coach' | 'minimal' | 'silent';

export interface SoloGhostConfig {
  enabled: boolean;
  mode: SoloWorkoutMode;
  headphoneButtonTrigger: boolean;
  voiceCommandTrigger: boolean;
  autoCameraTrigger: boolean;
  prepWalkDelaySec: 0 | 4 | 6;
  ghostTarget: SoloTargetId;
  customTargetTime: number;
  feedbackLevel: SoloFeedbackLevel;
  liveSplitCues: boolean;
  enableMetronome: boolean;
  cadenceBpm: 195 | 210 | 225;
  restTimerSec: 0 | 20 | 60 | 90 | 120 | 180;
  autoRecordVideo: boolean;
  autoNextLoop: boolean;
}

const SOLO_CONFIG_KEY = 'fifteen_solo_ghost_config_v1';

export const DEFAULT_SOLO_CONFIG: SoloGhostConfig = {
  enabled: false,
  mode: 'full_climb',
  headphoneButtonTrigger: true,
  voiceCommandTrigger: false,
  autoCameraTrigger: false,
  prepWalkDelaySec: 4,
  ghostTarget: 'pb',
  customTargetTime: 6.5,
  feedbackLevel: 'coach',
  liveSplitCues: true,
  enableMetronome: false,
  cadenceBpm: 210,
  restTimerSec: 90,
  autoRecordVideo: true,
  autoNextLoop: true,
};

export function getSoloConfig(): SoloGhostConfig {
  if (typeof window === 'undefined') return DEFAULT_SOLO_CONFIG;
  try {
    const raw = localStorage.getItem(SOLO_CONFIG_KEY);
    if (!raw) return DEFAULT_SOLO_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SOLO_CONFIG,
      ...parsed,
      mode: parsed.mode === 'reaction_drill' ? 'reaction_drill' : 'full_climb',
      prepWalkDelaySec: parsed.prepWalkDelaySec === 0 || parsed.prepWalkDelaySec === 6 ? parsed.prepWalkDelaySec : 4,
      ghostTarget:
        parsed.ghostTarget === 'sam' || parsed.ghostTarget === 'ola' || parsed.ghostTarget === 'target55'
          ? parsed.ghostTarget
          : 'pb',
      customTargetTime:
        typeof parsed.customTargetTime === 'number' && parsed.customTargetTime >= 2 && parsed.customTargetTime <= 30
          ? Number(parsed.customTargetTime.toFixed(2))
          : 6.5,
      feedbackLevel:
        parsed.feedbackLevel === 'minimal' || parsed.feedbackLevel === 'silent'
          ? parsed.feedbackLevel
          : 'coach',
      cadenceBpm: parsed.cadenceBpm === 195 || parsed.cadenceBpm === 225 ? parsed.cadenceBpm : 210,
      restTimerSec:
        parsed.restTimerSec === 0 ||
        parsed.restTimerSec === 20 ||
        parsed.restTimerSec === 60 ||
        parsed.restTimerSec === 120 ||
        parsed.restTimerSec === 180
          ? parsed.restTimerSec
          : 90,
      autoRecordVideo: parsed.autoRecordVideo === false ? false : true,
      autoNextLoop: parsed.autoNextLoop === false ? false : true,
    };
  } catch {
    return DEFAULT_SOLO_CONFIG;
  }
}

export function saveSoloConfig(config: SoloGhostConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOLO_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

const WALL_SEGMENT_KEY = 'fifteen_wall_segment_v1';

export const DEFAULT_WALL_SEGMENT_CONFIG: WallSegmentConfig = {
  segmentId: 'full',
  label: 'Celá cesta',
  startTrigger: 'foot',
  headphoneStart: false,
};

export function getWallSegmentConfig(): WallSegmentConfig {
  if (typeof window === 'undefined') return DEFAULT_WALL_SEGMENT_CONFIG;
  try {
    const raw = localStorage.getItem(WALL_SEGMENT_KEY);
    if (!raw) return DEFAULT_WALL_SEGMENT_CONFIG;
    const parsed = JSON.parse(raw);
    const validIds: WallSegmentId[] = ['full', '0_5', '0_10', '5_10', '10_15', '5_10_top', 'custom'];
    const segId: WallSegmentId = validIds.includes(parsed.segmentId) ? parsed.segmentId : 'full';
    return {
      segmentId: segId,
      label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label : 'Celá cesta',
      startTrigger: parsed.startTrigger === 'hand' ? 'hand' : 'foot',
      headphoneStart: parsed.headphoneStart === true,
    };
  } catch {
    return DEFAULT_WALL_SEGMENT_CONFIG;
  }
}

export function saveWallSegmentConfig(config: WallSegmentConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(WALL_SEGMENT_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

const BACKUP_EXTRA_KEYS = {
  customLeaderboard: 'fifteen_custom_leaderboard_v1',
  calibrations: 'fifteen_zone_calibrations_v3',
  audioSettings: 'fifteen_audio_settings_v2',
} as const;

const safeParseJson = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function exportFullBackupJson(): string {
  const payload = {
    app: 'FifteenSpeedClimbing',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      runs: getStoredRuns(),
      profiles: getAllProfiles(),
      activeProfileId: localStorage.getItem(ACTIVE_PROFILE_ID_KEY) || getUserProfile().id,
      appSettings: getAppSettings(),
      soloConfig: getSoloConfig(),
      wallSegment: getWallSegmentConfig(),
      customLeaderboard: safeParseJson(BACKUP_EXTRA_KEYS.customLeaderboard),
      calibrations: safeParseJson(BACKUP_EXTRA_KEYS.calibrations),
      audioSettings: safeParseJson(BACKUP_EXTRA_KEYS.audioSettings),
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function importFullBackupJson(rawJson: string): {
  ok: boolean;
  importedRuns: number;
  importedProfiles: number;
} {
  try {
    const parsed = JSON.parse(rawJson);
    const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!data || typeof data !== 'object') {
      return { ok: false, importedRuns: 0, importedProfiles: 0 };
    }

    const hasRecognizedField =
      Array.isArray(data.runs) ||
      Array.isArray(data.profiles) ||
      (data.appSettings && typeof data.appSettings === 'object');
    if (!hasRecognizedField) {
      return { ok: false, importedRuns: 0, importedProfiles: 0 };
    }

    let importedRuns = 0;
    let importedProfiles = 0;

    if (Array.isArray(data.runs)) {
      const sanitizedRuns = data.runs
        .filter((r: unknown): r is SpeedRun => Boolean(r && typeof r === 'object' && 'id' in r && 'totalTime' in r))
        .map((r: SpeedRun) => ({
          ...r,
          videoUrl: undefined,
        }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizedRuns));
      importedRuns = sanitizedRuns.length;
    }

    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
      const validProfiles = data.profiles.filter(
        (p: unknown): p is UserProfile => Boolean(p && typeof p === 'object' && 'id' in p && 'name' in p)
      );
      if (validProfiles.length > 0) {
        localStorage.setItem(PROFILES_LIST_KEY, JSON.stringify(validProfiles));
        const desiredActiveId =
          typeof data.activeProfileId === 'string' && validProfiles.some((p: UserProfile) => p.id === data.activeProfileId)
            ? data.activeProfileId
            : validProfiles[0].id;
        localStorage.setItem(ACTIVE_PROFILE_ID_KEY, desiredActiveId);
        const activeProf = validProfiles.find((p: UserProfile) => p.id === desiredActiveId) || validProfiles[0];
        localStorage.setItem(PROFILE_KEY, JSON.stringify(activeProf));
        importedProfiles = validProfiles.length;
      }
    }

    if (data.appSettings && typeof data.appSettings === 'object') {
      saveAppSettings({
        ...DEFAULT_APP_SETTINGS,
        ...data.appSettings,
      });
    }

    if (data.soloConfig && typeof data.soloConfig === 'object') {
      saveSoloConfig({
        ...DEFAULT_SOLO_CONFIG,
        ...data.soloConfig,
      });
    }

    if (data.wallSegment && typeof data.wallSegment === 'object') {
      saveWallSegmentConfig({
        ...DEFAULT_WALL_SEGMENT_CONFIG,
        ...data.wallSegment,
      });
    }

    if (Array.isArray(data.customLeaderboard)) {
      localStorage.setItem(BACKUP_EXTRA_KEYS.customLeaderboard, JSON.stringify(data.customLeaderboard));
    }

    if (data.calibrations && typeof data.calibrations === 'object') {
      localStorage.setItem(BACKUP_EXTRA_KEYS.calibrations, JSON.stringify(data.calibrations));
    }

    if (data.audioSettings && typeof data.audioSettings === 'object') {
      localStorage.setItem(BACKUP_EXTRA_KEYS.audioSettings, JSON.stringify(data.audioSettings));
    }

    return { ok: true, importedRuns, importedProfiles };
  } catch {
    return { ok: false, importedRuns: 0, importedProfiles: 0 };
  }
}

