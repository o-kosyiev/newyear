import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { FinaleOverlay } from './components/FinaleOverlay';
import { HudBar } from './components/HudBar';
import { IntroScreen } from './components/IntroScreen';
import { LevelTransitionModal } from './components/LevelTransitionModal';
import { PauseModal } from './components/PauseModal';
import { PreloaderScreen } from './components/PreloaderScreen';
import { SoundToggle } from './components/SoundToggle';
import { StartScreen } from './components/StartScreen';
import { areAssetsReady, preloadAllAssets } from './game/assets';
import { NightMissionEngine } from './game/engine';
import { KURT_SECRET_LEVEL_ID, TOTAL_LEVELS } from './game/levels';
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

  const [maxUnlockedLevel, setMaxUnlockedLevel] = useState<LevelId>(
    initialSaved.maxUnlockedLevel,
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
    void preloadAllAssets((pct) => {
      if (!cancelled) setLoadPercent(pct);
    }).then(() => {
      if (!cancelled) {
        setLoadPercent(100);
        setAssetsReady(true);
      }
    });
    soundEngine.startMenuMusic();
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
        if (lvl !== KURT_SECRET_LEVEL_ID) {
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
        saveProgress({ maxUnlockedLevel: TOTAL_LEVELS as LevelId });
        setMaxUnlockedLevel(TOTAL_LEVELS as LevelId);
        setScreen('finale-tree');
      },
      onTreeFinaleComplete: () => {
        setScreen('gift-box');
      },
    });

    engine.setCharacter(initialSaved.selectedCharacter);
    engine.setPreviewLevel(initialSaved.selectedLevel);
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

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    window.addEventListener('blur', triggerAutoPause);
    window.addEventListener('pagehide', triggerAutoPause);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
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

  const handleWakeMenuAudio = useCallback(() => {
    soundEngine.unlock();
    soundEngine.startMenuMusic();
  }, []);

  const handlePetMenuCat = useCallback(() => {
    soundEngine.unlock();
    soundEngine.startMenuMusic();
    soundEngine.playPurr();
  }, []);

  const handleProceedToSelect = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
    engineRef.current?.setPreviewLevel(selectedStartLevel);
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, [selectedStartLevel]);

  const handleBackToIntro = useCallback(() => {
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
    engineRef.current?.setScreen('intro');
    setScreen('intro');
  }, []);

  const handleSelectCharacter = useCallback(
    (id: CharacterId) => {
      soundEngine.playSelect();
      soundEngine.startMenuMusic();
      setSelectedCharacter(id);
      // Kurt's secret round (9) is exclusive to Kurt; reset to unlocked route if switching to Murka!
      const nextLvl =
        id === 'murka' && selectedStartLevel === KURT_SECRET_LEVEL_ID
          ? (Math.min(TOTAL_LEVELS, maxUnlockedLevel) as LevelId)
          : selectedStartLevel;
      setSelectedStartLevel(nextLvl);
      saveProgress({ selectedCharacter: id, selectedLevel: nextLvl });
      engineRef.current?.setCharacter(id);
      engineRef.current?.setPreviewLevel(nextLvl);
    },
    [maxUnlockedLevel, selectedStartLevel],
  );

  const handleSelectLevel = useCallback(
    (lvl: LevelId) => {
      const isKurtSecret = lvl === KURT_SECRET_LEVEL_ID && selectedCharacter === 'kurt';
      if (!isKurtSecret && lvl > maxUnlockedLevel) return;
      soundEngine.playSelect();
      soundEngine.startMenuMusic();
      setSelectedStartLevel(lvl);
      saveProgress({ selectedLevel: lvl });
      engineRef.current?.setPreviewLevel(lvl);
    },
    [maxUnlockedLevel, selectedCharacter],
  );

  const handleStartMission = useCallback(() => {
    const isKurtSecret =
      selectedStartLevel === KURT_SECRET_LEVEL_ID && selectedCharacter === 'kurt';
    const startLvl = isKurtSecret
      ? KURT_SECRET_LEVEL_ID
      : (Math.min(selectedStartLevel, maxUnlockedLevel) as LevelId);

    soundEngine.unlock();
    soundEngine.startMusic(startLvl);
    setPaused(false);
    setActiveLevel(startLvl);
    saveProgress({ selectedCharacter, selectedLevel: startLvl });
    engineRef.current?.setCharacter(selectedCharacter);
    engineRef.current?.startLevel(startLvl);
    setScreen('playing');
  }, [maxUnlockedLevel, selectedCharacter, selectedStartLevel]);

  const handleContinueNextLevel = useCallback(() => {
    soundEngine.unlock();
    const nextLvl =
      completedLevel === KURT_SECRET_LEVEL_ID
        ? ((maxUnlockedLevel >= 2 ? 2 : 1) as LevelId)
        : (Math.min(TOTAL_LEVELS, completedLevel + 1) as LevelId);
    soundEngine.setLevelMood(nextLvl);
    setPaused(false);
    setActiveLevel(nextLvl);
    setSelectedStartLevel(nextLvl);
    saveProgress({ selectedLevel: nextLvl });
    engineRef.current?.startLevel(nextLvl);
    setScreen('playing');
  }, [completedLevel, maxUnlockedLevel]);

  const handleReplayCompletedLevel = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.setLevelMood(completedLevel);
    setPaused(false);
    setActiveLevel(completedLevel);
    engineRef.current?.startLevel(completedLevel);
    setScreen('playing');
  }, [completedLevel]);

  const handleLaunchKurtSecretRound = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.setLevelMood(KURT_SECRET_LEVEL_ID);
    setPaused(false);
    setSelectedCharacter('kurt');
    setActiveLevel(KURT_SECRET_LEVEL_ID);
    engineRef.current?.setCharacter('kurt');
    engineRef.current?.startLevel(KURT_SECRET_LEVEL_ID);
    setScreen('playing');
  }, []);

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
    soundEngine.startMenuMusic();
    setPaused(false);
    engineRef.current?.setPaused(false);
    engineRef.current?.setPreviewLevel(selectedStartLevel);
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, [selectedStartLevel]);

  const handleGiftOpened = useCallback(() => {
    setScreen('gift-card');
  }, []);

  const handlePlayOtherCat = useCallback(() => {
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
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
      if (targetEl?.closest('button')) return;

      e.preventDefault();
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

      {!assetsReady && <PreloaderScreen percent={loadPercent} />}

      <SoundToggle muted={muted} onToggle={handleToggleMute} />

      {screen === 'playing' && !paused && (
        <button
          type="button"
          className="pause-toggle"
          onClick={handlePauseGame}
          aria-label="Призупинити гру"
        >
          ⏸
        </button>
      )}

      {assetsReady && screen === 'intro' && (
        <IntroScreen
          onWakeAudio={handleWakeMenuAudio}
          onProceedToSelect={handleProceedToSelect}
        />
      )}

      {assetsReady && screen === 'select' && (
        <StartScreen
          selectedCharacter={selectedCharacter}
          selectedLevel={selectedStartLevel}
          maxUnlockedLevel={maxUnlockedLevel}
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
          maxUnlockedLevel={maxUnlockedLevel}
          onContinue={handleContinueNextLevel}
          onReplayLevel={handleReplayCompletedLevel}
          onPlayKurtSecret={handleLaunchKurtSecretRound}
        />
      )}

      {(screen === 'gift-box' || screen === 'gift-card') && (
        <FinaleOverlay
          stage={screen}
          character={selectedCharacter}
          onGiftOpened={handleGiftOpened}
          onReplayFinalLevel={handleReplayFinalLevel}
          onPlayOtherCat={handlePlayOtherCat}
        />
      )}
    </div>
  );
};
