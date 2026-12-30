import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { FinaleOverlay } from './components/FinaleOverlay';
import { HapticButton, IosSwitchOverlay } from './components/HapticButton';
import { HudBar } from './components/HudBar';
import { IntroScreen } from './components/IntroScreen';
import { LevelTransitionModal } from './components/LevelTransitionModal';
import { PauseModal } from './components/PauseModal';
import { PreloaderScreen } from './components/PreloaderScreen';
import { SoundToggle } from './components/SoundToggle';
import { StartScreen } from './components/StartScreen';
import { areAssetsReady, preloadAllAssets } from './game/assets';
import { NightMissionEngine } from './game/engine';
import {
  getCharacterSecretLevel,
  isSecretLevel,
  KURT_SECRET_LEVEL_ID,
  MURKA_SECRET_LEVEL_ID,
  TOTAL_LEVELS,
} from './game/levels';
import { loadProgress, saveProgress } from './game/storage';
import type { CharacterId, GameScreen, HudSnapshot, LevelId } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  level: 1,
  mode: 'runner',
  collected: 0,
  target: 36,
  progressUnitIcon: '🎄',
  zoneLabel: 'Рівень 1/8 • Нічна кухня',
  magnetSecondsLeft: 0,
  slowMoSecondsLeft: 0,
  comboCount: 0,
  comboActive: false,
  questDone: 0,
  questTarget: 0,
  questIcon: '',
  hintText: null,
};

