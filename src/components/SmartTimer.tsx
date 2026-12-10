import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  Camera,
  Play,
  Square,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Radio,
  Mic,
  Video,
  Download,
  Trash2,
  RefreshCw,
  X,
  Volume2,
  Target,
  Maximize2,
  Minimize2,
  Sliders,
  Check,
  Activity,
  Info,
  Share2,
  Cloud,
  ExternalLink,
  Crosshair,
  Expand,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Lock,
  Unlock,
  Zap,
  Users,
  ChevronDown,
  ChevronsUpDown,
  Loader2,
  Headphones,
  Wrench,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Edit3
} from 'lucide-react';
import {
  playIFSCPrepTone,
  playIFSCStartTone,
  playSplitChime,
  playFinishFanfare,
  playFalseStartAlarm,
  playPaceDeltaTone,
  speakIFSCCommand,
  speakCoachCue,
  isTtsSpeaking,
  startHeadphoneRemoteControl,
  stopHeadphoneRemoteControl,
  getStoredAudioSettings,
} from '../utils/audio';
import {
  RouteCategory,
  SpeedRun,
  VideoTimingMeta,
  VideoCalibrationLines,
  RecordedPoseSample,
  WallSegmentConfig,
} from '../types/climbing';
import {
  saveRun,
  getStoredRuns,
  getBestTimeForCategory,
  getUserProfile,
  getAllProfiles,
  setActiveProfileId,
  updateRunVideo,
  removeRunVideo,
  deleteRun,
  UserProfile,
  AppSettings,
  VideoTimeOverlayMode,
  getAppSettings,
  SoloGhostConfig,
  saveSoloConfig,
  DEFAULT_WALL_SEGMENT_CONFIG,
  getWallSegmentConfig,
  saveWallSegmentConfig,
  computeSplitsForTime,
} from '../utils/storage';
import {
  saveVideoToVault,
  markVideoDownloadedInVault,
  deleteVideoFromVault,
} from '../utils/videoVault';
import { ROUTE_DEFINITIONS } from '../data/speedWallData';
import { Language, TRANSLATIONS, pickLang } from '../utils/i18n';

export interface CategoryCalibration {
  finishY: number; // percentage from top (e.g. 6% for 15m, 38% for U15/U13)
  split2Y: number; // 2nd split line: 10m (adults) or 6.6m (youth)
  split1Y: number; // 1st split line: 5m (adults) or 3.3m (youth)
  startY: number;  // percentage from top (e.g. 82%)
  footPadX: number; // horizontal % for foot hold sensor (default 48%)
  handPadX: number; // horizontal % for top finish pad sensor (default 50%)
  padFocusMode: boolean; // if true, watches strictly foot pad & hand pad for 0 false triggers
}

export const DEFAULT_CATEGORY_CALIBRATIONS: Record<RouteCategory, CategoryCalibration> = {
  adults_15m: { finishY: 6, split2Y: 32, split1Y: 58, startY: 82, footPadX: 48, handPadX: 50, padFocusMode: true },
  youth_u15: { finishY: 38, split2Y: 53, split1Y: 68, startY: 82, footPadX: 48, handPadX: 50, padFocusMode: true },
  youth_u13: { finishY: 38, split2Y: 53, split1Y: 68, startY: 82, footPadX: 48, handPadX: 50, padFocusMode: true },
};

const CALIBRATION_STORAGE_KEY = 'fifteen_zone_calibrations_v3';
const SCANNED_SOUND_STORAGE_KEY = 'fifteen_scanned_sound_profile_v1';
const CAMERA_GUIDE_SEEN_KEY = 'fifteen_camera_guide_seen_v1';
const WELCOME_GUIDE_SEEN_KEY = 'fifteen_welcome_seen_v1';

export interface ScannedSoundProfile {
  ambientRms: number;
  peakFreqHz: number;
  peakBinIndex: number;
  bandwidthBins: number;
  targetBandEnergy: number;
  sampleRate: number;
  fftSize: number;
  scannedAt: string;
}

const getStoredScannedSound = (): ScannedSoundProfile | null => {
  try {
    const raw = localStorage.getItem(SCANNED_SOUND_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as ScannedSoundProfile;
  } catch {
    // ignore
  }
  return null;
};

const getStoredCalibrations = (): Record<RouteCategory, CategoryCalibration> => {
  try {
    const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        adults_15m: {
          finishY: Number(parsed.adults_15m?.finishY ?? DEFAULT_CATEGORY_CALIBRATIONS.adults_15m.finishY),
          split2Y: Number(parsed.adults_15m?.split2Y ?? DEFAULT_CATEGORY_CALIBRATIONS.adults_15m.split2Y),
          split1Y: Number(parsed.adults_15m?.split1Y ?? DEFAULT_CATEGORY_CALIBRATIONS.adults_15m.split1Y),
          startY: Number(parsed.adults_15m?.startY ?? DEFAULT_CATEGORY_CALIBRATIONS.adults_15m.startY),
          footPadX: Number(parsed.adults_15m?.footPadX ?? DEFAULT_CATEGORY_CALIBRATIONS.adults_15m.footPadX),
          handPadX: Number(parsed.adults_15m?.handPadX ?? DEFAULT_CATEGORY_CALIBRATIONS.adults_15m.handPadX),
          padFocusMode: parsed.adults_15m?.padFocusMode ?? true,
        },
        youth_u15: {
          finishY: Number(parsed.youth_u15?.finishY ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u15.finishY),
          split2Y: Number(parsed.youth_u15?.split2Y ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u15.split2Y),
          split1Y: Number(parsed.youth_u15?.split1Y ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u15.split1Y),
          startY: Number(parsed.youth_u15?.startY ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u15.startY),
          footPadX: Number(parsed.youth_u15?.footPadX ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u15.footPadX),
          handPadX: Number(parsed.youth_u15?.handPadX ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u15.handPadX),
          padFocusMode: parsed.youth_u15?.padFocusMode ?? true,
        },
        youth_u13: {
          finishY: Number(parsed.youth_u13?.finishY ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u13.finishY),
          split2Y: Number(parsed.youth_u13?.split2Y ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u13.split2Y),
          split1Y: Number(parsed.youth_u13?.split1Y ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u13.split1Y),
          startY: Number(parsed.youth_u13?.startY ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u13.startY),
          footPadX: Number(parsed.youth_u13?.footPadX ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u13.footPadX),
          handPadX: Number(parsed.youth_u13?.handPadX ?? DEFAULT_CATEGORY_CALIBRATIONS.youth_u13.handPadX),
          padFocusMode: parsed.youth_u13?.padFocusMode ?? true,
        },
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_CATEGORY_CALIBRATIONS;
};

interface SmartTimerProps {
  onRunFinished: (run: SpeedRun) => void;
  onOpenAnalysis: (run: SpeedRun) => void;
  currentCategory: RouteCategory;
  onSelectCategory?: (cat: RouteCategory) => void;
  lang: Language;
  userProfile?: UserProfile;
  appSettings?: AppSettings;
  onUpdateAppSettings?: (settings: AppSettings) => void;
  soloConfig?: SoloGhostConfig;
  onSoloConfigChange?: (config: SoloGhostConfig) => void;
  soloLaunchNonce?: number;
  wallSegmentConfig?: WallSegmentConfig;
  onWallSegmentChange?: (config: WallSegmentConfig) => void;
  segmentLaunchNonce?: number;
  onProfileSwitched?: (profile: UserProfile) => void;
  onOpenGhostTab?: () => void;
  onDeleteRun?: (runId: string) => void;
}

type StartMode = 'ifsc_countdown' | 'camera_motion' | 'sound_trigger' | 'manual' | 'manual_entry';
type CountdownState = 'idle' | 'marks' | 'ready' | 'beeps' | 'armed' | 'started';

interface TrackedPoint {
  x: number;
  y: number;
}

interface SkeletonSegment {
  from: TrackedPoint;
  to: TrackedPoint;
}

interface TrackedPose {
  active: boolean;
  hands: TrackedPoint;
  body: TrackedPoint;
  foot: TrackedPoint;
  confidence: number;
  source?: 'mediapipe' | 'fallback';
  skeleton?: SkeletonSegment[];
}

const EMPTY_POSE: TrackedPose = {
  active: false,
  hands: { x: 50, y: 20 },
  body: { x: 50, y: 50 },
  foot: { x: 50, y: 80 },
  confidence: 0,
  source: undefined,
  skeleton: undefined,
};

const POSE_BONE_PAIRS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 32],
];

const CYLINDER_PITCH = 26;

interface SwipeDismissibleProps {
  onDismiss: () => void;
  className?: string;
  children: React.ReactNode;
}

const SwipeDismissible: React.FC<SwipeDismissibleProps> = ({ onDismiss, className = '', children }) => {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; active: boolean; lockedAxis: 'x' | 'y' | null }>({
    x: 0,
    y: 0,
    active: false,
    lockedAxis: null,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('video, input, select, textarea, [data-no-swipe="true"]')) return;
    startRef.current = { x: e.clientX, y: e.clientY, active: true, lockedAxis: null };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current.active) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    if (!startRef.current.lockedAxis) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        startRef.current.lockedAxis = 'x';
        setDragging(true);
      } else if (Math.abs(dy) > 10) {
        startRef.current.lockedAxis = 'y';
        startRef.current.active = false;
        return;
      }
    }
    if (startRef.current.lockedAxis === 'x') {
      setDragX(dx);
    }
  };

  const finishDrag = () => {
    if (!startRef.current.active && !dragging) return;
    startRef.current.active = false;
    startRef.current.lockedAxis = null;
    setDragging(false);
    if (Math.abs(dragX) >= 60) {
      setDragX(dragX > 0 ? 280 : -280);
      setTimeout(() => {
        onDismiss();
      }, 120);
    } else {
      setDragX(0);
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      style={{
        transform: dragX !== 0 ? `translateX(${dragX}px)` : undefined,
        opacity: dragX !== 0 ? Math.max(0.15, 1 - Math.abs(dragX) / 160) : 1,
      }}
      className={`${dragging ? 'transition-none touch-none' : 'transition-all duration-150 touch-pan-y'} ${className}`}
    >
      {children}
    </div>
  );
};

interface ClimberCylinderRollerProps {
  profiles: UserProfile[];
  activeProfile: UserProfile;
  disabled?: boolean;
  flash?: boolean;
  lang: Language;
  darkOverlay?: boolean;
  className?: string;
  onStep: (delta: 1 | -1) => void;
}

const ClimberCylinderRoller: React.FC<ClimberCylinderRollerProps> = ({
  profiles,
  activeProfile,
  disabled = false,
  flash = false,
  lang,
  darkOverlay = false,
  className = '',
  onStep,
}) => {
  const [dragY, setDragY] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isAutoRolling, setIsAutoRolling] = useState<boolean>(false);
  const [skipAnim, setSkipAnim] = useState<boolean>(false);

  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const gestureRef = useRef<{
    active: boolean;
    startY: number;
    lastStepY: number;
    didDrag: boolean;
    didAutoRoll: boolean;
    holdTimer: number | null;
    rollInterval: number | null;
  }>({
    active: false,
    startY: 0,
    lastStepY: 0,
    didDrag: false,
    didAutoRoll: false,
    holdTimer: null,
    rollInterval: null,
  });

  const activeIdx = Math.max(
    0,
    profiles.findIndex((p) => p.id === activeProfile.id)
  );
  const hasMultiple = profiles.length > 1;
  const prevProfile = hasMultiple ? profiles[(activeIdx - 1 + profiles.length) % profiles.length] : null;
  const nextProfile = hasMultiple ? profiles[(activeIdx + 1) % profiles.length] : null;

  const stopAutoTimers = useCallback(() => {
    if (gestureRef.current.holdTimer !== null) {
      window.clearTimeout(gestureRef.current.holdTimer);
      gestureRef.current.holdTimer = null;
    }
    if (gestureRef.current.rollInterval !== null) {
      window.clearInterval(gestureRef.current.rollInterval);
      gestureRef.current.rollInterval = null;
    }
    setIsAutoRolling(false);
  }, []);

  useEffect(() => {
    return () => stopAutoTimers();
  }, [stopAutoTimers]);

  const animateCylinderStep = useCallback(
    (delta: 1 | -1) => {
      setSkipAnim(true);
      setDragY(delta * CYLINDER_PITCH);
      onStepRef.current(delta);
      try {
        navigator.vibrate?.(8);
      } catch {
        // ignore
      }
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setSkipAnim(false);
          setDragY(0);
        });
      });
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    stopAutoTimers();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    gestureRef.current = {
      active: true,
      startY: e.clientY,
      lastStepY: e.clientY,
      didDrag: false,
      didAutoRoll: false,
      holdTimer: window.setTimeout(() => {
        if (!gestureRef.current.active || gestureRef.current.didDrag) return;
        gestureRef.current.didAutoRoll = true;
        setIsAutoRolling(true);
        animateCylinderStep(1);
        gestureRef.current.rollInterval = window.setInterval(() => {
          if (!gestureRef.current.active) return;
          animateCylinderStep(1);
        }, 520);
      }, 300),
      rollInterval: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !gestureRef.current.active) return;
    const totalDy = e.clientY - gestureRef.current.startY;
    if (!gestureRef.current.didDrag && Math.abs(totalDy) >= 6) {
      gestureRef.current.didDrag = true;
      stopAutoTimers();
      setIsDragging(true);
    }
    if (!gestureRef.current.didDrag) return;

    const STEP_PX = 20;
    let deltaY = e.clientY - gestureRef.current.lastStepY;

    if (hasMultiple) {
      while (deltaY <= -STEP_PX) {
        gestureRef.current.lastStepY -= STEP_PX;
        deltaY = e.clientY - gestureRef.current.lastStepY;
        onStepRef.current(1);
        try {
          navigator.vibrate?.(8);
        } catch {
          // ignore
        }
      }
      while (deltaY >= STEP_PX) {
        gestureRef.current.lastStepY += STEP_PX;
        deltaY = e.clientY - gestureRef.current.lastStepY;
        onStepRef.current(-1);
        try {
          navigator.vibrate?.(8);
        } catch {
          // ignore
        }
      }
      setSkipAnim(true);
      setDragY(Math.max(-CYLINDER_PITCH, Math.min(CYLINDER_PITCH, deltaY * 1.15)));
    } else {
      setSkipAnim(true);
      setDragY(Math.max(-8, Math.min(8, deltaY * 0.35)));
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active) return;
    const wasDrag = gestureRef.current.didDrag;
    const wasAutoRoll = gestureRef.current.didAutoRoll;
    gestureRef.current.active = false;
    stopAutoTimers();
    setIsDragging(false);
    setSkipAnim(false);
    setDragY(0);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (!wasDrag && !wasAutoRoll && !disabled && e.type === 'pointerup') {
      animateCylinderStep(1);
    }
  };

  const cylinderRows = hasMultiple
    ? [
        { offset: -1, item: prevProfile },
        { offset: 0, item: activeProfile },
        { offset: 1, item: nextProfile },
      ]
    : [{ offset: 0, item: activeProfile }];

  const isRolling = isDragging || isAutoRolling || dragY !== 0;

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          animateCylinderStep(1);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          animateCylinderStep(-1);
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onWheel={(e) => {
        if (disabled) return;
        e.preventDefault();
        animateCylinderStep(e.deltaY > 0 ? 1 : -1);
      }}
      title={pickLang(
        lang,
        'Posun nahoru/dolů nebo podržením otáčejte válec lezců',
        'Drag up/down or hold to roll climber cylinder',
        'Hoch/Runter ziehen oder halten zum Drehen der Kletterer-Walze'
      )}
      className={`relative h-11 overflow-hidden rounded-xl border touch-none select-none cursor-ns-resize transition-colors ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      } ${
        darkOverlay
          ? flash || isAutoRolling
            ? 'bg-red-600/95 text-white border-red-400 shadow-lg backdrop-blur-sm'
            : 'bg-slate-950/90 hover:bg-slate-900 text-white border-white/25 shadow-lg backdrop-blur-sm'
          : flash || isAutoRolling
          ? 'bg-red-600 text-white border-red-500 shadow-sm'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'
      } ${className}`}
    >
      {/* Subtle 3D Cylinder Top/Bottom Shading */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-2.5 z-10 bg-gradient-to-b ${
          darkOverlay
            ? 'from-black/45 to-transparent'
            : flash || isAutoRolling
            ? 'from-black/15 to-transparent'
            : 'from-slate-200/75 dark:from-slate-950/60 to-transparent'
        }`}
      />
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-2.5 z-10 bg-gradient-to-t ${
          darkOverlay
            ? 'from-black/45 to-transparent'
            : flash || isAutoRolling
            ? 'from-black/15 to-transparent'
            : 'from-slate-200/75 dark:from-slate-950/60 to-transparent'
        }`}
      />

      {/* Rotating Drum Items */}
      <div className="relative w-full h-full flex items-center justify-center px-2.5 pr-6">
        {/* Intrinsic width sizer so w-fit containers expand cleanly to full climber name */}
        <div aria-hidden="true" className="invisible min-w-0 max-w-full flex items-center justify-center gap-1.5 text-center pointer-events-none">
          <span className="shrink-0 text-sm leading-none">{activeProfile.flagEmoji || '🧗'}</span>
          <span
            className={`font-bold break-words whitespace-normal ${
              activeProfile.name.length > 24
                ? 'text-[10px] leading-[1.1]'
                : activeProfile.name.length > 16
                ? 'text-[11px] leading-[1.15]'
                : 'text-xs leading-tight'
            }`}
          >
            {activeProfile.name}
          </span>
        </div>
        {cylinderRows.map(({ offset, item }) => {
          if (!item) return null;
          const yPx = offset * CYLINDER_PITCH + dragY;
          const distNorm = Math.min(1.4, Math.abs(yPx) / CYLINDER_PITCH);
          const scale = Math.max(0.8, 1 - distNorm * 0.16);
          const idleOpacity = offset === 0 ? 1 : 0.18;
          const rollingOpacity = Math.max(0.05, 1 - distNorm * 0.78);
          const opacity = isRolling ? rollingOpacity : idleOpacity;
          const nameLen = item.name.length;
          const sizeClass =
            nameLen > 24
              ? 'text-[10px] leading-[1.1]'
              : nameLen > 16
              ? 'text-[11px] leading-[1.15]'
              : 'text-xs leading-tight';

          return (
            <div
              key={`${item.id}-${offset}`}
              style={{
                transform: `translateY(${yPx}px) scale(${scale})`,
                opacity,
              }}
              className={`absolute inset-x-1.5 pr-4 flex items-center justify-center gap-1.5 text-center pointer-events-none ${
                skipAnim ? 'transition-none' : 'transition-[transform,opacity] duration-200 ease-out'
              }`}
            >
              <span className="shrink-0 text-sm leading-none">{item.flagEmoji || '🧗'}</span>
              <span className={`font-bold break-words whitespace-normal ${sizeClass}`}>
                {item.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* Right Drum Indicator */}
      <ChevronsUpDown
        className={`pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 z-20 ${
          flash || isAutoRolling ? 'text-white' : darkOverlay ? 'text-slate-300' : 'text-slate-400'
        }`}
      />
    </div>
  );
};

export const SmartTimer: React.FC<SmartTimerProps> = ({
  onRunFinished,
  onOpenAnalysis,
  currentCategory,
  lang,
  userProfile,
  appSettings,
  onUpdateAppSettings,
  soloConfig,
  onSoloConfigChange,
  soloLaunchNonce = 0,
  wallSegmentConfig,
  onWallSegmentChange,
  segmentLaunchNonce = 0,
  onProfileSwitched,
  onOpenGhostTab,
  onDeleteRun,
}) => {
  const profile = userProfile || getUserProfile();
  const effectiveSettings = appSettings || getAppSettings();
  const t = TRANSLATIONS[lang];
  const routeDef = ROUTE_DEFINITIONS[currentCategory];

  const isSoloEnabled = Boolean(soloConfig?.enabled);
  const activeSegment = wallSegmentConfig || getWallSegmentConfig();
  const isSegmentTraining = activeSegment.segmentId !== 'full';
  const isFlyingHandStart = isSegmentTraining && activeSegment.startTrigger === 'hand';

  // Unified Pre-configured Settings (always record video when Solo Auto-Record is enabled)
  const recordVideoOnRun = effectiveSettings.recordVideoOnRun || Boolean(soloConfig?.enabled && soloConfig.autoRecordVideo);
  const videoTargetFps = effectiveSettings.videoFps;
  const includePoseInVideo = effectiveSettings.includePoseInVideo;
  const videoTimeMode = effectiveSettings.videoTimeMode;
  const videoTrimMarginSec = effectiveSettings.videoTrimMarginSec;
  const autoSaveVideoOnFinish = effectiveSettings.autoSaveVideoOnFinish;
  const ifscStartWithCamera = effectiveSettings.ifscStartWithCamera;
  const sensitivityPreset = effectiveSettings.sensitivityPreset;
  const showGuides = effectiveSettings.showGuides;
  const maxCameraFov = effectiveSettings.maxCameraFov !== false;
  const cameraFit = maxCameraFov ? 'contain' : effectiveSettings.cameraFit;
  const showTimerHints = effectiveSettings.showTimerHints;
  const showPoseTelemetry = Boolean(effectiveSettings.showPoseTelemetry);
  const autoAdvanceClimber = Boolean(effectiveSettings.autoAdvanceClimber);

  // Inline Rotating Cylinder Climber Switcher
  const [climberProfiles, setClimberProfiles] = useState<UserProfile[]>(getAllProfiles);
  const [climberSwitchFlash, setClimberSwitchFlash] = useState<boolean>(false);
  const [dismissedHintsForSession, setDismissedHintsForSession] = useState<boolean>(false);
  const [dismissedSegmentId, setDismissedSegmentId] = useState<string | null>(null);

  // Timer states
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [countdownState, setCountdownState] = useState<CountdownState>('idle');
  const [startMode, setStartMode] = useState<StartMode>(() => effectiveSettings.defaultStartMode);
  const [manualEntryTime, setManualEntryTime] = useState<string>('');
  const [manualEntrySplit1, setManualEntrySplit1] = useState<string>('');
  const [manualEntrySplit2, setManualEntrySplit2] = useState<string>('');
  const [manualEntryShowSplits, setManualEntryShowSplits] = useState<boolean>(false);
  const [manualEntryFalseStart, setManualEntryFalseStart] = useState<boolean>(false);
  const [manualEntryNote, setManualEntryNote] = useState<string>('');

  // Splits & Reaction
  const [split1Time, setSplit1Time] = useState<number | null>(null);
  const [split2Time, setSplit2Time] = useState<number | null>(null);
  const [reactionTime, setReactionTime] = useState<number>(0.138);
  const [isFalseStart, setIsFalseStart] = useState<boolean>(false);
  const [falseStartReason, setFalseStartReason] = useState<string | null>(null);
  const [finishedRun, setFinishedRun] = useState<SpeedRun | null>(null);

  // Active Camera & Video Recording
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(() => effectiveSettings.defaultFacingMode);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [videoPlaybackRate, setVideoPlaybackRate] = useState<number>(1.0);
  const [playbackVideoSec, setPlaybackVideoSec] = useState<number>(0);
  const [isPlaybackPlaying, setIsPlaybackPlaying] = useState<boolean>(false);
  const [showDeleteVideoConfirm, setShowDeleteVideoConfirm] = useState<boolean>(false);
  const [showDeleteRunConfirm, setShowDeleteRunConfirm] = useState<boolean>(false);

  // Viewfinder & Positioning Helpers (only active in AI Kamera mode)
  const [isCameraExpanded, setIsCameraExpanded] = useState<boolean>(false);
  const [showModeMenu, setShowModeMenu] = useState<boolean>(false);
  const [showCameraTools, setShowCameraTools] = useState<boolean>(false);
  const [showSoundScanner, setShowSoundScanner] = useState<boolean>(false);
  const [showRunVideo, setShowRunVideo] = useState<boolean>(false);
  const [showCameraGuide, setShowCameraGuide] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CAMERA_GUIDE_SEEN_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [showWelcomeStrip, setShowWelcomeStrip] = useState<boolean>(() => {
    try {
      return localStorage.getItem(WELCOME_GUIDE_SEEN_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [gestureToast, setGestureToast] = useState<string | null>(null);
  const [swipePreview, setSwipePreview] = useState<
    'save' | 'delete' | 'restart' | 'exit' | 'need_two_fingers' | null
  >(null);

  useEffect(() => {
    setShowRunVideo(false);
  }, [finishedRun?.id]);

  const dismissCameraGuide = () => {
    setShowCameraGuide(false);
    try {
      localStorage.setItem(CAMERA_GUIDE_SEEN_KEY, 'true');
    } catch {
      // ignore
    }
  };

  const dismissWelcomeStrip = () => {
    setShowWelcomeStrip(false);
    try {
      localStorage.setItem(WELCOME_GUIDE_SEEN_KEY, 'true');
    } catch {
      // ignore
    }
  };

  // Per-category Horizontal Trigger Lines: ONLY Bottom (Start) and Top (Finish) are calibrated; splits are auto-computed!
  const [calibrations, setCalibrations] = useState<Record<RouteCategory, CategoryCalibration>>(getStoredCalibrations);
  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [calibrationSavedToast, setCalibrationSavedToast] = useState<string | null>(null);

  const isYouthRoute = currentCategory === 'youth_u15' || currentCategory === 'youth_u13';
  const activeCalibration = calibrations[currentCategory] || DEFAULT_CATEGORY_CALIBRATIONS[currentCategory];
  const startZoneY = activeCalibration.startY;
  const finishZoneY = Math.min(startZoneY - 12, activeCalibration.finishY);

  // Split gate structure:
  // - Full 15m wall: 2 auto-calculated splits (5m = 1/3 up, 10m = 2/3 up)
  // - Full 10m wall (or 0-10m segment): ONLY 1 auto-calculated split (5m = 1/2 midpoint)
  // - Shorter / flying segments: 0 intermediate splits (pure Start -> Finish)
  const hasSplit1Gate =
    activeSegment.segmentId === 'full' || (!isYouthRoute && activeSegment.segmentId === '0_10');
  const hasSplit2Gate = activeSegment.segmentId === 'full' && !isYouthRoute;

  const split1ZoneY = hasSplit2Gate
    ? Math.round(startZoneY - (startZoneY - finishZoneY) / 3)
    : Math.round((startZoneY + finishZoneY) / 2);
  const split2ZoneY = Math.round(startZoneY - ((startZoneY - finishZoneY) * 2) / 3);

  // Active inline long-press editor & live drag state (ONLY bottom 'foot' & top 'hand' lines)
  const [editingLine, setEditingLine] = useState<'foot' | 'hand' | null>(null);
  const [draggingLine, setDraggingLine] = useState<'foot' | 'hand' | null>(null);

  // Video saving feedback & background queue state
  const [videoShareFeedback, setVideoShareFeedback] = useState<string | null>(null);
  const [showCloudPicker, setShowCloudPicker] = useState<boolean>(false);
  const [actualCameraFps, setActualCameraFps] = useState<number | null>(null);
  const [cameraFovBadge, setCameraFovBadge] = useState<string | null>(null);
  const [soloPrepRemainingSec, setSoloPrepRemainingSec] = useState<number>(0);
  const [soloRestRemainingSec, setSoloRestRemainingSec] = useState<number>(0);
  const [soloVoiceStatus, setSoloVoiceStatus] = useState<'off' | 'listening' | 'unsupported'>('off');
  const [isPostRollRecording, setIsPostRollRecording] = useState<boolean>(false);
  const [postRollRemainingSec, setPostRollRemainingSec] = useState<number>(0);
  const [bgExportUi, setBgExportUi] = useState<{
    pendingCount: number;
    activeLabel: string | null;
    finishedToast: string | null;
    readyShareJob: {
      id: string;
      filename: string;
      blob: Blob;
      mimeType: string;
      run: SpeedRun;
    } | null;
    readyDownloads: {
      id: string;
      runId: string;
      filename: string;
      blob: Blob;
      mimeType: string;
      run: SpeedRun;
    }[];
  }>({
    pendingCount: 0,
    activeLabel: null,
    finishedToast: null,
    readyShareJob: null,
    readyDownloads: [],
  });
  const [videoBoxRect, setVideoBoxRect] = useState<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: 100,
    height: 100,
  });

  // Real-time AI Climber Pose Tracking (Green = Foot, Blue = Torso, Red = Hands) + Tap-to-Lock
  const [trackedPose, setTrackedPose] = useState<TrackedPose>(EMPTY_POSE);
  const [secondaryPoses, setSecondaryPoses] = useState<TrackedPoint[]>([]);
  const [lockedClimber, setLockedClimber] = useState<{ laneX: number; lastX: number; lastY: number } | null>(null);
  const [isPickingClimber, setIsPickingClimber] = useState<boolean>(false);
  const [poseEngineState, setPoseEngineState] = useState<'idle' | 'loading' | 'mediapipe' | 'fallback'>('idle');
  const [wallBgReady, setWallBgReady] = useState<boolean>(false);
  const [lastLineTrigger, setLastLineTrigger] = useState<'start' | 'split1' | 'split2' | 'finish' | null>(null);

  const soundThreshold = sensitivityPreset === 'low' ? 62 : sensitivityPreset === 'high' ? 32 : 46;

  const categoryName = lang === 'cs' ? routeDef.nameCs : lang === 'de' ? routeDef.nameDe : routeDef.nameEn;
  const isYouthCategory = currentCategory === 'youth_u15' || currentCategory === 'youth_u13';
  const isAiCameraMode = startMode === 'camera_motion';

  // Refresh saved climber profiles whenever userProfile changes
  useEffect(() => {
    setClimberProfiles(getAllProfiles());
  }, [userProfile]);

  // Sync defaultStartMode / defaultFacingMode when changed in SettingsModal
  useEffect(() => {
    setStartMode(effectiveSettings.defaultStartMode);
  }, [effectiveSettings.defaultStartMode]);

  useEffect(() => {
    if (!cameraActive) {
      setFacingMode(effectiveSettings.defaultFacingMode);
    }
  }, [effectiveSettings.defaultFacingMode, cameraActive]);

  const handleSwitchClimber = useCallback(
    (targetId: string) => {
      const switched = setActiveProfileId(targetId);
      setClimberProfiles(getAllProfiles());
      onProfileSwitched?.(switched);
      const cat: RouteCategory = switched.defaultCategory || 'adults_15m';
      const wallBadge = cat === 'youth_u15' ? '10m U15' : cat === 'youth_u13' ? '10m U13' : '15m';
      setClimberSwitchFlash(true);
      setTimeout(() => setClimberSwitchFlash(false), 260);
      setCalibrationSavedToast(
        `🧗 ${switched.flagEmoji || ''} ${switched.name} · ${wallBadge}`
      );
      setTimeout(() => setCalibrationSavedToast(null), 1800);
    },
    [onProfileSwitched]
  );

  const stepClimber = useCallback(
    (delta: 1 | -1) => {
      if (isRunning) return;
      const list = getAllProfiles();
      setClimberProfiles(list);
      if (list.length <= 1) {
        setShowModeMenu(false);
        setShowCameraTools(false);
        setCalibrationSavedToast(
          pickLang(
            lang,
            'Přidejte dalšího lezce přes ikonu profilu nahoře ↗',
            'Add another climber via the top profile icon ↗',
            'Weiteren Kletterer über das Profil-Symbol oben hinzufügen ↗'
          )
        );
        setTimeout(() => setCalibrationSavedToast(null), 2200);
        return;
      }
      const curIdx = Math.max(
        0,
        list.findIndex((p) => p.id === profile.id)
      );
      const nextIdx = (curIdx + delta + list.length) % list.length;
      handleSwitchClimber(list[nextIdx].id);
    },
    [isRunning, profile.id, handleSwitchClimber, lang]
  );

  useEffect(() => {
    setDismissedSegmentId(null);
  }, [segmentLaunchNonce, activeSegment.segmentId]);

  const dismissTimerHintsBanner = useCallback(() => {
    setDismissedHintsForSession(true);
    if (onUpdateAppSettings && effectiveSettings.showTimerHints) {
      onUpdateAppSettings({ ...effectiveSettings, showTimerHints: false });
    }
  }, [onUpdateAppSettings, effectiveSettings]);

  // Calibration updater methods
  const updateCalibrationField = <K extends keyof CategoryCalibration>(field: K, val: CategoryCalibration[K]) => {
    setCalibrations((prev) => {
      const current = prev[currentCategory] || DEFAULT_CATEGORY_CALIBRATIONS[currentCategory];
      const updated = {
        ...prev,
        [currentCategory]: {
          ...current,
          [field]: val,
        },
      };
      try {
        localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const updateCalibration = (
    field: 'finishY' | 'startY' | 'footPadX' | 'handPadX',
    delta: number
  ) => {
    setCalibrations((prev) => {
      const current = prev[currentCategory] || DEFAULT_CATEGORY_CALIBRATIONS[currentCategory];
      const currentVal = Number(current[field] ?? 50);
      const minVal =
        field === 'finishY'
          ? 2
          : field === 'startY'
          ? Math.max(40, Number(current.finishY ?? 6) + 12)
          : 10;
      const maxVal =
        field === 'finishY'
          ? Math.min(75, Number(current.startY ?? 82) - 12)
          : field === 'startY'
          ? 95
          : 90;
      const newVal = Math.min(maxVal, Math.max(minVal, currentVal + delta));
      const updated = {
        ...prev,
        [currentCategory]: {
          ...current,
          [field]: newVal,
        },
      };
      try {
        localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const resetCategoryCalibration = () => {
    setCalibrations((prev) => {
      const updated = {
        ...prev,
        [currentCategory]: { ...DEFAULT_CATEGORY_CALIBRATIONS[currentCategory] },
      };
      try {
        localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
    setCalibrationSavedToast(
      pickLang(
        lang,
        `Obnoveno výchozí pro ${categoryName}`,
        `Defaults restored for ${categoryName}`,
        `Standardwerte für ${categoryName} wiederhergestellt`
      )
    );
    setTimeout(() => setCalibrationSavedToast(null), 2500);
  };

  const saveCalibrationExplicit = () => {
    try {
      localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(calibrations));
      setCalibrationSavedToast(
        pickLang(
          lang,
          `Kalibrace pro ${categoryName} uložena!`,
          `Calibration for ${categoryName} saved!`,
          `Kalibrierung für ${categoryName} gespeichert!`
        )
      );
      setTimeout(() => setCalibrationSavedToast(null), 2500);
    } catch {
      // ignore
    }
  };

  // Direct Screen Tap to Start / Stop (No scrolling needed!)
  const handleScreenTapAction = () => {
    if (isRunning) {
      stopTimer();
      return;
    }
    if (countdownState === 'armed' || countdownState === 'marks' || countdownState === 'ready' || countdownState === 'beeps') {
      clearCountdownTimeouts();
      ifscReactionPendingRef.current = false;
      footArmedBelowLineRef.current = false;
      setCountdownState('idle');
      return;
    }
    if (countdownState === 'idle') {
      if (startMode === 'camera_motion') {
        handleArmSensorStart();
      } else if (startMode === 'ifsc_countdown') {
        triggerIFSCCountdown();
      } else if (startMode === 'manual') {
        startTimerNow(0.138);
      } else if (startMode === 'sound_trigger') {
        handleArmSensorStart();
      }
    }
  };

  const getLineToastLabel = (line: 'foot' | 'hand', val: number) => {
    if (line === 'foot') {
      return isFlyingHandStart
        ? pickLang(
            lang,
            `🔵 Spodní start úseku (Ruka) nastaven na ${val}%`,
            `🔵 Bottom segment start (Hand) set to ${val}%`,
            `🔵 Unterer Abschnittsstart (Hand) auf ${val}% gesetzt`
          )
        : pickLang(
            lang,
            `🟢 Spodní linie (Start – Noha) nastavena na ${val}%`,
            `🟢 Bottom line (Start – Foot) set to ${val}%`,
            `🟢 Untere Linie (Start – Fuß) auf ${val}% gesetzt`
          );
    }
    return pickLang(
      lang,
      `🔴 Horní linie (Cíl – Ruka) nastavena na ${val}%`,
      `🔴 Top line (Finish – Hand) set to ${val}%`,
      `🔴 Obere Linie (Ziel – Hand) auf ${val}% gesetzt`
    );
  };

  const getLinePercentValue = (line: 'foot' | 'hand') => {
    if (line === 'foot') return startZoneY;
    return finishZoneY;
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressMetaRef.current = null;
  };

  // Direct Touch/Pointer Dragging on Bottom & Top AI Kamera Lines (with 280ms Long-Press Activation)
  const handleLinePointerDown = (
    line: 'foot' | 'hand',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!isAiCameraMode || isRunning || isPickingClimber) return;

    // If this line is already open for editing or calibration mode is active, start dragging immediately
    if (isCalibrating || editingLine === line) {
      clearLongPressTimer();
      e.stopPropagation();
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if capture unsupported
      }
      setEditingLine(line);
      setDraggingLine(line);
      return;
    }

    // Otherwise start a 280ms hold timer so normal vertical scrolling still works if finger moves immediately
    clearLongPressTimer();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    longPressMetaRef.current = {
      line,
      startX: e.clientX,
      startY: e.clientY,
      pointerId,
      targetEl,
    };

    longPressTimerRef.current = window.setTimeout(() => {
      const meta = longPressMetaRef.current;
      longPressTimerRef.current = null;
      if (!meta || meta.line !== line) return;
      try {
        meta.targetEl?.setPointerCapture(meta.pointerId);
      } catch {
        // ignore if capture unsupported
      }
      try {
        navigator.vibrate?.(18);
      } catch {
        // ignore
      }
      justDraggedRef.current = true;
      setEditingLine(line);
      setDraggingLine(line);
    }, 280);
  };

  const handleLinePointerMove = (
    line: 'foot' | 'hand',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (draggingLine === line && lineDragBoxRef.current) {
      e.stopPropagation();
      const boxRect = lineDragBoxRef.current.getBoundingClientRect();
      const rawPct = Math.round(((e.clientY - boxRect.top) / Math.max(1, boxRect.height)) * 100);

      if (line === 'foot') {
        const minStart = Math.max(40, finishZoneY + 12);
        updateCalibrationField('startY', Math.min(95, Math.max(minStart, rawPct)));
      } else {
        const maxFinish = Math.min(75, startZoneY - 12);
        updateCalibrationField('finishY', Math.min(maxFinish, Math.max(2, rawPct)));
      }
      return;
    }

    // Cancel pending long-press if user moves finger > 10px (e.g. scrolling the page)
    const meta = longPressMetaRef.current;
    if (meta && meta.line === line) {
      const dist = Math.hypot(e.clientX - meta.startX, e.clientY - meta.startY);
      if (dist > 10) {
        clearLongPressTimer();
      }
    }
  };

  const handleLinePointerUp = (
    line: 'foot' | 'hand',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    clearLongPressTimer();
    if (draggingLine !== line) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    justDraggedRef.current = true;
    setTimeout(() => {
      justDraggedRef.current = false;
    }, 120);
    setDraggingLine(null);

    const val = getLinePercentValue(line);
    setCalibrationSavedToast(getLineToastLabel(line, val));
    setTimeout(() => setCalibrationSavedToast(null), 1800);
  };

  // Lock / Unlock specific climber by coordinates so passersby cannot steal tracking
  const lockOntoPoint = useCallback((rawX: number, rawY: number) => {
    const x = Math.max(4, Math.min(96, rawX));
    const y = Math.max(4, Math.min(96, rawY));
    const nextLock = { laneX: x, lastX: x, lastY: y };
    lockedClimberRef.current = nextLock;
    setLockedClimber(nextLock);
    setIsPickingClimber(false);
    prevFootYRef.current = null;
    footArmedBelowLineRef.current = false;
    setCalibrationSavedToast(
      pickLang(
        lang,
        '🔒 Lezec zafixován — kolemjdoucí budou ignorováni',
        '🔒 Climber locked — passersby will be ignored',
        '🔒 Kletterer fixiert — Passanten werden ignoriert'
      )
    );
    setTimeout(() => setCalibrationSavedToast(null), 2500);
  }, [lang]);

  const unlockClimber = useCallback(() => {
    lockedClimberRef.current = null;
    setLockedClimber(null);
    setIsPickingClimber(false);
    setCalibrationSavedToast(
      pickLang(lang, '🔓 Fixace lezce zrušena', '🔓 Climber lock released', '🔓 Fixierung aufgehoben')
    );
    setTimeout(() => setCalibrationSavedToast(null), 1800);
  }, [lang]);

  // Viewfinder Click: handles climber tap-to-lock, closing active line editor, or starts/stops timer
  const handleViewfinderClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (justDraggedRef.current || draggingLine || justSwipedRef.current) return;

    const getBoxPercentCoords = () => {
      const boxRect = lineDragBoxRef.current?.getBoundingClientRect();
      if (boxRect && boxRect.width > 0 && boxRect.height > 0) {
        return {
          x: Math.max(1, Math.min(99, ((e.clientX - boxRect.left) / boxRect.width) * 100)),
          y: Math.max(1, Math.min(99, ((e.clientY - boxRect.top) / boxRect.height) * 100)),
        };
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const boxLeftPx = rect.left + (videoBoxRect.left / 100) * rect.width;
      const boxWidthPx = Math.max(1, (videoBoxRect.width / 100) * rect.width);
      const boxTopPx = rect.top + (videoBoxRect.top / 100) * rect.height;
      const boxHeightPx = Math.max(1, (videoBoxRect.height / 100) * rect.height);
      return {
        x: Math.max(1, Math.min(99, ((e.clientX - boxLeftPx) / boxWidthPx) * 100)),
        y: Math.max(1, Math.min(99, ((e.clientY - boxTopPx) / boxHeightPx) * 100)),
      };
    };

    if (isAiCameraMode && isPickingClimber) {
      const pt = getBoxPercentCoords();
      let targetX = pt.x;
      let targetY = pt.y;
      let bestDist = 26;
      for (const cand of candidateBodiesRef.current) {
        const d = Math.hypot(cand.x - pt.x, cand.y - pt.y);
        if (d < bestDist) {
          bestDist = d;
          targetX = cand.x;
          targetY = cand.y;
        }
      }
      lockOntoPoint(targetX, targetY);
      return;
    }

    if (isAiCameraMode && (editingLine || isCalibrating)) {
      setEditingLine(null);
      setIsCalibrating(false);
      saveCalibrationExplicit();
      return;
    }

    handleScreenTapAction();
  };

  // Format safe export filename: ClimberName_YYYY-MM-DD_HH-mm_6.482s.webm
  const buildVideoFilename = (run: SpeedRun, ext: string): string => {
    const rawName = (run.climberName || 'lezec').trim();
    const safeName =
      rawName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'lezec';

    const d = run.date ? new Date(run.date) : new Date();
    const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
    const yyyy = validDate.getFullYear();
    const mm = String(validDate.getMonth() + 1).padStart(2, '0');
    const dd = String(validDate.getDate()).padStart(2, '0');
    const hh = String(validDate.getHours()).padStart(2, '0');
    const min = String(validDate.getMinutes()).padStart(2, '0');

    const datePart = `${yyyy}-${mm}-${dd}_${hh}-${min}`;
    const timePart = `${run.totalTime.toFixed(3)}s`;
    return `${safeName}_${datePart}_${timePart}.${ext}`;
  };

  // Helper: find nearest recorded AI pose sample to a video timestamp (for preview & export)
  const findPoseSampleAtTime = useCallback(
    (timeline: RecordedPoseSample[] | undefined, tSec: number): RecordedPoseSample | null => {
      if (!timeline || timeline.length === 0) return null;
      let lo = 0;
      let hi = timeline.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (timeline[mid].tSec < tSec) lo = mid + 1;
        else hi = mid;
      }
      let best = timeline[lo];
      if (lo > 0 && Math.abs(timeline[lo - 1].tSec - tSec) < Math.abs(best.tSec - tSec)) {
        best = timeline[lo - 1];
      }
      return Math.abs(best.tSec - tSec) <= 0.45 ? best : null;
    },
    []
  );

  // Burn timer overlay ('running' | 'final' | 'none') + trimmed margins + optional AI pose overlay into exported video
  // IMPORTANT: Never pauses live camera so the next climber can immediately start while this encodes in the background.
  const getAnnotatedVideoBlob = async (
    run: SpeedRun,
    options?: {
      withPoseOverlay?: boolean;
      videoTimeMode?: VideoTimeOverlayMode;
      exportFps?: 30 | 60;
      trimMarginSec?: 0 | 1 | 3;
    }
  ): Promise<{ blob: Blob; ext: string; mimeType: string } | null> => {
    const savedMem = recordedPoseDataMapRef.current.get(run.id);
    const resolvedVideoUrl = run.videoUrl || savedMem?.videoUrl;
    if (!resolvedVideoUrl) return null;

    const timing = run.videoTiming || savedMem?.timing;
    const calLines = run.videoCalibration || savedMem?.calibration;
    const poseTimeline = run.poseTimeline || savedMem?.poseTimeline;

    const withPoseOverlay = options?.withPoseOverlay ?? includePoseInVideo;
    const mode: VideoTimeOverlayMode = options?.videoTimeMode ?? videoTimeMode;
    const exportFps = options?.exportFps ?? videoTargetFps;
    const hasPoseData = Boolean(withPoseOverlay && poseTimeline && poseTimeline.length > 0);

    const cacheKey = `${run.id}_v6_${exportFps}fps_${mode}_${hasPoseData ? 'pose' : 'clean'}_${run.totalTime.toFixed(3)}`;
    if (exportedVideoCacheRef.current?.key === cacheKey) {
      return exportedVideoCacheRef.current.result;
    }

    const fallbackRawBlob = async () => {
      if (savedMem?.rawBlob && savedMem.rawBlob.size > 0) {
        const mime = savedMem.rawBlob.type || 'video/webm';
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const res = { blob: savedMem.rawBlob, ext, mimeType: mime };
        exportedVideoCacheRef.current = { key: cacheKey, result: res };
        return res;
      }
      try {
        const resp = await fetch(resolvedVideoUrl);
        const raw = await resp.blob();
        const ext = (raw.type || '').includes('mp4') ? 'mp4' : 'webm';
        const res = { blob: raw, ext, mimeType: raw.type || 'video/webm' };
        exportedVideoCacheRef.current = { key: cacheKey, result: res };
        return res;
      } catch {
        return null;
      }
    };

    // Instant <50ms save when no timer overlay and no AI pose dots are requested
    if (mode === 'none' && !hasPoseData) {
      return fallbackRawBlob();
    }

    const runRouteLabel =
      run.routeCategory === 'adults_15m' ? '15m' : run.routeCategory === 'youth_u15' ? '10m U15' : '10m U13';
    const baseClimberLabel = `${(run.climberName || 'LEZEC').toUpperCase()} · ${runRouteLabel}`;

    const formatVideoTime = (sec: number) => {
      const clamped = Math.max(0, Math.min(run.totalTime, sec));
      const whole = Math.floor(clamped);
      const frac = Math.floor((clamped - whole) * 1000);
      return `${whole.toString().padStart(2, '0')}.${frac.toString().padStart(3, '0')} s`;
    };

    const maxTimeReference = formatVideoTime(run.totalTime);

    if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
      return fallbackRawBlob();
    }

    // Only gently throttle idle background AI detection during export (live camera stays running!)
    isExportingVideoRef.current = true;

    try {
      const offscreenVideo = document.createElement('video');
      offscreenVideo.src = resolvedVideoUrl;
      offscreenVideo.muted = true;
      offscreenVideo.playsInline = true;
      offscreenVideo.preload = 'auto';

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('video load timeout')), 6000);
        offscreenVideo.onloadeddata = () => {
          clearTimeout(timeout);
          resolve();
        };
        offscreenVideo.onerror = () => {
          clearTimeout(timeout);
          reject(new Error('video load error'));
        };
        offscreenVideo.load();
      });

      const vidDurLimit =
        Number.isFinite(offscreenVideo.duration) && offscreenVideo.duration > 0.4
          ? offscreenVideo.duration - 0.3
          : Number.POSITIVE_INFINITY;
      const trimStartSec = timing ? Math.max(0, Math.min(timing.preRollStartSec, vidDurLimit)) : 0;
      const trimEndSec = timing ? timing.postRollEndSec : Number.POSITIVE_INFINITY;
      if (trimStartSec > 0.12) {
        await new Promise<void>((resolve) => {
          const seekWait = setTimeout(resolve, 650);
          offscreenVideo.onseeked = () => {
            clearTimeout(seekWait);
            resolve();
          };
          try {
            offscreenVideo.currentTime = trimStartSec;
          } catch {
            clearTimeout(seekWait);
            resolve();
          }
        });
      }

      const natW = offscreenVideo.videoWidth || 1280;
      const natH = offscreenVideo.videoHeight || 720;
      const scale = Math.min(1, 1280 / Math.max(natW, natH));
      const W = Math.max(320, Math.round(natW * scale));
      const H = Math.max(240, Math.round(natH * scale));

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = W;
      exportCanvas.height = H;
      const ctx = exportCanvas.getContext('2d', { alpha: false });

      if (!ctx || typeof exportCanvas.captureStream !== 'function') {
        return fallbackRawBlob();
      }

      let stream = exportCanvas.captureStream(0);
      let videoTrack = stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
      const supportsManualFrame = typeof videoTrack?.requestFrame === 'function';
      if (!supportsManualFrame) {
        stream.getTracks().forEach((tr) => tr.stop());
        stream = exportCanvas.captureStream(exportFps);
        videoTrack = stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
      }

      const mimeTypes = [
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp8',
        'video/webm;codecs=vp9',
        'video/webm',
        'video/webm;codecs=h264',
      ];
      const mimeType = mimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      const recOptions: MediaRecorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: exportFps === 60 ? 6_000_000 : 4_200_000,
      };
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, recOptions);
      } catch {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      // Pre-compute static HUD dimensions
      const minDim = Math.min(W, H);
      const padX = Math.round(W * 0.03);
      const padY = Math.round(H * 0.035);
      const timeFontSize = Math.max(22, Math.round(minDim * 0.068));
      const subFontSize = Math.max(11, Math.round(minDim * 0.024));
      const timeFontStr = `900 ${timeFontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      const subFontStr = `700 ${subFontSize}px system-ui, -apple-system, sans-serif`;

      ctx.font = timeFontStr;
      const timeMetrics = ctx.measureText(maxTimeReference);
      ctx.font = subFontStr;
      const subMetrics = ctx.measureText(`${baseClimberLabel} · START`);

      const innerPadX = Math.round(minDim * 0.026);
      const innerPadY = Math.round(minDim * 0.018);
      const accentW = Math.max(4, Math.round(minDim * 0.009));
      const boxW = Math.max(timeMetrics.width, subMetrics.width) + innerPadX * 2 + accentW + 8;
      const boxH = subFontSize + timeFontSize + innerPadY * 2 + Math.round(minDim * 0.012);
      const boxX = W - padX - boxW;
      const boxY = padY;
      const radius = Math.max(8, Math.round(minDim * 0.022));
      const textStartX = boxX + innerPadX * 0.5 + accentW + Math.round(innerPadX * 0.65);
      const timeTextY = boxY + innerPadY + subFontSize + Math.round(minDim * 0.008);

      const drawPoseDot = (
        pxPct: number,
        pyPct: number,
        color: string,
        labelText: string,
        minD: number
      ) => {
        const cx = (pxPct / 100) * W;
        const cy = (pyPct / 100) * H;
        const r = Math.max(5, Math.round(minD * 0.011));

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        const fontSize = Math.max(10, Math.round(minD * 0.02));
        ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
        const tw = ctx.measureText(labelText).width;
        const px = 6;
        const py = 3;
        const lx = Math.min(W - tw - px * 2 - 4, cx + r + 5);
        const ly = Math.max(4, Math.min(H - fontSize - py * 2 - 4, cy - (fontSize + py * 2) / 2));

        ctx.fillStyle = 'rgba(9, 13, 24, 0.82)';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(lx, ly, tw + px * 2, fontSize + py * 2, 5);
        } else {
          ctx.rect(lx, ly, tw + px * 2, fontSize + py * 2);
        }
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'top';
        ctx.fillText(labelText, lx + px, ly + py);
        ctx.restore();
      };

      const drawWatermarkFrame = (forceFinal = false, frameMediaTime?: number) => {
        ctx.drawImage(offscreenVideo, 0, 0, W, H);
        const vidTime =
          typeof frameMediaTime === 'number' && Number.isFinite(frameMediaTime)
            ? frameMediaTime
            : offscreenVideo.currentTime || 0;

        if (hasPoseData) {
          if (calLines) {
            const lines: { yPct: number; color: string }[] = [
              { yPct: calLines.finishY, color: 'rgba(239, 68, 68, 0.55)' },
              ...(typeof calLines.split2Y === 'number'
                ? [{ yPct: calLines.split2Y, color: 'rgba(167, 139, 250, 0.55)' }]
                : []),
              ...(typeof calLines.split1Y === 'number'
                ? [{ yPct: calLines.split1Y, color: 'rgba(59, 130, 246, 0.55)' }]
                : typeof calLines.midY === 'number'
                ? [{ yPct: calLines.midY, color: 'rgba(59, 130, 246, 0.5)' }]
                : []),
              { yPct: calLines.startY, color: 'rgba(16, 185, 129, 0.55)' },
            ];
            ctx.save();
            ctx.setLineDash([8, 6]);
            ctx.lineWidth = Math.max(1.5, minDim * 0.003);
            for (const ln of lines) {
              const ly = (ln.yPct / 100) * H;
              ctx.strokeStyle = ln.color;
              ctx.beginPath();
              ctx.moveTo(W * 0.04, ly);
              ctx.lineTo(W * 0.96, ly);
              ctx.stroke();
            }
            ctx.restore();
          }

          const sample = findPoseSampleAtTime(poseTimeline, vidTime);
          if (sample) {
            if (sample.skeleton && sample.skeleton.length > 0) {
              ctx.save();
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
              ctx.lineWidth = Math.max(2, minDim * 0.0045);
              ctx.lineCap = 'round';
              for (const seg of sample.skeleton) {
                ctx.beginPath();
                ctx.moveTo((seg.from.x / 100) * W, (seg.from.y / 100) * H);
                ctx.lineTo((seg.to.x / 100) * W, (seg.to.y / 100) * H);
                ctx.stroke();
              }
              ctx.restore();
            }
            drawPoseDot(sample.hands.x, sample.hands.y, '#ef4444', pickLang(lang, 'Ruka', 'Hand', 'Hand'), minDim);
            drawPoseDot(sample.body.x, sample.body.y, '#3b82f6', pickLang(lang, 'Tělo', 'Body', 'Körper'), minDim);
            drawPoseDot(sample.foot.x, sample.foot.y, '#10b981', pickLang(lang, 'Noha', 'Foot', 'Fuß'), minDim);
          }
        }

        if (mode === 'none') {
          return;
        }

        let isPreStart = false;
        let isFinishedFrame = mode === 'final' || forceFinal;
        let timeText = maxTimeReference;

        if (mode === 'running') {
          let currentRunSec = vidTime;
          if (timing) {
            if (forceFinal || vidTime >= timing.climbEndSec) {
              currentRunSec = run.totalTime;
              isFinishedFrame = true;
            } else if (vidTime < timing.climbStartSec) {
              currentRunSec = 0;
              isPreStart = true;
              isFinishedFrame = false;
            } else {
              const climbSpan = Math.max(0.05, timing.climbEndSec - timing.climbStartSec);
              currentRunSec = ((vidTime - timing.climbStartSec) / climbSpan) * run.totalTime;
              isFinishedFrame = currentRunSec >= run.totalTime - 0.012;
            }
          } else {
            const vidDur = offscreenVideo.duration;
            if (forceFinal) {
              currentRunSec = run.totalTime;
            } else if (Number.isFinite(vidDur) && vidDur > 0.25 && vidDur < run.totalTime) {
              currentRunSec = (currentRunSec / vidDur) * run.totalTime;
            }
            isFinishedFrame = forceFinal || currentRunSec >= run.totalTime - 0.012;
          }
          const displaySec = Math.min(run.totalTime, Math.max(0, currentRunSec));
          timeText = isFinishedFrame ? maxTimeReference : formatVideoTime(displaySec);
        }

        const topLabel = isFinishedFrame
          ? `${baseClimberLabel} · ${pickLang(lang, 'CÍL', 'FINISH', 'ZIEL')}`
          : isPreStart
          ? `${baseClimberLabel} · START`
          : baseClimberLabel;

        ctx.save();
        ctx.fillStyle = 'rgba(9, 13, 24, 0.84)';
        ctx.strokeStyle = isFinishedFrame
          ? 'rgba(16, 185, 129, 0.55)'
          : isPreStart
          ? 'rgba(245, 158, 11, 0.55)'
          : 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = Math.max(1, Math.round(minDim * 0.0025));
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(boxX, boxY, boxW, boxH, radius);
        } else {
          ctx.rect(boxX, boxY, boxW, boxH);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isFinishedFrame ? '#10b981' : isPreStart ? '#f59e0b' : '#ef4444';
        ctx.fillRect(boxX + innerPadX * 0.5, boxY + innerPadY, accentW, boxH - innerPadY * 2);

        ctx.fillStyle = isFinishedFrame
          ? 'rgba(167, 243, 208, 0.98)'
          : isPreStart
          ? 'rgba(253, 230, 138, 0.98)'
          : 'rgba(203, 213, 225, 0.95)';
        ctx.font = subFontStr;
        ctx.textBaseline = 'top';
        ctx.fillText(topLabel, textStartX, boxY + innerPadY);

        ctx.fillStyle = '#ffffff';
        ctx.font = timeFontStr;
        ctx.fillText(timeText, textStartX, timeTextY);
        ctx.restore();
      };

      const exportedBlob = await new Promise<Blob>((resolve, reject) => {
        let exportRafId = 0;
        let exportRvfcId = 0;
        let stopped = false;
        let recordingStarted = false;
        let lastDrawnMediaTime = -1;

        type VideoWithRVFC = HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: (now: number, metadata: { mediaTime: number }) => void) => number;
          cancelVideoFrameCallback?: (id: number) => void;
        };
        const vidWithRvfc = offscreenVideo as VideoWithRVFC;
        const hasRVFC = typeof vidWithRvfc.requestVideoFrameCallback === 'function';

        const finishExport = () => {
          if (stopped) return;
          stopped = true;
          cancelAnimationFrame(exportRafId);
          if (hasRVFC && exportRvfcId && typeof vidWithRvfc.cancelVideoFrameCallback === 'function') {
            try {
              vidWithRvfc.cancelVideoFrameCallback(exportRvfcId);
            } catch {
              // ignore
            }
          }
          try {
            offscreenVideo.pause();
          } catch {
            // ignore
          }
          if (recorder.state === 'recording') {
            try {
              recorder.stop();
            } catch {
              reject(new Error('recorder stop failed'));
            }
          } else {
            reject(new Error('recorder not started'));
          }
        };

        const safetyTimer = setTimeout(finishExport, 45000);

        recorder.onstop = () => {
          clearTimeout(safetyTimer);
          const resolvedType = recorder.mimeType || mimeType || 'video/webm';
          const outBlob = new Blob(chunks, { type: resolvedType });
          if (outBlob.size > 0) {
            resolve(outBlob);
          } else {
            reject(new Error('empty exported blob'));
          }
        };

        recorder.onerror = () => {
          clearTimeout(safetyTimer);
          finishExport();
          reject(new Error('recorder error'));
        };

        const pushCanvasFrame = () => {
          if (supportsManualFrame && videoTrack?.requestFrame) {
            try {
              videoTrack.requestFrame();
            } catch {
              // ignore
            }
          }
        };

        const handleDecodedFrame = (tNow: number) => {
          if (stopped) return false;

          if (!recordingStarted && tNow >= Math.max(0, trimStartSec - 0.12)) {
            recordingStarted = true;
            try {
              recorder.start();
            } catch {
              // ignore
            }
          }

          drawWatermarkFrame(false, tNow);
          if (recordingStarted) {
            pushCanvasFrame();
          }

          if (tNow >= trimEndSec) {
            drawWatermarkFrame(true, tNow);
            if (recordingStarted) pushCanvasFrame();
            setTimeout(finishExport, 140);
            return true;
          }
          return false;
        };

        const rvfcLoop = (_now: number, metadata: { mediaTime: number }) => {
          if (stopped) return;
          const tNow = metadata?.mediaTime ?? offscreenVideo.currentTime ?? 0;
          if (tNow > lastDrawnMediaTime + 0.0005 || !recordingStarted) {
            lastDrawnMediaTime = tNow;
            if (handleDecodedFrame(tNow)) return;
          }
          if (!offscreenVideo.ended && !offscreenVideo.paused && vidWithRvfc.requestVideoFrameCallback) {
            exportRvfcId = vidWithRvfc.requestVideoFrameCallback(rvfcLoop);
          }
        };

        const rafLoop = () => {
          if (stopped) return;
          const tNow = offscreenVideo.currentTime || 0;
          if (tNow > lastDrawnMediaTime + 0.001 || !recordingStarted) {
            lastDrawnMediaTime = tNow;
            if (handleDecodedFrame(tNow)) return;
          }
          if (!offscreenVideo.ended && !offscreenVideo.paused) {
            exportRafId = requestAnimationFrame(rafLoop);
          }
        };

        offscreenVideo.onended = () => {
          if (!recordingStarted) {
            recordingStarted = true;
            try {
              recorder.start();
            } catch {
              // ignore
            }
          }
          drawWatermarkFrame(true, offscreenVideo.currentTime || trimEndSec);
          pushCanvasFrame();
          setTimeout(finishExport, 180);
        };

        drawWatermarkFrame(false, offscreenVideo.currentTime || trimStartSec);

        if (hasRVFC && vidWithRvfc.requestVideoFrameCallback) {
          exportRvfcId = vidWithRvfc.requestVideoFrameCallback(rvfcLoop);
        }

        offscreenVideo
          .play()
          .then(() => {
            if (!hasRVFC) {
              exportRafId = requestAnimationFrame(rafLoop);
            }
          })
          .catch((err) => {
            clearTimeout(safetyTimer);
            finishExport();
            reject(err);
          });
      });

      stream.getTracks().forEach((tr) => tr.stop());
      const resolvedMime = exportedBlob.type || mimeType || 'video/webm';
      const ext = resolvedMime.includes('mp4') ? 'mp4' : 'webm';
      const result = { blob: exportedBlob, ext, mimeType: resolvedMime };
      exportedVideoCacheRef.current = { key: cacheKey, result };
      return result;
    } catch {
      return fallbackRawBlob();
    } finally {
      isExportingVideoRef.current = false;
    }
  };

  const isIosDevice = () => {
    if (typeof navigator === 'undefined') return false;
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  };

  const isMobileDevice = () => {
    if (typeof navigator === 'undefined') return false;
    return isIosDevice() || /Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  };

  const hasActiveUserGesture = () => {
    if (typeof navigator === 'undefined') return false;
    const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
    return Boolean(ua?.isActive);
  };

  const canAutoTriggerDownloadNow = () => {
    if (typeof window === 'undefined') return false;
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();
    if (isIosDevice()) return hasActiveUserGesture();
    if (hasActiveUserGesture()) return true;
    return !isMobileDevice() && !inIframe;
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        if (link.parentNode) link.parentNode.removeChild(link);
      } catch {
        // ignore
      }
    }, 1500);
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000);
  };

  const processExportQueue = useCallback(async () => {
    if (isProcessingQueueRef.current) return;
    isProcessingQueueRef.current = true;

    try {
      while (exportQueueRef.current.length > 0) {
        const job = exportQueueRef.current.shift()!;
        activeExportRunIdRef.current = job.run.id;
        const jobLabel = `${job.run.climberName || 'Lezec'} (${job.run.totalTime.toFixed(3)}s)`;
        setBgExportUi((prev) => ({
          ...prev,
          pendingCount: exportQueueRef.current.length + 1,
          activeLabel: jobLabel,
        }));

        try {
          const pendingPostRoll = postRollPromisesByRunRef.current.get(job.run.id);
          if (pendingPostRoll) {
            await pendingPostRoll;
          }

          const mem = recordedPoseDataMapRef.current.get(job.run.id);
          const resolvedRun: SpeedRun = mem
            ? {
                ...job.run,
                videoUrl: job.run.videoUrl || mem.videoUrl,
                videoTiming: job.run.videoTiming || mem.timing,
                videoCalibration: job.run.videoCalibration || mem.calibration,
                poseTimeline: job.run.poseTimeline || mem.poseTimeline,
              }
            : job.run;

          if (!resolvedRun.videoUrl && !mem?.rawBlob) {
            setBgExportUi((prev) => ({
              ...prev,
              finishedToast: `✓ ${pickLang(lang, 'Pokus', 'Attempt', 'Versuch')} ${jobLabel} ${pickLang(lang, 'uložen', 'saved', 'gespeichert')}`,
            }));
            setTimeout(() => {
              setBgExportUi((prev) =>
                prev.finishedToast?.includes(jobLabel) ? { ...prev, finishedToast: null } : prev
              );
            }, 2800);
            continue;
          }

          const exported = await getAnnotatedVideoBlob(resolvedRun, {
            withPoseOverlay: job.withPose,
            videoTimeMode: job.videoTimeMode,
            exportFps: job.exportFps,
            trimMarginSec: job.trimMarginSec,
          });

          if (!exported) continue;
          const filename = buildVideoFilename(resolvedRun, exported.ext);

          // Always store locally inside the phone's IndexedDB vault (never uploaded to any server)
          const autoDownloadAllowed = job.action === 'download' && canAutoTriggerDownloadNow();
          await saveVideoToVault({
            runId: resolvedRun.id,
            filename,
            mimeType: exported.mimeType,
            ext: exported.ext,
            blob: exported.blob,
            sizeBytes: exported.blob.size,
            climberName: resolvedRun.climberName || pickLang(lang, 'Lezec', 'Climber', 'Kletterer'),
            totalTime: resolvedRun.totalTime,
            createdAt: resolvedRun.date || new Date().toISOString(),
            downloadedToPhone: autoDownloadAllowed,
          });

          if (job.action === 'download') {
            if (autoDownloadAllowed) {
              triggerBlobDownload(exported.blob, filename);
              setBgExportUi((prev) => ({
                ...prev,
                finishedToast: `✓ ${pickLang(lang, 'Staženo do telefonu', 'Downloaded to device', 'Auf Gerät heruntergeladen')}: ${filename}`,
              }));
              setTimeout(() => {
                setBgExportUi((prev) =>
                  prev.finishedToast?.includes(filename) ? { ...prev, finishedToast: null } : prev
                );
              }, 3400);
            } else {
              // On mobile phones, delayed <a download> outside active user tap is blocked by Chrome/iOS Safari.
              // Video is stored locally in phone IndexedDB — surface instant 1-tap Save to Phone / Gallery bar!
              setBgExportUi((prev) => ({
                ...prev,
                readyDownloads: [
                  ...prev.readyDownloads.filter((d) => d.runId !== resolvedRun.id),
                  {
                    id: job.id,
                    runId: resolvedRun.id,
                    filename,
                    blob: exported.blob,
                    mimeType: exported.mimeType,
                    run: resolvedRun,
                  },
                ],
              }));
            }
          } else {
            const file = new File([exported.blob], filename, { type: exported.mimeType });
            let sharedOk = false;
            if (
              hasActiveUserGesture() &&
              typeof navigator !== 'undefined' &&
              navigator.canShare &&
              navigator.canShare({ files: [file] })
            ) {
              try {
                await navigator.share({
                  files: [file],
                  title: `Fifteen Speed Climbing - ${resolvedRun.totalTime.toFixed(3)}s`,
                  text: pickLang(
                    lang,
                    `Výlez ${resolvedRun.climberName || 'lezce'} v čase ${resolvedRun.totalTime.toFixed(3)}s`,
                    `${resolvedRun.climberName || 'Climber'} climb in ${resolvedRun.totalTime.toFixed(3)}s`,
                    `${resolvedRun.climberName || 'Kletterer'} Lauf in ${resolvedRun.totalTime.toFixed(3)}s`
                  ),
                });
                sharedOk = true;
              } catch {
                sharedOk = false;
              }
            }

            if (sharedOk) {
              setBgExportUi((prev) => ({
                ...prev,
                finishedToast: `☁️ ${pickLang(lang, 'Odesláno na Disk', 'Sent to Drive', 'An Drive gesendet')}: ${filename}`,
              }));
              setTimeout(() => {
                setBgExportUi((prev) =>
                  prev.finishedToast?.includes(filename) ? { ...prev, finishedToast: null } : prev
                );
              }, 3400);
            } else {
              setBgExportUi((prev) => ({
                ...prev,
                readyShareJob: {
                  id: job.id,
                  filename,
                  blob: exported.blob,
                  mimeType: exported.mimeType,
                  run: resolvedRun,
                },
              }));
            }
          }
        } finally {
          activeExportRunIdRef.current = null;
        }
      }
    } finally {
      isProcessingQueueRef.current = false;
      activeExportRunIdRef.current = null;
      setBgExportUi((prev) => ({
        ...prev,
        pendingCount: 0,
        activeLabel: null,
      }));
    }
  }, [includePoseInVideo, videoTimeMode, videoTargetFps]);

  const enqueueVideoExport = useCallback(
    (run: SpeedRun, action: 'download' | 'share') => {
      if (!getStoredRuns().some((r) => r.id === run.id)) {
        saveRun(run);
      }
      handledAutoSaveRunIdsRef.current.add(run.id);
      if (
        exportQueueRef.current.some((j) => j.run.id === run.id && j.action === action) ||
        activeExportRunIdRef.current === run.id
      ) {
        return;
      }
      const settingsNow = sensorStateRef.current;
      exportQueueRef.current.push({
        id: `exp-${run.id}-${Date.now()}`,
        run,
        action,
        withPose: settingsNow.includePoseInVideo,
        videoTimeMode: settingsNow.videoTimeMode,
        exportFps: settingsNow.videoTargetFps,
        trimMarginSec: settingsNow.videoTrimMarginSec,
      });
      setBgExportUi((prev) => ({
        ...prev,
        pendingCount: exportQueueRef.current.length + (isProcessingQueueRef.current ? 1 : 0),
        activeLabel: prev.activeLabel || `${run.climberName || 'Lezec'} (${run.totalTime.toFixed(3)}s)`,
      }));
      void processExportQueue();
    },
    [processExportQueue]
  );

  // Save/Export locally to phone AND immediately unlock UI so coach can switch climber & start next attempt!
  const enqueueRunSaveAndReadyNext = useCallback(
    (action: 'download' | 'share', runOverride?: SpeedRun) => {
      const targetRun = runOverride || finishedRunRef.current;
      if (!targetRun) return;

      const mem = recordedPoseDataMapRef.current.get(targetRun.id);
      const snapshotRun: SpeedRun = mem
        ? {
            ...targetRun,
            videoUrl: targetRun.videoUrl || mem.videoUrl,
            videoTiming: targetRun.videoTiming || mem.timing,
            videoCalibration: targetRun.videoCalibration || mem.calibration,
            poseTimeline: targetRun.poseTimeline || mem.poseTimeline,
          }
        : targetRun;

      const hasOrExpectsVideo = Boolean(
        snapshotRun.videoUrl ||
          mem?.rawBlob ||
          postRollPromisesByRunRef.current.has(snapshotRun.id) ||
          postRollActiveRef.current
      );

      let triggeredSyncDownload = false;
      if (hasOrExpectsVideo) {
        const settingsNow = sensorStateRef.current;
        const postRollPending = Boolean(
          postRollPromisesByRunRef.current.has(snapshotRun.id) || postRollActiveRef.current
        );
        const poseTimeline = snapshotRun.poseTimeline || mem?.poseTimeline;
        const hasPoseData = Boolean(
          settingsNow.includePoseInVideo && poseTimeline && poseTimeline.length > 0
        );
        const expectedCacheKey = `${snapshotRun.id}_v6_${settingsNow.videoTargetFps}fps_${settingsNow.videoTimeMode}_${hasPoseData ? 'pose' : 'clean'}_${snapshotRun.totalTime.toFixed(3)}`;

        // If user tapped Download and finalized blob is already synchronously available in RAM,
        // trigger download IMMEDIATELY inside the active user tap so mobile browsers never block it!
        if (action === 'download' && !postRollPending) {
          let syncResult: { blob: Blob; ext: string; mimeType: string } | null = null;
          if (exportedVideoCacheRef.current?.key === expectedCacheKey) {
            syncResult = exportedVideoCacheRef.current.result;
          } else if (settingsNow.videoTimeMode === 'none' && !hasPoseData && mem?.rawBlob) {
            const mime = mem.rawBlob.type || 'video/webm';
            const ext = mime.includes('mp4') ? 'mp4' : 'webm';
            syncResult = { blob: mem.rawBlob, ext, mimeType: mime };
            exportedVideoCacheRef.current = { key: expectedCacheKey, result: syncResult };
          }

          if (syncResult) {
            if (!getStoredRuns().some((r) => r.id === snapshotRun.id)) {
              saveRun(snapshotRun);
            }
            handledAutoSaveRunIdsRef.current.add(snapshotRun.id);
            const filename = buildVideoFilename(snapshotRun, syncResult.ext);
            triggerBlobDownload(syncResult.blob, filename);
            void saveVideoToVault({
              runId: snapshotRun.id,
              filename,
              mimeType: syncResult.mimeType,
              ext: syncResult.ext,
              blob: syncResult.blob,
              sizeBytes: syncResult.blob.size,
              climberName: snapshotRun.climberName || 'Lezec',
              totalTime: snapshotRun.totalTime,
              createdAt: snapshotRun.date || new Date().toISOString(),
              downloadedToPhone: true,
            });
            triggeredSyncDownload = true;
          }
        }

        if (!triggeredSyncDownload) {
          enqueueVideoExport(snapshotRun, action);
        }
      } else if (!getStoredRuns().some((r) => r.id === snapshotRun.id)) {
        saveRun(snapshotRun);
      }

      // Clear finished UI immediately for instant next climber start
      setFinishedRun(null);
      setElapsedMs(0);
      setSplit1Time(null);
      setSplit2Time(null);
      split1TimeRef.current = null;
      split2TimeRef.current = null;
      setRecordedVideoUrl(null);
      setShowDeleteVideoConfirm(false);
      setShowDeleteRunConfirm(false);
      setShowCloudPicker(false);
      setLastLineTrigger(null);
      setVideoShareFeedback(null);

      // Coach multi-climber auto-advance queue
      let advancedToName: string | null = null;
      if (sensorStateRef.current.autoAdvanceClimber) {
        const allList = getAllProfiles();
        if (allList.length > 1) {
          const curIdx = allList.findIndex((p) => p.id === sensorStateRef.current.profileId);
          const nextProf = allList[(curIdx >= 0 ? curIdx + 1 : 0) % allList.length];
          if (nextProf && nextProf.id !== sensorStateRef.current.profileId) {
            setActiveProfileId(nextProf.id);
            setClimberProfiles(allList);
            onProfileSwitched?.(nextProf);
            const nextCat: RouteCategory = nextProf.defaultCategory || 'adults_15m';
            const nextWallBadge = nextCat === 'youth_u15' ? '10m U15' : nextCat === 'youth_u13' ? '10m U13' : '15m';
            advancedToName = `${nextProf.flagEmoji || '🧗'} ${nextProf.name} (${nextWallBadge})`;
          }
        }
      }
      const nextSuffix = advancedToName
        ? ` · ${pickLang(lang, 'Další', 'Next', 'Nächster')}: ${advancedToName}`
        : '';

      showGestureFeedback(
        (triggeredSyncDownload
          ? pickLang(
              lang,
              '📥 Stahování do telefonu spuštěno — další lezec může startovat!',
              '📥 Device download started — next climber can start!',
              '📥 Download gestartet — nächster Kletterer kann starten!'
            )
          : hasOrExpectsVideo
          ? action === 'share'
            ? pickLang(
                lang,
                '☁️ Připravuje se na pozadí pro Disk — další lezec může startovat!',
                '☁️ Preparing in background for Drive — next climber can start!',
                '☁️ Wird im Hintergrund für Drive vorbereitet — nächster Kletterer kann starten!'
              )
            : pickLang(
                lang,
                '🎬 Zpracovává se v telefonu na pozadí — další lezec může startovat!',
                '🎬 Processing on device in background — next climber can start!',
                '🎬 Wird auf Gerät im Hintergrund verarbeitet — nächster Kletterer kann starten!'
              )
          : pickLang(
              lang,
              `✓ Pokus (${snapshotRun.totalTime.toFixed(3)}s) uložen — připraveno pro dalšího lezce`,
              `✓ Run (${snapshotRun.totalTime.toFixed(3)}s) saved — ready for next climber`,
              `✓ Lauf (${snapshotRun.totalTime.toFixed(3)}s) gespeichert — bereit für nächsten Kletterer`
            )) + nextSuffix
      );
    },
    [enqueueVideoExport, lang, onProfileSwitched]
  );

  const handleSaveAllReadyDownloads = () => {
    const items = bgExportUi.readyDownloads;
    if (items.length === 0) return;
    items.forEach((item, idx) => {
      if (idx === 0) {
        triggerBlobDownload(item.blob, item.filename);
      } else {
        setTimeout(() => triggerBlobDownload(item.blob, item.filename), idx * 250);
      }
      void markVideoDownloadedInVault(item.runId);
    });
    const label = items.length === 1 ? items[0].filename : `${items.length} ${pickLang(lang, 'videa', 'videos', 'Videos')}`;
    setBgExportUi((prev) => ({
      ...prev,
      readyDownloads: [],
      finishedToast: `📥 ${pickLang(lang, 'Stahování do telefonu spuštěno', 'Device download started', 'Geräte-Download gestartet')} (${label})`,
    }));
    setTimeout(() => {
      setBgExportUi((prev) =>
        prev.finishedToast?.includes(label) ? { ...prev, finishedToast: null } : prev
      );
    }, 3400);
  };

  const handleShareReadyDownloads = async () => {
    const items = bgExportUi.readyDownloads;
    if (items.length === 0) return;
    const files = items.map((item) => new File([item.blob], item.filename, { type: item.mimeType }));
    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files })) {
      try {
        await navigator.share({
          files,
          title:
            items.length === 1
              ? `Fifteen Speed Climbing - ${items[0].run.totalTime.toFixed(3)}s`
              : `Fifteen Speed Climbing (${items.length} ${pickLang(lang, 'videa', 'videos', 'Videos')})`,
        });
        items.forEach((item) => void markVideoDownloadedInVault(item.runId));
        setBgExportUi((prev) => ({
          ...prev,
          readyDownloads: [],
          finishedToast: `✓ ${pickLang(lang, 'Uloženo / Sdíleno', 'Saved / Shared', 'Gespeichert / Geteilt')} (${items.length})`,
        }));
        setTimeout(() => {
          setBgExportUi((prev) => ({ ...prev, finishedToast: null }));
        }, 3200);
        return;
      } catch {
        // user cancelled or blocked
      }
    }
    handleSaveAllReadyDownloads();
  };

  const handleTriggerReadyShare = async () => {
    const ready = bgExportUi.readyShareJob;
    if (!ready) return;
    const file = new File([ready.blob], ready.filename, { type: ready.mimeType });
    if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `Fifteen Speed Climbing - ${ready.run.totalTime.toFixed(3)}s`,
          text: pickLang(
            lang,
            `Výlez ${ready.run.climberName || 'lezce'} v čase ${ready.run.totalTime.toFixed(3)}s`,
            `${ready.run.climberName || 'Climber'} climb in ${ready.run.totalTime.toFixed(3)}s`,
            `${ready.run.climberName || 'Kletterer'} Lauf in ${ready.run.totalTime.toFixed(3)}s`
          ),
        });
        void markVideoDownloadedInVault(ready.run.id);
        setBgExportUi((prev) => ({
          ...prev,
          readyShareJob: null,
          finishedToast: `☁️ ${pickLang(lang, 'Odesláno na Disk', 'Sent to Drive', 'An Drive gesendet')}: ${ready.filename}`,
        }));
        setTimeout(() => {
          setBgExportUi((prev) => ({ ...prev, finishedToast: null }));
        }, 3200);
        return;
      } catch {
        // user dismissed or blocked
      }
    }
    triggerBlobDownload(ready.blob, ready.filename);
    void markVideoDownloadedInVault(ready.run.id);
    setBgExportUi((prev) => ({
      ...prev,
      readyShareJob: null,
      finishedToast: pickLang(
        lang,
        `💾 Video staženo do telefonu (${ready.filename}) — nahrajte na Disk`,
        `💾 Video downloaded to device (${ready.filename}) — upload to Drive`,
        `💾 Video heruntergeladen (${ready.filename}) — auf Drive hochladen`
      ),
    }));
    setTimeout(() => {
      setBgExportUi((prev) => ({ ...prev, finishedToast: null }));
    }, 3600);
  };

  const handleDownloadReadyShare = () => {
    const ready = bgExportUi.readyShareJob;
    if (!ready) return;
    triggerBlobDownload(ready.blob, ready.filename);
    void markVideoDownloadedInVault(ready.run.id);
    setBgExportUi((prev) => ({
      ...prev,
      readyShareJob: null,
      finishedToast: `📥 ${pickLang(lang, 'Video staženo do telefonu', 'Video downloaded to device', 'Video heruntergeladen')}: ${ready.filename}`,
    }));
    setTimeout(() => {
      setBgExportUi((prev) => ({ ...prev, finishedToast: null }));
    }, 3200);
  };

  const handleDownloadVideoDirect = async (runOverride?: SpeedRun) => {
    enqueueRunSaveAndReadyNext('download', runOverride);
  };

  // Mic & Sound Trigger + Wall Sound Scanning
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [scannedSoundProfile, setScannedSoundProfile] = useState<ScannedSoundProfile | null>(getStoredScannedSound);
  const [soundScanState, setSoundScanState] = useState<'idle' | 'sampling_ambient' | 'listening_signal'>('idle');
  const [soundScanStatus, setSoundScanStatus] = useState<string | null>(null);
  const [liveSoundMetrics, setLiveSoundMetrics] = useState<{ freqHz: number; energy: number; matchPct: number }>({
    freqHz: 0,
    energy: 0,
    matchPct: 0,
  });

  // Venue & Beta
  const [selectedBeta] = useState<'tomoa-skip' | 'standard'>('tomoa-skip');
  const [gymName] = useState<string>(profile.homeGym || 'Big Wall Praha');

  // Precision refs
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playbackVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraContainerRef = useRef<HTMLDivElement | null>(null);
  const lastMotionUpdateRef = useRef<number>(0);
  const lastSoundUiUpdateRef = useRef<number>(0);
  const soundScanAbortRef = useRef<boolean>(false);
  const countdownTimeoutsRef = useRef<NodeJS.Timeout[]>([]);

  // Instant mounting callback ref for foolproof video stream attachment
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const lineDragBoxRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef<boolean>(false);
  const justSwipedRef = useRef<boolean>(false);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressMetaRef = useRef<{
    line: 'foot' | 'hand';
    startX: number;
    startY: number;
    pointerId: number;
    targetEl: HTMLDivElement | null;
  } | null>(null);
  const gestureToastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchGestureRef = useRef<{
    active: boolean;
    maxTouches: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    twoStartX: number;
    twoStartY: number;
    twoLastX: number;
    twoLastY: number;
  }>({
    active: false,
    maxTouches: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    twoStartX: 0,
    twoStartY: 0,
    twoLastX: 0,
    twoLastY: 0,
  });
  const exportedVideoCacheRef = useRef<{
    key: string;
    result: { blob: Blob; ext: string; mimeType: string };
  } | null>(null);
  const isExportingVideoRef = useRef<boolean>(false);
  const cameraStartTsRef = useRef<number>(0);
  const manualWallScanRef = useRef<boolean>(false);
  const split1TimeRef = useRef<number | null>(null);
  const split2TimeRef = useRef<number | null>(null);
  const reactionTimeRef = useRef<number>(0.138);
  const isFalseStartRef = useRef<boolean>(false);
  const ifscReactionPendingRef = useRef<boolean>(false);

  // Solo Headphone Coach Refs
  const soloConfigRef = useRef<SoloGhostConfig | undefined>(soloConfig);
  soloConfigRef.current = soloConfig;
  const soloPrepTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const soloPrepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soloRestIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soloMetronomeRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soloAutoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reactionDrillStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoCamStableSinceRef = useRef<number | null>(null);
  const lastLaunchNonceRef = useRef<number>(0);
  const soloPrepRemainingRef = useRef<number>(0);
  soloPrepRemainingRef.current = soloPrepRemainingSec;
  const soloRestRemainingRef = useRef<number>(0);
  soloRestRemainingRef.current = soloRestRemainingSec;

  const soloTargetSec = (() => {
    const cfg = soloConfig;
    const isYouthCat = currentCategory === 'youth_u15' || currentCategory === 'youth_u13';
    if (!cfg) return isYouthCat ? 6.8 : 6.0;
    if (cfg.ghostTarget === 'sam') {
      return currentCategory === 'youth_u15' ? 6.18 : currentCategory === 'youth_u13' ? 7.45 : 4.74;
    }
    if (cfg.ghostTarget === 'ola') {
      return currentCategory === 'youth_u15' ? 6.95 : currentCategory === 'youth_u13' ? 7.9 : 6.06;
    }
    if (cfg.ghostTarget === 'target55') {
      return cfg.customTargetTime || 6.5;
    }
    const pb =
      getBestTimeForCategory(getStoredRuns(), profile.id, currentCategory) ||
      profile.personalBestByCategory?.[currentCategory] ||
      (currentCategory === 'adults_15m' ? profile.personalBest : 0);
    return pb > 0 ? pb : isYouthCat ? 6.8 : 6.0;
  })();
  const soloTargetSecRef = useRef<number>(soloTargetSec);
  soloTargetSecRef.current = soloTargetSec;

  const recomputeVideoBox = useCallback(() => {
    const vp = viewportRef.current;
    const vid = videoRef.current;
    if (!vp || !vid || !vid.videoWidth || !vid.videoHeight) {
      setVideoBoxRect({ left: 0, top: 0, width: 100, height: 100 });
      return;
    }
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (!vw || !vh) return;
    const natW = vid.videoWidth;
    const natH = vid.videoHeight;
    const s = cameraFit === 'contain' ? Math.min(vw / natW, vh / natH) : Math.max(vw / natW, vh / natH);
    const drawW = natW * s;
    const drawH = natH * s;
    const offsetX = (vw - drawW) / 2;
    const offsetY = (vh - drawH) / 2;
    setVideoBoxRect({
      left: (offsetX / vw) * 100,
      top: (offsetY / vh) * 100,
      width: (drawW / vw) * 100,
      height: (drawH / vh) * 100,
    });
  }, [cameraFit]);

  useEffect(() => {
    recomputeVideoBox();
    window.addEventListener('resize', recomputeVideoBox);
    window.addEventListener('orientationchange', recomputeVideoBox);
    return () => {
      window.removeEventListener('resize', recomputeVideoBox);
      window.removeEventListener('orientationchange', recomputeVideoBox);
    };
  }, [recomputeVideoBox, cameraActive, isCameraExpanded]);

  useEffect(() => {
    if (cameraActive && isCameraExpanded) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const t1 = setTimeout(recomputeVideoBox, 40);
      const t2 = setTimeout(recomputeVideoBox, 260);
      return () => {
        document.body.style.overflow = prevOverflow;
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
    const t1 = setTimeout(recomputeVideoBox, 40);
    return () => clearTimeout(t1);
  }, [cameraActive, isCameraExpanded, recomputeVideoBox]);

  const setVideoElement = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element;
    if (element && mediaStreamRef.current) {
      if (element.srcObject !== mediaStreamRef.current) {
        element.srcObject = mediaStreamRef.current;
      }
      element.play().catch(() => {});
    }
  }, []);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const poseInitInFlightRef = useRef<boolean>(false);
  const lastMediaPipeTsRef = useRef<number>(0);
  const prevImageDataRef = useRef<Uint8ClampedArray | null>(null);
  const bgFrameRef = useRef<Uint8ClampedArray | null>(null);
  const motionHeatmapRef = useRef<Float32Array | null>(null);
  const trackedPoseRef = useRef<TrackedPose>(EMPTY_POSE);
  const lockedClimberRef = useRef<{ laneX: number; lastX: number; lastY: number } | null>(null);
  const candidateBodiesRef = useRef<TrackedPoint[]>([]);
  const prevFootYRef = useRef<number | null>(null);
  const prevHandsYRef = useRef<number | null>(null);
  const footArmedBelowLineRef = useRef<boolean>(false);
  const split1LineTriggeredRef = useRef<boolean>(false);
  const split2LineTriggeredRef = useRef<boolean>(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  // Rolling Pre-Roll + +3s Post-Roll MediaRecorder System + Timestamped Pose History
  type RecorderSlot = {
    recorder: MediaRecorder;
    chunks: Blob[];
    startTs: number;
    mimeType: string;
    discarded: boolean;
  };
  type TimedPoseSample = Omit<RecordedPoseSample, 'tSec'> & { absTs: number };

  const primaryRecSlotRef = useRef<RecorderSlot | null>(null);
  const standbyRecSlotRef = useRef<RecorderSlot | null>(null);
  const activeRunRecRef = useRef<{ slot: RecorderSlot; climbStartTs: number } | null>(null);
  const postRollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const postRollCountdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const postRollActiveRef = useRef<boolean>(false);
  const postRollPromiseRef = useRef<Promise<void> | null>(null);
  const postRollPromisesByRunRef = useRef<Map<string, Promise<void>>>(new Map());
  const finalizePostRollNowRef = useRef<(() => void) | null>(null);
  const poseHistoryBufferRef = useRef<TimedPoseSample[]>([]);
  const recordedPoseDataMapRef = useRef<
    Map<
      string,
      {
        videoUrl?: string;
        rawBlob?: Blob;
        timing: VideoTimingMeta;
        calibration: VideoCalibrationLines;
        poseTimeline: RecordedPoseSample[];
      }
    >
  >(new Map());
  const handledAutoSaveRunIdsRef = useRef<Set<string>>(new Set());
  const exportQueueRef = useRef<
    {
      id: string;
      run: SpeedRun;
      action: 'download' | 'share';
      withPose: boolean;
      videoTimeMode: VideoTimeOverlayMode;
      exportFps: 30 | 60;
      trimMarginSec: 0 | 1 | 3;
    }[]
  >([]);
  const isProcessingQueueRef = useRef<boolean>(false);
  const activeExportRunIdRef = useRef<string | null>(null);
  const lastBgThrottleRef = useRef<number>(0);
  const finishedRunRef = useRef<SpeedRun | null>(null);
  finishedRunRef.current = finishedRun;

  const pickRecorderMime = () => {
    const mimeTypes = [
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp8',
      'video/webm;codecs=vp9',
      'video/webm',
      'video/webm;codecs=h264',
    ];
    return (
      mimeTypes.find((type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) || ''
    );
  };

  const createRecorderSlot = useCallback((stream: MediaStream): RecorderSlot | null => {
    if (typeof MediaRecorder === 'undefined') return null;
    try {
      const mimeType = pickRecorderMime();
      const opts: MediaRecorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 6_500_000,
      };
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, opts);
      } catch {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }
      const slot: RecorderSlot = {
        recorder,
        chunks: [],
        startTs: performance.now(),
        mimeType: recorder.mimeType || mimeType || 'video/webm',
        discarded: false,
      };
      recorder.ondataavailable = (e) => {
        if (!slot.discarded && e.data && e.data.size > 0) {
          slot.chunks.push(e.data);
        }
      };
      recorder.start(1000);
      return slot;
    } catch {
      return null;
    }
  }, []);

  const discardRecorderSlot = useCallback((slot: RecorderSlot | null) => {
    if (!slot) return;
    slot.discarded = true;
    slot.chunks = [];
    if (slot.recorder.state === 'recording') {
      try {
        slot.recorder.stop();
      } catch {
        // ignore
      }
    }
  }, []);

  const cancelPendingPostRoll = useCallback(() => {
    if (postRollTimerRef.current) {
      clearTimeout(postRollTimerRef.current);
      postRollTimerRef.current = null;
    }
    if (postRollCountdownTimerRef.current) {
      clearInterval(postRollCountdownTimerRef.current);
      postRollCountdownTimerRef.current = null;
    }
    finalizePostRollNowRef.current = null;
    postRollActiveRef.current = false;
    postRollPromiseRef.current = null;
    setIsPostRollRecording(false);
    setPostRollRemainingSec(0);
    if (activeRunRecRef.current) {
      discardRecorderSlot(activeRunRecRef.current.slot);
      activeRunRecRef.current = null;
    }
    setIsRecording(false);
  }, [discardRecorderSlot]);

  // Live-update camera FPS constraint whenever user changes videoFps or maxCameraFov in Settings while camera is active
  useEffect(() => {
    if (!cameraActive || !mediaStreamRef.current) return;
    const track = mediaStreamRef.current.getVideoTracks?.()[0];
    if (track && typeof track.applyConstraints === 'function') {
      void maximizeTrackFieldOfView(track, videoTargetFps, maxCameraFov).then((badge) => {
        if (badge) setCameraFovBadge(badge);
        const fpsNow = track.getSettings?.().frameRate;
        if (fpsNow) setActualCameraFps(Math.round(fpsNow));
        setTimeout(recomputeVideoBox, 100);
      });
    }
  }, [cameraActive, videoTargetFps, maxCameraFov, recomputeVideoBox]);

  // Background Rolling Pre-Roll Buffer: always keeps 3.2s - 6.7s of video BEFORE start line is crossed!
  useEffect(() => {
    if (!cameraActive || !recordVideoOnRun) {
      cancelPendingPostRoll();
      discardRecorderSlot(primaryRecSlotRef.current);
      discardRecorderSlot(standbyRecSlotRef.current);
      primaryRecSlotRef.current = null;
      standbyRecSlotRef.current = null;
      return;
    }

    const maintainPreRoll = () => {
      const stream = mediaStreamRef.current;
      if (!stream || sensorStateRef.current.isRunning || postRollActiveRef.current) return;

      const now = performance.now();
      if (!primaryRecSlotRef.current) {
        primaryRecSlotRef.current = createRecorderSlot(stream);
        return;
      }

      const primaryAge = now - primaryRecSlotRef.current.startTs;
      if (primaryAge >= 3500 && !standbyRecSlotRef.current) {
        standbyRecSlotRef.current = createRecorderSlot(stream);
      }

      if (standbyRecSlotRef.current && now - standbyRecSlotRef.current.startTs >= 3200) {
        discardRecorderSlot(primaryRecSlotRef.current);
        primaryRecSlotRef.current = standbyRecSlotRef.current;
        standbyRecSlotRef.current = null;
      }
    };

    maintainPreRoll();
    const rollTimer = setInterval(maintainPreRoll, 450);
    return () => {
      clearInterval(rollTimer);
      cancelPendingPostRoll();
      discardRecorderSlot(primaryRecSlotRef.current);
      discardRecorderSlot(standbyRecSlotRef.current);
      primaryRecSlotRef.current = null;
      standbyRecSlotRef.current = null;
    };
  }, [cameraActive, recordVideoOnRun, createRecorderSlot, discardRecorderSlot, cancelPendingPostRoll]);

  // Lock active pre-roll slot onto the current run when timer starts.
  // If a previous climber's post-roll is still wrapping up, finalize it cleanly instead of discarding it!
  const startMediaRecording = useCallback(
    (climbStartTs: number) => {
      if (!mediaStreamRef.current || !recordVideoOnRun) return;
      if (finalizePostRollNowRef.current) {
        finalizePostRollNowRef.current();
      } else {
        cancelPendingPostRoll();
      }
      if (standbyRecSlotRef.current) {
        discardRecorderSlot(standbyRecSlotRef.current);
        standbyRecSlotRef.current = null;
      }
      if (!primaryRecSlotRef.current) {
        primaryRecSlotRef.current = createRecorderSlot(mediaStreamRef.current);
      }
      if (primaryRecSlotRef.current) {
        activeRunRecRef.current = {
          slot: primaryRecSlotRef.current,
          climbStartTs,
        };
        setIsRecording(true);
      }
    },
    [recordVideoOnRun, cancelPendingPostRoll, discardRecorderSlot, createRecorderSlot]
  );

  // Continue recording for configured margin (3s / 1s / 0s) AFTER crossing finish line, then attach clip & pose timeline
  const schedulePostRollStop = useCallback(
    (runSnapshot: SpeedRun, stopTs: number, calSnapshot: VideoCalibrationLines) => {
      const runId = runSnapshot.id;
      const capture = activeRunRecRef.current;
      if (!capture) {
        setIsRecording(false);
        return;
      }

      activeRunRecRef.current = null;
      if (primaryRecSlotRef.current === capture.slot) {
        primaryRecSlotRef.current = null;
      }

      const marginSec = sensorStateRef.current.videoTrimMarginSec;
      const recStartTs = capture.slot.startTs;
      const climbStartSec = Math.max(0, (capture.climbStartTs - recStartTs) / 1000);
      const climbEndSec = Math.max(climbStartSec + 0.05, (stopTs - recStartTs) / 1000);
      const timing: VideoTimingMeta = {
        preRollStartSec: Math.max(0, climbStartSec - marginSec),
        climbStartSec,
        climbEndSec,
        postRollEndSec: climbEndSec + marginSec,
      };

      postRollActiveRef.current = true;
      setIsPostRollRecording(marginSec > 0);
      setPostRollRemainingSec(marginSec);

      let finalized = false;
      const postRollPromise = new Promise<void>((resolvePostRoll) => {
        const finalizeNow = () => {
          if (finalized) return;
          finalized = true;
          if (postRollTimerRef.current) {
            clearTimeout(postRollTimerRef.current);
            postRollTimerRef.current = null;
          }
          if (postRollCountdownTimerRef.current) {
            clearInterval(postRollCountdownTimerRef.current);
            postRollCountdownTimerRef.current = null;
          }
          finalizePostRollNowRef.current = null;

          const finishWallTs = performance.now();
          const finalEndSec = Math.max(timing.climbEndSec + 0.2, (finishWallTs - recStartTs) / 1000);
          const resolvedTiming: VideoTimingMeta = {
            ...timing,
            postRollEndSec: Math.min(timing.postRollEndSec, finalEndSec),
          };

          const minAbs = recStartTs + (resolvedTiming.preRollStartSec - 0.15) * 1000;
          const maxAbs = recStartTs + (resolvedTiming.postRollEndSec + 0.25) * 1000;
          const poseTimeline: RecordedPoseSample[] = poseHistoryBufferRef.current
            .filter((s) => s.absTs >= minAbs && s.absTs <= maxAbs)
            .map((s) => ({
              tSec: Number(((s.absTs - recStartTs) / 1000).toFixed(3)),
              hands: s.hands,
              body: s.body,
              foot: s.foot,
              skeleton: s.skeleton,
            }));

          const slot = capture.slot;
          slot.recorder.onstop = () => {
            postRollActiveRef.current = false;
            if (postRollPromiseRef.current === postRollPromise) {
              postRollPromiseRef.current = null;
            }
            postRollPromisesByRunRef.current.delete(runId);
            setIsPostRollRecording(false);
            setPostRollRemainingSec(0);
            setIsRecording(false);

            if (slot.discarded) {
              resolvePostRoll();
              return;
            }

            const blob = new Blob(slot.chunks, { type: slot.mimeType || 'video/webm' });
            const videoUrl = URL.createObjectURL(blob);
            const rawExt = (blob.type || '').includes('mp4') ? 'mp4' : 'webm';
            recordedPoseDataMapRef.current.set(runId, {
              videoUrl,
              rawBlob: blob,
              timing: resolvedTiming,
              calibration: calSnapshot,
              poseTimeline,
            });
            updateRunVideo(runId, videoUrl);
            // Save local backup immediately into phone IndexedDB so video is never lost
            void saveVideoToVault({
              runId,
              filename: buildVideoFilename(runSnapshot, rawExt),
              mimeType: blob.type || 'video/webm',
              ext: rawExt,
              blob,
              sizeBytes: blob.size,
              climberName: runSnapshot.climberName || 'Lezec',
              totalTime: runSnapshot.totalTime,
              createdAt: runSnapshot.date || new Date().toISOString(),
              downloadedToPhone: false,
            });
            setRecordedVideoUrl((prevUrl) => (sensorStateRef.current.isRunning ? prevUrl : videoUrl));
            setFinishedRun((prev) => {
              if (!prev || prev.id !== runId) return prev;
              return {
                ...prev,
                videoUrl,
                videoTiming: resolvedTiming,
                videoCalibration: calSnapshot,
                poseTimeline,
              };
            });

            // Auto-save to background queue if enabled in Settings and not already manually triggered
            if (
              sensorStateRef.current.autoSaveVideoOnFinish &&
              !handledAutoSaveRunIdsRef.current.has(runId)
            ) {
              const autoRun: SpeedRun = {
                ...runSnapshot,
                videoUrl,
                videoTiming: resolvedTiming,
                videoCalibration: calSnapshot,
                poseTimeline,
              };
              sensorStateRef.current.enqueueVideoExport(autoRun, 'download');
            }

            // Spin up rolling pre-roll recorder for the next attempt if idle
            if (mediaStreamRef.current && !sensorStateRef.current.isRunning && !primaryRecSlotRef.current) {
              primaryRecSlotRef.current = createRecorderSlot(mediaStreamRef.current);
            }
            resolvePostRoll();
          };

          if (slot.recorder.state === 'recording') {
            try {
              slot.recorder.stop();
            } catch {
              postRollActiveRef.current = false;
              postRollPromiseRef.current = null;
              postRollPromisesByRunRef.current.delete(runId);
              setIsPostRollRecording(false);
              setIsRecording(false);
              resolvePostRoll();
            }
          } else {
            postRollActiveRef.current = false;
            postRollPromiseRef.current = null;
            postRollPromisesByRunRef.current.delete(runId);
            setIsPostRollRecording(false);
            setIsRecording(false);
            resolvePostRoll();
          }
        };

        finalizePostRollNowRef.current = finalizeNow;

        if (marginSec <= 0) {
          postRollTimerRef.current = setTimeout(finalizeNow, 50);
        } else {
          let secsLeft: number = marginSec;
          postRollCountdownTimerRef.current = setInterval(() => {
            secsLeft = Math.max(1, secsLeft - 1);
            setPostRollRemainingSec(secsLeft);
          }, 980);
          postRollTimerRef.current = setTimeout(finalizeNow, marginSec * 1000);
        }
      });

      postRollPromiseRef.current = postRollPromise;
      postRollPromisesByRunRef.current.set(runId, postRollPromise);
    },
    [createRecorderSlot]
  );

  // Stop MediaRecorder cleanly (discarding if reset)
  const stopMediaRecording = useCallback(() => {
    cancelPendingPostRoll();
  }, [cancelPendingPostRoll]);

  // RAF Timer loop
  const updateTimer = useCallback(() => {
    if (startTimeRef.current > 0) {
      const now = performance.now();
      setElapsedMs(now - startTimeRef.current);
      rafRef.current = requestAnimationFrame(updateTimer);
    }
  }, []);

  // Smooth 60fps time sync for in-app recorded video preview
  useEffect(() => {
    if (!isPlaybackPlaying) return;
    let rafId = 0;
    const tickPlayback = () => {
      const vid = playbackVideoRef.current;
      if (vid && !vid.paused && !vid.ended) {
        setPlaybackVideoSec(vid.currentTime);
        rafId = requestAnimationFrame(tickPlayback);
      }
    };
    rafId = requestAnimationFrame(tickPlayback);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaybackPlaying]);

  // Stop Timer
  const stopTimer = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (soloMetronomeRef.current) {
      clearInterval(soloMetronomeRef.current);
      soloMetronomeRef.current = null;
    }
    if (reactionDrillStopTimerRef.current) {
      clearTimeout(reactionDrillStopTimerRef.current);
      reactionDrillStopTimerRef.current = null;
    }
    const stopTs = performance.now();
    const finalMs = startTimeRef.current > 0 ? stopTs - startTimeRef.current : elapsedMs;
    startTimeRef.current = 0;
    ifscReactionPendingRef.current = false;
    setElapsedMs(finalMs);
    setIsRunning(false);
    setCountdownState('idle');
    playFinishFanfare();

    const totalSeconds = parseFloat((finalMs / 1000).toFixed(3));
    let s1 = split1TimeRef.current ?? split1Time;
    const rawS2 = split2TimeRef.current ?? split2Time;

    let resolvedS1 = 0;
    let resolvedS2 = 0;
    let resolvedS3 = 0;

    if (!hasSplit1Gate && !hasSplit2Gate) {
      // Short / flying segment without internal gates (e.g. 0-5m, 5-10m, 10-15m, custom)
      resolvedS1 = totalSeconds;
      resolvedS2 = 0;
      resolvedS3 = 0;
    } else if (hasSplit1Gate && !hasSplit2Gate) {
      // 10m wall OR 0-10m segment: ONLY ONE intermediate split at 5m (resolvedS1 = 0-5m, resolvedS2 = 0, resolvedS3 = 5-10m)
      resolvedS1 = s1 ?? parseFloat((totalSeconds * 0.48).toFixed(2));
      resolvedS2 = 0;
      resolvedS3 = parseFloat(Math.max(0.1, totalSeconds - resolvedS1).toFixed(2));
    } else {
      // Full 15m wall: 2 intermediate splits (5m & 10m)
      let s2: number | null = null;
      if (s1 !== null && rawS2 !== null) {
        s2 = parseFloat(Math.max(0.1, rawS2 - s1).toFixed(2));
      } else if (s1 === null && rawS2 !== null) {
        s1 = parseFloat((rawS2 * 0.48).toFixed(2));
        s2 = parseFloat(Math.max(0.1, rawS2 - s1).toFixed(2));
      } else if (s1 !== null && rawS2 === null) {
        const remaining = Math.max(0.2, totalSeconds - s1);
        s2 = parseFloat((remaining * 0.52).toFixed(2));
      }
      resolvedS1 = s1 ?? parseFloat((totalSeconds * 0.31).toFixed(2));
      resolvedS2 = s2 ?? parseFloat((totalSeconds * 0.35).toFixed(2));
      resolvedS3 = parseFloat(Math.max(0.1, totalSeconds - resolvedS1 - resolvedS2).toFixed(2));
    }

    const resolvedReaction = isFlyingHandStart
      ? 0
      : parseFloat((reactionTimeRef.current ?? reactionTime).toFixed(3));
    const resolvedFalseStart = isFlyingHandStart ? false : Boolean(isFalseStartRef.current || isFalseStart);

    const finalRun: SpeedRun = {
      id: 'run-' + Date.now(),
      date: new Date().toISOString(),
      totalTime: totalSeconds,
      splits: {
        split1: resolvedS1,
        split2: resolvedS2,
        split3: resolvedS3,
      },
      reactionTime: resolvedReaction,
      isFalseStart: resolvedFalseStart,
      betaUsed: selectedBeta,
      routeCategory: currentCategory,
      segmentId: isSegmentTraining ? activeSegment.segmentId : 'full',
      segmentLabel: isSegmentTraining ? activeSegment.label : undefined,
      gym: gymName,
      climberName: profile.name || pickLang(lang, 'Můj profil', 'My profile', 'Mein Profil'),
      nationalityCode: profile.nationalityCode,
      flagEmoji: profile.flagEmoji,
      gender: profile.gender,
      videoUrl: undefined,
      cloudSyncStatus: 'synced_gdrive',
      isPersonalBest: false,
    };

    const savedList = saveRun(finalRun);
    const persistedRun = savedList[0] || finalRun;
    setFinishedRun(persistedRun);
    onRunFinished(persistedRun);

    // Record configured post-roll margin after crossing red top finish line before finalizing clip
    schedulePostRollStop(persistedRun, stopTs, {
      startY: startZoneY,
      split1Y: hasSplit1Gate ? split1ZoneY : undefined,
      split2Y: hasSplit2Gate ? split2ZoneY : undefined,
      finishY: finishZoneY,
    });

    if (persistedRun.isPersonalBest && !resolvedFalseStart && !isSegmentTraining) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'],
        });
      } catch {
        // ignore
      }
    }

    // Solo Headphone Coach: announce result to earphones + auto-save video & arm rest timer
    const sCfg = soloConfigRef.current;
    if (sCfg?.enabled) {
      const targetSec = soloTargetSecRef.current;
      const rtMs = Math.round(resolvedReaction * 1000);
      if (sCfg.feedbackLevel !== 'silent') {
        setTimeout(() => {
          if (sCfg.mode === 'reaction_drill') {
            speakCoachCue(
              resolvedFalseStart
                ? pickLang(lang, `Ulitý start! ${rtMs} milisekund.`, `False start! ${rtMs} milliseconds.`, `Fehlstart! ${rtMs} Millisekunden.`)
                : pickLang(lang, `Reakce ${rtMs} milisekund.`, `Reaction ${rtMs} milliseconds.`, `Reaktion ${rtMs} Millisekunden.`),
              lang
            );
          } else if (isSegmentTraining) {
            speakCoachCue(
              pickLang(
                lang,
                `Úsek ${activeSegment.label}: ${totalSeconds.toFixed(2)} sekundy.`,
                `Segment ${activeSegment.label}: ${totalSeconds.toFixed(2)} seconds.`,
                `Abschnitt ${activeSegment.label}: ${totalSeconds.toFixed(2)} Sekunden.`
              ),
              lang
            );
          } else if (resolvedFalseStart) {
            speakCoachCue(
              pickLang(
                lang,
                `Ulitý start! Reakce ${rtMs} milisekund.`,
                `False start! Reaction ${rtMs} milliseconds.`,
                `Fehlstart! Reaktion ${rtMs} Millisekunden.`
              ),
              lang
            );
          } else if (sCfg.feedbackLevel === 'minimal') {
            speakCoachCue(
              pickLang(lang, `${totalSeconds.toFixed(2)} sekundy!`, `${totalSeconds.toFixed(2)} seconds!`, `${totalSeconds.toFixed(2)} Sekunden!`),
              lang
            );
          } else {
            const diff = totalSeconds - targetSec;
            const diffWords =
              Math.abs(diff) < 0.03
                ? pickLang(lang, 'přesně na cíl', 'right on target', 'genau im Ziel')
                : diff < 0
                ? pickLang(
                    lang,
                    `o ${Math.abs(diff).toFixed(2)} rychleji než cíl`,
                    `${Math.abs(diff).toFixed(2)} faster than target`,
                    `${Math.abs(diff).toFixed(2)} schneller als Ziel`
                  )
                : pickLang(
                    lang,
                    `o ${diff.toFixed(2)} pomaleji než cíl`,
                    `${diff.toFixed(2)} slower than target`,
                    `${diff.toFixed(2)} langsamer als Ziel`
                  );
            const targetS1 = targetSec * (hasSplit2Gate ? 0.31 : 0.48);
            const targetS3 = targetSec * (hasSplit2Gate ? 0.34 : 0.52);
            const splitTip =
              resolvedS1 - targetS1 > 0.12
                ? pickLang(lang, 'Start byl pomalejší.', 'Start was a bit slow.', 'Start war etwas langsam.')
                : resolvedS3 - targetS3 > 0.12
                ? pickLang(lang, 'Vrchní finiš trochu zpomalil.', 'Top finish slowed slightly.', 'Oberes Finish ließ etwas nach.')
                : pickLang(lang, 'Výborné tempo v celé stěně.', 'Great pace all the way up.', 'Starkes Tempo über die ganze Wand.');
            speakCoachCue(
              pickLang(
                lang,
                `${totalSeconds.toFixed(2)} sekundy, ${diffWords}. Reakce ${rtMs} milisekund. ${splitTip}`,
                `${totalSeconds.toFixed(2)} seconds, ${diffWords}. Reaction ${rtMs} milliseconds. ${splitTip}`,
                `${totalSeconds.toFixed(2)} Sekunden, ${diffWords}. Reaktion ${rtMs} Millisekunden. ${splitTip}`
              ),
              lang
            );
          }
        }, 620);
      }

      if (sCfg.autoNextLoop) {
        if (soloAutoNextTimerRef.current) clearTimeout(soloAutoNextTimerRef.current);
        const unlockDelayMs = sCfg.autoRecordVideo ? Math.max(2000, videoTrimMarginSec * 1000 + 800) : 2000;
        soloAutoNextTimerRef.current = setTimeout(() => {
          if (sensorStateRef.current.isRunning) return;
          setFinishedRun(null);
          setElapsedMs(0);
          setSplit1Time(null);
          setSplit2Time(null);
          split1TimeRef.current = null;
          split2TimeRef.current = null;
          setRecordedVideoUrl(null);
          setLastLineTrigger(null);

          const restSec = sCfg.restTimerSec;
          if (restSec > 0) {
            if (soloRestIntervalRef.current) clearInterval(soloRestIntervalRef.current);
            let left = restSec;
            setSoloRestRemainingSec(left);
            if (sCfg.feedbackLevel !== 'silent') {
              speakCoachCue(
                restSec >= 60
                  ? pickLang(
                      lang,
                      `Pauza ${Math.round(restSec / 60)} ${restSec === 60 ? 'minuta' : 'minuty'}. Video uloženo.`,
                      `Rest ${Math.round(restSec / 60)} ${restSec === 60 ? 'minute' : 'minutes'}. Video saved.`,
                      `Pause ${Math.round(restSec / 60)} ${restSec === 60 ? 'Minute' : 'Minuten'}. Video gespeichert.`
                    )
                  : pickLang(lang, `Pauza ${restSec} sekund.`, `Rest ${restSec} seconds.`, `Pause ${restSec} Sekunden.`),
                lang
              );
            }
            soloRestIntervalRef.current = setInterval(() => {
              left -= 1;
              setSoloRestRemainingSec(left);
              if (sCfg.feedbackLevel !== 'silent') {
                if (left === 60) speakCoachCue(pickLang(lang, 'Zbývá minuta pauzy.', 'One minute rest left.', 'Noch eine Minute Pause.'), lang);
                else if (left === 30) speakCoachCue(pickLang(lang, 'Zbývá třicet sekund.', 'Thirty seconds remaining.', 'Noch dreißig Sekunden.'), lang);
                else if (left === 10) speakCoachCue(pickLang(lang, 'Deset sekund, připravit na start!', 'Ten seconds, get ready!', 'Zehn Sekunden, fertig machen!'), lang);
              }
              if (left <= 0) {
                if (soloRestIntervalRef.current) {
                  clearInterval(soloRestIntervalRef.current);
                  soloRestIntervalRef.current = null;
                }
                setSoloRestRemainingSec(0);
                if (sCfg.feedbackLevel !== 'silent') {
                  speakCoachCue(pickLang(lang, 'Pauza skončila, můžeš startovat!', 'Rest finished, ready to start!', 'Pause beendet, du kannst starten!'), lang);
                }
              }
            }, 1000);
          }
        }, unlockDelayMs);
      }
    }
  }, [
    elapsedMs,
    split1Time,
    split2Time,
    reactionTime,
    isFalseStart,
    selectedBeta,
    currentCategory,
    activeSegment.segmentId,
    activeSegment.label,
    isSegmentTraining,
    isFlyingHandStart,
    hasSplit1Gate,
    hasSplit2Gate,
    gymName,
    profile,
    lang,
    videoTrimMarginSec,
    onRunFinished,
    schedulePostRollStop,
    startZoneY,
    split1ZoneY,
    split2ZoneY,
    finishZoneY,
  ]);

  // Start Timer Execution
  const startTimerNow = useCallback(
    (measuredReaction: number = 0.135, pendingCameraReaction: boolean = false) => {
      const isDQ = !pendingCameraReaction && measuredReaction < 0.100;
      isFalseStartRef.current = isDQ;
      ifscReactionPendingRef.current = pendingCameraReaction;
      reactionTimeRef.current = measuredReaction;

      if (isDQ) {
        setIsFalseStart(true);
        setFalseStartReason(
          pickLang(
            lang,
            `Ulitý start (${measuredReaction.toFixed(3)}s < 0.100s)`,
            `False start (${measuredReaction.toFixed(3)}s < 0.100s)`,
            `Fehlstart (${measuredReaction.toFixed(3)}s < 0.100s)`
          )
        );
        playFalseStartAlarm();
      } else {
        setIsFalseStart(false);
        setFalseStartReason(null);
      }

      const startTs = performance.now();
      setReactionTime(measuredReaction);
      setElapsedMs(0);
      setSplit1Time(null);
      setSplit2Time(null);
      split1TimeRef.current = null;
      split2TimeRef.current = null;
      split1LineTriggeredRef.current = false;
      split2LineTriggeredRef.current = false;
      setRecordedVideoUrl(null);
      setPlaybackVideoSec(0);
      setIsPlaybackPlaying(false);
      setFinishedRun(null);
      setShowDeleteVideoConfirm(false);
      setEditingLine(null);
      setIsCalibrating(false);
      setDraggingLine(null);
      setIsRunning(true);
      setCountdownState('started');

      // Lock active pre-roll video recording onto this run
      startMediaRecording(startTs);

      // Start Solo step metronome if enabled in Ghost Solo Coach
      if (soloMetronomeRef.current) {
        clearInterval(soloMetronomeRef.current);
        soloMetronomeRef.current = null;
      }
      const sCfg = soloConfigRef.current;
      if (sCfg?.enabled && sCfg.enableMetronome) {
        const intervalMs = (60 / (sCfg.cadenceBpm || 210)) * 1000;
        soloMetronomeRef.current = setInterval(() => {
          playSplitChime();
        }, intervalMs);
      }

      // Safety fallback in Reaction Drill mode if climber never crosses line after start beep
      if (reactionDrillStopTimerRef.current) {
        clearTimeout(reactionDrillStopTimerRef.current);
        reactionDrillStopTimerRef.current = null;
      }
      if (sCfg?.enabled && sCfg.mode === 'reaction_drill') {
        reactionDrillStopTimerRef.current = setTimeout(() => {
          if (sensorStateRef.current.isRunning) {
            sensorStateRef.current.stopTimer();
          }
        }, 2900);
      }

      startTimeRef.current = startTs;
      rafRef.current = requestAnimationFrame(updateTimer);
    },
    [updateTimer, startMediaRecording]
  );

  const clearCountdownTimeouts = useCallback(() => {
    countdownTimeoutsRef.current.forEach((t) => clearTimeout(t));
    countdownTimeoutsRef.current = [];
  }, []);

  const handlePreBeepFalseStart = useCallback(() => {
    clearCountdownTimeouts();
    ifscReactionPendingRef.current = false;
    footArmedBelowLineRef.current = false;
    isFalseStartRef.current = true;
    reactionTimeRef.current = 0;
    setReactionTime(0);
    setIsFalseStart(true);
    setFalseStartReason(
      pickLang(
        lang,
        'Ulitý start! Noha opustila start před pípnutím.',
        'False start! Foot left start pad before beep.',
        'Fehlstart! Fuß hat die Startplatte vor dem Signal verlassen.'
      )
    );
    setCountdownState('idle');
    playFalseStartAlarm();
    setCalibrationSavedToast(
      pickLang(
        lang,
        '🚨 ULITÝ START! Noha opustila blok před pípnutím',
        '🚨 FALSE START! Foot left start pad before beep',
        '🚨 FEHLSTART! Fuß verließ Block vor dem Signal'
      )
    );
    setTimeout(() => setCalibrationSavedToast(null), 3500);
  }, [clearCountdownTimeouts, lang]);

  // Official IFSC Countdown Sequence: "At your marks" -> "Ready" -> 3 Beeps -> Random hold -> High start beep
  // If starter voice commands are turned off in Settings, skips directly to electronic IFSC beeps.
  const triggerIFSCCountdown = useCallback(() => {
    if (isRunning) return;
    clearCountdownTimeouts();
    const audioConf = getStoredAudioSettings();
    isFalseStartRef.current = false;
    ifscReactionPendingRef.current = false;
    setIsFalseStart(false);
    setFalseStartReason(null);
    setElapsedMs(0);
    setFinishedRun(null);
    setShowDeleteVideoConfirm(false);

    const scheduleBeepsSequence = () => {
      setCountdownState('beeps');
      playIFSCPrepTone(audioConf.toneStyle); // 1st Beep

      const tBeep2 = setTimeout(() => {
        playIFSCPrepTone(audioConf.toneStyle); // 2nd Beep
      }, 1000);

      const tBeep3 = setTimeout(() => {
        playIFSCPrepTone(audioConf.toneStyle); // 3rd Beep
      }, 2000);

      // Variable hold as per IFSC rules: 1000ms + random 0-200ms after 3rd beep
      const randomHold = 3000 + Math.random() * 200;
      const tStart = setTimeout(() => {
        playIFSCStartTone(audioConf.toneStyle);
        if (sensorStateRef.current.startMode === 'camera_motion') {
          startTimerNow(0.0, true);
        } else {
          const reaction = 0.115 + Math.random() * 0.045;
          startTimerNow(reaction, false);
        }
      }, randomHold);

      countdownTimeoutsRef.current.push(tBeep2, tBeep3, tStart);
    };

    if (!audioConf.voiceEnabled) {
      scheduleBeepsSequence();
      return;
    }

    // 1. Starter calls: "At your marks"
    setCountdownState('marks');
    speakIFSCCommand('marks');

    // 2. After athletes settle (~2.2s), starter calls: "Ready"
    const tReady = setTimeout(() => {
      setCountdownState('ready');
      speakIFSCCommand('ready');

      // 3. After 1.4s, electronic beeps begin (3x 1-second warning beeps)
      const tBeeps = setTimeout(() => {
        scheduleBeepsSequence();
      }, 1400);

      countdownTimeoutsRef.current.push(tBeeps);
    }, 2200);

    countdownTimeoutsRef.current.push(tReady);
  }, [isRunning, startTimerNow, clearCountdownTimeouts]);

  const clearSoloPrepTimers = useCallback(() => {
    soloPrepTimersRef.current.forEach((t) => clearTimeout(t));
    soloPrepTimersRef.current = [];
    if (soloPrepIntervalRef.current) {
      clearInterval(soloPrepIntervalRef.current);
      soloPrepIntervalRef.current = null;
    }
    setSoloPrepRemainingSec(0);
  }, []);

  const skipSoloRest = useCallback(() => {
    if (soloRestIntervalRef.current) {
      clearInterval(soloRestIntervalRef.current);
      soloRestIntervalRef.current = null;
    }
    setSoloRestRemainingSec(0);
    if (soloConfigRef.current?.enabled && soloConfigRef.current.feedbackLevel !== 'silent') {
      speakCoachCue(
        pickLang(lang, 'Pauza přeskočena, připraven ke startu.', 'Rest skipped, ready to start.', 'Pause übersprungen, bereit zum Start.'),
        lang
      );
    }
  }, [lang]);

  const triggerSoloStartSequence = useCallback(
    (skipWalkDelay: boolean = false) => {
      if (isRunning) return;

      // Cancel if currently counting down or armed (pressing headphone button again cancels safely)
      if (
        soloPrepRemainingRef.current > 0 ||
        countdownState === 'armed' ||
        countdownState === 'marks' ||
        countdownState === 'ready' ||
        countdownState === 'beeps'
      ) {
        clearSoloPrepTimers();
        clearCountdownTimeouts();
        ifscReactionPendingRef.current = false;
        footArmedBelowLineRef.current = false;
        setCountdownState('idle');
        if (!soloConfigRef.current?.enabled || soloConfigRef.current.feedbackLevel !== 'silent') {
          speakCoachCue(pickLang(lang, 'Start zrušen.', 'Start cancelled.', 'Start abgebrochen.'), lang);
        }
        return;
      }

      if (soloAutoNextTimerRef.current) {
        clearTimeout(soloAutoNextTimerRef.current);
        soloAutoNextTimerRef.current = null;
      }
      if (soloRestIntervalRef.current) {
        clearInterval(soloRestIntervalRef.current);
        soloRestIntervalRef.current = null;
      }
      setSoloRestRemainingSec(0);
      setFinishedRun(null);

      const launchNow = () => {
        if (isFlyingHandStart) {
          if (!cameraActive) {
            void startCameraStream(facingMode);
          }
          split1LineTriggeredRef.current = false;
          split2LineTriggeredRef.current = false;
          ifscReactionPendingRef.current = false;
          isFalseStartRef.current = false;
          setIsFalseStart(false);
          setFalseStartReason(null);
          setElapsedMs(0);
          setCountdownState('armed');
          playIFSCStartTone(getStoredAudioSettings().toneStyle);
          if (!soloConfigRef.current?.enabled || soloConfigRef.current.feedbackLevel !== 'silent') {
            speakCoachCue(
              pickLang(
                lang,
                'Spodní linie aktivní, vyraz rukou!',
                'Bottom line armed, trigger with hand!',
                'Untere Linie scharf, mit der Hand starten!'
              ),
              lang
            );
          }
          return;
        }
        if (trackedPoseRef.current.active && trackedPoseRef.current.foot.y >= startZoneY - 2.0) {
          footArmedBelowLineRef.current = true;
        }
        triggerIFSCCountdown();
      };

      const sCfg = soloConfigRef.current;
      const delaySec = skipWalkDelay ? 0 : (sCfg?.enabled ? sCfg.prepWalkDelaySec : 4);
      if (delaySec <= 0) {
        launchNow();
        return;
      }

      clearSoloPrepTimers();
      setSoloPrepRemainingSec(delaySec);
      if (!sCfg?.enabled || sCfg.feedbackLevel !== 'silent') {
        speakCoachCue(
          isFlyingHandStart
            ? pickLang(
                lang,
                `K úseku, máš ${delaySec} sekundy.`,
                `To the segment, ${delaySec} seconds.`,
                `Zum Abschnitt, ${delaySec} Sekunden.`
              )
            : pickLang(
                lang,
                `Na bloky, máš ${delaySec} sekundy.`,
                `To the pads, ${delaySec} seconds.`,
                `An die Startblöcke, ${delaySec} Sekunden.`
              ),
          lang
        );
      } else {
        playIFSCPrepTone();
      }

      let left: number = delaySec;
      soloPrepIntervalRef.current = setInterval(() => {
        left -= 1;
        setSoloPrepRemainingSec(Math.max(0, left));
        if (left > 0 && left <= 3) {
          playIFSCPrepTone();
        }
        if (left <= 0 && soloPrepIntervalRef.current) {
          clearInterval(soloPrepIntervalRef.current);
          soloPrepIntervalRef.current = null;
        }
      }, 1000);

      const tLaunch = setTimeout(() => {
        clearSoloPrepTimers();
        launchNow();
      }, delaySec * 1000);
      soloPrepTimersRef.current.push(tLaunch);
    },
    [
      isRunning,
      countdownState,
      clearSoloPrepTimers,
      clearCountdownTimeouts,
      triggerIFSCCountdown,
      startZoneY,
      isFlyingHandStart,
      cameraActive,
      facingMode,
      lang,
    ]
  );

  const triggerSoloStartRef = useRef(triggerSoloStartSequence);
  triggerSoloStartRef.current = triggerSoloStartSequence;

  const lastSegmentNonceRef = useRef<number>(0);

  // Handle direct launch from the redesigned Ghost tab ("Spustit sólo trénink s kamerou")
  useEffect(() => {
    if (!soloLaunchNonce || soloLaunchNonce === lastLaunchNonceRef.current) return;
    lastLaunchNonceRef.current = soloLaunchNonce;
    if (!soloConfig?.enabled) return;

    setStartMode('camera_motion');
    setFinishedRun(null);
    if (!cameraActive) {
      void startCameraStream(facingMode);
    }
    if (soloConfig.feedbackLevel !== 'silent') {
      speakCoachCue(
        soloConfig.mode === 'reaction_drill'
          ? pickLang(
              lang,
              'Sólo dril reakce připraven. Stiskni sluchátko nebo řekni Start.',
              'Solo reaction drill ready. Press headphone or say Start.',
              'Solo-Reaktionsdrill bereit. Kopfhörer drücken oder Start sagen.'
            )
          : pickLang(
              lang,
              'Sólo kouč připraven. Natáčím každé video pro rozbor.',
              'Solo coach ready. Recording each run for review.',
              'Solo-Coach bereit. Jeder Lauf wird zur Analyse aufgenommen.'
            ),
        lang
      );
    }
  }, [soloLaunchNonce, soloConfig, cameraActive, facingMode, lang]);

  // Handle direct launch from Training -> Trénink úseků ("Měřit vybraný úsek kamerou")
  useEffect(() => {
    if (!segmentLaunchNonce || segmentLaunchNonce === lastSegmentNonceRef.current) return;
    lastSegmentNonceRef.current = segmentLaunchNonce;
    setStartMode('camera_motion');
    setFinishedRun(null);
    if (!cameraActive) {
      void startCameraStream(facingMode);
    }
    setCalibrationSavedToast(
      pickLang(
        lang,
        `🎯 Aktivní režim: ${activeSegment.label}${isFlyingHandStart ? ' · Start rukou' : ''}`,
        `🎯 Active mode: ${activeSegment.label}${isFlyingHandStart ? ' · Hand start' : ''}`,
        `🎯 Aktiver Modus: ${activeSegment.label}${isFlyingHandStart ? ' · Handstart' : ''}`
      )
    );
    if (activeSegment.headphoneStart) {
      speakCoachCue(
        pickLang(
          lang,
          `Úsek ${activeSegment.label} připraven. Stiskni sluchátko pro start.`,
          `Segment ${activeSegment.label} ready. Press headphone to start.`,
          `Abschnitt ${activeSegment.label} bereit. Kopfhörer für Start drücken.`
        ),
        lang
      );
    }
    setTimeout(() => setCalibrationSavedToast(null), 2600);
  }, [segmentLaunchNonce, activeSegment.label, activeSegment.headphoneStart, isFlyingHandStart, cameraActive, facingMode, lang]);

  // Headphone Button Remote (MediaSession API + silent audio loop) while Solo mode OR Segment Headphone Start is active
  useEffect(() => {
    const soloHeadphone = Boolean(soloConfig?.enabled && soloConfig.headphoneButtonTrigger);
    const segmentHeadphone = Boolean(isSegmentTraining && activeSegment.headphoneStart);
    if (!soloHeadphone && !segmentHeadphone) {
      stopHeadphoneRemoteControl();
      return;
    }
    startHeadphoneRemoteControl({
      title: soloHeadphone
        ? soloConfig?.mode === 'reaction_drill'
          ? pickLang(lang, 'Fifteen · Dril reakce', 'Fifteen · Reaction Drill', 'Fifteen · Reaktionsdrill')
          : pickLang(lang, 'Fifteen · Sólo kouč', 'Fifteen · Solo Coach', 'Fifteen · Solo-Coach')
        : pickLang(
            lang,
            `Fifteen · Úsek ${activeSegment.label}`,
            `Fifteen · Segment ${activeSegment.label}`,
            `Fifteen · Abschnitt ${activeSegment.label}`
          ),
      artist: pickLang(lang, 'Klepněte na sluchátko pro START', 'Click headphone button to START', 'Kopfhörer-Taste für START drücken'),
      onPrimary: () => {
        triggerSoloStartRef.current(false);
      },
      onSecondary: () => {
        if (soloRestRemainingRef.current > 0) {
          skipSoloRest();
        } else if (finishedRunRef.current) {
          enqueueRunSaveAndReadyNext('download', finishedRunRef.current);
        }
      },
    });
    return () => {
      stopHeadphoneRemoteControl();
    };
  }, [
    soloConfig?.enabled,
    soloConfig?.headphoneButtonTrigger,
    soloConfig?.mode,
    isSegmentTraining,
    activeSegment.headphoneStart,
    activeSegment.label,
    lang,
    skipSoloRest,
    enqueueRunSaveAndReadyNext,
  ]);

  // Hands-free Voice Trigger ("Start" / "Jedem") via Bluetooth headphone mic
  useEffect(() => {
    const enabledVoice = Boolean(soloConfig?.enabled && soloConfig.voiceCommandTrigger && cameraActive);
    if (!enabledVoice || isRunning || countdownState !== 'idle' || soloPrepRemainingSec > 0) {
      if (!enabledVoice) setSoloVoiceStatus('off');
      return;
    }

    type SpeechRecInstance = {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecInstance; webkitSpeechRecognition?: new () => SpeechRecInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecInstance }).webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setSoloVoiceStatus('unsupported');
      return;
    }

    let stopped = false;
    let rec: SpeechRecInstance | null = null;

    const bootSpeech = () => {
      if (stopped) return;
      try {
        rec = new SpeechRecCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = lang === 'cs' ? 'cs-CZ' : lang === 'de' ? 'de-DE' : 'en-US';
        rec.onresult = (event) => {
          if (stopped || isTtsSpeaking()) return;
          for (let i = 0; i < event.results.length; i++) {
            const text = event.results[i]?.[0]?.transcript || '';
            if (/\b(start|jedem|hop|go|ready|dalsi|další)\b/i.test(text)) {
              stopped = true;
              try {
                rec?.stop();
              } catch {
                // ignore
              }
              triggerSoloStartRef.current(true);
              return;
            }
          }
        };
        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            stopped = true;
            setSoloVoiceStatus('unsupported');
          }
        };
        rec.onend = () => {
          if (!stopped) {
            setTimeout(bootSpeech, 350);
          }
        };
        rec.start();
        setSoloVoiceStatus('listening');
      } catch {
        setSoloVoiceStatus('unsupported');
      }
    };

    bootSpeech();
    return () => {
      stopped = true;
      try {
        rec?.stop();
      } catch {
        // ignore
      }
    };
  }, [soloConfig?.enabled, soloConfig?.voiceCommandTrigger, cameraActive, isRunning, countdownState, soloPrepRemainingSec, lang]);

  // Global unmount cleanup for Solo timers
  useEffect(() => {
    return () => {
      clearSoloPrepTimers();
      if (soloRestIntervalRef.current) clearInterval(soloRestIntervalRef.current);
      if (soloMetronomeRef.current) clearInterval(soloMetronomeRef.current);
      if (soloAutoNextTimerRef.current) clearTimeout(soloAutoNextTimerRef.current);
      if (reactionDrillStopTimerRef.current) clearTimeout(reactionDrillStopTimerRef.current);
      stopHeadphoneRemoteControl();
    };
  }, [clearSoloPrepTimers]);

  const resetTimer = () => {
    clearSoloPrepTimers();
    clearCountdownTimeouts();
    if (soloMetronomeRef.current) {
      clearInterval(soloMetronomeRef.current);
      soloMetronomeRef.current = null;
    }
    if (soloAutoNextTimerRef.current) {
      clearTimeout(soloAutoNextTimerRef.current);
      soloAutoNextTimerRef.current = null;
    }
    if (reactionDrillStopTimerRef.current) {
      clearTimeout(reactionDrillStopTimerRef.current);
      reactionDrillStopTimerRef.current = null;
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    startTimeRef.current = 0;
    ifscReactionPendingRef.current = false;
    isFalseStartRef.current = false;
    reactionTimeRef.current = 0.138;
    setIsRunning(false);
    setElapsedMs(0);
    setSplit1Time(null);
    setSplit2Time(null);
    split1LineTriggeredRef.current = false;
    split2LineTriggeredRef.current = false;
    footArmedBelowLineRef.current = false;
    setCountdownState('idle');
    setIsFalseStart(false);
    setFalseStartReason(null);
    setShowDeleteVideoConfirm(false);
    setEditingLine(null);
    setDraggingLine(null);
    stopMediaRecording();
  };

  const handleDeleteVideo = useCallback(() => {
    if (!finishedRun?.videoUrl) return;
    const isQueued =
      exportQueueRef.current.some((j) => j.run.id === finishedRun.id) ||
      activeExportRunIdRef.current === finishedRun.id;
    if (!isQueued) {
      try {
        URL.revokeObjectURL(finishedRun.videoUrl);
      } catch {
        // ignore
      }
      recordedPoseDataMapRef.current.delete(finishedRun.id);
      void deleteVideoFromVault(finishedRun.id);
    }
    removeRunVideo(finishedRun.id);
    setRecordedVideoUrl(null);
    setFinishedRun((prev) => (prev ? { ...prev, videoUrl: undefined } : null));
    setShowDeleteVideoConfirm(false);
  }, [finishedRun]);

  const handleDeleteRunAttempt = useCallback(() => {
    if (!finishedRun) return;
    const isQueued =
      exportQueueRef.current.some((j) => j.run.id === finishedRun.id) ||
      activeExportRunIdRef.current === finishedRun.id;
    if (finishedRun.videoUrl && !isQueued) {
      try {
        URL.revokeObjectURL(finishedRun.videoUrl);
      } catch {
        // ignore
      }
      void deleteVideoFromVault(finishedRun.id);
    }
    deleteRun(finishedRun.id);
    if (onDeleteRun) {
      onDeleteRun(finishedRun.id);
    }
    setFinishedRun(null);
    setShowDeleteRunConfirm(false);
  }, [finishedRun, onDeleteRun]);

  const recordSplit = (gate: 1 | 2) => {
    if (!isRunning) return;
    const liveMs = startTimeRef.current > 0 ? performance.now() - startTimeRef.current : elapsedMs;
    const currentSec = parseFloat((liveMs / 1000).toFixed(2));
    playSplitChime();
    if (gate === 1 && !split1TimeRef.current) {
      split1TimeRef.current = currentSec;
      setSplit1Time(currentSec);
    } else if (gate === 2 && !split2TimeRef.current) {
      split2TimeRef.current = currentSec;
      setSplit2Time(currentSec);
    }
    const sCfg = soloConfigRef.current;
    if (sCfg?.enabled && sCfg.liveSplitCues) {
      const targetAtGate = gate === 1 ? soloTargetSecRef.current * 0.31 : soloTargetSecRef.current * 0.66;
      const ahead = currentSec <= targetAtGate;
      playPaceDeltaTone(ahead);
      if (sCfg.feedbackLevel === 'coach') {
        speakCoachCue(
          ahead ? pickLang(lang, 'Náskok!', 'Ahead!', 'Vorsprung!') : pickLang(lang, 'Ztráta, zaber!', 'Behind, push!', 'Rückstand, zieh an!'),
          lang
        );
      }
    }
  };

  // Stream attachment synchronization hook
  useEffect(() => {
    if (cameraActive && videoRef.current && mediaStreamRef.current) {
      if (videoRef.current.srcObject !== mediaStreamRef.current) {
        videoRef.current.srcObject = mediaStreamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  // Apply widest possible field of view (min zoom / ultra-wide + uncropped full-sensor resolution + no resize crop)
  const maximizeTrackFieldOfView = async (
    track: MediaStreamTrack,
    targetFps: number,
    enableMaxFov: boolean,
    lensLabelHint?: string
  ): Promise<string | null> => {
    if (typeof track.applyConstraints !== 'function') return null;
    type ExtendedCapabilities = MediaTrackCapabilities & {
      zoom?: { min?: number; max?: number; step?: number };
      resizeMode?: string[];
    };
    type ExtendedSettings = MediaTrackSettings & {
      zoom?: number;
      resizeMode?: string;
    };

    const caps = (track.getCapabilities?.() || {}) as ExtendedCapabilities;
    const cur = (track.getSettings?.() || {}) as ExtendedSettings;

    // 1. Update FPS & ensure uncropped full-sensor resolution (never 16:9 crop on 4:3 phone sensor)
    if (enableMaxFov) {
      const hasCapsDim = Boolean(caps.width?.max && caps.height?.max);
      let targetW: number | undefined;
      let targetH: number | undefined;

      if (hasCapsDim && caps.width?.max && caps.height?.max) {
        const capW = caps.width.max;
        const capH = caps.height.max;
        const streamIsPortrait = (cur.height || 0) > (cur.width || 0);
        const rawNatW = streamIsPortrait && capW > capH ? capH : capW;
        const rawNatH = streamIsPortrait && capW > capH ? capW : capH;
        const maxEdge = Math.max(rawNatW, rawNatH);
        const capScale = maxEdge > 1920 ? 1920 / maxEdge : 1;
        targetW = Math.round(rawNatW * capScale);
        targetH = Math.round(rawNatH * capScale);
      }

      const supportsNoResize = Array.isArray(caps.resizeMode) && caps.resizeMode.includes('none');
      const curW = cur.width || 0;
      const curH = cur.height || 0;
      const curRatio = curW > 0 && curH > 0 ? curW / curH : 0;
      const natRatio = targetW && targetH ? targetW / targetH : 0;
      const needsAreaOrRatioExpand =
        Boolean(targetW && targetH) &&
        (curAreaRatioDiff(curW, curH, targetW!, targetH!) || (natRatio > 0 && Math.abs(curRatio - natRatio) / natRatio > 0.05));

      const baseConstraints: MediaTrackConstraints & { resizeMode?: string } = {
        frameRate: { ideal: targetFps, min: Math.min(30, targetFps) },
        ...(supportsNoResize ? { resizeMode: 'none' } : {}),
        ...(needsAreaOrRatioExpand && targetW && targetH
          ? {
              width: { ideal: targetW, min: Math.min(480, targetW) },
              height: { ideal: targetH, min: Math.min(480, targetH) },
            }
          : {}),
      };

      try {
        await track.applyConstraints(baseConstraints as MediaTrackConstraints);
      } catch {
        try {
          await track.applyConstraints({ frameRate: { ideal: targetFps, min: 30 } });
        } catch {
          // ignore
        }
      }

      // 2. Zoom all the way OUT to minimum zoom factor (activates 0.5x/0.6x ultra-wide on supported devices)
      if (caps.zoom && typeof caps.zoom.min === 'number' && Number.isFinite(caps.zoom.min)) {
        const minZoom = caps.zoom.min;
        try {
          await track.applyConstraints({
            advanced: [{ zoom: minZoom } as MediaTrackConstraintSet],
          });
        } catch {
          try {
            await track.applyConstraints({ zoom: minZoom } as unknown as MediaTrackConstraints);
          } catch {
            // ignore
          }
        }
      }
    } else {
      try {
        await track.applyConstraints({ frameRate: { ideal: targetFps, min: 30 } });
      } catch {
        // ignore
      }
    }

    const updated = (track.getSettings?.() || {}) as ExtendedSettings;
    const zoomVal = typeof updated.zoom === 'number' ? updated.zoom : caps.zoom?.min;
    const isUltraLabel = Boolean(
      lensLabelHint && /ultra[\s_-]?wide|0\.[56]x?|super[\s_-]?wide|wide[\s_-]?angle|fisheye/i.test(lensLabelHint)
    );
    if (typeof zoomVal === 'number' && zoomVal < 0.95) {
      return `${Number(zoomVal.toFixed(1))}× ${pickLang(lang, 'Max úhel', 'Max FOV', 'Max Winkel')}`;
    }
    if (isUltraLabel) {
      return pickLang(lang, 'Ultra-široký úhel', 'Ultra-wide angle', 'Ultra-Weitwinkel');
    }
    if (updated.width && updated.height) {
      const r = updated.width / updated.height;
      const ratioLabel = Math.abs(r - 4 / 3) < 0.08 || Math.abs(r - 3 / 4) < 0.08 ? pickLang(lang, '4:3 Plný', '4:3 Full', '4:3 Voll') : `${updated.width}×${updated.height}`;
      return enableMaxFov ? `Max ${ratioLabel}` : `${updated.width}×${updated.height}`;
    }
    return enableMaxFov ? pickLang(lang, 'Max záběr', 'Max view', 'Max Sichtfeld') : null;
  };

  function curAreaRatioDiff(curW: number, curH: number, targetW: number, targetH: number): boolean {
    if (!curW || !curH || !targetW || !targetH) return true;
    return curW * curH < targetW * targetH * 0.85;
  }

  // Safe camera toggle with widest lens discovery, minimum zoom-out, and uncropped full sensor area
  const startCameraStream = async (targetFacing: 'environment' | 'user') => {
    setCameraError(null);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    const CACHE_KEY = 'fifteen_widest_cam_id_v1';
    const readCachedWidestId = (): string | null => {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Record<string, string>;
        return parsed?.[targetFacing] || null;
      } catch {
        return null;
      }
    };
    const writeCachedWidestId = (deviceId: string | undefined) => {
      if (!deviceId) return;
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
        parsed[targetFacing] = deviceId;
        localStorage.setItem(CACHE_KEY, JSON.stringify(parsed));
      } catch {
        // ignore
      }
    };

    const isPortraitViewport =
      typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
    const idealW = maxCameraFov ? (isPortraitViewport ? 1440 : 1920) : 1280;
    const idealH = maxCameraFov ? (isPortraitViewport ? 1920 : 1440) : 720;

    const buildVideoConstraints = (deviceId?: string): MediaTrackConstraints & { resizeMode?: string } => ({
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: targetFacing } }),
      width: { ideal: idealW, min: 480 },
      height: { ideal: idealH, min: 480 },
      frameRate: { ideal: videoTargetFps, min: 30 },
      ...(maxCameraFov ? { resizeMode: 'none' } : {}),
    });

    try {
      let stream: MediaStream | null = null;
      const cachedId = maxCameraFov ? readCachedWidestId() : null;

      if (cachedId) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: buildVideoConstraints(cachedId) as MediaTrackConstraints,
            audio: false,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { deviceId: { exact: cachedId } },
              audio: false,
            });
          } catch {
            stream = null;
          }
        }
      }

      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: buildVideoConstraints() as MediaTrackConstraints,
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: false,
          });
        }
      }

      // Check if phone exposes a dedicated physical ultra-wide lens (0.5x / 0.6x / Ultra Wide)
      let activeTrack = stream.getVideoTracks()[0];
      let activeLabel = activeTrack?.label || '';
      if (maxCameraFov && typeof navigator.mediaDevices?.enumerateDevices === 'function') {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
          const excludeLensRegex = /tele|telephoto|periscope|macro|depth|tof|bokeh|\bir\b/i;
          const ultraWideRegex = /ultra[\s_-]?wide|0\.[56]x?|super[\s_-]?wide|wide[\s_-]?angle|fisheye/i;
          const sideMatched = videoInputs.filter((d) => {
            if (excludeLensRegex.test(d.label || '')) return false;
            if (targetFacing === 'environment') {
              return !/front|selfie|předn|predn|user/i.test(d.label || '');
            }
            return /front|selfie|předn|predn|user/i.test(d.label || '');
          });
          const ultraCandidate = sideMatched.find((d) => ultraWideRegex.test(d.label || ''));
          const currentDeviceId = activeTrack?.getSettings?.().deviceId;
          if (ultraCandidate && ultraCandidate.deviceId !== currentDeviceId) {
            stream.getTracks().forEach((tr) => tr.stop());
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: buildVideoConstraints(ultraCandidate.deviceId) as MediaTrackConstraints,
                audio: false,
              });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: ultraCandidate.deviceId } },
                audio: false,
              });
            }
            activeTrack = stream.getVideoTracks()[0];
            activeLabel = ultraCandidate.label || activeTrack?.label || '';
            writeCachedWidestId(ultraCandidate.deviceId);
          }
        } catch {
          // keep current stream cleanly
        }
      }

      if (activeTrack) {
        const fovBadge = await maximizeTrackFieldOfView(activeTrack, videoTargetFps, maxCameraFov, activeLabel);
        setCameraFovBadge(fovBadge);
      }

      mediaStreamRef.current = stream;
      const trackSettings = stream.getVideoTracks()[0]?.getSettings?.();
      setActualCameraFps(trackSettings?.frameRate ? Math.round(trackSettings.frameRate) : null);
      setCameraActive(true);
      setFacingMode(targetFacing);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      setTimeout(recomputeVideoBox, 120);

      // Smooth scroll viewport into view so climber can clearly see the active viewfinder
      setTimeout(() => {
        cameraContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    } catch {
      setCameraError(
        pickLang(
          lang,
          'Kamera není dostupná nebo byl zamítnut přístup. Zkontrolujte oprávnění.',
          'Camera unavailable or permission denied. Check permissions.',
          'Kamera nicht verfügbar oder Zugriff verweigert. Berechtigungen prüfen.'
        )
      );
      setCameraActive(false);
    }
  };

  const resetTrackingBuffers = useCallback(() => {
    bgFrameRef.current = null;
    prevImageDataRef.current = null;
    motionHeatmapRef.current = null;
    prevFootYRef.current = null;
    prevHandsYRef.current = null;
    footArmedBelowLineRef.current = false;
    manualWallScanRef.current = false;
    cameraStartTsRef.current = performance.now();
    trackedPoseRef.current = EMPTY_POSE;
    lockedClimberRef.current = null;
    candidateBodiesRef.current = [];
    setTrackedPose(EMPTY_POSE);
    setSecondaryPoses([]);
    setLockedClimber(null);
    setIsPickingClimber(false);
    setWallBgReady(false);
  }, []);

  const captureWallBackground = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || video.readyState < 2) return;
    const W = 120;
    const H = 180;
    canvas.width = W;
    canvas.height = H;
    ctx.drawImage(video, 0, 0, W, H);
    try {
      const frame = ctx.getImageData(0, 0, W, H);
      bgFrameRef.current = new Uint8ClampedArray(frame.data);
      motionHeatmapRef.current = new Float32Array(W * H);
      manualWallScanRef.current = true;
      setWallBgReady(true);
      setCalibrationSavedToast(
        pickLang(
          lang,
          '✓ Pozadí stěny naskenováno — vstupte před kameru',
          '✓ Wall background scanned — step in front of camera',
          '✓ Wandhintergrund gescannt — vor die Kamera treten'
        )
      );
      setTimeout(() => setCalibrationSavedToast(null), 2400);
    } catch {
      // ignore
    }
  }, [lang]);

  const toggleCamera = async () => {
    if (cameraActive) {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
      resetTrackingBuffers();
      setIsCameraExpanded(false);
      setShowCameraTools(false);
      setIsCalibrating(false);
      setEditingLine(null);
      if (countdownState === 'armed') {
        setCountdownState('idle');
      }
      if (startMode === 'camera_motion') {
        setStartMode('manual');
      }
      setCameraActive(false);
      return;
    }
    resetTrackingBuffers();
    await startCameraStream(facingMode);
  };

  const switchCameraFacing = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    resetTrackingBuffers();
    await startCameraStream(nextFacing);
  };

  // Initialize microphone stream + fast-response FFT analyser (1024)
  const ensureMicReady = async (): Promise<AnalyserNode | null> => {
    if (micActive && micAnalyserRef.current) {
      if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume().catch(() => {});
      }
      return micAnalyserRef.current;
    }

    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      micStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.15;
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = ctx;
      micAnalyserRef.current = analyser;
      setMicActive(true);
      return analyser;
    } catch {
      setMicError(
        pickLang(
          lang,
          'Mikrofon není dostupný nebo byl zamítnut.',
          'Microphone unavailable or permission denied.',
          'Mikrofon nicht verfügbar oder Berechtigung verweigert.'
        )
      );
      setMicActive(false);
      return null;
    }
  };

  // Safe microphone toggle
  const toggleMic = async () => {
    if (micActive) {
      soundScanAbortRef.current = true;
      setSoundScanState('idle');
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((track) => track.stop());
        micStreamRef.current = null;
      }
      micAnalyserRef.current = null;
      setMicActive(false);
      return;
    }
    await ensureMicReady();
  };

  // Two-step Wall Sound Scanner: 1) Measure ambient noise at the wall -> 2) Capture start signal frequency & energy
  const startWallSoundScan = async (): Promise<boolean> => {
    const analyser = await ensureMicReady();
    if (!analyser || !audioContextRef.current) return false;

    soundScanAbortRef.current = false;
    setCountdownState('idle');
    setSoundScanState('sampling_ambient');
    setSoundScanStatus(
      pickLang(
        lang,
        'Krok 1/2: Měřím běžný hluk u stěny (buďte chvíli v klidu)...',
        'Step 1/2: Measuring ambient noise at wall (keep quiet for a moment)...',
        'Schritt 1/2: Umgebungsgeräusch an der Wand messen (kurz ruhig bleiben)...'
      )
    );

    const binCount = analyser.frequencyBinCount;
    const sampleRate = audioContextRef.current.sampleRate;
    const fftSize = analyser.fftSize;
    const buf = new Uint8Array(binCount);
    const timeBuf = new Uint8Array(fftSize);
    const ambientAccum = new Float32Array(binCount);
    let ambientFrames = 0;

    // Step 1: Collect ~850ms of ambient noise floor
    await new Promise<void>((resolve) => {
      const startTs = performance.now();
      const sampleAmbient = () => {
        if (soundScanAbortRef.current) {
          resolve();
          return;
        }
        analyser.getByteFrequencyData(buf);
        for (let i = 0; i < binCount; i++) {
          ambientAccum[i] += buf[i];
        }
        ambientFrames++;
        if (performance.now() - startTs >= 850) {
          resolve();
        } else {
          setTimeout(sampleAmbient, 30);
        }
      };
      sampleAmbient();
    });

    if (soundScanAbortRef.current) {
      setSoundScanState('idle');
      return false;
    }

    const ambientBins = new Float32Array(binCount);
    let ambientSum = 0;
    for (let i = 0; i < binCount; i++) {
      ambientBins[i] = ambientFrames > 0 ? ambientAccum[i] / ambientFrames : 0;
      ambientSum += ambientBins[i];
    }
    const ambientRms = ambientSum / binCount;

    // Step 2: Listen up to 5 seconds for the wall start signal
    setSoundScanState('listening_signal');
    setSoundScanStatus(
      pickLang(
        lang,
        'Krok 2/2: Nyní spusťte startovní zvuk / pípnutí stěny!',
        'Step 2/2: Trigger the wall start sound / beep now!',
        'Schritt 2/2: Startton / Piepton der Wand jetzt auslösen!'
      )
    );

    let bestBin = -1;
    let bestContrast = 0;
    let bestEnergy = 0;
    let sustainedFrames = 0;

    await new Promise<void>((resolve) => {
      const startTs = performance.now();
      const listenLoop = () => {
        if (soundScanAbortRef.current) {
          resolve();
          return;
        }
        analyser.getByteFrequencyData(buf);
        analyser.getByteTimeDomainData(timeBuf);

        let peakTimeDelta = 0;
        for (let i = 0; i < fftSize; i++) {
          const d = Math.abs(timeBuf[i] - 128);
          if (d > peakTimeDelta) peakTimeDelta = d;
        }

        // Ignore sub-200Hz rumble (bins 0..4)
        let frameMaxContrast = 0;
        let frameMaxBin = -1;
        let frameMaxEnergy = 0;
        for (let i = 5; i < Math.min(binCount, 280); i++) {
          const contrast = buf[i] - ambientBins[i];
          if (contrast > frameMaxContrast && buf[i] > 20) {
            frameMaxContrast = contrast;
            frameMaxBin = i;
            frameMaxEnergy = buf[i];
          }
        }

        if ((frameMaxContrast > 14 || peakTimeDelta > 16) && frameMaxBin >= 5) {
          if (frameMaxContrast > bestContrast) {
            bestContrast = frameMaxContrast;
            bestBin = frameMaxBin;
            bestEnergy = frameMaxEnergy;
          }
          sustainedFrames++;
        }

        const elapsedScan = performance.now() - startTs;
        if ((sustainedFrames >= 2 && bestContrast > 24 && elapsedScan >= 900) || elapsedScan >= 5000) {
          resolve();
        } else {
          setTimeout(listenLoop, 22);
        }
      };
      listenLoop();
    });

    setSoundScanState('idle');

    if (soundScanAbortRef.current) return false;

    if (bestBin >= 5 && bestEnergy > ambientRms + 12) {
      const peakFreqHz = Math.round((bestBin * sampleRate) / fftSize);
      const profileData: ScannedSoundProfile = {
        ambientRms: Math.round(ambientRms),
        peakFreqHz,
        peakBinIndex: bestBin,
        bandwidthBins: 6,
        targetBandEnergy: Math.round(bestEnergy),
        sampleRate,
        fftSize,
        scannedAt: new Date().toISOString(),
      };
      setScannedSoundProfile(profileData);
      try {
        localStorage.setItem(SCANNED_SOUND_STORAGE_KEY, JSON.stringify(profileData));
      } catch {
        // ignore
      }
      setSoundScanStatus(
        pickLang(
          lang,
          `✓ Zvuk startu stěny naskenován (${peakFreqHz} Hz). Nyní můžete aktivovat senzor.`,
          `✓ Wall start sound scanned (${peakFreqHz} Hz). You can arm the sensor now.`,
          `✓ Startton gescannt (${peakFreqHz} Hz). Sensor kann jetzt aktiviert werden.`
        )
      );
      return true;
    } else {
      setSoundScanStatus(
        pickLang(
          lang,
          'Startovní tón nebyl zachycen dostatečně zřetelně. Přibližte telefon ke stěně nebo zkuste tlesknout.',
          'Start tone not captured clearly enough. Move phone closer to wall or try clapping.',
          'Startton nicht klar genug erkannt. Telefon näher an die Wand halten oder klatschen.'
        )
      );
      return false;
    }
  };

  const clearScannedSoundProfile = () => {
    setScannedSoundProfile(null);
    setSoundScanStatus(null);
    try {
      localStorage.removeItem(SCANNED_SOUND_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  // Arm/Disarm AI Kamera or AI Zvuk Sensor (optionally runs IFSC Countdown in AI Kamera)
  const handleArmSensorStart = async () => {
    if (
      countdownState === 'armed' ||
      countdownState === 'marks' ||
      countdownState === 'ready' ||
      countdownState === 'beeps'
    ) {
      clearCountdownTimeouts();
      ifscReactionPendingRef.current = false;
      footArmedBelowLineRef.current = false;
      setCountdownState('idle');
      return;
    }

    if (startMode === 'camera_motion' && !cameraActive) {
      await startCameraStream(facingMode);
    }
    if (startMode === 'sound_trigger') {
      const analyser = await ensureMicReady();
      if (!analyser) return;
      if (!scannedSoundProfile) {
        const scannedOk = await startWallSoundScan();
        if (!scannedOk) return;
      }
    }

    footArmedBelowLineRef.current = false;
    split1LineTriggeredRef.current = false;
    split2LineTriggeredRef.current = false;
    ifscReactionPendingRef.current = false;
    isFalseStartRef.current = false;
    setElapsedMs(0);
    setFinishedRun(null);
    setIsFalseStart(false);
    setFalseStartReason(null);

    if (startMode === 'camera_motion' && ifscStartWithCamera && !isFlyingHandStart) {
      if (trackedPoseRef.current.active && trackedPoseRef.current.foot.y >= startZoneY - 2.0) {
        footArmedBelowLineRef.current = true;
      }
      triggerIFSCCountdown();
      return;
    }

    setCountdownState('armed');
  };

  // Keep dynamic sensor state & callbacks in a mutable ref so the sensor loop NEVER restarts on every timer tick!
  const sensorStateRef = useRef({
    startMode,
    ifscStartWithCamera,
    countdownState,
    isRunning,
    soundThreshold,
    sensitivityPreset,
    scannedSoundProfile,
    soundScanState,
    startZoneY,
    split1ZoneY,
    split2ZoneY,
    finishZoneY,
    hasSplit1Gate,
    hasSplit2Gate,
    isSegmentTraining,
    isFlyingHandStart,
    videoTrimMarginSec,
    autoSaveVideoOnFinish,
    includePoseInVideo,
    videoTimeMode,
    videoTargetFps,
    soloEnabled: isSoloEnabled,
    soloMode: soloConfig?.mode || 'full_climb',
    soloAutoCamera: Boolean(soloConfig?.enabled && soloConfig.autoCameraTrigger),
    soloLiveSplits: Boolean(soloConfig?.enabled && soloConfig.liveSplitCues),
    soloFeedbackLevel: soloConfig?.feedbackLevel || 'coach',
    soloPrepActive: soloPrepRemainingSec > 0,
    soloRestActive: soloRestRemainingSec > 0,
    hasFinishedRun: Boolean(finishedRun),
    autoAdvanceClimber,
    profileId: profile.id,
    enqueueVideoExport,
    startTimerNow,
    stopTimer,
    handlePreBeepFalseStart,
  });

  sensorStateRef.current = {
    startMode,
    ifscStartWithCamera,
    countdownState,
    isRunning,
    soundThreshold,
    sensitivityPreset,
    scannedSoundProfile,
    soundScanState,
    startZoneY,
    split1ZoneY,
    split2ZoneY,
    finishZoneY,
    hasSplit1Gate,
    hasSplit2Gate,
    isSegmentTraining,
    isFlyingHandStart,
    videoTrimMarginSec,
    autoSaveVideoOnFinish,
    includePoseInVideo,
    videoTimeMode,
    videoTargetFps,
    soloEnabled: isSoloEnabled,
    soloMode: soloConfig?.mode || 'full_climb',
    soloAutoCamera: Boolean(soloConfig?.enabled && soloConfig.autoCameraTrigger),
    soloLiveSplits: Boolean(soloConfig?.enabled && soloConfig.liveSplitCues),
    soloFeedbackLevel: soloConfig?.feedbackLevel || 'coach',
    soloPrepActive: soloPrepRemainingSec > 0,
    soloRestActive: soloRestRemainingSec > 0,
    hasFinishedRun: Boolean(finishedRun),
    autoAdvanceClimber,
    profileId: profile.id,
    enqueueVideoExport,
    startTimerNow,
    stopTimer,
    handlePreBeepFalseStart,
  };

  // Stable Audio Sensor Loop (runs uninterrupted at 20ms whenever microphone is active)
  useEffect(() => {
    if (!micActive) return;

    let stopped = false;
    const freqArray = new Uint8Array(512);
    const timeArray = new Uint8Array(1024);

    const checkAudio = () => {
      if (stopped) return;
      const st = sensorStateRef.current;
      const analyser = micAnalyserRef.current;
      if (st.startMode !== 'sound_trigger' || !analyser || st.isRunning) return;

      const binCount = Math.min(analyser.frequencyBinCount, freqArray.length);
      analyser.getByteFrequencyData(freqArray);
      analyser.getByteTimeDomainData(timeArray);

      let sum = 0;
      let instantPeakVal = 0;
      let instantPeakBin = 0;
      for (let i = 0; i < binCount; i++) {
        sum += freqArray[i];
        if (i >= 5 && freqArray[i] > instantPeakVal) {
          instantPeakVal = freqArray[i];
          instantPeakBin = i;
        }
      }
      const avg = sum / binCount;

      let timePeak = 0;
      const tLen = Math.min(analyser.fftSize, timeArray.length);
      for (let i = 0; i < tLen; i++) {
        const amp = Math.abs(timeArray[i] - 128);
        if (amp > timePeak) timePeak = amp;
      }

      const sampleRate = audioContextRef.current?.sampleRate || 48000;
      const instantFreqHz = Math.round((instantPeakBin * sampleRate) / analyser.fftSize);

      let matched = false;
      let matchPct = Math.min(100, Math.round((instantPeakVal / Math.max(25, st.soundThreshold)) * 100));

      if (st.scannedSoundProfile) {
        const expectedBin = Math.round((st.scannedSoundProfile.peakFreqHz * analyser.fftSize) / sampleRate);
        const tol = Math.max(5, st.scannedSoundProfile.bandwidthBins || 6);
        const low = Math.max(4, expectedBin - tol);
        const high = Math.min(binCount - 1, expectedBin + tol);

        let bandPeak = 0;
        let otherSum = 0;
        let otherCount = 0;

        for (let i = 4; i < Math.min(binCount, 280); i++) {
          if (i >= low && i <= high) {
            if (freqArray[i] > bandPeak) bandPeak = freqArray[i];
          } else {
            otherSum += freqArray[i];
            otherCount++;
          }
        }

        const outOfBandAvg = otherCount > 0 ? otherSum / otherCount : 0;
        const sensRatio = st.sensitivityPreset === 'low' ? 0.72 : st.sensitivityPreset === 'high' ? 0.42 : 0.56;
        const requiredEnergy = Math.max(
          st.scannedSoundProfile.ambientRms + 18,
          Math.min(190, st.scannedSoundProfile.targetBandEnergy * sensRatio)
        );

        matchPct = Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((bandPeak - st.scannedSoundProfile.ambientRms) /
                Math.max(18, requiredEnergy - st.scannedSoundProfile.ambientRms)) *
                100
            )
          )
        );

        const broadbandSpike = instantPeakVal >= st.soundThreshold * 1.45 && timePeak > 28;
        if ((bandPeak >= requiredEnergy && bandPeak > outOfBandAvg * 1.15) || broadbandSpike) {
          matched = true;
        }
      } else if (instantPeakVal >= st.soundThreshold || (avg > st.soundThreshold * 0.65 && timePeak > 22)) {
        matched = true;
      }

      const nowMs = performance.now();
      if (nowMs - lastSoundUiUpdateRef.current > 75) {
        lastSoundUiUpdateRef.current = nowMs;
        setLiveSoundMetrics({ freqHz: instantFreqHz, energy: Math.round(instantPeakVal), matchPct });
      }

      if (st.countdownState === 'armed' && st.soundScanState === 'idle' && matched) {
        playIFSCStartTone();
        st.startTimerNow(0.125);
      }
    };

    const audioTimer = setInterval(checkAudio, 20);
    return () => {
      stopped = true;
      clearInterval(audioTimer);
    };
  }, [micActive]);

  // Initialize MediaPipe PoseLandmarker neural skeleton model when AI Kamera is active
  useEffect(() => {
    if (!cameraActive || !isAiCameraMode) return;
    if (poseLandmarkerRef.current || poseInitInFlightRef.current) return;

    let cancelled = false;
    poseInitInFlightRef.current = true;
    setPoseEngineState('loading');

    const initPoseLandmarker = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        const preset = sensorStateRef.current.sensitivityPreset;
        const minConf = preset === 'high' ? 0.25 : preset === 'low' ? 0.55 : 0.35;

        const modelCandidates = [
          {
            url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
            delegate: 'GPU' as const,
          },
          {
            url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
            delegate: 'CPU' as const,
          },
          {
            url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'CPU' as const,
          },
        ];

        let created: PoseLandmarker | null = null;
        for (const candidate of modelCandidates) {
          if (cancelled) break;
          try {
            created = await PoseLandmarker.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: candidate.url,
                delegate: candidate.delegate,
              },
              runningMode: 'VIDEO',
              numPoses: 4,
              minPoseDetectionConfidence: minConf,
              minPosePresenceConfidence: minConf,
              minTrackingConfidence: minConf,
            });
            break;
          } catch {
            // Try next model/delegate
          }
        }

        if (cancelled) {
          created?.close();
          return;
        }

        if (created) {
          poseLandmarkerRef.current = created;
          setPoseEngineState('mediapipe');
        } else {
          setPoseEngineState('fallback');
        }
      } catch {
        if (!cancelled) {
          setPoseEngineState('fallback');
        }
      } finally {
        poseInitInFlightRef.current = false;
      }
    };

    void initPoseLandmarker();

    return () => {
      cancelled = true;
    };
  }, [cameraActive, isAiCameraMode]);

  // Dynamically update MediaPipe confidence when user switches sensitivity preset
  useEffect(() => {
    const landmarker = poseLandmarkerRef.current;
    if (!landmarker) return;
    const minConf = sensitivityPreset === 'high' ? 0.25 : sensitivityPreset === 'low' ? 0.55 : 0.35;
    landmarker
      .setOptions({
        minPoseDetectionConfidence: minConf,
        minPosePresenceConfidence: minConf,
        minTrackingConfidence: minConf,
      })
      .catch(() => {});
  }, [sensitivityPreset]);

  // Stable AI Kamera Vision Loop (MediaPipe 33-Landmark Anatomical Skeleton + CV Fallback)
  useEffect(() => {
    if (!cameraActive) return;

    let stopped = false;

    const triggerLineEvents = (
      nextPose: TrackedPose,
      prevFootY: number | null,
      prevHandsY: number | null,
      nowMs: number
    ) => {
      const st = sensorStateRef.current;
      const liveElapsedMs = startTimeRef.current > 0 ? nowMs - startTimeRef.current : 0;

      // PRE-START MONITORING: Flying Hand Segment vs Foot/IFSC Start
      if (!st.isRunning && st.startMode === 'camera_motion') {
        if (st.isFlyingHandStart) {
          if (nextPose.hands.y >= st.startZoneY - 2.0) {
            footArmedBelowLineRef.current = true;
          }
          const handCrossedUpward =
            (prevHandsY !== null && prevHandsY >= st.startZoneY - 1.5 && nextPose.hands.y < st.startZoneY - 0.8) ||
            (footArmedBelowLineRef.current && nextPose.hands.y < st.startZoneY - 1.1);

          if (st.countdownState === 'armed' && handCrossedUpward) {
            footArmedBelowLineRef.current = false;
            setLastLineTrigger('start');
            setTimeout(() => setLastLineTrigger(null), 1200);
            playIFSCStartTone();
            st.startTimerNow(0.0, false);
          }
        } else {
          if (nextPose.foot.y >= st.startZoneY - 2.0) {
            footArmedBelowLineRef.current = true;
          }
          const footCrossedUpward =
            (prevFootY !== null && prevFootY >= st.startZoneY - 1.5 && nextPose.foot.y < st.startZoneY - 0.8) ||
            (footArmedBelowLineRef.current && nextPose.foot.y < st.startZoneY - 1.1);

          const isIfscPreStart =
            (st.ifscStartWithCamera || st.soloEnabled) &&
            (st.countdownState === 'marks' || st.countdownState === 'ready' || st.countdownState === 'beeps');

          if (isIfscPreStart && footCrossedUpward) {
            setLastLineTrigger('start');
            setTimeout(() => setLastLineTrigger(null), 1500);
            st.handlePreBeepFalseStart();
            if (st.soloEnabled && st.soloFeedbackLevel !== 'silent') {
              speakCoachCue(
                pickLang(
                  lang,
                  'Ulitý start! Noha opustila blok před signálem.',
                  'False start! Foot left start pad before signal.',
                  'Fehlstart! Fuß verließ Startblock vor dem Signal.'
                ),
                lang
              );
            }
            return;
          }

          // Solo Auto-Camera Trigger: starts IFSC countdown automatically once climber settles on start block (~1.4s)
          if (
            st.soloAutoCamera &&
            st.countdownState === 'idle' &&
            !st.soloPrepActive &&
            !st.soloRestActive &&
            !st.hasFinishedRun
          ) {
            if (nextPose.foot.y >= st.startZoneY - 3.5 && nextPose.confidence >= 28) {
              if (!autoCamStableSinceRef.current) {
                autoCamStableSinceRef.current = nowMs;
              } else if (nowMs - autoCamStableSinceRef.current >= 1400) {
                autoCamStableSinceRef.current = null;
                triggerSoloStartRef.current(true);
                return;
              }
            } else {
              autoCamStableSinceRef.current = null;
            }
          } else {
            autoCamStableSinceRef.current = null;
          }

          if (st.countdownState === 'armed' && footCrossedUpward) {
            footArmedBelowLineRef.current = false;
            setLastLineTrigger('start');
            setTimeout(() => setLastLineTrigger(null), 1200);
            playIFSCStartTone();
            st.startTimerNow(0.125, false);
          }
        }
      }

      // POST-BEEP REACTION MEASUREMENT: capture exact time when green foot dot leaves startZoneY
      if (st.isRunning && ifscReactionPendingRef.current && !st.isFlyingHandStart) {
        if (nextPose.foot.y >= st.startZoneY - 2.0) {
          footArmedBelowLineRef.current = true;
        }
        const leftAfterBeep =
          (prevFootY !== null && prevFootY >= st.startZoneY - 1.5 && nextPose.foot.y < st.startZoneY - 0.8) ||
          (footArmedBelowLineRef.current && nextPose.foot.y < st.startZoneY - 1.0) ||
          (liveElapsedMs > 60 && nextPose.foot.y < st.startZoneY - 2.0);

        if (leftAfterBeep) {
          ifscReactionPendingRef.current = false;
          footArmedBelowLineRef.current = false;
          const measuredRt = Math.max(0.015, parseFloat((liveElapsedMs / 1000).toFixed(3)));
          reactionTimeRef.current = measuredRt;
          setReactionTime(measuredRt);
          setLastLineTrigger('start');
          setTimeout(() => setLastLineTrigger(null), 1200);

          if (measuredRt < 0.100) {
            isFalseStartRef.current = true;
            setIsFalseStart(true);
            setFalseStartReason(
              pickLang(
                lang,
                `Ulitý start (${measuredRt.toFixed(3)}s < 0.100s)`,
                `False start (${measuredRt.toFixed(3)}s < 0.100s)`,
                `Fehlstart (${measuredRt.toFixed(3)}s < 0.100s)`
              )
            );
            playFalseStartAlarm();
            setCalibrationSavedToast(
              pickLang(
                lang,
                `🚨 ULITÝ START! Reakce ${measuredRt.toFixed(3)}s (< 0.100s)`,
                `🚨 FALSE START! Reaction ${measuredRt.toFixed(3)}s (< 0.100s)`,
                `🚨 FEHLSTART! Reaktion ${measuredRt.toFixed(3)}s (< 0.100s)`
              )
            );
          } else {
            setCalibrationSavedToast(
              pickLang(
                lang,
                `⚡ Reakce na startu: ${measuredRt.toFixed(3)}s`,
                `⚡ Start reaction: ${measuredRt.toFixed(3)}s`,
                `⚡ Startreaktion: ${measuredRt.toFixed(3)}s`
              )
            );
          }
          setTimeout(() => setCalibrationSavedToast(null), 2600);

          // In Solo Reaction Drill mode, capture the explosive launch for 1.1s then auto-stop & report
          if (st.soloEnabled && st.soloMode === 'reaction_drill') {
            if (reactionDrillStopTimerRef.current) {
              clearTimeout(reactionDrillStopTimerRef.current);
            }
            reactionDrillStopTimerRef.current = setTimeout(() => {
              if (sensorStateRef.current.isRunning) {
                sensorStateRef.current.stopTimer();
              }
            }, 1100);
          }
        }
      }

      // AUTO SPLIT 1 TRIGGER (5m on both 15m wall and 10m wall)
      if (st.isRunning && st.hasSplit1Gate && liveElapsedMs > 180 && !split1LineTriggeredRef.current) {
        if (nextPose.hands.y <= st.split1ZoneY + 0.5) {
          split1LineTriggeredRef.current = true;
          const splitSec = parseFloat((liveElapsedMs / 1000).toFixed(2));
          split1TimeRef.current = splitSec;
          setSplit1Time(splitSec);
          playSplitChime();
          setLastLineTrigger('split1');
          setTimeout(() => setLastLineTrigger(null), 1200);
          if (st.soloEnabled && st.soloLiveSplits) {
            const paceRatio = st.hasSplit2Gate ? 0.31 : 0.48;
            const ahead = splitSec <= soloTargetSecRef.current * paceRatio;
            playPaceDeltaTone(ahead);
            if (st.soloFeedbackLevel === 'coach') {
              speakCoachCue(
                ahead
                  ? pickLang(lang, 'Náskok!', 'Ahead!', 'Vorsprung!')
                  : pickLang(lang, 'Ztráta, zaber!', 'Behind, push!', 'Rückstand, zieh an!'),
                lang
              );
            }
          }
        }
      }

      // AUTO SPLIT 2 TRIGGER (10m gate ONLY on full 15m wall)
      if (st.isRunning && st.hasSplit2Gate && liveElapsedMs > 450 && !split2LineTriggeredRef.current) {
        if (nextPose.hands.y <= st.split2ZoneY + 0.5) {
          split2LineTriggeredRef.current = true;
          const cumulativeSec = parseFloat((liveElapsedMs / 1000).toFixed(2));
          split2TimeRef.current = cumulativeSec;
          setSplit2Time(cumulativeSec);
          playSplitChime();
          setLastLineTrigger('split2');
          setTimeout(() => setLastLineTrigger(null), 1200);
          if (st.soloEnabled && st.soloLiveSplits) {
            const ahead = cumulativeSec <= soloTargetSecRef.current * 0.66;
            playPaceDeltaTone(ahead);
            if (st.soloFeedbackLevel === 'coach') {
              speakCoachCue(
                ahead
                  ? pickLang(lang, 'Výborně, do topu!', 'Great, to the top!', 'Stark, ab zum Top!')
                  : pickLang(lang, 'Zaber na konec!', 'Push to finish!', 'Endspurt!'),
                lang
              );
            }
          }
        }
      }

      // TOP FINISH TRIGGER: Red Hands dot crosses/exceeds finishZoneY -> STOP CHRONO & SAVE
      const minFinishMs = st.isSegmentTraining ? 380 : 900;
      if (st.isRunning && liveElapsedMs > minFinishMs) {
        if (nextPose.hands.y <= st.finishZoneY + 0.5) {
          setLastLineTrigger('finish');
          setTimeout(() => setLastLineTrigger(null), 1200);
          st.stopTimer();
        }
      }
    };

    const extractRawFromLandmarks = (lms: NormalizedLandmark[]): TrackedPose | null => {
      if (!lms || lms.length < 25) return null;

      const isVisible = (idx: number, minVis = 0.14) => {
        const pt = lms[idx];
        return pt && (pt.visibility === undefined || pt.visibility >= minVis);
      };

      const clampPct = (v: number) => Math.max(1, Math.min(99, v * 100));

      // 1) Hands (Ruka): pick highest visible reaching hand
      const handIndices = [19, 20, 17, 18, 15, 16];
      let bestHand: NormalizedLandmark | null = null;
      for (const idx of handIndices) {
        if (isVisible(idx, 0.14)) {
          const pt = lms[idx];
          if (!bestHand || pt.y < bestHand.y) bestHand = pt;
        }
      }
      if (!bestHand) {
        for (const idx of [13, 14]) {
          if (isVisible(idx, 0.12)) {
            const pt = lms[idx];
            if (!bestHand || pt.y < bestHand.y) bestHand = pt;
          }
        }
      }

      // 2) Body/Torso (Tělo): average of visible shoulders (11,12) and hips (23,24)
      const torsoIndices = [11, 12, 23, 24];
      let sumBodyX = 0;
      let sumBodyY = 0;
      let bodyCount = 0;
      for (const idx of torsoIndices) {
        if (isVisible(idx, 0.14)) {
          sumBodyX += lms[idx].x;
          sumBodyY += lms[idx].y;
          bodyCount++;
        }
      }

      // 3) Foot (Noha): pick lowest/trailing visible foot point
      const footIndices = [31, 32, 29, 30, 27, 28];
      let bestFoot: NormalizedLandmark | null = null;
      for (const idx of footIndices) {
        if (isVisible(idx, 0.12)) {
          const pt = lms[idx];
          if (!bestFoot || pt.y > bestFoot.y) bestFoot = pt;
        }
      }
      if (!bestFoot) {
        for (const idx of [25, 26]) {
          if (isVisible(idx, 0.12)) {
            const pt = lms[idx];
            if (!bestFoot || pt.y > bestFoot.y) bestFoot = pt;
          }
        }
      }

      if (!bestHand && bodyCount === 0 && !bestFoot) return null;

      const rawBodyX = bodyCount > 0 ? clampPct(sumBodyX / bodyCount) : clampPct((bestHand || bestFoot)!.x);
      const rawBodyY = bodyCount > 0 ? clampPct(sumBodyY / bodyCount) : clampPct((bestHand || bestFoot)!.y);
      const rawHandsX = bestHand ? clampPct(bestHand.x) : rawBodyX;
      const rawHandsY = bestHand ? clampPct(bestHand.y) : Math.max(2, rawBodyY - 14);
      const rawFootX = bestFoot ? clampPct(bestFoot.x) : rawBodyX;
      const rawFootY = bestFoot ? clampPct(bestFoot.y) : Math.min(98, rawBodyY + 18);

      const skeleton: SkeletonSegment[] = [];
      for (const [aIdx, bIdx] of POSE_BONE_PAIRS) {
        if (isVisible(aIdx, 0.18) && isVisible(bIdx, 0.18)) {
          skeleton.push({
            from: { x: clampPct(lms[aIdx].x), y: clampPct(lms[aIdx].y) },
            to: { x: clampPct(lms[bIdx].x), y: clampPct(lms[bIdx].y) },
          });
        }
      }

      const visValues = [11, 12, 15, 16, 23, 24, 27, 28].map((i) => lms[i]?.visibility ?? 0.5);
      const avgVis = visValues.reduce((acc, v) => acc + v, 0) / visValues.length;

      return {
        active: true,
        hands: { x: rawHandsX, y: rawHandsY },
        body: { x: rawBodyX, y: rawBodyY },
        foot: { x: rawFootX, y: rawFootY },
        confidence: Math.min(100, Math.round(avgVis * 100)),
        source: 'mediapipe',
        skeleton,
      };
    };

    const smoothPose = (rawPose: TrackedPose): TrackedPose => {
      const prev = trackedPoseRef.current;
      const isContinuous =
        prev.active &&
        prev.source === 'mediapipe' &&
        Math.hypot(prev.body.x - rawPose.body.x, prev.body.y - rawPose.body.y) < 28;
      if (!isContinuous) return rawPose;
      const alpha = 0.72;
      const lerp = (a: number, b: number) => a + (b - a) * alpha;
      return {
        ...rawPose,
        hands: { x: lerp(prev.hands.x, rawPose.hands.x), y: lerp(prev.hands.y, rawPose.hands.y) },
        body: { x: lerp(prev.body.x, rawPose.body.x), y: lerp(prev.body.y, rawPose.body.y) },
        foot: { x: lerp(prev.foot.x, rawPose.foot.x), y: lerp(prev.foot.y, rawPose.foot.y) },
      };
    };

    const processCameraFrame = () => {
      if (stopped) return;
      const st = sensorStateRef.current;
      const nowMs = performance.now();
      // During background export while idle, throttle MediaPipe slightly; full speed whenever a run/countdown is active!
      if (isExportingVideoRef.current && !st.isRunning && st.countdownState === 'idle') {
        if (nowMs - lastBgThrottleRef.current < 110) return;
        lastBgThrottleRef.current = nowMs;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (st.startMode !== 'camera_motion' || !video || video.readyState < 2 || video.videoWidth === 0) {
        return;
      }

      // Primary Engine: Google MediaPipe PoseLandmarker (multi-pose + locked lane support)
      const landmarker = poseLandmarkerRef.current;
      if (landmarker) {
        try {
          const monotonicTs = Math.max(lastMediaPipeTsRef.current + 1, Math.round(nowMs));
          lastMediaPipeTsRef.current = monotonicTs;
          const result = landmarker.detectForVideo(video, monotonicTs);
          if (result.landmarks && result.landmarks.length > 0) {
            const rawPoses: TrackedPose[] = [];
            for (const lmSet of result.landmarks) {
              const extracted = extractRawFromLandmarks(lmSet);
              if (extracted) rawPoses.push(extracted);
            }

            if (rawPoses.length > 0) {
              candidateBodiesRef.current = rawPoses.map((p) => p.body);
              const lock = lockedClimberRef.current;
              let selectedIdx = -1;

              if (lock) {
                // Only match poses inside the locked climber's vertical climbing corridor (±20%)
                let bestScore = Infinity;
                for (let i = 0; i < rawPoses.length; i++) {
                  const p = rawPoses[i];
                  if (Math.abs(p.body.x - lock.laneX) <= 20) {
                    const distToLast = Math.hypot(p.body.x - lock.lastX, p.body.y - lock.lastY);
                    if (distToLast < bestScore) {
                      bestScore = distToLast;
                      selectedIdx = i;
                    }
                  }
                }
              } else if (trackedPoseRef.current.active && trackedPoseRef.current.source === 'mediapipe') {
                // Continuous nearest-person preference when unlocked
                let bestDist = Infinity;
                for (let i = 0; i < rawPoses.length; i++) {
                  const d = Math.hypot(
                    rawPoses[i].body.x - trackedPoseRef.current.body.x,
                    rawPoses[i].body.y - trackedPoseRef.current.body.y
                  );
                  if (d < bestDist) {
                    bestDist = d;
                    selectedIdx = i;
                  }
                }
              } else {
                selectedIdx = 0;
              }

              if (selectedIdx >= 0) {
                const chosenRaw = rawPoses[selectedIdx];
                if (lock) {
                  lock.lastX = chosenRaw.body.x;
                  lock.lastY = chosenRaw.body.y;
                  if (Math.abs(chosenRaw.body.x - lock.laneX) <= 12) {
                    lock.laneX = lock.laneX * 0.96 + chosenRaw.body.x * 0.04;
                  }
                }

                const pose = smoothPose(chosenRaw);
                const others = rawPoses.filter((_, idx) => idx !== selectedIdx).map((p) => p.body);
                const prevFootY = prevFootYRef.current;
                const prevHandsY = prevHandsYRef.current;
                trackedPoseRef.current = pose;
                prevFootYRef.current = pose.foot.y;
                prevHandsYRef.current = pose.hands.y;

                // Record timestamped pose trajectory for optional video overlay export
                poseHistoryBufferRef.current.push({
                  absTs: nowMs,
                  hands: pose.hands,
                  body: pose.body,
                  foot: pose.foot,
                  skeleton: pose.skeleton,
                });
                if (!st.isRunning && !postRollActiveRef.current && poseHistoryBufferRef.current.length > 30) {
                  const cutoff = nowMs - 22000;
                  if (poseHistoryBufferRef.current[0].absTs < cutoff) {
                    poseHistoryBufferRef.current = poseHistoryBufferRef.current.filter((s) => s.absTs >= cutoff);
                  }
                }

                if (nowMs - lastMotionUpdateRef.current > 30) {
                  lastMotionUpdateRef.current = nowMs;
                  setTrackedPose(pose);
                  setSecondaryPoses(others);
                }

                triggerLineEvents(pose, prevFootY, prevHandsY, nowMs);
                return;
              } else if (lock) {
                // Locked climber temporarily occluded while passerby walks outside corridor: DO NOT switch to passerby!
                if (nowMs - lastMotionUpdateRef.current > 180) {
                  lastMotionUpdateRef.current = nowMs;
                  trackedPoseRef.current = EMPTY_POSE;
                  prevFootYRef.current = null;
                  prevHandsYRef.current = null;
                  setTrackedPose(EMPTY_POSE);
                  setSecondaryPoses(rawPoses.map((p) => p.body));
                }
                return;
              }
            }
          } else {
            candidateBodiesRef.current = [];
            if (trackedPoseRef.current.active && nowMs - lastMotionUpdateRef.current > 240) {
              lastMotionUpdateRef.current = nowMs;
              trackedPoseRef.current = EMPTY_POSE;
              prevFootYRef.current = null;
              prevHandsYRef.current = null;
              setTrackedPose(EMPTY_POSE);
              setSecondaryPoses([]);
            }
            return;
          }
        } catch {
          // Fall through cleanly to CV fallback for this frame
        }
      }

      // Secondary Fallback: Static-wall silhouette + motion heatmap (when MediaPipe is loading/offline or climber too far)
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const W = 120;
      const H = 180;
      canvas.width = W;
      canvas.height = H;
      ctx.drawImage(video, 0, 0, W, H);

      try {
        const frame = ctx.getImageData(0, 0, W, H);
        const data = frame.data;
        const totalPixels = W * H;

        const cameraSettled = nowMs - cameraStartTsRef.current > 500;
        if ((!bgFrameRef.current || bgFrameRef.current.length !== data.length) && cameraSettled) {
          bgFrameRef.current = new Uint8ClampedArray(data);
          motionHeatmapRef.current = new Float32Array(totalPixels);
          setWallBgReady(true);
        }

        if (!motionHeatmapRef.current || motionHeatmapRef.current.length !== totalPixels) {
          motionHeatmapRef.current = new Float32Array(totalPixels);
        }

        const bgData = bgFrameRef.current;
        const prevData = prevImageDataRef.current;
        const heatmap = motionHeatmapRef.current;

        const bgThresh = st.sensitivityPreset === 'high' ? 32 : st.sensitivityPreset === 'low' ? 58 : 44;
        const motThresh = st.sensitivityPreset === 'high' ? 22 : st.sensitivityPreset === 'low' ? 44 : 32;

        let movingPixelsCount = 0;

        for (let p = 0; p < totalPixels; p++) {
          const idx = p * 4;
          let diffBg = 0;
          if (bgData && bgData.length === data.length) {
            diffBg =
              Math.abs(data[idx] - bgData[idx]) +
              Math.abs(data[idx + 1] - bgData[idx + 1]) +
              Math.abs(data[idx + 2] - bgData[idx + 2]);
          }

          let diffMot = 0;
          if (prevData && prevData.length === data.length) {
            diffMot =
              Math.abs(data[idx] - prevData[idx]) +
              Math.abs(data[idx + 1] - prevData[idx + 1]) +
              Math.abs(data[idx + 2] - prevData[idx + 2]);
          }

          const hasMot = diffMot > motThresh;
          if (hasMot) movingPixelsCount++;

          const activeNow = diffBg > bgThresh || hasMot ? 1.0 : 0.0;
          heatmap[p] = activeNow > 0 ? 1.0 : heatmap[p] * 0.84;
        }

        // Only slowly adapt idle background when NOT armed or running so waiting climber is never erased
        if (bgData && !manualWallScanRef.current && !st.isRunning && st.countdownState === 'idle') {
          const rate = movingPixelsCount < totalPixels * 0.02 ? 0.06 : 0.015;
          const keep = 1 - rate;
          for (let p = 0; p < totalPixels; p++) {
            if (heatmap[p] < 0.85) {
              const i = p * 4;
              bgData[i] = Math.round(bgData[i] * keep + data[i] * rate);
              bgData[i + 1] = Math.round(bgData[i + 1] * keep + data[i + 1] * rate);
              bgData[i + 2] = Math.round(bgData[i + 2] * keep + data[i + 2] * rate);
            }
          }
        }

        const rawRowCounts = new Int32Array(H);
        const rawRowSumX = new Float32Array(H);
        const activeLock = lockedClimberRef.current;
        const corridorCenterX = activeLock
          ? (activeLock.laneX / 100) * W
          : trackedPoseRef.current.active
          ? (trackedPoseRef.current.body.x / 100) * W
          : W * 0.5;
        const corridorHalfW = activeLock ? W * 0.2 : W * 0.44;
        const restrictCorridor = Boolean(activeLock) || trackedPoseRef.current.active;

        for (let y = 1; y < H - 1; y++) {
          let count = 0;
          let sx = 0;
          for (let x = 2; x < W - 2; x++) {
            if (restrictCorridor && Math.abs(x - corridorCenterX) > corridorHalfW) continue;
            if (heatmap[y * W + x] > 0.32) {
              count++;
              sx += x;
            }
          }
          rawRowCounts[y] = count;
          rawRowSumX[y] = sx;
        }

        const rowCounts = new Int32Array(H);
        const rowSumX = new Float32Array(H);
        for (let y = 1; y < H - 1; y++) {
          const c = rawRowCounts[y];
          if (c >= 2 || (c === 1 && (rawRowCounts[y - 1] >= 1 || rawRowCounts[y + 1] >= 1))) {
            rowCounts[y] = c;
            rowSumX[y] = rawRowSumX[y];
          }
        }

        let totalValidCount = 0;
        let bestClusterRows: number[] = [];
        let curCluster: number[] = [];
        let gap = 0;

        for (let y = 1; y < H - 1; y++) {
          if (rowCounts[y] >= 1) {
            curCluster.push(y);
            gap = 0;
          } else if (curCluster.length > 0) {
            gap++;
            if (gap > Math.round(H * 0.14)) {
              if (curCluster.length > bestClusterRows.length) {
                bestClusterRows = curCluster;
              }
              curCluster = [];
              gap = 0;
            }
          }
        }
        if (curCluster.length > bestClusterRows.length) {
          bestClusterRows = curCluster;
        }

        for (let i = 0; i < bestClusterRows.length; i++) {
          totalValidCount += rowCounts[bestClusterRows[i]];
        }

        if (bestClusterRows.length >= 3 && totalValidCount >= 6) {
          const bandRows = Math.max(1, Math.ceil(bestClusterRows.length * 0.14));

          let handSumX = 0;
          let handSumY = 0;
          let handWeight = 0;
          for (let i = 0; i < bandRows; i++) {
            const ry = bestClusterRows[i];
            const w = rowCounts[ry];
            handSumX += rowSumX[ry];
            handSumY += ry * w;
            handWeight += w;
          }

          let footSumX = 0;
          let footSumY = 0;
          let footWeight = 0;
          for (let i = Math.max(0, bestClusterRows.length - bandRows); i < bestClusterRows.length; i++) {
            const ry = bestClusterRows[i];
            const w = rowCounts[ry];
            footSumX += rowSumX[ry];
            footSumY += ry * w;
            footWeight += w;
          }

          let bodySumX = 0;
          let bodySumY = 0;
          let bodyWeight = 0;
          for (let i = 0; i < bestClusterRows.length; i++) {
            const ry = bestClusterRows[i];
            const w = rowCounts[ry];
            bodySumX += rowSumX[ry];
            bodySumY += ry * w;
            bodyWeight += w;
          }

          const rawHandsX = (handSumX / handWeight / W) * 100;
          const rawHandsY = (handSumY / handWeight / H) * 100;
          const rawBodyX = (bodySumX / bodyWeight / W) * 100;
          const rawBodyY = (bodySumY / bodyWeight / H) * 100;
          const rawFootX = (footSumX / footWeight / W) * 100;
          const rawFootY = (footSumY / footWeight / H) * 100;

          const prev = trackedPoseRef.current;
          const alpha = prev.active ? 0.55 : 1.0;
          const lerp = (a: number, b: number) => a + (b - a) * alpha;

          const nextHandsY = Math.max(1, Math.min(98, prev.active ? lerp(prev.hands.y, rawHandsY) : rawHandsY));
          const nextBodyY = Math.max(nextHandsY + 1, Math.min(99, prev.active ? lerp(prev.body.y, rawBodyY) : rawBodyY));
          const nextFootY = Math.max(nextBodyY + 1, Math.min(99, prev.active ? lerp(prev.foot.y, rawFootY) : rawFootY));

          const nextPose: TrackedPose = {
            active: true,
            hands: {
              x: Math.max(3, Math.min(97, prev.active ? lerp(prev.hands.x, rawHandsX) : rawHandsX)),
              y: nextHandsY,
            },
            body: {
              x: Math.max(3, Math.min(97, prev.active ? lerp(prev.body.x, rawBodyX) : rawBodyX)),
              y: nextBodyY,
            },
            foot: {
              x: Math.max(3, Math.min(97, prev.active ? lerp(prev.foot.x, rawFootX) : rawFootX)),
              y: nextFootY,
            },
            confidence: Math.min(100, Math.round((totalValidCount / 140) * 100)),
            source: 'fallback',
            skeleton: undefined,
          };

          candidateBodiesRef.current = [nextPose.body];
          const prevFootY = prevFootYRef.current;
          const prevHandsY = prevHandsYRef.current;
          trackedPoseRef.current = nextPose;
          prevFootYRef.current = nextPose.foot.y;
          prevHandsYRef.current = nextPose.hands.y;

          poseHistoryBufferRef.current.push({
            absTs: nowMs,
            hands: nextPose.hands,
            body: nextPose.body,
            foot: nextPose.foot,
            skeleton: nextPose.skeleton,
          });
          if (!st.isRunning && !postRollActiveRef.current && poseHistoryBufferRef.current.length > 30) {
            const cutoff = nowMs - 22000;
            if (poseHistoryBufferRef.current[0].absTs < cutoff) {
              poseHistoryBufferRef.current = poseHistoryBufferRef.current.filter((s) => s.absTs >= cutoff);
            }
          }

          if (nowMs - lastMotionUpdateRef.current > 35) {
            lastMotionUpdateRef.current = nowMs;
            setTrackedPose(nextPose);
            setSecondaryPoses([]);
          }

          triggerLineEvents(nextPose, prevFootY, prevHandsY, nowMs);
        } else {
          candidateBodiesRef.current = [];
          if (trackedPoseRef.current.active && nowMs - lastMotionUpdateRef.current > 240) {
            lastMotionUpdateRef.current = nowMs;
            trackedPoseRef.current = EMPTY_POSE;
            prevFootYRef.current = null;
            prevHandsYRef.current = null;
            setTrackedPose(EMPTY_POSE);
            setSecondaryPoses([]);
          }
        }

        prevImageDataRef.current = new Uint8ClampedArray(data);
      } catch {
        // ignore canvas errors
      }
    };

    const camTimer = setInterval(processCameraFrame, 33);
    return () => {
      stopped = true;
      clearInterval(camTimer);
    };
  }, [cameraActive]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      if (micStreamRef.current) micStreamRef.current.getTracks().forEach((t) => t.stop());
      if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
      if (poseLandmarkerRef.current) {
        try {
          poseLandmarkerRef.current.close();
        } catch {
          // ignore
        }
        poseLandmarkerRef.current = null;
      }
      if (postRollTimerRef.current) clearTimeout(postRollTimerRef.current);
      if (postRollCountdownTimerRef.current) clearInterval(postRollCountdownTimerRef.current);
      discardRecorderSlot(primaryRecSlotRef.current);
      discardRecorderSlot(standbyRecSlotRef.current);
      if (activeRunRecRef.current) discardRecorderSlot(activeRunRecRef.current.slot);
    };
  }, [discardRecorderSlot]);

  const formatChrono = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const fraction = Math.floor(ms % 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    const padSec = seconds.toString().padStart(2, '0');
    const padFrac = fraction.toString().padStart(3, '0');

    if (minutes > 0) {
      return `${minutes.toString().padStart(2, '0')}:${padSec}.${padFrac}`;
    }
    return `${padSec}.${padFrac}`;
  };

  const handlePlaybackSpeedChange = (spd: number) => {
    setVideoPlaybackRate(spd);
    if (playbackVideoRef.current) {
      playbackVideoRef.current.playbackRate = spd;
    }
  };

  const handleStepVideoFrame = (direction: -1 | 1) => {
    const vid = playbackVideoRef.current;
    if (!vid) return;
    vid.pause();
    const fps = videoTargetFps === 60 ? 60 : 30;
    const step = 1 / fps;
    const duration = Number.isFinite(vid.duration) ? vid.duration : 9999;
    const nextSec = Math.max(0, Math.min(duration, vid.currentTime + direction * step));
    vid.currentTime = nextSec;
    setPlaybackVideoSec(nextSec);
    setIsPlaybackPlaying(false);
  };

  const handleReadyNextAttempt = () => {
    resetTimer();
    setFinishedRun(null);
    setElapsedMs(0);
    setSplit1Time(null);
    setSplit2Time(null);
    split1TimeRef.current = null;
    split2TimeRef.current = null;
    setRecordedVideoUrl(null);
    setShowDeleteVideoConfirm(false);
    setShowDeleteRunConfirm(false);
    setShowCloudPicker(false);
    setLastLineTrigger(null);
    setVideoShareFeedback(null);

    if (autoAdvanceClimber && climberProfiles.length > 1) {
      const allList = getAllProfiles();
      const curIdx = allList.findIndex((p) => p.id === profile.id);
      const nextProf = allList[(curIdx >= 0 ? curIdx + 1 : 0) % allList.length];
      if (nextProf && nextProf.id !== profile.id) {
        setActiveProfileId(nextProf.id);
        setClimberProfiles(allList);
        onProfileSwitched?.(nextProf);
        const nextCat: RouteCategory = nextProf.defaultCategory || 'adults_15m';
        const nextWallBadge = nextCat === 'youth_u15' ? '10m U15' : nextCat === 'youth_u13' ? '10m U13' : '15m';
        showGestureFeedback(
          `🧗 ${pickLang(lang, 'Další lezec ve frontě', 'Next climber queued', 'Nächster Kletterer')}: ${nextProf.flagEmoji || ''} ${nextProf.name} · ${nextWallBadge}`
        );
        return;
      }
    }
    showGestureFeedback(pickLang(lang, 'Připraveno pro další pokus', 'Ready for next attempt', 'Bereit für nächsten Versuch'));
  };

  const showGestureFeedback = (msg: string) => {
    setGestureToast(msg);
    if (gestureToastTimerRef.current) {
      clearTimeout(gestureToastTimerRef.current);
    }
    gestureToastTimerRef.current = setTimeout(() => {
      setGestureToast(null);
    }, 2600);
  };

  const handleSaveManualEntry = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsedTime = parseFloat(manualEntryTime.replace(',', '.'));
    if (isNaN(parsedTime) || parsedTime <= 0 || parsedTime > 120) {
      setCalibrationSavedToast(
        pickLang(lang, 'Zadejte platný čas (např. 6.420)', 'Enter a valid time (e.g. 6.420)', 'Gültige Zeit eingeben (z. B. 6.420)')
      );
      setTimeout(() => setCalibrationSavedToast(null), 2000);
      return;
    }

    const totalSeconds = parseFloat(parsedTime.toFixed(3));
    const segId = isSegmentTraining ? activeSegment.segmentId : 'full';
    const defaultSplits = computeSplitsForTime(totalSeconds, currentCategory, segId);

    const customS1 = parseFloat(manualEntrySplit1.replace(',', '.'));
    const customS2 = parseFloat(manualEntrySplit2.replace(',', '.'));

    let finalSplits = defaultSplits;
    if (hasSplit2Gate) {
      const s1 = !isNaN(customS1) && customS1 > 0 && customS1 < totalSeconds ? parseFloat(customS1.toFixed(2)) : defaultSplits.split1;
      const s2 =
        !isNaN(customS2) && customS2 > 0 && s1 + customS2 < totalSeconds
          ? parseFloat(customS2.toFixed(2))
          : parseFloat(Math.max(0.01, (totalSeconds - s1) * 0.5).toFixed(2));
      const s3 = parseFloat(Math.max(0.01, totalSeconds - s1 - s2).toFixed(2));
      finalSplits = { split1: s1, split2: s2, split3: s3 };
    } else if (hasSplit1Gate && !isNaN(customS1) && customS1 > 0 && customS1 < totalSeconds) {
      const s1 = parseFloat(customS1.toFixed(2));
      finalSplits = { split1: s1, split2: 0, split3: parseFloat(Math.max(0.01, totalSeconds - s1).toFixed(2)) };
    }

    const manualRun: SpeedRun = {
      id: 'manual-' + Date.now(),
      date: new Date().toISOString(),
      totalTime: totalSeconds,
      splits: finalSplits,
      reactionTime: manualEntryFalseStart ? 0.08 : 0.14,
      isFalseStart: manualEntryFalseStart,
      betaUsed: selectedBeta,
      routeCategory: currentCategory,
      segmentId: segId,
      segmentLabel: isSegmentTraining ? activeSegment.label : undefined,
      gym: profile.homeGym || pickLang(lang, 'Trénink', 'Training', 'Training'),
      climberId: profile.id,
      climberName: profile.name || pickLang(lang, 'Lezec', 'Climber', 'Kletterer'),
      nationalityCode: profile.nationalityCode,
      flagEmoji: profile.flagEmoji,
      gender: profile.gender,
      notes: manualEntryNote.trim() || undefined,
      cloudSyncStatus: 'local',
      isPersonalBest: false,
    };

    const savedList = saveRun(manualRun);
    const persisted = savedList[0] || manualRun;
    setFinishedRun(persisted);
    onRunFinished(persisted);
    setManualEntryTime('');
    setManualEntrySplit1('');
    setManualEntrySplit2('');
    setManualEntryFalseStart(false);

    if (persisted.isPersonalBest && !persisted.isFalseStart && !isSegmentTraining) {
      playFinishFanfare();
      try {
        confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.6 },
          colors: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981'],
        });
      } catch {
        // ignore
      }
    } else {
      playSplitChime();
    }

    const wallBadge =
      currentCategory === 'youth_u15' ? '10m U15' : currentCategory === 'youth_u13' ? '10m U13' : '15m';
    let toastMsg = `✓ ${persisted.totalTime.toFixed(3)}s · ${wallBadge} · ${profile.name}`;

    if (autoAdvanceClimber && climberProfiles.length > 1) {
      const allList = getAllProfiles();
      const curIdx = allList.findIndex((p) => p.id === profile.id);
      const nextProf = allList[(curIdx >= 0 ? curIdx + 1 : 0) % allList.length];
      if (nextProf && nextProf.id !== profile.id) {
        setActiveProfileId(nextProf.id);
        setClimberProfiles(allList);
        onProfileSwitched?.(nextProf);
        const nextCat: RouteCategory = nextProf.defaultCategory || 'adults_15m';
        const nextWall = nextCat === 'youth_u15' ? '10m U15' : nextCat === 'youth_u13' ? '10m U13' : '15m';
        toastMsg += ` → ${nextProf.name} (${nextWall})`;
      }
    }

    setCalibrationSavedToast(toastMsg);
    setTimeout(() => setCalibrationSavedToast(null), 2400);
  };

  // Gesture 1: Swipe Left (1 finger) -> Save Run / Video in Background (or Calibration)
  const handleGestureSave = async () => {
    if (isRunning) {
      showGestureFeedback(
        pickLang(
          lang,
          'Nejprve dokončete výlez (stop), poté přejetím doleva uložíte.',
          'Finish the climb (stop) first, then swipe left to save.',
          'Lauf erst beenden (Stopp), dann zum Speichern nach links wischen.'
        )
      );
      return;
    }
    if (finishedRun) {
      enqueueRunSaveAndReadyNext('download', finishedRun);
      return;
    }
    if (isAiCameraMode && isCalibrating) {
      saveCalibrationExplicit();
      showGestureFeedback(`✓ ${pickLang(lang, 'Kalibrace linií uložena', 'Line calibration saved', 'Linienkalibrierung gespeichert')}`);
      return;
    }
    showGestureFeedback(
      pickLang(lang, 'Žádný dokončený pokus k uložení.', 'No finished attempt to save.', 'Kein abgeschlossener Versuch zum Speichern.')
    );
  };

  // Gesture 2: Two-finger Swipe Right -> Delete Run & Video
  const handleGestureDelete = () => {
    if (isRunning) {
      resetTimer();
      setFinishedRun(null);
      setRecordedVideoUrl(null);
      showGestureFeedback(`🗑️ ${pickLang(lang, 'Rozběhnutý pokus zrušen a smazán', 'Active run cancelled & deleted', 'Laufender Versuch abgebrochen & gelöscht')}`);
      return;
    }
    if (finishedRun) {
      cancelPendingPostRoll();
      handleDeleteRunAttempt();
      setElapsedMs(0);
      setRecordedVideoUrl(null);
      showGestureFeedback(`🗑️ ${pickLang(lang, 'Pokus i videozáznam smazány', 'Run and video deleted', 'Versuch und Video gelöscht')}`);
      return;
    }
    showGestureFeedback(
      pickLang(lang, 'Žádný pokus ke smazání.', 'No attempt to delete.', 'Kein Versuch zum Löschen.')
    );
  };

  // Gesture 3: Swipe Up (1 finger) -> Restart Timer
  const handleGestureRestart = () => {
    resetTimer();
    setFinishedRun(null);
    setRecordedVideoUrl(null);
    setLastLineTrigger(null);
    split1TimeRef.current = null;
    split2TimeRef.current = null;
    prevFootYRef.current = null;
    prevHandsYRef.current = null;
    showGestureFeedback(`🔄 ${pickLang(lang, 'Časomíra restartována', 'Timer reset', 'Timer zurückgesetzt')} (00.000s)`);
  };

  // Gesture 4: Swipe Down (1 finger) -> Exit Fullscreen Camera / Exit Camera Mode
  const handleGestureExitMode = () => {
    if (isCameraExpanded) {
      setIsCameraExpanded(false);
      showGestureFeedback(`↙️ ${pickLang(lang, 'Zmenšeno z celé obrazovky', 'Exited fullscreen', 'Vollbild beendet')}`);
      return;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    resetTrackingBuffers();
    setCameraActive(false);
    setIsCalibrating(false);
    if (startMode === 'camera_motion') {
      setStartMode('manual');
    }
    showGestureFeedback(`📷 ${pickLang(lang, 'Režim kamery ukončen', 'Camera mode exited', 'Kameramodus beendet')}`);
  };

  const handleViewportTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isCameraExpanded) {
      touchGestureRef.current.active = false;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      draggingLine ||
      justDraggedRef.current ||
      target?.closest('[data-calibration-line="true"]') ||
      target?.closest('[data-no-gesture="true"]')
    ) {
      touchGestureRef.current.active = false;
      return;
    }

    const touches = e.touches;
    const state = touchGestureRef.current;

    if (touches.length === 1) {
      const t0 = touches[0];
      state.active = true;
      state.maxTouches = 1;
      state.startX = t0.clientX;
      state.startY = t0.clientY;
      state.lastX = t0.clientX;
      state.lastY = t0.clientY;
      state.twoStartX = t0.clientX;
      state.twoStartY = t0.clientY;
      state.twoLastX = t0.clientX;
      state.twoLastY = t0.clientY;
    } else if (touches.length >= 2) {
      const midX = (touches[0].clientX + touches[1].clientX) / 2;
      const midY = (touches[0].clientY + touches[1].clientY) / 2;
      state.active = true;
      state.maxTouches = Math.max(state.maxTouches, touches.length);
      state.twoStartX = midX;
      state.twoStartY = midY;
      state.twoLastX = midX;
      state.twoLastY = midY;
    }
  };

  const handleViewportTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isCameraExpanded) return;
    const state = touchGestureRef.current;
    if (!state.active || draggingLine) return;

    const touches = e.touches;
    state.maxTouches = Math.max(state.maxTouches, touches.length);

    if (touches.length >= 2) {
      const midX = (touches[0].clientX + touches[1].clientX) / 2;
      const midY = (touches[0].clientY + touches[1].clientY) / 2;
      state.twoLastX = midX;
      state.twoLastY = midY;
      const dx = midX - state.twoStartX;
      const dy = midY - state.twoStartY;
      if (dx > 36 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        setSwipePreview('delete');
      } else {
        setSwipePreview(null);
      }
      return;
    }

    if (touches.length === 1 && state.maxTouches === 1) {
      const t0 = touches[0];
      state.lastX = t0.clientX;
      state.lastY = t0.clientY;
      const dx = t0.clientX - state.startX;
      const dy = t0.clientY - state.startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (absX > 36 && absX > absY * 1.2) {
        setSwipePreview(dx < 0 ? 'save' : 'need_two_fingers');
      } else if (absY > 36 && absY > absX * 1.2) {
        setSwipePreview(dy < 0 ? 'restart' : 'exit');
      } else {
        setSwipePreview(null);
      }
    }
  };

  const handleViewportTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = touchGestureRef.current;
    if (!isCameraExpanded || !state.active) {
      state.active = false;
      setSwipePreview(null);
      return;
    }

    // Wait until all fingers lift
    if (e.touches.length > 0) return;

    state.active = false;
    setSwipePreview(null);

    if (draggingLine || justDraggedRef.current) return;

    if (state.maxTouches >= 2) {
      const dx = state.twoLastX - state.twoStartX;
      const dy = state.twoLastY - state.twoStartY;
      if (Math.hypot(dx, dy) > 22) {
        justSwipedRef.current = true;
        setTimeout(() => {
          justSwipedRef.current = false;
        }, 260);
      }
      if (dx >= 60 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        handleGestureDelete();
      }
      return;
    }

    if (state.maxTouches === 1) {
      const dx = state.lastX - state.startX;
      const dy = state.lastY - state.startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (Math.hypot(dx, dy) > 22) {
        justSwipedRef.current = true;
        setTimeout(() => {
          justSwipedRef.current = false;
        }, 260);
      }

      if (absX >= 65 && absX > absY * 1.25) {
        if (dx < 0) {
          void handleGestureSave();
        } else {
          showGestureFeedback(
            pickLang(
              lang,
              'Pro smazání přejeďte DOPRAVA DVĚMA prsty 👉👉',
              'Swipe RIGHT with TWO fingers to delete 👉👉',
              'Zum Löschen mit ZWEI Fingern nach RECHTS wischen 👉👉'
            )
          );
        }
      } else if (absY >= 65 && absY > absX * 1.25) {
        if (dy < 0) {
          handleGestureRestart();
        } else {
          handleGestureExitMode();
        }
      }
    }
  };

  const handleViewportTouchCancel = () => {
    touchGestureRef.current.active = false;
    setSwipePreview(null);
  };

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-2.5 sm:py-4 space-y-2.5 sm:space-y-3.5 w-full max-w-full overflow-x-hidden">
      {/* First-Launch 1-Time Quick Orientation Strip */}
      {showWelcomeStrip && !isCameraExpanded && !isRunning && !finishedRun && (
        <div className="p-2.5 rounded-2xl bg-slate-900 text-white border border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-100">
              {pickLang(lang, 'Jak chceš dnes měřit?', 'How do you want to train today?', 'Wie möchtest du heute messen?')}
            </span>
            <button
              type="button"
              onClick={dismissWelcomeStrip}
              aria-label={pickLang(lang, 'Skrýt', 'Hide', 'Ausblenden')}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setStartMode('ifsc_countdown');
                dismissWelcomeStrip();
              }}
              className="min-h-[42px] px-2 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-center font-bold flex flex-col items-center justify-center gap-0.5"
            >
              <span className="text-sm">⏱️</span>
              <span className="text-[11px]">{pickLang(lang, 'Stopky', 'Stopwatch', 'Stoppuhr')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStartMode('camera_motion');
                if (!cameraActive) startCameraStream(facingMode);
                dismissWelcomeStrip();
              }}
              className="min-h-[42px] px-2 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-center font-bold flex flex-col items-center justify-center gap-0.5"
            >
              <span className="text-sm">📷</span>
              <span className="text-[11px]">{pickLang(lang, 'AI Kamera', 'AI Camera', 'KI-Kamera')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                dismissWelcomeStrip();
                onOpenGhostTab?.();
              }}
              className="min-h-[42px] px-2 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-center font-bold flex flex-col items-center justify-center gap-0.5"
            >
              <span className="text-sm">🎧</span>
              <span className="text-[11px]">{pickLang(lang, 'Sám (Ghost)', 'Solo Coach', 'Solo-Coach')}</span>
            </button>
          </div>
        </div>
      )}

      {/* VARIANT A: Single Unified Top Control Row (Mode Dropdown + Inline Rotating Climber Cylinder + Compact Icons) */}
      <div className="relative z-20">
        <div className="flex items-center justify-between gap-1.5 px-1.5 sm:px-2 py-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs shadow-sm">
          {/* Left: Start Mode Dropdown Trigger (compact on narrow mobile so climber name stays full) */}
          <button
            type="button"
            disabled={isRunning}
            onClick={() => {
              setShowModeMenu((prev) => !prev);
              setShowCameraTools(false);
            }}
            className="h-11 px-2 sm:px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold flex items-center gap-1 sm:gap-1.5 shrink-0 transition-colors disabled:opacity-50"
            title={pickLang(lang, 'Vybrat způsob měření', 'Select timing mode', 'Messmodus wählen')}
          >
            {startMode === 'camera_motion' ? (
              <Camera className="w-3.5 h-3.5 text-red-500 shrink-0" />
            ) : startMode === 'sound_trigger' ? (
              <Mic className="w-3.5 h-3.5 text-red-500 shrink-0" />
            ) : startMode === 'ifsc_countdown' ? (
              <Volume2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
            ) : startMode === 'manual_entry' ? (
              <Edit3 className="w-3.5 h-3.5 text-red-500 shrink-0" />
            ) : (
              <Play className="w-3.5 h-3.5 text-red-500 shrink-0" />
            )}
            <span className="sm:hidden whitespace-nowrap text-[11px]">
              {startMode === 'manual'
                ? pickLang(lang, 'Ruč', 'Man', 'Man')
                : startMode === 'ifsc_countdown'
                ? pickLang(lang, 'Píp', 'Beep', 'Ton')
                : startMode === 'camera_motion'
                ? pickLang(lang, 'AI', 'AI', 'KI')
                : startMode === 'manual_entry'
                ? pickLang(lang, 'Zápis', 'Log', 'Eintrag')
                : pickLang(lang, 'Zvuk', 'Mic', 'Ton')}
            </span>
            <span className="hidden sm:inline whitespace-nowrap">
              {startMode === 'manual'
                ? lang === 'cs'
                  ? 'Ruční'
                  : lang === 'de'
                  ? 'Manuell'
                  : 'Manual'
                : startMode === 'ifsc_countdown'
                ? lang === 'cs'
                  ? 'Pípnutí'
                  : lang === 'de'
                  ? 'Piepton'
                  : 'Beeps'
                : startMode === 'camera_motion'
                ? t.startCamera
                : startMode === 'manual_entry'
                ? pickLang(lang, 'Zapsat čas', 'Log time', 'Zeit eintragen')
                : t.startSound}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${showModeMenu ? 'rotate-180' : ''}`} />
          </button>

          {/* Center: Inline Rotating Climber Cylinder (Full Name Visible, Drag/Hold Rotates in Place) */}
          <ClimberCylinderRoller
            profiles={climberProfiles}
            activeProfile={profile}
            disabled={isRunning}
            flash={climberSwitchFlash}
            lang={lang}
            className="flex-1 min-w-0"
            onStep={stepClimber}
          />

          {/* Right: Compact Icon Controls (Direct Camera ON/OFF toggle + Camera Tools when active) */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowModeMenu(false);
                void toggleCamera();
              }}
              className={`h-11 w-10 rounded-xl font-bold transition-all flex items-center justify-center border ${
                cameraActive
                  ? 'bg-red-600 hover:bg-red-700 text-white border-red-500 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title={
                cameraActive
                  ? pickLang(lang, 'Vypnout kameru', 'Turn off camera', 'Kamera ausschalten')
                  : pickLang(lang, 'Zapnout kameru (video)', 'Turn on camera (video)', 'Kamera einschalten (Video)')
              }
              aria-label={
                cameraActive
                  ? pickLang(lang, 'Vypnout kameru', 'Turn off camera', 'Kamera ausschalten')
                  : pickLang(lang, 'Zapnout kameru', 'Turn on camera', 'Kamera einschalten')
              }
            >
              <Camera className="w-4 h-4" />
            </button>

            {cameraActive && (
              <button
                type="button"
                onClick={() => {
                  setShowCameraTools((prev) => !prev);
                  setShowModeMenu(false);
                }}
                className={`h-11 w-9 rounded-xl font-bold transition-all flex items-center justify-center border relative ${
                  showCameraTools || isCalibrating
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-700 dark:border-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-transparent hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title={pickLang(lang, 'Nástroje a kalibrace kamery', 'Camera tools & calibration', 'Kamera-Werkzeuge & Kalibrierung')}
                aria-label={pickLang(lang, 'Nástroje kamery', 'Camera tools', 'Kamera-Werkzeuge')}
              >
                <Wrench className="w-4 h-4" />
                {(isCalibrating || lockedClimber || wallBgReady) && (
                  <span className="absolute top-2 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Mode Selection Dropdown Popover */}
        {showModeMenu && !isCameraExpanded && (
          <div className="mt-1.5 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-1 animate-in fade-in text-xs">
            {[
              {
                id: 'manual' as StartMode,
                title: lang === 'cs' ? 'Ruční stopky' : lang === 'de' ? 'Manuelle Stoppuhr' : 'Manual stopwatch',
                desc: pickLang(lang, 'Start a dohmat klepnutím', 'Tap to start and stop', 'Tippen zum Starten & Stoppen'),
                icon: Play,
              },
              {
                id: 'ifsc_countdown' as StartMode,
                title: lang === 'cs' ? 'Pípnutí (IFSC start)' : lang === 'de' ? 'Piepton (IFSC Start)' : 'IFSC Beeps',
                desc: pickLang(lang, 'Oficiální příkazy + 3 pípnutí', 'Official marks/ready + 3 beeps', 'Offizielle Kommandos + 3 Pieptöne'),
                icon: Volume2,
              },
              {
                id: 'camera_motion' as StartMode,
                title: t.startCamera,
                desc: pickLang(lang, 'Automatický start, mezičasy i dohmat', 'Auto start, splits & finish via AI', 'Auto-Start, Zwischenzeiten & Ziel'),
                icon: Camera,
              },
              {
                id: 'sound_trigger' as StartMode,
                title: t.startSound,
                desc: pickLang(lang, 'Odstartuje na zvuk pípáku stěny', 'Triggers on wall beeper sound', 'Startet beim Wand-Startton'),
                icon: Mic,
              },
              {
                id: 'manual_entry' as StartMode,
                title: pickLang(lang, 'Zapsat čas ručně', 'Enter time manually', 'Zeit manuell eintragen'),
                desc: pickLang(lang, 'Zadat naměřený čas na zvolené délce stěny', 'Log measured time for selected wall length', 'Gemessene Zeit für aktuelle Wandlänge speichern'),
                icon: Edit3,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = startMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStartMode(item.id);
                    setCountdownState('idle');
                    setShowModeMenu(false);
                    if (item.id !== 'camera_motion') {
                      setIsCalibrating(false);
                      setShowCameraTools(false);
                    }
                    if (item.id === 'manual_entry' && cameraActive) {
                      void toggleCamera();
                    }
                    if (item.id === 'camera_motion' && !cameraActive) void startCameraStream(facingMode);
                    if (item.id === 'sound_trigger' && !micActive) void ensureMicReady();
                  }}
                  className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                    active
                      ? 'bg-red-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-red-500'}`} />
                    <div className="min-w-0">
                      <div className="font-bold leading-tight">{item.title}</div>
                      <div className={`text-[11px] truncate ${active ? 'text-red-100' : 'text-slate-500 dark:text-slate-400'}`}>
                        {item.desc}
                      </div>
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Camera Tools & Calibration Popover */}
        {cameraActive && showCameraTools && !isCameraExpanded && (
          <div className="mt-1.5 p-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl flex flex-wrap items-center gap-1.5 animate-in fade-in text-xs">
            {isAiCameraMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const next = !isCalibrating;
                    setIsCalibrating(next);
                    if (!next) setEditingLine(null);
                    setShowCameraTools(false);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 border ${
                    isCalibrating
                      ? 'bg-red-600 text-white border-red-500'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-transparent hover:bg-slate-200'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Kalibrace linií', 'Calibrate lines', 'Linien kalibrieren')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    captureWallBackground();
                    setShowCameraTools(false);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 border ${
                    wallBgReady
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-300 dark:border-blue-800'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-transparent hover:bg-slate-200'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>{pickLang(lang, 'Sken stěny', 'Scan wall', 'Wand scannen')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (lockedClimber) {
                      unlockClimber();
                    } else {
                      setIsPickingClimber((prev) => !prev);
                    }
                    setShowCameraTools(false);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 border ${
                    lockedClimber
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-700'
                      : isPickingClimber
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-transparent hover:bg-slate-200'
                  }`}
                >
                  {lockedClimber ? <Lock className="w-3.5 h-3.5 text-emerald-500" /> : <Unlock className="w-3.5 h-3.5" />}
                  <span>
                    {lockedClimber
                      ? pickLang(lang, 'Odemknout lezce', 'Unlock climber', 'Kletterer lösen')
                      : pickLang(lang, 'Zafixovat lezce', 'Lock climber', 'Kletterer fixieren')}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                void switchCameraFacing();
                setShowCameraTools(false);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1.5 hover:bg-slate-200 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Otočit kameru', 'Flip camera', 'Kamera wechseln')}</span>
            </button>

            {isAiCameraMode && (
              <button
                type="button"
                onClick={() => {
                  setShowCameraGuide((prev) => !prev);
                  setShowCameraTools(false);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1.5 hover:bg-slate-200 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{pickLang(lang, 'Návod', 'Guide', 'Anleitung')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowCameraTools(false);
                void toggleCamera();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 border border-red-500/30 font-bold flex items-center gap-1.5 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Vypnout kameru', 'Turn off camera', 'Kamera aus')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Toast when camera viewfinder is closed (e.g. switching climber + wall length) */}
      {!cameraActive && calibrationSavedToast && (
        <div className="flex justify-center pointer-events-none animate-in fade-in">
          <div className="px-3 py-1 rounded-full bg-emerald-950/90 text-emerald-200 text-[11px] font-bold border border-emerald-500/40 shadow-sm">
            {calibrationSavedToast}
          </div>
        </div>
      )}

      {/* Dismissible 3-Step AI Camera Setup Guide (only shown first time or via Tools -> Návod) */}
      {isAiCameraMode && showCameraGuide && !isCameraExpanded && (
        <div className="p-2.5 rounded-2xl bg-slate-900 text-white border border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-100 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-red-500" />
              <span>{pickLang(lang, 'Nastavení AI kamery (3 kroky)', 'AI Camera Setup (3 steps)', 'KI-Kamera (3 Schritte)')}</span>
            </span>
            <button
              type="button"
              onClick={dismissCameraGuide}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 transition-colors"
            >
              {pickLang(lang, 'Rozumím', 'Got it', 'OK')}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[11px] text-slate-300">
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
              <span className="font-bold text-red-400">1. </span>
              {pickLang(lang, 'Celá stěna v záběru', 'Full wall in frame', 'Ganze Wand im Bild')}
            </div>
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
              <span className="font-bold text-emerald-400">2. </span>
              {pickLang(lang, 'Posuň start & cíl', 'Set start & top lines', 'Start & Ziel setzen')}
            </div>
            <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
              <span className="font-bold text-amber-400">3. </span>
              {pickLang(lang, 'Lez — měří samo', 'Climb — auto-times', 'Klettern — Auto-Start')}
            </div>
          </div>
        </div>
      )}

      {/* Active Solo Headphone Coach Status Strip (normal view) */}
      {isSoloEnabled && !isCameraExpanded && (
        <div className="px-3 py-2 rounded-2xl bg-gradient-to-r from-red-950 via-slate-900 to-slate-900 text-white border border-red-500/40 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Headphones className="w-4 h-4 text-red-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-black flex items-center gap-1.5 flex-wrap">
                <span>
                  {pickLang(lang, 'Sólo kouč', 'Solo Coach', 'Solo-Coach')} (
                  {soloConfig?.mode === 'reaction_drill'
                    ? pickLang(lang, 'Reakce', 'Reaction', 'Reaktion')
                    : pickLang(lang, 'Výlez', 'Climb', 'Lauf')}
                  )
                </span>
                {soloPrepRemainingSec > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-mono text-[10px] font-black animate-pulse">
                    {pickLang(lang, 'NÁSTUP', 'WALK-UP', 'ANLAUF')} {soloPrepRemainingSec}s
                  </span>
                ) : soloRestRemainingSec > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-mono text-[10px] font-black">
                    {pickLang(lang, 'PAUZA', 'REST', 'PAUSE')} {Math.floor(soloRestRemainingSec / 60)}:{String(soloRestRemainingSec % 60).padStart(2, '0')}
                  </span>
                ) : (
                  <span className="text-[11px] text-emerald-300 font-bold">
                    {soloConfig?.headphoneButtonTrigger ? pickLang(lang, '🎧 Sluchátko', '🎧 Headphone', '🎧 Kopfhörer') : ''}
                    {soloConfig?.voiceCommandTrigger
                      ? ` · 🎙️ ${
                          soloVoiceStatus === 'listening'
                            ? pickLang(lang, 'Poslouchám „Start“', 'Listening "Start"', 'Höre „Start“')
                            : pickLang(lang, 'Hlas', 'Voice', 'Stimme')
                        }`
                      : ''}
                    {soloConfig?.autoCameraTrigger ? pickLang(lang, ' · 👁️ Auto-start', ' · 👁️ Auto-start', ' · 👁️ Auto-Start') : ''}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-300">
                {pickLang(lang, 'Cíl', 'Target', 'Ziel')} {soloTargetSec.toFixed(2)}s ·{' '}
                {soloConfig?.autoRecordVideo
                  ? pickLang(lang, '🎥 Video se natáčí samo', '🎥 Auto-recording video', '🎥 Video nimmt automatisch auf')
                  : pickLang(lang, 'Bez videa', 'No video', 'Ohne Video')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {soloRestRemainingSec > 0 && (
              <button
                type="button"
                onClick={skipSoloRest}
                className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
              >
                {pickLang(lang, 'Přeskočit pauzu', 'Skip rest', 'Pause überspringen')}
              </button>
            )}
            <button
              type="button"
              onClick={() => triggerSoloStartSequence(true)}
              disabled={isRunning}
              className="px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-bold text-[11px]"
            >
              {soloPrepRemainingSec > 0
                ? pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')
                : pickLang(lang, 'Start hned', 'Start now', 'Jetzt starten')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (soloConfig) {
                  const next = { ...soloConfig, enabled: false };
                  saveSoloConfig(next);
                  onSoloConfigChange?.(next);
                }
                clearSoloPrepTimers();
                stopHeadphoneRemoteControl();
              }}
              className="px-2 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px]"
              title={pickLang(lang, 'Ukončit sólo režim', 'Stop solo mode', 'Solo-Modus beenden')}
            >
              {pickLang(lang, 'Ukončit', 'Stop', 'Beenden')}
            </button>
          </div>
        </div>
      )}

      {/* Active Segment Headphone Remote Control Strip (when Solo mode is off & Headphone Start is active on Segment) */}
      {!isSoloEnabled && isSegmentTraining && activeSegment.headphoneStart && !isCameraExpanded && (
        <div className="px-3 py-2 rounded-2xl bg-gradient-to-r from-blue-950 via-slate-900 to-slate-900 text-white border border-blue-500/40 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Headphones className="w-4 h-4 text-blue-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-black flex items-center gap-1.5 flex-wrap">
                <span>
                  {pickLang(lang, 'Start sluchátkem', 'Headphone Start', 'Kopfhörer-Start')} · {activeSegment.label}
                </span>
                {soloPrepRemainingSec > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-mono text-[10px] font-black animate-pulse">
                    {pickLang(lang, 'NÁSTUP', 'WALK-UP', 'ANLAUF')} {soloPrepRemainingSec}s
                  </span>
                ) : (
                  <span className="text-[11px] text-blue-300 font-bold">
                    {isFlyingHandStart
                      ? pickLang(lang, '🎧 Kliknutí aktivuje spodní linii', '🎧 Click arms bottom hand line', '🎧 Klick macht untere Linie scharf')
                      : pickLang(lang, '🎧 Kliknutí spustí IFSC start', '🎧 Click starts IFSC countdown', '🎧 Klick startet IFSC-Countdown')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => triggerSoloStartSequence(true)}
              disabled={isRunning}
              className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold text-[11px]"
            >
              {soloPrepRemainingSec > 0 || countdownState === 'armed' || countdownState === 'marks' || countdownState === 'ready' || countdownState === 'beeps'
                ? pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')
                : isFlyingHandStart
                ? pickLang(lang, 'Aktivovat hned', 'Arm now', 'Jetzt scharf')
                : pickLang(lang, 'Start hned', 'Start now', 'Jetzt starten')}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = { ...activeSegment, headphoneStart: false };
                saveWallSegmentConfig(next);
                onWallSegmentChange?.(next);
                clearSoloPrepTimers();
              }}
              className="px-2 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px]"
              title={pickLang(lang, 'Vypnout startování sluchátkem', 'Disable headphone start', 'Kopfhörer-Start deaktivieren')}
            >
              {pickLang(lang, 'Vypnout', 'Off', 'Aus')}
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking Background Video Export, Phone Save Queue & Cloud Ready Banner (normal view) */}
      {(bgExportUi.pendingCount > 0 ||
        bgExportUi.readyDownloads.length > 0 ||
        bgExportUi.readyShareJob ||
        bgExportUi.finishedToast) &&
        !isCameraExpanded && (
          <div className="px-3 py-2 rounded-2xl bg-slate-900 text-white border border-slate-700/80 shadow-md space-y-1.5 text-xs">
            {bgExportUi.pendingCount > 0 && (
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>
                  {pickLang(lang, 'Zpracovávám video v telefonu', 'Processing video on device', 'Verarbeite Video auf Gerät')} ({bgExportUi.pendingCount}): {bgExportUi.activeLabel}
                </span>
              </div>
            )}

            {bgExportUi.readyDownloads.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <span className="font-bold text-emerald-300">
                  📱 {pickLang(lang, 'Připraveno k uložení do telefonu', 'Ready to save to device', 'Bereit zum Speichern aufs Gerät')} (
                  {bgExportUi.readyDownloads.length === 1
                    ? bgExportUi.readyDownloads[0].filename
                    : `${bgExportUi.readyDownloads.length} ${pickLang(lang, 'videa', 'videos', 'Videos')}`}
                  )
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveAllReadyDownloads}
                    className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {bgExportUi.readyDownloads.length > 1
                        ? `${pickLang(lang, 'Uložit vše', 'Save all', 'Alle speichern')} (${bgExportUi.readyDownloads.length})`
                        : pickLang(lang, 'Uložit do telefonu', 'Save to device', 'Auf Gerät speichern')}
                    </span>
                  </button>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <button
                      type="button"
                      onClick={() => void handleShareReadyDownloads()}
                      className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1"
                      title={pickLang(lang, 'Uložit do Galerie / Fotek nebo sdílet', 'Save to Gallery / Photos or share', 'In Galerie / Fotos speichern oder teilen')}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, 'Do Galerie', 'To Gallery', 'In Galerie')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setBgExportUi((prev) => ({ ...prev, readyDownloads: [] }))}
                    className="p-1 text-slate-400 hover:text-white"
                    title={pickLang(lang, 'Skrýt (videa zůstávají v Deníku časů)', 'Hide (videos stay in Logbook)', 'Ausblenden (Videos bleiben im Logbuch)')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {bgExportUi.readyShareJob && (
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <span className="font-bold text-blue-200">
                  ☁️ {pickLang(lang, 'Připraveno pro Disk', 'Ready for Drive', 'Bereit für Drive')}: {bgExportUi.readyShareJob.filename}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleTriggerReadyShare()}
                    className="px-2.5 py-1 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Odeslat', 'Send', 'Senden')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadReadyShare}
                    className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Do telefonu', 'To device', 'Auf Gerät')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBgExportUi((prev) => ({ ...prev, readyShareJob: null }))}
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {bgExportUi.finishedToast && (
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{bgExportUi.finishedToast}</span>
              </div>
            )}
          </div>
        )}

      {cameraError && (
        <p className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-2xl border border-amber-200 dark:border-amber-900">
          {cameraError}
        </p>
      )}

      {/* Wall Sound Scanner (compact 1-line bar by default, expands on click or while scanning) */}
      {startMode === 'sound_trigger' && (
        <div className="px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowSoundScanner((prev) => !prev)}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              <Mic className="w-4 h-4 text-red-500 shrink-0" />
              <span className="font-bold text-slate-900 dark:text-white truncate">
                {scannedSoundProfile
                  ? pickLang(lang, `Pípák stěny (${scannedSoundProfile.peakFreqHz} Hz)`, `Wall beep (${scannedSoundProfile.peakFreqHz} Hz)`, `Wandton (${scannedSoundProfile.peakFreqHz} Hz)`)
                  : pickLang(lang, 'Pípák stěny (nenaskenován)', 'Wall beeper (not scanned)', 'Wandton (nicht gescannt)')}
              </span>
              {micActive && (
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  {liveSoundMetrics.matchPct}%
                </span>
              )}
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={startWallSoundScan}
                disabled={soundScanState !== 'idle'}
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1 transition-all disabled:opacity-60"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>
                  {soundScanState === 'sampling_ambient'
                    ? pickLang(lang, '1/2 Hluk...', '1/2 Noise...', '1/2 Rauschen...')
                    : soundScanState === 'listening_signal'
                    ? pickLang(lang, '2/2 Pípněte!', '2/2 Beep!', '2/2 Piepen!')
                    : scannedSoundProfile
                    ? pickLang(lang, 'Přeskenovat', 'Rescan', 'Neu')
                    : pickLang(lang, 'Naskenovat', 'Scan', 'Scannen')}
                </span>
              </button>

              {scannedSoundProfile && soundScanState === 'idle' && (
                <button
                  type="button"
                  onClick={clearScannedSoundProfile}
                  className="min-h-[34px] px-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-red-600 font-bold"
                  title={pickLang(lang, 'Vymazat naskenovaný zvuk', 'Clear scanned sound', 'Gescannten Ton löschen')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {(showSoundScanner || soundScanState !== 'idle' || Boolean(soundScanStatus) || Boolean(micError)) && (
            <div className="space-y-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
              {soundScanStatus && (
                <div
                  className={`p-2 rounded-xl border text-[11px] font-bold ${
                    soundScanState === 'listening_signal'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 animate-pulse'
                      : scannedSoundProfile && soundScanStatus.startsWith('✓')
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {soundScanStatus}
                </div>
              )}

              {micError && (
                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-600 text-[11px]">
                  {micError}
                </div>
              )}

              {micActive && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>
                      {scannedSoundProfile
                        ? pickLang(lang, `Shoda (${scannedSoundProfile.peakFreqHz} Hz)`, `Match (${scannedSoundProfile.peakFreqHz} Hz)`, `Signal (${scannedSoundProfile.peakFreqHz} Hz)`)
                        : pickLang(lang, 'Mikrofon', 'Microphone', 'Mikrofon')}
                    </span>
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {liveSoundMetrics.freqHz > 0 ? `${liveSoundMetrics.freqHz} Hz · ` : ''}
                      {liveSoundMetrics.matchPct}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden border border-slate-200 dark:border-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-75 ${
                        liveSoundMetrics.matchPct >= 90
                          ? 'bg-emerald-500'
                          : liveSoundMetrics.matchPct >= 50
                          ? 'bg-amber-500'
                          : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.min(100, liveSoundMetrics.matchPct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Screen: Active Camera Viewport OR Clean Athletic Digital Card */}
      {cameraActive ? (
        <div
          ref={cameraContainerRef}
          className={
            isCameraExpanded
              ? 'fixed top-16 sm:top-20 bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 left-0 right-0 z-30 bg-black flex flex-col overflow-hidden'
              : 'space-y-2'
          }
        >
            {/* ACTIVE CAMERA HUD VIEWPORT – Compact on mobile so Start stays visible without scrolling */}
            <div
              ref={viewportRef}
              onClick={handleViewfinderClick}
              onTouchStart={handleViewportTouchStart}
              onTouchMove={handleViewportTouchMove}
              onTouchEnd={handleViewportTouchEnd}
              onTouchCancel={handleViewportTouchCancel}
              className={`relative bg-black overflow-hidden flex items-center justify-center select-none transition-all duration-300 group cursor-pointer ${
                isCameraExpanded
                  ? 'flex-1 min-h-0 w-full rounded-none border-0 touch-none'
                  : cameraFit === 'contain'
                  ? `w-full h-[44vh] min-h-[250px] max-h-[380px] sm:h-[54vh] sm:min-h-[360px] sm:max-h-[580px] rounded-3xl border-2 border-slate-800 shadow-2xl ${
                      draggingLine ? 'touch-none' : 'touch-pan-y'
                    }`
                  : `w-full aspect-[4/3] sm:aspect-video max-h-[44vh] sm:max-h-[56vh] rounded-3xl border-2 border-slate-800 shadow-2xl ${
                      draggingLine ? 'touch-none' : 'touch-pan-y'
                    }`
              }`}
            >
              <video
                ref={setVideoElement}
                onLoadedMetadata={recomputeVideoBox}
                onResize={recomputeVideoBox}
                playsInline
                muted
                autoPlay
                className={`w-full h-full transition-all duration-200 ${
                  cameraFit === 'contain' ? 'object-contain bg-black' : 'object-cover'
                }`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {/* Subtle Top-Left Corner Status Pill (REC / AI Pose / Wall Length in Fullscreen / False Start) */}
              {(isRecording || isAiCameraMode || isFalseStart || isCameraExpanded) && (
                <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
                  {isCameraExpanded && (
                    <div className="px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-black border border-white/20 text-white">
                      <span className="text-red-400">{routeDef.heightMeters.toFixed(0)}m</span>
                      {currentCategory === 'youth_u15' ? ' U15' : currentCategory === 'youth_u13' ? ' U13' : ''}
                    </div>
                  )}
                  {isRecording && (
                    <div className="px-2 py-0.5 rounded-full bg-red-600/90 text-white font-mono font-black text-[10px] uppercase flex items-center gap-1 shadow-sm animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                      <span>REC {(elapsedMs / 1000).toFixed(1)}s</span>
                    </div>
                  )}
                  {isAiCameraMode && !isRecording && (
                    <div
                      className={`px-2 py-0.5 rounded-full backdrop-blur-sm text-[10px] font-bold border ${
                        poseEngineState === 'mediapipe'
                          ? 'bg-black/55 border-emerald-400/40 text-emerald-300'
                          : poseEngineState === 'loading'
                          ? 'bg-black/55 border-amber-400/40 text-amber-300'
                          : 'bg-black/55 border-white/20 text-slate-300'
                      }`}
                    >
                      {poseEngineState === 'mediapipe'
                        ? pickLang(lang, '● AI Kostra', '● AI Pose', '● KI-Pose')
                        : poseEngineState === 'loading'
                        ? pickLang(lang, '⏳ Načítám AI', '⏳ Loading AI', '⏳ Lade KI')
                        : pickLang(lang, '● Záložní', '● Fallback', '● Fallback')}
                    </div>
                  )}
                  {isFalseStart && (
                    <div className="px-2 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px] uppercase shadow-sm animate-bounce">
                      {pickLang(lang, 'ULITÝ START!', 'FALSE START!', 'FEHLSTART!')}
                    </div>
                  )}
                </div>
              )}

              {/* Top-Right Inside Camera Viewport: Optional Telemetry + Fullscreen Expand/Exit Button */}
              <div className="absolute top-2.5 right-2.5 z-30 flex items-center gap-1.5">
                {isAiCameraMode && showPoseTelemetry && (
                  <div className="pointer-events-none px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm border border-white/15 font-mono text-[10px] text-slate-200 flex items-center gap-1.5">
                    <span className="text-emerald-300">{trackedPose.active ? `${Math.round(trackedPose.foot.y)}%` : '—'}</span>
                    <span className="text-blue-300">{trackedPose.active ? `${Math.round(trackedPose.body.y)}%` : '—'}</span>
                    <span className="text-red-300">{trackedPose.active ? `${Math.round(trackedPose.hands.y)}%` : '—'}</span>
                  </div>
                )}

                <button
                  type="button"
                  data-no-gesture="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowModeMenu(false);
                    setShowCameraTools(false);
                    setIsCameraExpanded((prev) => !prev);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-black/65 hover:bg-black/85 text-white text-[11px] font-bold border border-white/25 shadow-lg backdrop-blur-sm flex items-center gap-1 transition-colors"
                  title={
                    isCameraExpanded
                      ? pickLang(lang, 'Zmenšit kameru', 'Exit fullscreen', 'Vollbild verlassen')
                      : pickLang(lang, 'Roztáhnout kameru přes celý displej', 'Expand camera fullscreen', 'Kamera im Vollbild')
                  }
                  aria-label={
                    isCameraExpanded
                      ? pickLang(lang, 'Zmenšit kameru', 'Exit fullscreen', 'Vollbild verlassen')
                      : pickLang(lang, 'Celý displej', 'Fullscreen', 'Vollbild')
                  }
                >
                  {isCameraExpanded ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{pickLang(lang, 'Zmenšit', 'Exit Full', 'Verkleinern')}</span>
                    </>
                  ) : (
                    <Expand className="w-3.5 h-3.5 text-white" />
                  )}
                </button>
              </div>

              {/* Live Swipe Direction Preview Badge */}
              {swipePreview && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-40">
                  <div
                    className={`px-4 py-2.5 rounded-2xl text-sm font-black shadow-2xl border backdrop-blur-md flex items-center gap-2 ${
                      swipePreview === 'save'
                        ? 'bg-emerald-600/95 text-white border-emerald-300'
                        : swipePreview === 'delete'
                        ? 'bg-red-600/95 text-white border-red-300'
                        : swipePreview === 'restart'
                        ? 'bg-amber-500/95 text-slate-950 border-amber-200'
                        : swipePreview === 'need_two_fingers'
                        ? 'bg-slate-900/95 text-amber-300 border-amber-500/60'
                        : 'bg-slate-900/95 text-white border-white/30'
                    }`}
                  >
                    {swipePreview === 'save' && (
                      <>
                        <ArrowLeft className="w-4 h-4" />
                        <span>{pickLang(lang, 'Uložit pokus', 'Save run', 'Versuch speichern')}</span>
                      </>
                    )}
                    {swipePreview === 'delete' && (
                      <>
                        <ArrowRight className="w-4 h-4" />
                        <span>{pickLang(lang, 'Smazat pokus (2 prsty)', 'Delete run (2 fingers)', 'Löschen (2 Finger)')}</span>
                      </>
                    )}
                    {swipePreview === 'need_two_fingers' && (
                      <>
                        <ArrowRight className="w-4 h-4" />
                        <span>{pickLang(lang, 'Pro smazání použijte 2 prsty!', 'Use 2 fingers to delete!', 'Zum Löschen 2 Finger nutzen!')}</span>
                      </>
                    )}
                    {swipePreview === 'restart' && (
                      <>
                        <ArrowUp className="w-4 h-4" />
                        <span>{pickLang(lang, 'Restart časomíry', 'Restart timer', 'Timer neu starten')}</span>
                      </>
                    )}
                    {swipePreview === 'exit' && (
                      <>
                        <ArrowDown className="w-4 h-4" />
                        <span>
                          {isCameraExpanded
                            ? pickLang(lang, 'Zmenšit kameru', 'Exit fullscreen', 'Vollbild verlassen')
                            : pickLang(lang, 'Ukončit režim kamery', 'Exit camera mode', 'Kameramodus beenden')}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Gesture Action Toast Feedback */}
              {gestureToast && !swipePreview && (
                <div className="absolute top-12 left-3 right-3 flex justify-center pointer-events-none z-40">
                  <div className="px-3.5 py-1.5 rounded-full bg-slate-950/90 text-white text-xs font-bold border border-white/25 shadow-xl backdrop-blur-md">
                    {gestureToast}
                  </div>
                </div>
              )}

              {/* Fullscreen Solo or Segment Headphone Coach Pill */}
              {isCameraExpanded && (isSoloEnabled || (isSegmentTraining && activeSegment.headphoneStart)) && (
                <div
                  data-no-gesture="true"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-12 left-3 z-30 flex items-center gap-1.5"
                >
                  <div className="px-2.5 py-1 rounded-full bg-slate-950/85 border border-red-400/50 text-white text-[11px] font-bold backdrop-blur-md flex items-center gap-1.5 shadow-lg">
                    <Headphones className="w-3.5 h-3.5 text-red-400" />
                    <span>
                      {soloPrepRemainingSec > 0
                        ? `${pickLang(lang, 'Nástup', 'Walk-up', 'Anlauf')} ${soloPrepRemainingSec}s`
                        : soloRestRemainingSec > 0
                        ? `${pickLang(lang, 'Pauza', 'Rest', 'Pause')} ${Math.floor(soloRestRemainingSec / 60)}:${String(soloRestRemainingSec % 60).padStart(2, '0')}`
                        : isSoloEnabled
                        ? pickLang(lang, 'Sólo kouč', 'Solo Coach', 'Solo-Coach')
                        : `🎧 ${activeSegment.label}`}
                    </span>
                  </div>
                </div>
              )}

              {/* Calibration Live Toast inside Viewfinder (no scrolling to read confirmation) */}
              {calibrationSavedToast && !swipePreview && (
                <div className="absolute top-3 left-3 right-3 flex justify-center pointer-events-none z-40">
                  <div className="px-3 py-1.5 rounded-full bg-emerald-950/90 text-emerald-200 text-[11px] font-bold border border-emerald-400/50 shadow-xl backdrop-blur-md">
                    {calibrationSavedToast}
                  </div>
                </div>
              )}

              {/* Picking Climber Prompt Toast */}
              {isAiCameraMode && isPickingClimber && (
                <div className="absolute top-3 left-3 right-3 flex justify-center pointer-events-none z-40">
                  <div className="px-3.5 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-black shadow-xl animate-pulse">
                    👆 {pickLang(lang, 'Klepněte přímo na lezce, kterého chcete zafixovat', 'Tap directly on the climber to lock tracking', 'Direkt auf den Kletterer tippen zum Fixieren')}
                  </div>
                </div>
              )}

              {/* Fullscreen Floating Background Export & Save to Phone Status Pill */}
              {isCameraExpanded &&
                (bgExportUi.pendingCount > 0 ||
                  bgExportUi.readyDownloads.length > 0 ||
                  bgExportUi.readyShareJob ||
                  bgExportUi.finishedToast) && (
                  <div
                    data-no-gesture="true"
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-3 left-3 right-3 z-40 flex flex-col items-center gap-1.5 pointer-events-auto"
                  >
                    {bgExportUi.pendingCount > 0 && (
                      <div className="px-3 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/50 text-amber-200 text-[11px] font-bold shadow-xl backdrop-blur-md flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          {pickLang(lang, 'Zpracovávám v telefonu', 'Processing on device', 'Verarbeite auf Gerät')} ({bgExportUi.pendingCount}): {bgExportUi.activeLabel}
                        </span>
                      </div>
                    )}

                    {bgExportUi.readyDownloads.length > 0 && (
                      <div className="px-3 py-1.5 rounded-2xl bg-slate-950/95 border border-emerald-400/60 text-white text-[11px] font-bold shadow-xl backdrop-blur-md flex flex-wrap items-center gap-2">
                        <span className="text-emerald-300">
                          📱 {pickLang(lang, 'Video připraveno', 'Video ready', 'Video bereit')} ({bgExportUi.readyDownloads.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleSaveAllReadyDownloads}
                          className="px-2.5 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>
                            {bgExportUi.readyDownloads.length > 1
                              ? `${pickLang(lang, 'Uložit vše', 'Save all', 'Alle speichern')} (${bgExportUi.readyDownloads.length})`
                              : pickLang(lang, 'Uložit do telefonu', 'Save to device', 'Auf Gerät speichern')}
                          </span>
                        </button>
                        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                          <button
                            type="button"
                            onClick={() => void handleShareReadyDownloads()}
                            className="px-2 py-0.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>{pickLang(lang, 'Do Galerie', 'To Gallery', 'In Galerie')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setBgExportUi((prev) => ({ ...prev, readyDownloads: [] }))}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {bgExportUi.readyShareJob && (
                      <div className="px-3 py-1.5 rounded-2xl bg-slate-950/95 border border-blue-400/60 text-white text-[11px] font-bold shadow-xl backdrop-blur-md flex flex-wrap items-center gap-2">
                        <span className="text-blue-200">☁️ {pickLang(lang, 'Připraveno pro Disk', 'Ready for Drive', 'Bereit für Drive')}</span>
                        <button
                          type="button"
                          onClick={() => void handleTriggerReadyShare()}
                          className="px-2 py-0.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold"
                        >
                          {pickLang(lang, 'Odeslat', 'Send', 'Senden')}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadReadyShare}
                          className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          {pickLang(lang, 'Do telefonu', 'To device', 'Auf Gerät')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBgExportUi((prev) => ({ ...prev, readyShareJob: null }))}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {bgExportUi.finishedToast && (
                      <div className="px-3 py-1.5 rounded-full bg-emerald-950/90 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold shadow-xl backdrop-blur-md">
                        {bgExportUi.finishedToast}
                      </div>
                    )}
                  </div>
                )}

              {/* Floating Inline Rotating Climber Cylinder & Lock/Unlock inside Fullscreen Camera */}
              {isCameraExpanded && !isCalibrating && !editingLine && !finishedRun && (
                <div
                  data-no-gesture="true"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-3 left-3 right-14 z-30 flex flex-wrap items-center gap-1.5"
                >
                  <ClimberCylinderRoller
                    profiles={climberProfiles}
                    activeProfile={profile}
                    disabled={isRunning}
                    flash={climberSwitchFlash}
                    lang={lang}
                    darkOverlay
                    className="min-w-[155px] w-fit max-w-full sm:max-w-[340px]"
                    onStep={stepClimber}
                  />

                  {isAiCameraMode && (
                    <button
                      type="button"
                      onClick={() => {
                        if (lockedClimber) {
                          unlockClimber();
                        } else {
                          setIsPickingClimber((prev) => !prev);
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border shadow-lg backdrop-blur-sm flex items-center gap-1.5 transition-all active:scale-95 ${
                        lockedClimber
                          ? 'bg-emerald-950/85 text-emerald-200 border-emerald-400/60'
                          : isPickingClimber
                          ? 'bg-amber-500 text-slate-950 border-amber-200 animate-pulse'
                          : 'bg-slate-950/85 hover:bg-slate-900 text-white border-white/20'
                      }`}
                      title={pickLang(lang, 'Klepněte na osobu v obraze pro zafixování sledování', 'Tap a person in frame to lock tracking', 'Person im Bild zum Fixieren antippen')}
                    >
                      {lockedClimber ? (
                        <Lock className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {lockedClimber
                          ? pickLang(lang, 'Zafixováno · Odemknout', 'Locked · Unlock', 'Fixiert · Lösen')
                          : isPickingClimber
                          ? pickLang(lang, 'Klepni na osobu...', 'Tap person...', 'Person antippen...')
                          : pickLang(lang, 'Zafixovat osobu', 'Lock person', 'Person fixieren')}
                      </span>
                    </button>
                  )}
                </div>
              )}

            {/* AI Kamera Overlay ONLY: Aligned 1:1 with rendered video pixels */}
            {isAiCameraMode && (showGuides || isCalibrating) && (
              <div
                ref={lineDragBoxRef}
                style={{
                  left: `${videoBoxRect.left}%`,
                  top: `${videoBoxRect.top}%`,
                  width: `${videoBoxRect.width}%`,
                  height: `${videoBoxRect.height}%`,
                }}
                className="absolute pointer-events-none z-10"
              >
                {/* Locked Climber Vertical Corridor Indicator */}
                {lockedClimber && (
                  <div
                    style={{
                      left: `${Math.max(0, lockedClimber.laneX - 20)}%`,
                      width: `${Math.min(100, lockedClimber.laneX + 20) - Math.max(0, lockedClimber.laneX - 20)}%`,
                    }}
                    className="absolute top-0 bottom-0 border-x border-dashed border-emerald-400/45 bg-emerald-500/[0.04]"
                  />
                )}

                {/* Subtle vertical center guide */}
                <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-white/15" />

                {/* 🔴 TOP LINE: Finish (Red Hands Dot) - Hold ~0.3s to calibrate & drag */}
                <div
                  data-calibration-line="true"
                  style={{ top: `${finishZoneY}%` }}
                  onContextMenu={(e) => {
                    if (isAiCameraMode && showGuides && !isRunning) e.preventDefault();
                  }}
                  onPointerDown={(e) => handleLinePointerDown('hand', e)}
                  onPointerMove={(e) => handleLinePointerMove('hand', e)}
                  onPointerUp={(e) => handleLinePointerUp('hand', e)}
                  onPointerCancel={(e) => handleLinePointerUp('hand', e)}
                  onClick={(e) => {
                    if (editingLine === 'hand' || isCalibrating || justDraggedRef.current) {
                      e.stopPropagation();
                    } else if (editingLine) {
                      e.stopPropagation();
                      setEditingLine('hand');
                    }
                  }}
                  className={`absolute left-2 right-2 -translate-y-1/2 py-4 flex items-center ${
                    !isRunning
                      ? editingLine === 'hand' || isCalibrating
                        ? 'pointer-events-auto cursor-ns-resize touch-none z-20'
                        : 'pointer-events-auto cursor-grab touch-pan-y'
                      : 'pointer-events-none'
                  }`}
                >
                  <div
                    className={`w-full border-t-2 relative transition-shadow ${
                      draggingLine === 'hand' || editingLine === 'hand'
                        ? 'border-red-300 shadow-[0_0_20px_rgba(248,113,113,1)]'
                        : lastLineTrigger === 'finish'
                        ? 'border-red-400 shadow-[0_0_16px_rgba(248,113,113,0.95)]'
                        : isCalibrating
                        ? 'border-red-500'
                        : 'border-dashed border-red-500/90'
                    }`}
                  >
                    <div className="flex items-center justify-between -translate-y-1/2 px-1">
                      <span
                        className={`px-2 py-0.5 rounded-full bg-red-950/90 border text-red-100 text-[10px] font-bold shadow-md flex items-center gap-1.5 transition-transform ${
                          draggingLine === 'hand' || editingLine === 'hand'
                            ? 'border-white scale-105 ring-2 ring-red-400'
                            : isCalibrating
                            ? 'border-red-400 ring-1 ring-red-400/50'
                            : 'border-red-500/60'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-red-500" />
                        <span>
                          {isSegmentTraining
                            ? `${pickLang(lang, 'CÍL ÚSEKU – Ruka', 'SEGMENT FINISH – Hand', 'ABSCHNITT-ZIEL – Hand')} (${activeSegment.label})`
                            : `${pickLang(lang, 'CÍL – Ruka', 'FINISH – Hand', 'ZIEL – Hand')} (${routeDef.heightMeters}m)`}
                        </span>
                        {(isCalibrating || editingLine === 'hand') && <span className="text-red-300 font-black">↕</span>}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/85 text-red-300 font-mono text-[9px] border border-red-500/50">
                        Y:{finishZoneY}%
                      </span>
                    </div>

                    {editingLine === 'hand' && !isRunning && (
                      <div
                        data-no-gesture="true"
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerMove={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-950/95 border border-red-400/70 shadow-2xl backdrop-blur-md whitespace-nowrap ${
                          finishZoneY < 24 ? 'top-full mt-2' : 'bottom-full mb-2'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => updateCalibration('finishY', -1)}
                          className="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-black text-sm flex items-center justify-center"
                          title={pickLang(lang, 'Posunout výš (-1%)', 'Move higher (-1%)', 'Höher schieben (-1%)')}
                        >
                          −
                        </button>
                        <span className="px-2 font-mono text-[11px] font-black text-red-200 min-w-[44px] text-center">
                          {finishZoneY}%
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCalibration('finishY', 1)}
                          className="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-black text-sm flex items-center justify-center"
                          title={pickLang(lang, 'Posunout níž (+1%)', 'Move lower (+1%)', 'Tiefer schieben (+1%)')}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            saveCalibrationExplicit();
                            setEditingLine(null);
                            setIsCalibrating(false);
                          }}
                          className="ml-1 px-2.5 h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-[11px] font-bold flex items-center gap-1"
                          title={pickLang(lang, 'Uložit a zavřít', 'Save & close', 'Speichern & schließen')}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* 🟣 AUTO SPLIT 2 LINE (10m ONLY on full 15m wall) — Automatically calculated, no manual calibration */}
                {hasSplit2Gate && (
                  <div
                    style={{ top: `${split2ZoneY}%` }}
                    className="absolute left-2 right-2 -translate-y-1/2 pointer-events-none"
                  >
                    <div
                      className={`w-full border-t relative ${
                        lastLineTrigger === 'split2' || split2Time !== null
                          ? 'border-violet-300 shadow-[0_0_16px_rgba(167,139,250,0.95)]'
                          : 'border-dashed border-violet-400/70'
                      }`}
                    >
                      <div className="flex items-center justify-between -translate-y-1/2 px-1">
                        <span className="px-2 py-0.5 rounded-full bg-violet-950/80 border border-violet-500/40 text-violet-100 text-[10px] font-bold flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                          <span>
                            {pickLang(lang, '2. MEZIČAS – 10m (auto)', '2nd SPLIT – 10m (auto)', '2. ZWISCHENZEIT – 10m (auto)')}
                            {split2Time !== null ? ` · ${split2Time.toFixed(2)}s` : ''}
                          </span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/75 text-violet-300 font-mono text-[9px] border border-violet-500/35">
                          Y:{split2ZoneY}%
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 🔵 AUTO SPLIT 1 LINE (5m — single split on 10m wall, 1st split on 15m wall) */}
                {hasSplit1Gate && (
                  <div
                    style={{ top: `${split1ZoneY}%` }}
                    className="absolute left-2 right-2 -translate-y-1/2 pointer-events-none"
                  >
                    <div
                      className={`w-full border-t relative ${
                        lastLineTrigger === 'split1' || split1Time !== null
                          ? 'border-blue-300 shadow-[0_0_16px_rgba(96,165,250,0.95)]'
                          : 'border-dashed border-blue-400/70'
                      }`}
                    >
                      <div className="flex items-center justify-between -translate-y-1/2 px-1">
                        <span className="px-2 py-0.5 rounded-full bg-blue-950/80 border border-blue-500/40 text-blue-100 text-[10px] font-bold flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                          <span>
                            {hasSplit2Gate
                              ? pickLang(lang, '1. MEZIČAS – 5m (auto)', '1st SPLIT – 5m (auto)', '1. ZWISCHENZEIT – 5m (auto)')
                              : pickLang(lang, 'MEZIČAS – 5m (auto)', 'SPLIT – 5m (auto)', 'ZWISCHENZEIT – 5m (auto)')}
                            {split1Time !== null ? ` · ${split1Time.toFixed(2)}s` : ''}
                          </span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-black/75 text-blue-300 font-mono text-[9px] border border-blue-500/35">
                          Y:{split1ZoneY}%
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 🟢 / 🔵 BOTTOM LINE: Start (Green Foot Dot OR Blue Hand Flying Start on upper segments) */}
                <div
                  data-calibration-line="true"
                  style={{ top: `${startZoneY}%` }}
                  onContextMenu={(e) => {
                    if (isAiCameraMode && showGuides && !isRunning) e.preventDefault();
                  }}
                  onPointerDown={(e) => handleLinePointerDown('foot', e)}
                  onPointerMove={(e) => handleLinePointerMove('foot', e)}
                  onPointerUp={(e) => handleLinePointerUp('foot', e)}
                  onPointerCancel={(e) => handleLinePointerUp('foot', e)}
                  onClick={(e) => {
                    if (editingLine === 'foot' || isCalibrating || justDraggedRef.current) {
                      e.stopPropagation();
                    } else if (editingLine) {
                      e.stopPropagation();
                      setEditingLine('foot');
                    }
                  }}
                  className={`absolute left-2 right-2 -translate-y-1/2 py-4 flex items-center ${
                    !isRunning
                      ? editingLine === 'foot' || isCalibrating
                        ? 'pointer-events-auto cursor-ns-resize touch-none z-20'
                        : 'pointer-events-auto cursor-grab touch-pan-y'
                      : 'pointer-events-none'
                  }`}
                >
                  <div
                    className={`w-full border-t-2 relative transition-shadow ${
                      draggingLine === 'foot' || editingLine === 'foot'
                        ? isFlyingHandStart
                          ? 'border-cyan-200 shadow-[0_0_20px_rgba(34,211,238,1)]'
                          : 'border-emerald-200 shadow-[0_0_20px_rgba(52,211,153,1)]'
                        : lastLineTrigger === 'start'
                        ? 'border-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.95)]'
                        : isCalibrating
                        ? isFlyingHandStart
                          ? 'border-cyan-400'
                          : 'border-emerald-400'
                        : isFlyingHandStart
                        ? 'border-dashed border-cyan-400/90'
                        : 'border-dashed border-emerald-400/90'
                    }`}
                  >
                    <div className="flex items-center justify-between -translate-y-1/2 px-1">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shadow-md flex items-center gap-1.5 transition-transform ${
                          isFlyingHandStart
                            ? 'bg-cyan-950/90 text-cyan-100 border-cyan-500/60'
                            : 'bg-emerald-950/90 text-emerald-100 border-emerald-500/60'
                        } ${
                          draggingLine === 'foot' || editingLine === 'foot'
                            ? 'border-white scale-105 ring-2 ring-emerald-400'
                            : isCalibrating
                            ? 'ring-1 ring-emerald-400/50'
                            : ''
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${isFlyingHandStart ? 'bg-cyan-400' : 'bg-emerald-400'}`} />
                        <span>
                          {isFlyingHandStart
                            ? pickLang(lang, 'START ÚSEKU – Ruka (letmý)', 'SEGMENT START – Hand (flying)', 'ABSCHNITT-START – Hand (fliegend)')
                            : pickLang(lang, 'START – Noha', 'START – Foot', 'START – Fuß')}
                        </span>
                        {(isCalibrating || editingLine === 'foot') && (
                          <span className="text-emerald-300 font-black">↕</span>
                        )}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/85 text-emerald-300 font-mono text-[9px] border border-emerald-500/50">
                        Y:{startZoneY}%
                      </span>
                    </div>

                    {editingLine === 'foot' && !isRunning && (
                      <div
                        data-no-gesture="true"
                        onPointerDown={(e) => e.stopPropagation()}
                        onPointerMove={(e) => e.stopPropagation()}
                        onPointerUp={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-950/95 border border-emerald-400/70 shadow-2xl backdrop-blur-md whitespace-nowrap ${
                          startZoneY < 24 ? 'top-full mt-2' : 'bottom-full mb-2'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => updateCalibration('startY', -1)}
                          className="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-black text-sm flex items-center justify-center"
                          title={pickLang(lang, 'Posunout výš (-1%)', 'Move higher (-1%)', 'Höher schieben (-1%)')}
                        >
                          −
                        </button>
                        <span className="px-2 font-mono text-[11px] font-black text-emerald-200 min-w-[44px] text-center">
                          {startZoneY}%
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCalibration('startY', 1)}
                          className="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-black text-sm flex items-center justify-center"
                          title={pickLang(lang, 'Posunout níž (+1%)', 'Move lower (+1%)', 'Tiefer schieben (+1%)')}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            saveCalibrationExplicit();
                            setEditingLine(null);
                            setIsCalibrating(false);
                          }}
                          className="ml-1 px-2.5 h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-[11px] font-bold flex items-center gap-1"
                          title={pickLang(lang, 'Uložit a zavřít', 'Save & close', 'Speichern & schließen')}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Continuous Climber Pose Skeleton & Colored Tracking Dots */}
                {trackedPose.active && (
                  <>
                    {/* Anatomical MediaPipe skeleton or body-axis fallback line */}
                    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                      {trackedPose.skeleton && trackedPose.skeleton.length > 0 ? (
                        trackedPose.skeleton.map((seg, i) => (
                          <line
                            key={i}
                            x1={seg.from.x}
                            y1={seg.from.y}
                            x2={seg.to.x}
                            y2={seg.to.y}
                            stroke="rgba(255,255,255,0.75)"
                            strokeWidth="0.7"
                            strokeLinecap="round"
                          />
                        ))
                      ) : (
                        <>
                          <line
                            x1={trackedPose.hands.x}
                            y1={trackedPose.hands.y}
                            x2={trackedPose.body.x}
                            y2={trackedPose.body.y}
                            stroke="rgba(255,255,255,0.55)"
                            strokeWidth="0.6"
                            strokeDasharray="1.2 1"
                          />
                          <line
                            x1={trackedPose.body.x}
                            y1={trackedPose.body.y}
                            x2={trackedPose.foot.x}
                            y2={trackedPose.foot.y}
                            stroke="rgba(255,255,255,0.55)"
                            strokeWidth="0.6"
                            strokeDasharray="1.2 1"
                          />
                        </>
                      )}
                    </svg>

                    {/* 🔴 Red Dot = Hands (Ruce) */}
                    <div
                      style={{ left: `${trackedPose.hands.x}%`, top: `${trackedPose.hands.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
                    >
                      <div className="w-4 h-4 rounded-full bg-red-500 border-2 border-white shadow-[0_0_12px_rgba(239,68,68,0.95)]" />
                      <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-white text-[9px] font-black shadow">
                        {pickLang(lang, 'Ruka', 'Hand', 'Hand')}
                      </span>
                    </div>

                    {/* 🔵 Blue Dot = Torso/Body (Tělo) — Tap directly to Lock/Unlock Climber! */}
                    <button
                      type="button"
                      data-no-gesture="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (lockedClimber) {
                          unlockClimber();
                        } else {
                          lockOntoPoint(trackedPose.body.x, trackedPose.body.y);
                        }
                      }}
                      style={{ left: `${trackedPose.body.x}%`, top: `${trackedPose.body.y}%` }}
                      className="pointer-events-auto cursor-pointer absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 group/lock"
                      title={
                        lockedClimber
                          ? pickLang(lang, 'Zafixováno (klepnutím odemknete)', 'Locked (tap to unlock)', 'Fixiert (antippen zum Lösen)')
                          : pickLang(lang, 'Klepnutím zafixujete tohoto lezce', 'Tap to lock this climber', 'Antippen zum Fixieren')
                      }
                    >
                      <div
                        className={`w-4 h-4 rounded-full bg-blue-500 border-2 shadow-[0_0_12px_rgba(59,130,246,0.95)] transition-transform group-hover/lock:scale-125 ${
                          lockedClimber ? 'border-emerald-300 ring-4 ring-emerald-400/40' : 'border-white'
                        }`}
                      />
                      <span
                        className={`px-1.5 py-0.5 rounded text-white text-[9px] font-black shadow flex items-center gap-1 ${
                          lockedClimber ? 'bg-emerald-600/95 border border-emerald-300/70' : 'bg-blue-600/90'
                        }`}
                      >
                        {lockedClimber && <Lock className="w-2.5 h-2.5" />}
                        <span>
                          {lockedClimber
                            ? pickLang(lang, 'Zafixováno', 'Locked', 'Fixiert')
                            : pickLang(lang, 'Tělo', 'Body', 'Körper')}
                        </span>
                      </span>
                    </button>

                    {/* 🟢 Green Dot = Foot (Noha) */}
                    <div
                      style={{ left: `${trackedPose.foot.x}%`, top: `${trackedPose.foot.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
                    >
                      <div className="w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow-[0_0_12px_rgba(16,185,129,0.95)]" />
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[9px] font-black shadow">
                        {pickLang(lang, 'Noha', 'Foot', 'Fuß')}
                      </span>
                    </div>
                  </>
                )}

                {/* Other Detected People in Frame — Tap to Switch & Lock */}
                {secondaryPoses.map((pt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-no-gesture="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      lockOntoPoint(pt.x, pt.y);
                    }}
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                    className={`pointer-events-auto cursor-pointer absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 transition-opacity ${
                      lockedClimber && !isPickingClimber ? 'opacity-45 hover:opacity-95' : 'opacity-90 hover:scale-110'
                    }`}
                    title={pickLang(lang, 'Klepnutím přepnete a zafixujete tuto osobu', 'Tap to switch and lock this person', 'Antippen zum Wechseln und Fixieren')}
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-slate-900/80 border-2 border-amber-300 shadow-md" />
                    <span className="px-1.5 py-0.5 rounded bg-slate-900/85 text-amber-200 text-[9px] font-bold border border-amber-300/40">
                      {pickLang(lang, 'Zafixovat', 'Lock', 'Fixieren')}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* High-visibility Chrono Overlay during active climb, countdown, or false start */}
            {(isRunning || elapsedMs > 0 || countdownState !== 'idle' || isFalseStart) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-4 z-20">
                {isFalseStart && !isRunning && (
                  <div className="mb-2 px-4 py-1.5 bg-red-600 text-white font-black text-xs uppercase tracking-wider rounded-full shadow-lg flex items-center gap-1.5 animate-bounce">
                    <AlertTriangle className="w-4 h-4" />
                    <span>
                      {falseStartReason ||
                        (reactionTime === 0
                          ? pickLang(lang, 'ULITÝ START (před pípnutím)', 'FALSE START (before beep)', 'FEHLSTART (vor Signal)')
                          : pickLang(
                              lang,
                              `ULITÝ START (${reactionTime.toFixed(3)}s < 0.100s)`,
                              `FALSE START (${reactionTime.toFixed(3)}s < 0.100s)`,
                              `FEHLSTART (${reactionTime.toFixed(3)}s < 0.100s)`
                            ))}
                    </span>
                  </div>
                )}

                {countdownState === 'armed' && (
                  <div className="mb-2 px-4 py-1.5 bg-emerald-500/90 text-white font-black text-xs uppercase tracking-wider rounded-full shadow-lg animate-pulse">
                    {isAiCameraMode
                      ? isFlyingHandStart
                        ? pickLang(
                            lang,
                            `ČEKÁ SE AŽ RUKA PROLETÍ SPODNÍ LINIÍ (${startZoneY}%)`,
                            `WAITING FOR HAND TO CROSS BOTTOM LINE (${startZoneY}%)`,
                            `WARTE AUF HAND AN UNTERER LINIE (${startZoneY}%)`
                          )
                        : pickLang(
                            lang,
                            `ČEKÁ SE AŽ NOHA PŘEKROČÍ LINII (${startZoneY}%)`,
                            `WAITING FOR FOOT TO CROSS LINE (${startZoneY}%)`,
                            `WARTE AUF FUSS ÜBER LINIE (${startZoneY}%)`
                          )
                      : pickLang(lang, 'SENZOR AKTIVNÍ — ČEKÁ SE NA START', 'SENSOR ARMED — WAITING FOR START', 'SENSOR SCHARF — WARTE AUF START')}
                  </div>
                )}

                {countdownState !== 'idle' && countdownState !== 'started' && countdownState !== 'armed' && (
                  <div className="mb-2 px-5 py-1.5 bg-amber-500 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-widest rounded-full shadow-lg flex items-center gap-2 animate-pulse">
                    <span>
                      {countdownState === 'marks' && pickLang(lang, '🏁 AT YOUR MARKS (NA MÍSTA)', '🏁 AT YOUR MARKS', '🏁 AUF DIE PLÄTZE')}
                      {countdownState === 'ready' && pickLang(lang, '⚡ READY (PŘIPRAVIT SE)', '⚡ READY', '⚡ FERTIG')}
                      {countdownState === 'beeps' && pickLang(lang, '🔊 3... 2... 1... (HLÍDÁM ULITÝ START)', '🔊 3... 2... 1... (FALSE START CHECK)', '🔊 3... 2... 1... (FEHLSTART-PRÜFUNG)')}
                    </span>
                  </div>
                )}

                <div className="font-mono tabular-nums text-6xl sm:text-8xl md:text-9xl font-black text-white drop-shadow-[0_4px_30px_rgba(0,0,0,0.95)] tracking-tight">
                  {formatChrono(elapsedMs)}
                </div>
              </div>
            )}

            {/* Optional Slim Top Calibration Bar ONLY when toolbar Kalibrace is toggled without an active line */}
            {isAiCameraMode && isCalibrating && !editingLine && !isRunning && (
              <div
                data-no-gesture="true"
                onClick={(e) => e.stopPropagation()}
                className="absolute top-2.5 left-2.5 right-2.5 z-30 px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-white/20 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shadow-xl text-[10px]"
              >
                <span className="text-slate-200 font-bold">
                  {pickLang(
                    lang,
                    'Nastavte jen Spodní (Start) a Horní (Cíl) linii · Mezičas se dopočítá sám',
                    'Set only Bottom (Start) & Top (Finish) lines · Splits auto-calculated',
                    'Nur Untere (Start) & Obere (Ziel) Linie setzen · Zwischenzeiten automatisch'
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={resetCategoryCalibration}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                  >
                    {pickLang(lang, 'Výchozí', 'Defaults', 'Standard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveCalibrationExplicit();
                      setIsCalibrating(false);
                      setEditingLine(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>{pickLang(lang, 'Hotovo', 'Done', 'Fertig')}</span>
                  </button>
                </div>
              </div>
            )}

            {isCameraExpanded && finishedRun && !isRunning && (
              <div
                data-no-gesture="true"
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-3 left-3 right-3 z-30 p-3 rounded-2xl bg-slate-950/90 border border-emerald-500/40 backdrop-blur-md space-y-2 shadow-2xl"
              >
                {videoShareFeedback && (
                  <div className="px-2.5 py-1 rounded-xl bg-blue-950/70 border border-blue-400/40 text-blue-200 text-[11px] font-bold text-center">
                    {videoShareFeedback}
                  </div>
                )}
                {isPostRollRecording && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl bg-amber-950/70 border border-amber-400/40 text-amber-200 text-[11px] font-bold">
                    <span className="animate-pulse">
                      🎬 {pickLang(lang, `Nahrávám +${videoTrimMarginSec}s po dohmatu`, `Recording +${videoTrimMarginSec}s post-finish`, `Aufnahme +${videoTrimMarginSec}s nach Ziel`)} ({postRollRemainingSec}s)...
                    </span>
                    <button
                      type="button"
                      onClick={() => finalizePostRollNowRef.current?.()}
                      className="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-black"
                    >
                      {pickLang(lang, 'Ukončit hned', 'Stop now', 'Jetzt beenden')}
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-lg font-mono font-black text-white leading-none flex items-center gap-2">
                        <span>{finishedRun.totalTime.toFixed(3)}s</span>
                        {finishedRun.isFalseStart ? (
                          <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-black">
                            {pickLang(lang, 'ULITÝ START', 'FALSE START', 'FEHLSTART')}
                          </span>
                        ) : (
                          finishedRun.reactionTime > 0 && (
                            <span className="text-[10px] text-amber-300 font-bold">
                              ⚡ {finishedRun.reactionTime.toFixed(3)}s
                            </span>
                          )
                        )}
                      </div>
                      <div className="text-[10px] text-slate-300 font-mono mt-0.5 tabular-nums">
                        {finishedRun.segmentId &&
                        finishedRun.segmentId !== 'full' &&
                        finishedRun.segmentId !== '0_10'
                          ? `${pickLang(lang, 'Úsek:', 'Segment:', 'Abschnitt:')} ${finishedRun.segmentLabel || finishedRun.segmentId}`
                          : ((finishedRun.routeCategory === 'youth_u15' ||
                              finishedRun.routeCategory === 'youth_u13') &&
                              finishedRun.splits.split2 === 0) ||
                            finishedRun.segmentId === '0_10'
                          ? `0–5m: ${finishedRun.splits.split1.toFixed(2)}s · 5–10m: ${finishedRun.splits.split3.toFixed(2)}s`
                          : `${finishedRun.splits.split1.toFixed(2)}s · ${finishedRun.splits.split2.toFixed(2)}s · ${finishedRun.splits.split3.toFixed(2)}s`}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => enqueueRunSaveAndReadyNext('download')}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1"
                      title={pickLang(lang, 'Zařadit video k uložení na pozadí a ihned uvolnit časomíru pro dalšího lezce', 'Queue background video save and ready timer for next climber', 'Video im Hintergrund speichern & Timer für nächsten Kletterer freigeben')}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, 'Uložit', 'Save', 'Speichern')}</span>
                    </button>
                    {recordVideoOnRun && (
                      <button
                        type="button"
                        onClick={() => enqueueRunSaveAndReadyNext('share')}
                        className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1"
                        title={pickLang(lang, 'Připravit video na pozadí pro Disk a ihned uvolnit časomíru', 'Prepare video in background for Drive and unlock timer', 'Video für Drive vorbereiten & Timer freigeben')}
                      >
                        <Cloud className="w-3.5 h-3.5" />
                        <span>{pickLang(lang, 'Disk', 'Drive', 'Drive')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleGestureDelete}
                      className="px-2.5 py-1.5 rounded-xl bg-red-600/85 hover:bg-red-500 text-white flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, 'Smazat', 'Delete', 'Löschen')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGestureRestart}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center gap-1"
                      title={pickLang(lang, 'Nový pokus', 'New attempt', 'Neuer Versuch')}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Fullscreen Cloud Picker Overlay (visible directly inside fullscreen camera) */}
            {isCameraExpanded && showCloudPicker && finishedRun?.videoUrl && (
              <div
                data-no-gesture="true"
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div className="w-full max-w-sm p-4 rounded-2xl bg-slate-900 border border-blue-500/40 space-y-3 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-blue-400" />
                      <span className="font-bold text-xs text-white">
                        {pickLang(lang, 'Odeslat video na Disk', 'Upload video to Drive', 'Video auf Drive hochladen')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCloudPicker(false)}
                      className="p-1 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {pickLang(
                      lang,
                      'Stáhněte video na pozadí a nahrajte ho do svého cloudového úložiště:',
                      'Download the video in the background and upload it to your cloud storage:',
                      'Video im Hintergrund laden und in Ihren Cloud-Speicher hochladen:'
                    )}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <a
                      href="https://drive.google.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-between text-white font-bold"
                    >
                      <span>📁 Google Drive</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                    <a
                      href="https://onedrive.live.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-between text-white font-bold"
                    >
                      <span>☁️ OneDrive</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => void handleDownloadVideoDirect()}
                      className="font-bold text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, 'Stáhnout video do zařízení', 'Download video to device', 'Video auf Gerät laden')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCloudPicker(false)}
                      className="text-slate-400 hover:text-white font-semibold"
                    >
                      {pickLang(lang, 'Hotovo', 'Done', 'Fertig')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Active Segment Banner when measuring a Training Segment (swipe sideways or tap X to hide) */}
          {isSegmentTraining && dismissedSegmentId !== activeSegment.segmentId && (
            <SwipeDismissible onDismiss={() => setDismissedSegmentId(activeSegment.segmentId)}>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-800 text-xs">
                <div className="flex items-center gap-2 text-blue-900 dark:text-blue-200 font-bold">
                  <Target className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    {activeSegment.label} · {isFlyingHandStart ? pickLang(lang, 'Ruka', 'Hand', 'Hand') : pickLang(lang, 'Noha', 'Foot', 'Fuß')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextHeadphone = !activeSegment.headphoneStart;
                      const next = { ...activeSegment, headphoneStart: nextHeadphone };
                      saveWallSegmentConfig(next);
                      onWallSegmentChange?.(next);
                      if (nextHeadphone) {
                        startHeadphoneRemoteControl({
                          title: pickLang(
                            lang,
                            `Fifteen · Úsek ${activeSegment.label}`,
                            `Fifteen · Segment ${activeSegment.label}`,
                            `Fifteen · Abschnitt ${activeSegment.label}`
                          ),
                          artist: pickLang(lang, 'Klepněte na sluchátko pro START', 'Click headphone button to START', 'Kopfhörer-Taste für START drücken'),
                          onPrimary: () => {
                            triggerSoloStartRef.current(false);
                          },
                        });
                      }
                    }}
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                      activeSegment.headphoneStart
                        ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60'
                    }`}
                    title={pickLang(lang, 'Přepnout startování kliknutím na sluchátko', 'Toggle headphone-click start', 'Kopfhörer-Start umschalten')}
                  >
                    <Headphones className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Sluchátko', 'Headphone', 'Kopfhörer')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveWallSegmentConfig(DEFAULT_WALL_SEGMENT_CONFIG);
                      onWallSegmentChange?.(DEFAULT_WALL_SEGMENT_CONFIG);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 text-[11px] font-bold hover:bg-blue-100 dark:hover:bg-blue-900/60"
                  >
                    {pickLang(lang, 'Celá stěna', 'Full wall', 'Ganze Wand')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedSegmentId(activeSegment.segmentId)}
                    aria-label={pickLang(lang, 'Zavřít', 'Close', 'Schließen')}
                    title={pickLang(lang, 'Skrýt lištu (nebo potáhněte do strany)', 'Hide bar (or swipe sideways)', 'Ausblenden (oder zur Seite wischen)')}
                    className="p-1 rounded-lg text-blue-500 hover:text-blue-700 dark:text-blue-300 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </SwipeDismissible>
          )}

          {/* Helper Banner OUTSIDE the video frame (swipe sideways or tap X to close) */}
          {!isCameraExpanded && showTimerHints && !dismissedHintsForSession && (
            <SwipeDismissible onDismiss={dismissTimerHintsBanner}>
              <div className="relative flex flex-col gap-1.5 p-3 pr-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={dismissTimerHintsBanner}
                  aria-label={pickLang(lang, 'Zavřít nápovědu', 'Close hints', 'Hinweise schließen')}
                  title={pickLang(lang, 'Zavřít (nebo potáhněte do strany)', 'Close (or swipe sideways)', 'Schließen (oder zur Seite wischen)')}
                  className="absolute top-2 right-2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {isAiCameraMode
                        ? `${
                            isFlyingHandStart
                              ? pickLang(lang, '🔵 Start úseku – Ruka', '🔵 Segment Start – Hand', '🔵 Abschnitt-Start – Hand')
                              : pickLang(lang, '🟢 Start', '🟢 Start', '🟢 Start')
                          } (${startZoneY}%) → ${
                            hasSplit2Gate
                              ? `5m (${split1ZoneY}%) → 10m (${split2ZoneY}%) → `
                              : hasSplit1Gate
                              ? `🔵 5m (${split1ZoneY}%) → `
                              : ''
                          }${pickLang(lang, '🔴 Cíl', '🔴 Finish', '🔴 Ziel')} (${finishZoneY}%) · ${pickLang(
                            lang,
                            'Podržením Spodní/Horní linie ji upravíte',
                            'Long-press Bottom/Top line to adjust',
                            'Untere/Obere Linie gedrückt halten zum Anpassen'
                          )}${ifscStartWithCamera && !isFlyingHandStart ? pickLang(lang, ' · IFSC ZAP', ' · IFSC ON', ' · IFSC AN') : ''}`
                        : pickLang(
                            lang,
                            'Kamera nahrává video výlezu. Klepnutím na displej spustíte nebo zastavíte časomíru.',
                            'Camera records the climb. Tap screen to start or stop timer.',
                            'Kamera nimmt den Lauf auf. Zum Starten/Stoppen Display antippen.'
                          )}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {isAiCameraMode ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {poseEngineState === 'mediapipe'
                          ? pickLang(lang, '● AI Kostra (MediaPipe: Noha / Tělo / Ruka)', '● AI Skeleton (MediaPipe: Foot / Body / Hand)', '● KI-Skelett (MediaPipe: Fuß / Körper / Hand)')
                          : poseEngineState === 'loading'
                          ? pickLang(lang, '● Načítám AI rozpoznávání postavy...', '● Loading AI pose detection...', '● Lade KI-Pose-Erkennung...')
                          : pickLang(lang, '● Záložní detekce pohybu', '● Fallback motion tracking', '● Fallback-Bewegungserkennung')}
                      </span>
                    ) : (
                      <span>{pickLang(lang, 'Pouze videozáznam bez AI detekce', 'Video recording only (no AI tracking)', 'Nur Videoaufnahme ohne KI-Tracking')}</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                  <span>{pickLang(lang, 'Gesta jen v režimu Celý displej:', 'Fullscreen gestures only:', 'Gesten nur im Vollbild:')}</span>
                  <span>{pickLang(lang, '← Doleva: Uložit', '← Left: Save', '← Links: Speichern')}</span>
                  <span>{pickLang(lang, '2× → Dvěma prsty doprava: Smazat', '2× → Two fingers right: Delete', '2× → Zwei Finger rechts: Löschen')}</span>
                  <span>{pickLang(lang, '↑ Nahoru: Restart', '↑ Up: Restart', '↑ Hoch: Neustart')}</span>
                  <span>{pickLang(lang, '↓ Dolů: Zpět', '↓ Down: Back', '↓ Runter: Zurück')}</span>
                </div>
              </div>
            </SwipeDismissible>
          )}
        </div>
      ) : startMode === 'manual_entry' ? (
        /* INLINE MANUAL TIME ENTRY CARD (bound to active climber + selected wall length) */
        <form
          onSubmit={handleSaveManualEntry}
          className="relative rounded-3xl bg-slate-950 text-white p-4 sm:p-6 border border-slate-800 shadow-2xl space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-300">
              <Edit3 className="w-3.5 h-3.5 text-red-500" />
              <span>{pickLang(lang, 'Ruční zápis času', 'Manual time entry', 'Manuelle Zeiteingabe')}</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-black">
              <span className="px-2 py-0.5 rounded-lg bg-red-600/20 text-red-300 border border-red-500/30">
                {routeDef.heightMeters.toFixed(0)}m
                {currentCategory === 'youth_u15' ? ' U15' : currentCategory === 'youth_u13' ? ' U13' : ''}
              </span>
              {isSegmentTraining && (
                <span className="px-2 py-0.5 rounded-lg bg-blue-600/20 text-blue-300 border border-blue-500/30">
                  {activeSegment.label}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400 block text-center uppercase tracking-wider">
              {pickLang(lang, 'Naměřený čas (sekundy)', 'Measured time (seconds)', 'Gemessene Zeit (Sekunden)')}
            </label>
            <div className="relative max-w-xs mx-auto">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={manualEntryTime}
                onChange={(e) => setManualEntryTime(e.target.value)}
                placeholder="6.420"
                className="w-full py-3 px-4 pr-10 rounded-2xl bg-slate-900 border border-slate-700 focus:border-red-500 text-center font-mono tabular-nums text-4xl sm:text-5xl font-black text-white outline-none transition-colors"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono font-bold text-lg text-slate-500 pointer-events-none">
                s
              </span>
            </div>
          </div>

          {/* Compact optional controls row */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
            {(hasSplit1Gate || hasSplit2Gate) && (
              <button
                type="button"
                onClick={() => setManualEntryShowSplits((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl border font-bold transition-colors ${
                  manualEntryShowSplits
                    ? 'bg-slate-800 border-slate-600 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {manualEntryShowSplits
                  ? pickLang(lang, 'Skrýt mezičasy', 'Hide splits', 'Zwischenzeiten ausblenden')
                  : pickLang(lang, '+ Mezičasy', '+ Splits', '+ Zwischenzeiten')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setManualEntryFalseStart((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl border font-bold transition-colors ${
                manualEntryFalseStart
                  ? 'bg-red-600/25 border-red-500 text-red-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {pickLang(lang, 'Ulitý start', 'False start', 'Fehlstart')}
            </button>
          </div>

          {manualEntryShowSplits && (hasSplit1Gate || hasSplit2Gate) && (
            <div className={`grid gap-2 max-w-sm mx-auto ${hasSplit2Gate ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {hasSplit1Gate && (
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1">
                    {pickLang(lang, 'Mezičas 5m (s)', '5m split (s)', '5m Zwischenzeit (s)')}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={manualEntrySplit1}
                    onChange={(e) => setManualEntrySplit1(e.target.value)}
                    placeholder="2.05"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-red-500 font-mono text-sm font-bold text-white outline-none"
                  />
                </div>
              )}
              {hasSplit2Gate && (
                <div>
                  <label className="text-[10px] font-bold text-slate-400 block mb-1">
                    {pickLang(lang, 'Úsek 5–10m (s)', '5–10m split (s)', '5–10m Abschnitt (s)')}
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={manualEntrySplit2}
                    onChange={(e) => setManualEntrySplit2(e.target.value)}
                    placeholder="2.18"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-red-500 font-mono text-sm font-bold text-white outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <div className="max-w-sm mx-auto">
            <input
              type="text"
              value={manualEntryNote}
              onChange={(e) => setManualEntryNote(e.target.value)}
              placeholder={pickLang(lang, 'Poznámka / závody (volitelné)...', 'Note / event (optional)...', 'Notiz / Wettkampf (optional)...')}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-slate-600 text-xs text-slate-200 placeholder:text-slate-500 outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!manualEntryTime.trim()}
            className="w-full max-w-sm mx-auto min-h-[52px] px-6 py-3 bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white font-black text-base rounded-2xl shadow-lg shadow-red-600/25 transition-all flex items-center justify-center gap-2"
          >
            <Check className="w-5 h-5" />
            <span>{pickLang(lang, 'Uložit čas', 'Save time', 'Zeit speichern')}</span>
          </button>
        </form>
      ) : (
        /* SLEEK DIGITAL CHRONO CARD WITH TAP-TO-START */
        <div
          onClick={handleScreenTapAction}
          className="relative rounded-3xl bg-slate-950 text-white p-4 sm:p-8 border border-slate-800 hover:border-red-500/50 shadow-2xl text-center select-none overflow-hidden cursor-pointer transition-all active:scale-[0.99]"
        >
          {/* False Start Warning Banner */}
          {isFalseStart && (
            <div className="mb-2 inline-flex items-center gap-2 px-3 py-1 bg-red-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-full shadow-lg animate-bounce">
              <AlertTriangle className="w-4 h-4" />
              <span>
                {falseStartReason ||
                  (reactionTime === 0
                    ? pickLang(lang, 'Ulitý start (před pípnutím)', 'False start (before beep)', 'Fehlstart (vor Signal)')
                    : pickLang(
                        lang,
                        `Ulitý start (${reactionTime.toFixed(3)}s < 0.100s)`,
                        `False start (${reactionTime.toFixed(3)}s < 0.100s)`,
                        `Fehlstart (${reactionTime.toFixed(3)}s < 0.100s)`
                      ))}
              </span>
            </div>
          )}

          {/* Armed Indicator */}
          {countdownState === 'armed' && (
            <div className="mb-2 inline-flex items-center gap-2 px-3.5 py-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 font-bold text-xs uppercase tracking-wider rounded-full animate-pulse shadow-md">
              <Radio className="w-4 h-4 text-emerald-400" />
              <span>
                {pickLang(lang, 'Čeká se na startovní pohyb / zvuk...', 'Waiting for start motion / sound...', 'Warte auf Startbewegung / Ton...')}
              </span>
            </div>
          )}

          {countdownState !== 'idle' && countdownState !== 'started' && countdownState !== 'armed' && (
            <div className="mb-2 inline-flex items-center gap-2 px-4 py-1.5 bg-amber-500 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider rounded-full shadow-md animate-pulse">
              <span>
                {countdownState === 'marks' && pickLang(lang, '🏁 AT YOUR MARKS (NA MÍSTA)', '🏁 AT YOUR MARKS', '🏁 AUF DIE PLÄTZE')}
                {countdownState === 'ready' && pickLang(lang, '⚡ READY (PŘIPRAVIT SE)', '⚡ READY', '⚡ FERTIG')}
                {countdownState === 'beeps' && '🔊 3... 2... 1...'}
              </span>
            </div>
          )}

          {/* Big Crisp Chrono Numbers */}
          <div className="my-1 sm:my-3">
            <div className="font-mono tabular-nums text-5xl xs:text-6xl sm:text-8xl md:text-9xl font-black tracking-tight text-white drop-shadow-[0_4px_24px_rgba(239,68,68,0.3)]">
              {formatChrono(elapsedMs)}
            </div>
            <div className="text-[10px] sm:text-[11px] font-mono tracking-widest text-slate-400 uppercase mt-1">
              {isRunning ? pickLang(lang, 'MĚŘENÍ BĚŽÍ', 'TIMING RUNNING', 'ZEITNAHME LÄUFT') : `${routeDef.heightMeters.toFixed(0)}m Speed Chrono`}
            </div>
          </div>
        </div>
      )}

      {/* Split Gates Bar — shown ONLY during live non-AI manual runs so idle/AI screen needs zero scrolling */}
      {isRunning && !isAiCameraMode && (
        <div
          className={`grid gap-2 max-w-md mx-auto text-left ${
            hasSplit2Gate ? 'grid-cols-3' : hasSplit1Gate ? 'grid-cols-2' : 'grid-cols-1 max-w-xs'
          }`}
        >
          {hasSplit1Gate && (
            <button
              onClick={() => recordSplit(1)}
              disabled={!isRunning || split1Time !== null}
              className={`min-h-[50px] p-2.5 rounded-2xl border transition-all flex flex-col justify-center ${
                split1Time
                  ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 active:scale-95 text-slate-200'
              }`}
            >
              <span className="text-[10px] font-bold text-slate-400">
                {hasSplit2Gate
                  ? pickLang(lang, '1. MEZIČAS (5m)', '1st SPLIT (5m)', '1. ZWISCHENZEIT (5m)')
                  : pickLang(lang, 'MEZIČAS (5m)', 'SPLIT (5m)', 'ZWISCHENZEIT (5m)')}
              </span>
              <span className="text-base font-mono font-bold tabular-nums">
                {split1Time ? `${split1Time.toFixed(2)}s` : pickLang(lang, 'Zapsat', 'Record', 'Erfassen')}
              </span>
            </button>
          )}

          {hasSplit2Gate && (
            <button
              onClick={() => recordSplit(2)}
              disabled={!isRunning || split2Time !== null}
              className={`min-h-[50px] p-2.5 rounded-2xl border transition-all flex flex-col justify-center ${
                split2Time
                  ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-300'
                  : split1Time
                  ? 'bg-slate-900 border-slate-700 active:scale-95 text-slate-200'
                  : 'bg-slate-900/40 border-slate-800 text-slate-600'
              }`}
            >
              <span className="text-[10px] font-bold text-slate-400">
                {pickLang(lang, '2. MEZIČAS (10m)', '2nd SPLIT (10m)', '2. ZWISCHENZEIT (10m)')}
              </span>
              <span className="text-base font-mono font-bold tabular-nums">
                {split2Time ? `${split2Time.toFixed(2)}s` : pickLang(lang, 'Zapsat', 'Record', 'Erfassen')}
              </span>
            </button>
          )}

          <button
            onClick={stopTimer}
            className="min-h-[50px] p-2.5 rounded-2xl border transition-all flex flex-col justify-center bg-red-600/40 border-red-500 text-white animate-pulse"
          >
            <span className="text-[10px] font-bold text-slate-300">
              {isSegmentTraining
                ? `${pickLang(lang, 'DOHMAT', 'FINISH', 'ZIEL')} (${activeSegment.label})`
                : `${pickLang(lang, 'DOHMAT', 'FINISH', 'ZIEL')} (${routeDef.heightMeters.toFixed(0)}m)`}
            </span>
            <span className="text-base font-mono font-bold">STOP!</span>
          </button>
        </div>
      )}

      {/* Primary Action Buttons (hidden in manual time entry mode since it has its own Save button) */}
      {(startMode !== 'manual_entry' || cameraActive) && (
      <div className="flex items-center justify-center gap-2 pt-1">
        {!isRunning ? (
          startMode === 'camera_motion' || startMode === 'sound_trigger' ? (
            <button
              onClick={handleArmSensorStart}
              className={`flex-1 sm:flex-none min-h-[56px] sm:min-w-[220px] px-6 py-3 font-black text-base rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 ${
                countdownState === 'armed' ||
                countdownState === 'marks' ||
                countdownState === 'ready' ||
                countdownState === 'beeps'
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-red-600 hover:bg-red-500 text-white'
              }`}
            >
              {countdownState === 'armed' ||
              countdownState === 'marks' ||
              countdownState === 'ready' ||
              countdownState === 'beeps' ? (
                <>
                  <Square className="w-5 h-5 fill-current" />
                  <span>
                    {countdownState === 'armed'
                      ? pickLang(lang, 'Zrušit hlídání', 'Disarm sensor', 'Sensor ausschalten')
                      : pickLang(lang, 'Zrušit odpočet', 'Cancel countdown', 'Countdown abbrechen')}
                  </span>
                </>
              ) : startMode === 'camera_motion' && ifscStartWithCamera ? (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  <span>Start (IFSC + AI)</span>
                </>
              ) : (
                <>
                  <Radio className="w-5 h-5" />
                  <span>{pickLang(lang, 'Aktivovat senzor', 'Arm sensor', 'Sensor scharfstellen')}</span>
                </>
              )}
            </button>
          ) : (
            <button
              onClick={startMode === 'ifsc_countdown' ? triggerIFSCCountdown : () => startTimerNow(0.138)}
              disabled={countdownState !== 'idle' && countdownState !== 'started'}
              className="flex-1 sm:flex-none min-h-[56px] sm:min-w-[220px] px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-black text-base rounded-2xl shadow-lg shadow-red-600/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>{startMode === 'ifsc_countdown' ? pickLang(lang, 'Start (Odpočet)', 'Start (Countdown)', 'Start (Countdown)') : 'Start'}</span>
            </button>
          )
        ) : (
          <button
            onClick={stopTimer}
            className="flex-1 sm:flex-none min-h-[56px] sm:min-w-[220px] px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2"
          >
            <Square className="w-5 h-5 fill-current" />
            <span>{pickLang(lang, 'Dohmat (Cíl)', 'Finish (Pad)', 'Ziel (Anschlag)')}</span>
          </button>
        )}

        <button
          onClick={resetTimer}
          title={pickLang(lang, 'Reset stopek', 'Reset timer', 'Timer zurücksetzen')}
          className="min-h-[56px] min-w-[56px] px-3 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-2xl border border-slate-800 transition-colors flex items-center justify-center active:scale-95"
        >
          <RotateCcw className="w-5 h-5" />
        </button>
      </div>
      )}

      {/* Completed Run Result Card (swipe sideways or tap X to tuck away without deleting from logbook) */}
      {finishedRun && (
        <SwipeDismissible onDismiss={() => setFinishedRun(null)}>
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-3.5 animate-in fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              <span className="text-xl sm:text-2xl font-mono font-black text-slate-950 dark:text-white">
                {finishedRun.totalTime.toFixed(3)}s
              </span>
              <span className="text-xs font-bold text-slate-500">
                ·{' '}
                {finishedRun.routeCategory === 'adults_15m'
                  ? pickLang(lang, '15m Dospělí', '15m Adults', '15m Erwachsene')
                  : finishedRun.routeCategory === 'youth_u15'
                  ? '10m U15'
                  : '10m U13'}
                {finishedRun.segmentId && finishedRun.segmentId !== 'full'
                  ? ` · ${pickLang(lang, 'Úsek', 'Segment', 'Abschnitt')} ${finishedRun.segmentLabel || finishedRun.segmentId}`
                  : ''}
              </span>
              {finishedRun.isFalseStart ? (
                <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-black">
                  🚨 {pickLang(lang, 'ULITÝ START', 'FALSE START', 'FEHLSTART')}
                </span>
              ) : (
                finishedRun.reactionTime > 0 && (
                  <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                    · ⚡ {pickLang(lang, 'Reakce', 'Reaction', 'Reaktion')} {finishedRun.reactionTime.toFixed(3)}s
                  </span>
                )
              )}
              {finishedRun.isPersonalBest && !finishedRun.isFalseStart && (
                <span className="text-xs font-black text-amber-600 dark:text-amber-400">
                  ·{' '}
                  {finishedRun.segmentId && finishedRun.segmentId !== 'full'
                    ? pickLang(lang, 'Úsek PB!', 'Segment PB!', 'Abschnitt PB!')
                    : pickLang(lang, 'Nový PB!', 'New PB!', 'Neuer PB!')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {showDeleteRunConfirm ? (
                <div className="flex items-center gap-1.5 p-1 bg-red-50 dark:bg-red-950/60 rounded-xl border border-red-200 dark:border-red-900">
                  <span className="text-[11px] text-red-600 dark:text-red-300 px-1 font-bold">
                    {pickLang(lang, 'Smazat tento pokus?', 'Delete this run?', 'Diesen Lauf löschen?')}
                  </span>
                  <button
                    type="button"
                    onClick={handleDeleteRunAttempt}
                    className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold shadow-sm transition-colors"
                  >
                    {pickLang(lang, 'Ano, smazat', 'Yes, delete', 'Ja, löschen')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteRunConfirm(false)}
                    className="px-2 py-1 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 rounded-lg text-[11px] transition-colors"
                  >
                    {pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleReadyNextAttempt}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition-all flex items-center gap-1"
                    title={pickLang(lang, 'Připravit časomíru pro další pokus / lezce', 'Ready timer for next attempt / climber', 'Bereit für nächsten Versuch / Kletterer')}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      {autoAdvanceClimber && climberProfiles.length > 1
                        ? pickLang(lang, 'Další lezec', 'Next climber', 'Nächster')
                        : pickLang(lang, 'Další pokus', 'Next run', 'Nächster Lauf')}
                    </span>
                  </button>
                  <button
                    onClick={() => setShowDeleteRunConfirm(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-red-600 hover:border-red-300 dark:hover:border-red-800 text-xs font-bold transition-all flex items-center gap-1"
                    title={pickLang(lang, 'Smazat tento naměřený pokus', 'Delete this recorded run', 'Diesen Lauf löschen')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{pickLang(lang, 'Smazat pokus', 'Delete run', 'Lauf löschen')}</span>
                  </button>
                  <button
                    onClick={() => onOpenAnalysis(finishedRun)}
                    className="min-h-[38px] px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{pickLang(lang, 'Rozbor', 'Analysis', 'Analyse')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFinishedRun(null)}
                    aria-label={pickLang(lang, 'Skrýt výsledek', 'Close result', 'Ergebnis schließen')}
                    title={pickLang(lang, 'Zavřít kartu (zůstává v Deníku · nebo potáhněte do strany)', 'Close card (stays in Logbook · or swipe sideways)', 'Karte schließen (bleibt im Logbuch)')}
                    className="min-h-[38px] w-9 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {(() => {
            const runIsYouth =
              finishedRun.routeCategory === 'youth_u15' || finishedRun.routeCategory === 'youth_u13';
            const runIsSegment = Boolean(finishedRun.segmentId && finishedRun.segmentId !== 'full');
            const isSingleMidSplit =
              (runIsYouth && finishedRun.splits.split2 === 0) || finishedRun.segmentId === '0_10';

            if (runIsSegment && finishedRun.segmentId !== '0_10') {
              return (
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-bold">
                    {pickLang(lang, 'Úsek:', 'Segment:', 'Abschnitt:')} {finishedRun.segmentLabel || finishedRun.segmentId}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {finishedRun.totalTime.toFixed(3)}s
                  </span>
                </div>
              );
            }

            if (isSingleMidSplit) {
              return (
                <div className="grid grid-cols-2 gap-2 p-2 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-100 dark:border-slate-800 text-center text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold">0–5m</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 block">
                      {finishedRun.splits.split1.toFixed(2)}s
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold">5–10m</span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 block">
                      {finishedRun.splits.split3.toFixed(2)}s
                    </span>
                  </div>
                </div>
              );
            }

            return (
              <div className="grid grid-cols-3 gap-2 p-2 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-100 dark:border-slate-800 text-center text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">0–5m</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 block">
                    {finishedRun.splits.split1.toFixed(2)}s
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">5–10m</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 block">
                    {finishedRun.splits.split2.toFixed(2)}s
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">10–15m</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 block">
                    {finishedRun.splits.split3.toFixed(2)}s
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Post-Roll Recording Banner while post-roll finish buffer captures */}
          {isPostRollRecording && !finishedRun.videoUrl && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center justify-between gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                <span className="animate-pulse">
                  🎬 {pickLang(lang, `Dokončuji +${videoTrimMarginSec}s videozáznamu po dohmatu`, `Finishing +${videoTrimMarginSec}s post-finish video`, `Schließe +${videoTrimMarginSec}s Video nach Ziel ab`)} ({postRollRemainingSec}s)...
                </span>
                <button
                  type="button"
                  onClick={() => finalizePostRollNowRef.current?.()}
                  className="px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-[11px] font-black"
                >
                  {pickLang(lang, 'Ukončit hned', 'Stop now', 'Jetzt beenden')}
                </button>
              </div>
            </div>
          )}

          {/* Integrated Recorded Video Controls & Collapsible Player (collapsed by default to avoid mobile scroll) */}
          {finishedRun.videoUrl && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setShowRunVideo((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-[11px] font-bold transition-colors ${
                    showRunVideo
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>
                    {showRunVideo
                      ? pickLang(lang, 'Skrýt video', 'Hide video', 'Video ausblenden')
                      : pickLang(lang, 'Přehrát video', 'Play video', 'Video abspielen')}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showRunVideo ? 'rotate-180' : ''}`} />
                </button>

                {showDeleteVideoConfirm ? (
                  <div className="flex items-center gap-1.5 p-1 bg-red-50 dark:bg-red-950/60 rounded-xl border border-red-200 dark:border-red-900">
                    <span className="text-[11px] text-red-600 dark:text-red-300 px-1 font-bold">
                      {pickLang(lang, 'Smazat video?', 'Delete video?', 'Video löschen?')}
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteVideo}
                      className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold shadow-sm transition-colors"
                    >
                      {pickLang(lang, 'Ano, smazat', 'Yes, delete', 'Ja, löschen')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDeleteVideoConfirm(false)}
                      className="px-2 py-1 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 rounded-lg text-[11px] transition-colors"
                    >
                      {pickLang(lang, 'Zrušit', 'Cancel', 'Abbrechen')}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => enqueueRunSaveAndReadyNext('download')}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors flex items-center gap-1 text-[11px] font-bold"
                      title={pickLang(lang, 'Uložit video na pozadí do zařízení a uvolnit časomíru pro dalšího lezce', 'Save video to device in background and ready timer for next climber', 'Video im Hintergrund aufs Gerät speichern & Timer freigeben')}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{pickLang(lang, 'Uložit', 'Save', 'Speichern')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => enqueueRunSaveAndReadyNext('share')}
                      className="px-2.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors flex items-center gap-1 text-[11px] font-bold"
                      title={pickLang(lang, 'Připravit na pozadí a sdílet na Google Disk či OneDrive', 'Prepare in background and share to Google Drive or OneDrive', 'Im Hintergrund vorbereiten & auf Drive / OneDrive teilen')}
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Disk</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowDeleteVideoConfirm(true)}
                      className="px-2 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors flex items-center gap-1 text-[11px] font-bold"
                      title={pickLang(lang, 'Smazat nahrané video', 'Delete recorded video', 'Aufgenommenes Video löschen')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {videoShareFeedback && (
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold text-center animate-in fade-in">
                  {videoShareFeedback}
                </div>
              )}

              {showRunVideo && (
                <div className="space-y-2.5 animate-in fade-in">

              <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-slate-800">
                <video
                  ref={playbackVideoRef}
                  src={finishedRun.videoUrl}
                  controls
                  playsInline
                  onLoadedMetadata={() => {
                    const vid = playbackVideoRef.current;
                    const tMeta =
                      finishedRun.videoTiming || recordedPoseDataMapRef.current.get(finishedRun.id)?.timing;
                    if (vid && tMeta && tMeta.preRollStartSec > 0.12) {
                      try {
                        vid.currentTime = tMeta.preRollStartSec;
                        setPlaybackVideoSec(tMeta.preRollStartSec);
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  onPlay={() => {
                    const vid = playbackVideoRef.current;
                    const tMeta =
                      finishedRun.videoTiming || recordedPoseDataMapRef.current.get(finishedRun.id)?.timing;
                    if (vid && tMeta && vid.currentTime < tMeta.preRollStartSec - 0.15) {
                      try {
                        vid.currentTime = tMeta.preRollStartSec;
                      } catch {
                        // ignore
                      }
                    }
                    setIsPlaybackPlaying(true);
                  }}
                  onPause={() => {
                    setIsPlaybackPlaying(false);
                    if (playbackVideoRef.current) {
                      setPlaybackVideoSec(playbackVideoRef.current.currentTime);
                    }
                  }}
                  onEnded={() => {
                    setIsPlaybackPlaying(false);
                    const tMeta =
                      finishedRun.videoTiming || recordedPoseDataMapRef.current.get(finishedRun.id)?.timing;
                    setPlaybackVideoSec(tMeta ? tMeta.postRollEndSec : finishedRun.totalTime);
                  }}
                  onTimeUpdate={() => {
                    const vid = playbackVideoRef.current;
                    if (!vid) return;
                    const tMeta =
                      finishedRun.videoTiming || recordedPoseDataMapRef.current.get(finishedRun.id)?.timing;
                    if (tMeta && vid.currentTime >= tMeta.postRollEndSec && !vid.paused) {
                      vid.pause();
                      setIsPlaybackPlaying(false);
                    }
                    setPlaybackVideoSec(vid.currentTime);
                  }}
                  onSeeked={() => {
                    if (playbackVideoRef.current) {
                      setPlaybackVideoSec(playbackVideoRef.current.currentTime);
                    }
                  }}
                  className="w-full h-full object-contain"
                />

                {/* Optional Live Preview of AI Pose Tracking (Hands/Body/Foot + Skeleton) */}
                {includePoseInVideo &&
                  (() => {
                    const mem = recordedPoseDataMapRef.current.get(finishedRun.id);
                    const timeline = finishedRun.poseTimeline || mem?.poseTimeline;
                    const sample = findPoseSampleAtTime(timeline, playbackVideoSec);
                    if (!sample) return null;
                    return (
                      <div className="pointer-events-none absolute inset-0">
                        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                          {sample.skeleton?.map((seg, i) => (
                            <line
                              key={i}
                              x1={seg.from.x}
                              y1={seg.from.y}
                              x2={seg.to.x}
                              y2={seg.to.y}
                              stroke="rgba(255,255,255,0.75)"
                              strokeWidth="0.7"
                              strokeLinecap="round"
                            />
                          ))}
                        </svg>
                        <div
                          style={{ left: `${sample.hands.x}%`, top: `${sample.hands.y}%` }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
                        >
                          <div className="w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white shadow" />
                          <span className="px-1 py-0.5 rounded bg-red-600/90 text-white text-[9px] font-black">
                            {pickLang(lang, 'Ruka', 'Hand', 'Hand')}
                          </span>
                        </div>
                        <div
                          style={{ left: `${sample.body.x}%`, top: `${sample.body.y}%` }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
                        >
                          <div className="w-3.5 h-3.5 rounded-full bg-blue-500 border-2 border-white shadow" />
                          <span className="px-1 py-0.5 rounded bg-blue-600/90 text-white text-[9px] font-black">
                            {pickLang(lang, 'Tělo', 'Body', 'Körper')}
                          </span>
                        </div>
                        <div
                          style={{ left: `${sample.foot.x}%`, top: `${sample.foot.y}%` }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
                        >
                          <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white shadow" />
                          <span className="px-1 py-0.5 rounded bg-emerald-600/90 text-white text-[9px] font-black">
                            {pickLang(lang, 'Noha', 'Foot', 'Fuß')}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                {/* Top-right Live Running / Final Chrono Overlay (respects videoTimeMode setting) */}
                {videoTimeMode !== 'none' &&
                  (() => {
                    const vid = playbackVideoRef.current;
                    const tMeta =
                      finishedRun.videoTiming || recordedPoseDataMapRef.current.get(finishedRun.id)?.timing;
                    let displaySec = finishedRun.totalTime;
                    let isPreStart = false;
                    let isAtFinish = true;

                    if (videoTimeMode === 'running') {
                      if (tMeta) {
                        const showLive = isPlaybackPlaying || playbackVideoSec > tMeta.preRollStartSec + 0.01;
                        if (!showLive || playbackVideoSec >= tMeta.climbEndSec) {
                          displaySec = finishedRun.totalTime;
                          isAtFinish = true;
                        } else if (playbackVideoSec < tMeta.climbStartSec) {
                          displaySec = 0;
                          isPreStart = true;
                          isAtFinish = false;
                        } else {
                          const span = Math.max(0.05, tMeta.climbEndSec - tMeta.climbStartSec);
                          displaySec = Math.min(
                            finishedRun.totalTime,
                            Math.max(0, ((playbackVideoSec - tMeta.climbStartSec) / span) * finishedRun.totalTime)
                          );
                          isAtFinish = displaySec >= finishedRun.totalTime - 0.012;
                        }
                      } else {
                        const vidDur = vid?.duration;
                        let mappedSec = playbackVideoSec;
                        if (vidDur && Number.isFinite(vidDur) && vidDur > 0.25 && vidDur < finishedRun.totalTime) {
                          mappedSec = (playbackVideoSec / vidDur) * finishedRun.totalTime;
                        }
                        const showLiveRunning = isPlaybackPlaying || (playbackVideoSec > 0.01 && !vid?.ended);
                        displaySec = showLiveRunning
                          ? Math.min(finishedRun.totalTime, Math.max(0, mappedSec))
                          : finishedRun.totalTime;
                        isAtFinish = !showLiveRunning || displaySec >= finishedRun.totalTime - 0.012;
                      }
                    }

                    const formatted = `${Math.floor(displaySec)
                      .toString()
                      .padStart(2, '0')}.${Math.floor((displaySec % 1) * 1000)
                      .toString()
                      .padStart(3, '0')} s`;

                    return (
                      <div
                        className={`pointer-events-none absolute top-3 right-3 px-2.5 py-1.5 rounded-xl bg-slate-950/85 border border-l-4 shadow-lg backdrop-blur-sm ${
                          isAtFinish
                            ? 'border-emerald-400/50 border-l-emerald-500'
                            : isPreStart
                            ? 'border-amber-400/50 border-l-amber-500'
                            : 'border-white/20 border-l-red-500'
                        }`}
                      >
                        <div
                          className={`text-[9px] font-bold uppercase tracking-wider leading-tight ${
                            isAtFinish
                              ? 'text-emerald-300'
                              : isPreStart
                              ? 'text-amber-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {(finishedRun.climberName || pickLang(lang, 'LEZEC', 'CLIMBER', 'KLETTERER')).toUpperCase()} ·{' '}
                          {finishedRun.routeCategory === 'adults_15m'
                            ? '15m'
                            : finishedRun.routeCategory === 'youth_u15'
                            ? '10m U15'
                            : '10m U13'}
                          {isAtFinish ? ` · ${pickLang(lang, 'CÍL', 'FINISH', 'ZIEL')}` : isPreStart ? ' · START' : ''}
                        </div>
                        <div className="text-lg sm:text-xl font-mono font-black text-white tabular-nums leading-tight">
                          {formatted}
                        </div>
                      </div>
                    );
                  })()}
              </div>

              {/* Slow Motion Speed & Frame-by-Frame Stepping Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleStepVideoFrame(-1)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors"
                    title={pickLang(lang, 'O 1 snímek zpět', 'Step 1 frame back', '1 Bild zurück')}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>-1 {pickLang(lang, 'snímek', 'frame', 'Bild')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepVideoFrame(1)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors"
                    title={pickLang(lang, 'O 1 snímek vpřed', 'Step 1 frame forward', '1 Bild vor')}
                  >
                    <span>+1 {pickLang(lang, 'snímek', 'frame', 'Bild')}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                  {[
                    { spd: 0.25, label: '0.25x' },
                    { spd: 0.5, label: '0.5x' },
                    { spd: 1.0, label: '1.0x' },
                  ].map((item) => (
                    <button
                      key={item.spd}
                      onClick={() => handlePlaybackSpeedChange(item.spd)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg font-bold transition-all ${
                        videoPlaybackRate === item.spd
                          ? 'bg-red-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cloud Storage Picker Modal */}
              {showCloudPicker && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-blue-500/30 space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-blue-500" />
                      <span className="font-bold text-xs text-slate-900 dark:text-white">
                        {pickLang(
                          lang,
                          'Uložení videa na Google Disk nebo OneDrive',
                          'Save video to Google Drive or OneDrive',
                          'Video auf Google Drive oder OneDrive speichern'
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCloudPicker(false)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pickLang(
                      lang,
                      'Soubor videa si můžete stáhnout a jednoduše přetáhnout do svého privátního cloudového úložiště bez nutnosti sdílet své přihlašovací heslo:',
                      'Download the video file and drop it into your private cloud drive without sharing login credentials:',
                      'Videodatei laden und einfach in Ihren privaten Cloud-Speicher ziehen:'
                    )}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <a
                      href="https://drive.google.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200 font-bold transition-colors group"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">📁</span>
                        <span>{pickLang(lang, 'Otevřít Google Disk', 'Open Google Drive', 'Google Drive öffnen')}</span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" />
                    </a>

                    <a
                      href="https://onedrive.live.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-200 font-bold transition-colors group"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">☁️</span>
                        <span>{pickLang(lang, 'Otevřít OneDrive', 'Open OneDrive', 'OneDrive öffnen')}</span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" />
                    </a>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => void handleDownloadVideoDirect()}
                      className="font-bold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>{pickLang(lang, 'Stáhnout video do zařízení (.webm)', 'Download video to device (.webm)', 'Video auf Gerät laden (.webm)')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCloudPicker(false)}
                      className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-medium"
                    >
                      {pickLang(lang, 'Hotovo', 'Done', 'Fertig')}
                    </button>
                  </div>
                </div>
              )}
                </div>
              )}
            </div>
          )}
          </div>
        </SwipeDismissible>
      )}
    </div>
  );
};
