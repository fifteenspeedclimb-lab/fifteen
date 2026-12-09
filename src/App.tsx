/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { BottomTabBar } from './components/BottomTabBar';
import { SmartTimer } from './components/SmartTimer';
import { SplitAnalysis } from './components/SplitAnalysis';
import { GhostAudioPacer } from './components/GhostAudioPacer';
import { TrainingRoutines } from './components/TrainingRoutines';
import { Leaderboards } from './components/Leaderboards';
import { LogbookModal } from './components/LogbookModal';
import { AiAnalysisModal } from './components/AiAnalysisModal';
import { LegalModal } from './components/LegalModal';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';
import { RouteCategory, SpeedRun, WallSegmentConfig } from './types/climbing';
import {
  getStoredRuns,
  getUserProfile,
  UserProfile,
  AppSettings,
  getAppSettings,
  SoloGhostConfig,
  getSoloConfig,
  saveSoloConfig,
  DEFAULT_WALL_SEGMENT_CONFIG,
  getWallSegmentConfig,
  saveWallSegmentConfig,
} from './utils/storage';
import { startHeadphoneRemoteControl } from './utils/audio';
import { Language, getStoredLanguage, saveStoredLanguage, TRANSLATIONS } from './utils/i18n';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('timer');
  const [isDark, setIsDark] = useState<boolean>(true);
  const [lang, setLang] = useState<Language>(getStoredLanguage());
  const [profile, setProfile] = useState<UserProfile>(getUserProfile);
  const [appSettings, setAppSettings] = useState<AppSettings>(getAppSettings);
  const [soloConfig, setSoloConfig] = useState<SoloGhostConfig>(getSoloConfig);
  const [soloLaunchNonce, setSoloLaunchNonce] = useState<number>(0);
  const [wallSegmentConfig, setWallSegmentConfig] = useState<WallSegmentConfig>(getWallSegmentConfig);
  const [segmentLaunchNonce, setSegmentLaunchNonce] = useState<number>(0);
  const [currentCategory, setCurrentCategory] = useState<RouteCategory>(
    () => getUserProfile().defaultCategory || 'adults_15m'
  );
  const [runs, setRuns] = useState<SpeedRun[]>([]);
  const [currentSelectedRun, setCurrentSelectedRun] = useState<SpeedRun | null>(null);

  // Modals
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showLogbook, setShowLogbook] = useState<boolean>(false);
  const [showLegal, setShowLegal] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [analyzingRun, setAnalyzingRun] = useState<SpeedRun | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    const loadedRuns = getStoredRuns();
    setRuns(loadedRuns);
    if (loadedRuns.length > 0) {
      setCurrentSelectedRun(loadedRuns[0]);
    }

    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  const handleLanguageChange = (newLang: Language) => {
    setLang(newLang);
    saveStoredLanguage(newLang);
  };

  const handleSegmentConfigChange = (nextSeg: WallSegmentConfig) => {
    saveWallSegmentConfig(nextSeg);
    setWallSegmentConfig(nextSeg);
  };

  const handleCategoryChange = (nextCategory: RouteCategory) => {
    setCurrentCategory(nextCategory);
    const nextIsYouth = nextCategory === 'youth_u15' || nextCategory === 'youth_u13';
    const incompatibleForYouth =
      wallSegmentConfig.segmentId === '0_10' ||
      wallSegmentConfig.segmentId === '5_10' ||
      wallSegmentConfig.segmentId === '10_15';
    const incompatibleForAdult = wallSegmentConfig.segmentId === '5_10_top';
    if ((nextIsYouth && incompatibleForYouth) || (!nextIsYouth && incompatibleForAdult)) {
      handleSegmentConfigChange(DEFAULT_WALL_SEGMENT_CONFIG);
    }
  };

  const handleRunFinished = (newRun: SpeedRun) => {
    const updated = [newRun, ...runs.filter((r) => r.id !== newRun.id)];
    setRuns(updated);
    setCurrentSelectedRun(newRun);
    setProfile(getUserProfile());
  };

  const handleOpenAiAnalysis = (run: SpeedRun) => {
    setAnalyzingRun(run);
  };

  const handleRunUpdated = (updatedRun: SpeedRun) => {
    const updated = runs.map((r) => (r.id === updatedRun.id ? updatedRun : r));
    setRuns(updated);
    if (currentSelectedRun?.id === updatedRun.id) {
      setCurrentSelectedRun(updatedRun);
    }
  };

  const handleRunsChanged = (updatedRuns: SpeedRun[]) => {
    setRuns(updatedRuns);
    if (updatedRuns.length > 0) {
      if (!currentSelectedRun || !updatedRuns.some((r) => r.id === currentSelectedRun.id)) {
        setCurrentSelectedRun(updatedRuns[0]);
      }
    } else {
      setCurrentSelectedRun(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200 w-full max-w-full overflow-x-hidden">
      {/* Strict 3-zone Top Bar Contract */}
      <TopBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenLogbook={() => setShowLogbook(true)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenAuth={() => setShowAuthModal(true)}
        userProfile={profile}
        currentCategory={currentCategory}
        onSelectCategory={handleCategoryChange}
        lang={lang}
      />

      {/* Main Responsive Canvas (Phones & Tablets) */}
      <main className="flex-1 pb-28 md:pb-12 w-full max-w-full overflow-x-hidden">
        {activeTab === 'timer' && (
          <SmartTimer
            onRunFinished={handleRunFinished}
            onOpenAnalysis={handleOpenAiAnalysis}
            currentCategory={currentCategory}
            onSelectCategory={handleCategoryChange}
            lang={lang}
            userProfile={profile}
            appSettings={appSettings}
            soloConfig={soloConfig}
            onSoloConfigChange={(nextSolo) => {
              saveSoloConfig(nextSolo);
              setSoloConfig(nextSolo);
            }}
            soloLaunchNonce={soloLaunchNonce}
            wallSegmentConfig={wallSegmentConfig}
            onWallSegmentChange={handleSegmentConfigChange}
            segmentLaunchNonce={segmentLaunchNonce}
            onProfileSwitched={(switched) => {
              setProfile(switched);
              if (switched.defaultCategory) {
                handleCategoryChange(switched.defaultCategory);
              }
            }}
            onDeleteRun={(runId) => {
              const updated = runs.filter((r) => r.id !== runId);
              handleRunsChanged(updated);
            }}
          />
        )}

        {activeTab === 'splits' && (
          <SplitAnalysis
            currentRun={currentSelectedRun || runs[0]}
            allRuns={runs}
            onSelectRun={(run) => setCurrentSelectedRun(run)}
            onOpenAiAnalysis={handleOpenAiAnalysis}
            lang={lang}
            currentCategory={currentCategory}
          />
        )}

        {activeTab === 'ghost' && (
          <GhostAudioPacer
            lang={lang}
            currentCategory={currentCategory}
            runs={runs}
            soloConfig={soloConfig}
            onSoloConfigChange={(nextSolo) => {
              saveSoloConfig(nextSolo);
              setSoloConfig(nextSolo);
            }}
            onStartSoloSession={(nextSolo) => {
              const activeSolo = { ...nextSolo, enabled: true };
              saveSoloConfig(activeSolo);
              setSoloConfig(activeSolo);
              if (activeSolo.headphoneButtonTrigger) {
                // Warm up silent MediaSession inside active click gesture
                startHeadphoneRemoteControl({ onPrimary: () => {} });
              }
              setSoloLaunchNonce((n) => n + 1);
              setActiveTab('timer');
            }}
            onOpenAnalysis={handleOpenAiAnalysis}
          />
        )}

        {activeTab === 'training' && (
          <TrainingRoutines
            lang={lang}
            runs={runs}
            currentCategory={currentCategory}
            onSelectCategory={handleCategoryChange}
            wallSegmentConfig={wallSegmentConfig}
            onSelectSegment={handleSegmentConfigChange}
            onLaunchSegmentTimer={(nextSeg) => {
              handleSegmentConfigChange(nextSeg);
              if (nextSeg.headphoneStart) {
                startHeadphoneRemoteControl({ onPrimary: () => {} });
              }
              setSegmentLaunchNonce((n) => n + 1);
              setActiveTab('timer');
            }}
            onOpenAnalysis={handleOpenAiAnalysis}
            onRunsChanged={handleRunsChanged}
          />
        )}

        {activeTab === 'leaderboard' && (
          <Leaderboards
            lang={lang}
            runs={runs}
            onRunsChanged={handleRunsChanged}
            userProfile={profile}
            onOpenAuth={() => setShowAuthModal(true)}
            currentCategory={currentCategory}
          />
        )}
      </main>

      {/* Ergonomic Mobile Bottom Tab Bar */}
      <BottomTabBar activeTab={activeTab} setActiveTab={setActiveTab} lang={lang} />

      {/* Session Logbook Modal with Single & Bulk Deletions */}
      {showLogbook && (
        <LogbookModal
          runs={runs}
          onClose={() => setShowLogbook(false)}
          onSelectRunForAnalysis={(run) => {
            setCurrentSelectedRun(run);
            setActiveTab('splits');
          }}
          onRunsChanged={handleRunsChanged}
          lang={lang}
          currentCategory={currentCategory}
        />
      )}

      {/* AI Coach Analysis Modal */}
      {analyzingRun && (
        <AiAnalysisModal
          run={analyzingRun}
          lang={lang}
          onClose={() => setAnalyzingRun(null)}
          onRunUpdated={handleRunUpdated}
        />
      )}

      {/* Athlete Authentication & Nationality Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => {
            setShowAuthModal(false);
            setProfile(getUserProfile());
            setRuns(getStoredRuns());
          }}
          onProfileUpdated={(updatedProfile) => {
            setProfile(updatedProfile);
            if (updatedProfile.defaultCategory) {
              handleCategoryChange(updatedProfile.defaultCategory);
            }
          }}
          onRunsChanged={handleRunsChanged}
          lang={lang}
        />
      )}

      {/* Legal & Compliance Modal */}
      {showLegal && (
        <LegalModal
          onClose={() => setShowLegal(false)}
          lang={lang}
        />
      )}

      {/* Unified Settings Modal (Language, Theme, Audio tones, Athlete Profile, Legal) */}
      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          lang={lang}
          onSelectLang={handleLanguageChange}
          isDark={isDark}
          setIsDark={setIsDark}
          onOpenLegal={() => setShowLegal(true)}
          onOpenAuth={() => {
            setShowSettings(false);
            setShowAuthModal(true);
          }}
          userProfile={profile}
          currentCategory={currentCategory}
          onSelectCategory={handleCategoryChange}
          onProfileUpdated={(updatedProfile) => {
            setProfile(updatedProfile);
            if (updatedProfile.defaultCategory) {
              handleCategoryChange(updatedProfile.defaultCategory);
            }
          }}
          appSettings={appSettings}
          onAppSettingsChange={setAppSettings}
        />
      )}
    </div>
  );
}