export const App: React.FC = () => {
  const initialSaved = useMemo(() => loadProgress(), []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NightMissionEngine | null>(null);
  const screenRef = useRef<GameScreen>('intro');

  const [assetsReady, setAssetsReady] = useState<boolean>(() => areAssetsReady());
  const [loadPercent, setLoadPercent] = useState<number>(() => (areAssetsReady() ? 100 : 0));
  const [needsAudioUnlockTap, setNeedsAudioUnlockTap] = useState<boolean>(false);

  const [maxUnlockedLevel, setMaxUnlockedLevel] = useState<LevelId>(
    initialSaved.maxUnlockedLevel,
  );
  const [secretUnlocked, setSecretUnlocked] = useState<boolean>(
    initialSaved.secretUnlocked,
  );
  const [mainCampaignCleared, setMainCampaignCleared] = useState<boolean>(
    initialSaved.mainCampaignCleared,
  );
  const [murkaSecretCleared, setMurkaSecretCleared] = useState<boolean>(
    initialSaved.murkaSecretCleared,
  );
  const [kurtSecretCleared, setKurtSecretCleared] = useState<boolean>(
    initialSaved.kurtSecretCleared,
  );
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>(
    initialSaved.selectedCharacter,
  );
  const [selectedStartLevel, setSelectedStartLevel] = useState<LevelId>(
    initialSaved.selectedLevel,
  );
  const [activeLevel, setActiveLevel] = useState<LevelId>(initialSaved.selectedLevel);
  const [screen, setScreen] = useState<GameScreen>('intro');
  const [paused, setPaused] = useState<boolean>(false);
  const [completedLevel, setCompletedLevel] = useState<LevelId>(1);
  const [muted, setMuted] = useState<boolean>(initialSaved.muted);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    soundEngine.setMuted(initialSaved.muted);
    let cancelled = false;
    const earlyAutoplay = soundEngine.tryAutoplayIntro();

    void preloadAllAssets((pct) => {
      if (!cancelled) setLoadPercent(pct);
    }).then(async () => {
      if (cancelled) return;
      setLoadPercent(100);

      if (initialSaved.muted || soundEngine.isIntroAudioPlaying()) {
        setNeedsAudioUnlockTap(false);
        setAssetsReady(true);
        return;
      }

      const earlyOk = await earlyAutoplay;
      if (cancelled) return;
      if (earlyOk || soundEngine.isIntroAudioPlaying()) {
        setNeedsAudioUnlockTap(false);
        setAssetsReady(true);
        return;
      }

      const retryOk = await soundEngine.tryAutoplayIntro();
      if (cancelled) return;
      if (retryOk || soundEngine.isIntroAudioPlaying()) {
        setNeedsAudioUnlockTap(false);
        setAssetsReady(true);
      } else {
        setNeedsAudioUnlockTap(true);
        setAssetsReady(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [initialSaved.muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new NightMissionEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onLevelClear: (lvl) => {
        setCompletedLevel(lvl);
        setPaused(false);
        if (lvl === MURKA_SECRET_LEVEL_ID) {
          const updated = saveProgress({ murkaSecretCleared: true });
          setMurkaSecretCleared(updated.murkaSecretCleared);
        } else if (lvl === KURT_SECRET_LEVEL_ID) {
          const updated = saveProgress({ kurtSecretCleared: true });
          setKurtSecretCleared(updated.kurtSecretCleared);
        } else if (!isSecretLevel(lvl)) {
          const unlockedNext = Math.min(TOTAL_LEVELS, lvl + 1) as LevelId;
          const updated = saveProgress({
            maxUnlockedLevel: unlockedNext,
            selectedLevel: unlockedNext,
          });
          setMaxUnlockedLevel(updated.maxUnlockedLevel);
          setSelectedStartLevel(updated.selectedLevel);
        }
        setScreen('level-clear');
      },
      onEnterTreeFinale: () => {
        setPaused(false);
        const updated = saveProgress({
          maxUnlockedLevel: TOTAL_LEVELS as LevelId,
          secretUnlocked: true,
          mainCampaignCleared: true,
        });
        setMaxUnlockedLevel(updated.maxUnlockedLevel);
        setSecretUnlocked(updated.secretUnlocked);
        setMainCampaignCleared(updated.mainCampaignCleared);
        setScreen('finale-tree');
      },
      onTreeFinaleComplete: () => {
        setScreen('gift-box');
      },
    });

    engine.setCharacter(initialSaved.selectedCharacter);
    engine.setPreviewLevel(
      isSecretLevel(initialSaved.selectedLevel) ? 1 : initialSaved.selectedLevel,
    );
    engineRef.current = engine;
    engine.startLoop();

    const onResize = () => engine.handleResize();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code === 'Escape' || e.code === 'KeyP') && screenRef.current === 'playing') {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          engine.setPaused(next);
          soundEngine.setGameplayPaused(next);
          return next;
        });
        return;
      }

      if (engine.isPaused()) return;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyA' ||
        e.code === 'KeyD' ||
        e.code === 'Digit1' ||
        e.code === 'Digit2' ||
        e.code === 'Digit3' ||
        e.code === 'Digit4'
      ) {
        if (!e.repeat || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
          engine.handleKeyState(e.code, true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      engine.handleKeyState(e.code, false);
    };
    const onGlobalRelease = () => {
      engine.resetActiveInputs();
    };
    const triggerAutoPause = () => {
      engine.resetActiveInputs();
      if (screenRef.current === 'playing') {
        engine.setPaused(true);
        soundEngine.setGameplayPaused(true);
        setPaused(true);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        triggerAutoPause();
      }
    };

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => engine.handleResize());
      resizeObserver.observe(canvas);
    }

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    window.addEventListener('blur', triggerAutoPause);
    window.addEventListener('pagehide', triggerAutoPause);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
      window.removeEventListener('blur', triggerAutoPause);
      window.removeEventListener('pagehide', triggerAutoPause);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      engine.destroy();
      engineRef.current = null;
    };
  }, [initialSaved.selectedCharacter, initialSaved.selectedLevel]);

  const handleWakeIntroAudio = useCallback(() => {
    soundEngine.unlock();
    soundEngine.startIntroMusic();
  }, []);

  const handleOpenGiftAudioGate = useCallback(() => {
    soundEngine.unlock();
    soundEngine.startIntroMusic();
    setNeedsAudioUnlockTap(false);
  }, []);

  const handlePetMenuCat = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playPurr();
  }, []);

  const handleProceedToSelect = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    // Stop indian-jingle-bells.mp3 when leaving Page 1 ('intro')!
    soundEngine.enterSelectScreen();
    engineRef.current?.setPreviewLevel(
      isSecretLevel(selectedStartLevel) ? 1 : selectedStartLevel,
    );
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, [selectedStartLevel]);

  const handleBackToIntro = useCallback(() => {
    soundEngine.playSelect();
    // Resume indian-jingle-bells.mp3 ONLY on Page 1 ('intro')!
    soundEngine.startIntroMusic();
    engineRef.current?.setScreen('intro');
    setScreen('intro');
  }, []);

  const handleSelectCharacter = useCallback(
    (id: CharacterId) => {
      soundEngine.playSelect();
      setSelectedCharacter(id);
      // If a secret round was highlighted, switch smoothly to the newly selected cat's secret round!
      const nextLvl =
        isSecretLevel(selectedStartLevel) && secretUnlocked
          ? getCharacterSecretLevel(id)
          : selectedStartLevel;
      setSelectedStartLevel(nextLvl);
      saveProgress({ selectedCharacter: id, selectedLevel: nextLvl });
      engineRef.current?.setCharacter(id);
      engineRef.current?.setPreviewLevel(isSecretLevel(nextLvl) ? 1 : nextLvl);
    },
    [secretUnlocked, selectedStartLevel],
  );

  const handleSelectLevel = useCallback(
    (lvl: LevelId) => {
      if (isSecretLevel(lvl)) {
        if (!secretUnlocked) return;
        const targetSecret = getCharacterSecretLevel(selectedCharacter);
        soundEngine.playSelect();
        setSelectedStartLevel(targetSecret);
        saveProgress({ selectedLevel: targetSecret });
        return;
      }
      if (lvl > maxUnlockedLevel) return;
      soundEngine.playSelect();
      setSelectedStartLevel(lvl);
      saveProgress({ selectedLevel: lvl });
      engineRef.current?.setPreviewLevel(lvl);
    },
    [maxUnlockedLevel, secretUnlocked, selectedCharacter],
  );

  const handleStartMission = useCallback(() => {
    const startLvl =
      isSecretLevel(selectedStartLevel) && secretUnlocked
        ? getCharacterSecretLevel(selectedCharacter)
        : (Math.min(selectedStartLevel, maxUnlockedLevel) as LevelId);

    soundEngine.unlock();
    soundEngine.startMusic(startLvl);
    setPaused(false);
    setActiveLevel(startLvl);
    saveProgress({ selectedCharacter, selectedLevel: startLvl });
    engineRef.current?.setCharacter(selectedCharacter);
    engineRef.current?.startLevel(startLvl);
    setScreen('playing');
  }, [maxUnlockedLevel, secretUnlocked, selectedCharacter, selectedStartLevel]);

  const handleContinueNextLevel = useCallback(() => {
    soundEngine.unlock();
    const nextLvl = Math.min(TOTAL_LEVELS, completedLevel + 1) as LevelId;
    soundEngine.setLevelMood(nextLvl);
    setPaused(false);
    setActiveLevel(nextLvl);
    setSelectedStartLevel(nextLvl);
    saveProgress({ selectedLevel: nextLvl });
    engineRef.current?.startLevel(nextLvl);
    setScreen('playing');
  }, [completedLevel]);

  const handleReplayCompletedLevel = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.startMusic(completedLevel);
    setPaused(false);
    setActiveLevel(completedLevel);
    engineRef.current?.startLevel(completedLevel);
    setScreen('playing');
  }, [completedLevel]);

  const handleLaunchCurrentCatSecretRound = useCallback(() => {
    const secretLvl = getCharacterSecretLevel(selectedCharacter);
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.startMusic(secretLvl);
    setPaused(false);
    setSecretUnlocked(true);
    setActiveLevel(secretLvl);
    setSelectedStartLevel(secretLvl);
    saveProgress({ secretUnlocked: true, selectedLevel: secretLvl });
    engineRef.current?.setCharacter(selectedCharacter);
    engineRef.current?.startLevel(secretLvl);
    setScreen('playing');
  }, [selectedCharacter]);

  const handleLaunchOtherCatSecretRound = useCallback(() => {
    const nextCat: CharacterId =
      completedLevel === MURKA_SECRET_LEVEL_ID
        ? 'kurt'
        : completedLevel === KURT_SECRET_LEVEL_ID
          ? 'murka'
          : selectedCharacter === 'murka'
            ? 'kurt'
            : 'murka';
    const nextSecret = getCharacterSecretLevel(nextCat);
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.startMusic(nextSecret);
    setPaused(false);
    setSelectedCharacter(nextCat);
    setSelectedStartLevel(nextSecret);
    setActiveLevel(nextSecret);
    saveProgress({
      selectedCharacter: nextCat,
      secretUnlocked: true,
      selectedLevel: nextSecret,
    });
    engineRef.current?.setCharacter(nextCat);
    engineRef.current?.startLevel(nextSecret);
    setScreen('playing');
  }, [completedLevel, selectedCharacter]);

  const handleReplayFinalLevel = useCallback(() => {
    const finalLvl = TOTAL_LEVELS as LevelId;
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.startMusic(finalLvl);
    setPaused(false);
    setActiveLevel(finalLvl);
    engineRef.current?.startLevel(finalLvl);
    setScreen('playing');
  }, []);

  const handlePauseGame = useCallback(() => {
    if (screen !== 'playing') return;
    soundEngine.playSelect();
    engineRef.current?.setPaused(true);
    soundEngine.setGameplayPaused(true);
    setPaused(true);
  }, [screen]);

  const handleResumeGame = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    engineRef.current?.setPaused(false);
    soundEngine.setGameplayPaused(false);
    setPaused(false);
  }, []);

  const handleRestartCurrentLevel = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.setGameplayPaused(false);
    setPaused(false);
    engineRef.current?.startLevel(activeLevel);
  }, [activeLevel]);

  const handleQuitToMenu = useCallback(() => {
    soundEngine.playSelect();
    soundEngine.enterSelectScreen();
    setPaused(false);
    engineRef.current?.setPaused(false);
    engineRef.current?.setPreviewLevel(
      isSecretLevel(selectedStartLevel) ? 1 : selectedStartLevel,
    );
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, [selectedStartLevel]);

  const handleGiftOpened = useCallback(() => {
    setScreen('gift-card');
  }, []);

  const handlePlayOtherCat = useCallback(() => {
    soundEngine.playSelect();
    soundEngine.enterSelectScreen();
    const nextCat: CharacterId = selectedCharacter === 'murka' ? 'kurt' : 'murka';
    setSelectedCharacter(nextCat);
    setSelectedStartLevel(1);
    saveProgress({ selectedCharacter: nextCat, selectedLevel: 1 });
    engineRef.current?.setCharacter(nextCat);
    engineRef.current?.setPreviewLevel(1);
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, [selectedCharacter]);

  const handleToggleMute = useCallback(() => {
    const nowMuted = soundEngine.toggleMute();
    setMuted(nowMuted);
    saveProgress({ muted: nowMuted });
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (paused) return;
      if (screen !== 'playing' && screen !== 'finale-tree') return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, [data-haptic-btn]')) return;

      const fromNativeIosSwitch =
        targetEl?.classList?.contains('ios-haptic-switch-input') ?? false;
      if (!fromNativeIosSwitch) {
        e.preventDefault();
      }
      soundEngine.unlock();
      engineRef.current?.handlePointerDown(e.clientX, e.clientY);
    },
    [paused, screen],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (paused || screen !== 'playing') return;
      engineRef.current?.handlePointerMove(e.clientX);
    },
    [paused, screen],
  );

  const handlePointerUp = useCallback(() => {
    engineRef.current?.handlePointerUp();
  }, []);

  return (
    <div
      className="app-shell"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <canvas ref={canvasRef} className="game-canvas" />

      {((screen === 'playing' &&
        !paused &&
        (activeLevel === 7 || activeLevel === 9 || activeLevel === 10)) ||
        screen === 'finale-tree') && (
        <IosSwitchOverlay
          scaleX={12}
          scaleY={38}
          touchAction="manipulation"
          className="canvas-ios-haptic-layer"
        />
      )}

      {(!assetsReady || needsAudioUnlockTap) && (
        <PreloaderScreen
          percent={loadPercent}
          readyForTap={assetsReady && needsAudioUnlockTap}
          onOpenWithSound={handleOpenGiftAudioGate}
        />
      )}

      <SoundToggle muted={muted} onToggle={handleToggleMute} />

      {screen === 'playing' && !paused && (
        <HapticButton
          className="pause-toggle"
          haptic="light"
          onClick={handlePauseGame}
          aria-label="Призупинити гру"
        >
          ⏸
        </HapticButton>
      )}

      {assetsReady && !needsAudioUnlockTap && screen === 'intro' && (
        <IntroScreen
          onWakeAudio={handleWakeIntroAudio}
          onProceedToSelect={handleProceedToSelect}
        />
      )}

      {assetsReady && screen === 'select' && (
        <StartScreen
          selectedCharacter={selectedCharacter}
          selectedLevel={selectedStartLevel}
          maxUnlockedLevel={maxUnlockedLevel}
          secretUnlocked={secretUnlocked}
          mainCampaignCleared={mainCampaignCleared}
          murkaSecretCleared={murkaSecretCleared}
          kurtSecretCleared={kurtSecretCleared}
          onSelectCharacter={handleSelectCharacter}
          onSelectLevel={handleSelectLevel}
          onPetCat={handlePetMenuCat}
          onBackToIntro={handleBackToIntro}
          onStartMission={handleStartMission}
        />
      )}

      {screen === 'playing' && <HudBar character={selectedCharacter} hud={hud} />}

      {screen === 'playing' && paused && (
        <PauseModal
          character={selectedCharacter}
          level={activeLevel}
          onResume={handleResumeGame}
          onRestartLevel={handleRestartCurrentLevel}
          onQuitToMenu={handleQuitToMenu}
        />
      )}

      {screen === 'level-clear' && (
        <LevelTransitionModal
          completedLevel={completedLevel}
          character={selectedCharacter}
          murkaSecretCleared={murkaSecretCleared}
          kurtSecretCleared={kurtSecretCleared}
          onContinue={handleContinueNextLevel}
          onReplayLevel={handleReplayCompletedLevel}
          onPlayOtherSecret={handleLaunchOtherCatSecretRound}
          onQuitToMenu={handleQuitToMenu}
        />
      )}

      {(screen === 'gift-box' || screen === 'gift-card') && (
        <FinaleOverlay
          stage={screen}
          character={selectedCharacter}
          allSecretsCleared={murkaSecretCleared && kurtSecretCleared}
          onGiftOpened={handleGiftOpened}
          onPlaySecretRound={handleLaunchCurrentCatSecretRound}
          onReplayFinalLevel={handleReplayFinalLevel}
          onPlayOtherCat={handlePlayOtherCat}
          onQuitToMenu={handleQuitToMenu}
        />
      )}
    </div>
  );
};
