import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { SpeedRun } from '../types/climbing';
import { Language, pickLang } from '../utils/i18n';
import { getAppSettings } from '../utils/storage';
import {
  getVideoFromVault,
  markVideoDownloadedInVault,
  StoredPhoneVideo,
} from '../utils/videoVault';

interface VideoCoachModalProps {
  run: SpeedRun | null;
  lang?: Language;
  onClose: () => void;
  onOpenAnalysis?: (run: SpeedRun) => void;
  onDeleteVideo?: (runId: string) => void;
}

export const VideoCoachModal: React.FC<VideoCoachModalProps> = ({
  run,
  lang = 'cs',
  onClose,
  onOpenAnalysis,
  onDeleteVideo,
}) => {
  const [vaultVideo, setVaultVideo] = useState<StoredPhoneVideo | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(0.5);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [videoTimeSec, setVideoTimeSec] = useState<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const frameStepSec = getAppSettings().videoFps === 60 ? 1 / 60 : 1 / 30;

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    setConfirmDelete(false);

    if (!run) {
      setVaultVideo(null);
      setObjectUrl(null);
      return;
    }

    void getVideoFromVault(run.id).then((entry) => {
      if (cancelled) return;
      setVaultVideo(entry);
      if (entry?.blob) {
        createdUrl = URL.createObjectURL(entry.blob);
        setObjectUrl(createdUrl);
      } else {
        setObjectUrl(null);
      }
    });

    return () => {
      cancelled = true;
      if (createdUrl) {
        setTimeout(() => URL.revokeObjectURL(createdUrl!), 5000);
      }
    };
  }, [run]);

  const activeSrc = objectUrl || run?.videoUrl || null;

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, activeSrc]);

  if (!run || !activeSrc) return null;

  const isYouthSingleMid =
    (run.routeCategory !== 'adults_15m' && run.splits.split2 === 0) ||
    run.segmentId === '0_10';

  const handleStepFrame = (direction: -1 | 1) => {
    const vid = videoRef.current;
    if (!vid) return;
    if (!vid.paused) vid.pause();
    const duration = Number.isFinite(vid.duration) ? vid.duration : Math.max(run.totalTime + 10, 60);
    const nextTime = Math.max(0, Math.min(duration, vid.currentTime + direction * frameStepSec));
    vid.currentTime = nextTime;
    setVideoTimeSec(nextTime);
  };

  const handleDownload = async () => {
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
      void markVideoDownloadedInVault(run.id);
      return;
    }
    if (run.videoUrl) {
      const a = document.createElement('a');
      a.href = run.videoUrl;
      a.download = `fifteen_${run.segmentId || 'climb'}_${run.totalTime.toFixed(3)}s.webm`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
    }
  };

  const handleShare = async () => {
    let blob = vaultVideo?.blob;
    let filename = vaultVideo?.filename || `fifteen_run_${run.totalTime.toFixed(3)}s.webm`;
    let mimeType = vaultVideo?.mimeType || 'video/webm';

    if (!blob && run.videoUrl) {
      try {
        const resp = await fetch(run.videoUrl);
        blob = await resp.blob();
        mimeType = blob.type || mimeType;
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        filename = `fifteen_run_${run.totalTime.toFixed(3)}s.${ext}`;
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
          title: `Fifteen Speed Climbing - ${run.totalTime.toFixed(3)}s`,
        });
        void markVideoDownloadedInVault(run.id);
        return;
      } catch {
        // user cancelled share
      }
    }
    void handleDownload();
  };

  return (
    <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-lg w-full p-4 sm:p-5 text-white space-y-3.5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-red-500 shrink-0" />
              <span className="font-mono font-black text-base tabular-nums">
                {run.totalTime.toFixed(3)}s
              </span>
              <span className="text-xs font-bold text-slate-300 truncate">
                · {run.segmentId && run.segmentId !== 'full' ? run.segmentLabel || run.segmentId : run.climberName || run.gym}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
              {run.isFalseStart
                ? pickLang(lang, 'ULITÝ START', 'FALSE START', 'FEHLSTART')
                : `${pickLang(lang, 'Reakce', 'Reaction', 'Reaktion')} ${run.reactionTime.toFixed(3)}s`}
              {(!run.segmentId || run.segmentId === 'full' || run.segmentId === '0_10') && (
                <>
                  {' · '}
                  {isYouthSingleMid
                    ? `${run.splits.split1.toFixed(2)}s / ${run.splits.split3.toFixed(2)}s`
                    : `${run.splits.split1.toFixed(2)}s / ${run.splits.split2.toFixed(2)}s / ${run.splits.split3.toFixed(2)}s`}
                </>
              )}
            </div>
            <div className="text-[10px] text-emerald-400 font-medium mt-0.5">
              {pickLang(
                lang,
                'Uloženo lokálně v paměti telefonu (neodesílá se na server)',
                'Stored locally on device (never uploaded)',
                'Lokal auf dem Gerät gespeichert (kein Upload)'
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={pickLang(lang, 'Zavřít', 'Close', 'Schließen')}
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video Viewport */}
        <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-slate-800">
          <video
            ref={videoRef}
            src={activeSrc}
            controls
            autoPlay
            playsInline
            onTimeUpdate={() => {
              if (videoRef.current) setVideoTimeSec(videoRef.current.currentTime);
            }}
            onSeeked={() => {
              if (videoRef.current) setVideoTimeSec(videoRef.current.currentTime);
            }}
            className="w-full h-full object-contain"
          />
        </div>

        {/* Playback Speed + Frame-by-Frame Step Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
            {[0.25, 0.5, 1].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setPlaybackSpeed(spd)}
                className={`min-h-[34px] px-2.5 rounded-lg font-mono font-bold transition-colors ${
                  playbackSpeed === spd ? 'bg-red-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => handleStepFrame(-1)}
              className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1"
              title={pickLang(lang, 'Posun o 1 snímek zpět', 'Step back 1 frame', '1 Bild zurück')}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>-1</span>
            </button>
            <span className="px-2 font-mono text-[11px] font-bold text-slate-300 tabular-nums">
              {videoTimeSec.toFixed(2)}s
            </span>
            <button
              type="button"
              onClick={() => handleStepFrame(1)}
              className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1"
              title={pickLang(lang, 'Posun o 1 snímek vpřed', 'Step forward 1 frame', '1 Bild vor')}
            >
              <span>+1</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pickLang(lang, 'Uložit do telefonu', 'Save to Phone', 'Auf Handy speichern')}</span>
            </button>

            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={() => void handleShare()}
                className="min-h-[42px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{pickLang(lang, 'Do Galerie / Sdílet', 'Gallery / Share', 'Galerie / Teilen')}</span>
              </button>
            )}

            {onOpenAnalysis && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAnalysis(run);
                }}
                className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-red-400" />
                <span>{pickLang(lang, 'Rozbor', 'Analysis', 'Analyse')}</span>
              </button>
            )}
          </div>

          {onDeleteVideo && (
            confirmDelete ? (
              <div className="flex items-center gap-1.5 p-1 bg-red-950/70 rounded-xl border border-red-900">
                <span className="text-[11px] text-red-300 px-1 font-bold">
                  {pickLang(lang, 'Smazat?', 'Delete?', 'Löschen?')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteVideo(run.id);
                    setConfirmDelete(false);
                  }}
                  className="min-h-[32px] px-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold"
                >
                  {pickLang(lang, 'Ano', 'Yes', 'Ja')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[32px] px-2 bg-slate-800 text-slate-300 hover:bg-slate-700 rounded-lg text-[11px]"
                >
                  {pickLang(lang, 'Ne', 'No', 'Nein')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[42px] px-3 rounded-xl bg-red-950/50 hover:bg-red-900/60 text-red-400 font-bold flex items-center gap-1.5 transition-colors border border-red-900/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{pickLang(lang, 'Smazat video', 'Delete Video', 'Video löschen')}</span>
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};
