import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { FinaleOverlay } from './components/FinaleOverlay';
import { HudBar } from './components/HudBar';
import { IntroScreen } from './components/IntroScreen';
import { LevelTransitionModal } from './components/LevelTransitionModal';
import { SoundToggle } from './components/SoundToggle';
import { StartScreen } from './components/StartScreen';
import { preloadAllAssets } from './game/assets';
import { NightMissionEngine } from './game/engine';
import { TOTAL_LEVELS } from './game/levels';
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NightMissionEngine | null>(null);

  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>('murka');
  const [selectedStartLevel, setSelectedStartLevel] = useState<LevelId>(1);
  const [screen, setScreen] = useState<GameScreen>('intro');
  const [completedLevel, setCompletedLevel] = useState<LevelId>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    void preloadAllAssets();
    // Attempt menu jingle playback immediately; iOS Safari will unlock on first tap
    soundEngine.startMenuMusic();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new NightMissionEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onLevelClear: (lvl) => {
        setCompletedLevel(lvl);
        setScreen('level-clear');
      },
      onEnterTreeFinale: () => {
        setScreen('finale-tree');
      },
      onTreeFinaleComplete: () => {
        setScreen('gift-box');
      },
    });

    engineRef.current = engine;
    engine.startLoop();

    const onResize = () => engine.handleResize();
    const onKeyDown = (e: KeyboardEvent) => {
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

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    window.addEventListener('blur', onGlobalRelease);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
      window.removeEventListener('blur', onGlobalRelease);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleWakeMenuAudio = useCallback(() => {
    soundEngine.unlock();
    soundEngine.startMenuMusic();
  }, []);

  const handleProceedToSelect = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, []);

  const handleBackToIntro = useCallback(() => {
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
    engineRef.current?.setScreen('intro');
    setScreen('intro');
  }, []);

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
    setSelectedCharacter(id);
    engineRef.current?.setCharacter(id);
  }, []);

  const handleSelectLevel = useCallback((lvl: LevelId) => {
    soundEngine.playSelect();
    soundEngine.startMenuMusic();
    setSelectedStartLevel(lvl);
    engineRef.current?.setPreviewLevel(lvl);
  }, []);

  const handleStartMission = useCallback(() => {
    soundEngine.unlock();
    // Stops indian-jingle-bells.mp3 and starts synthesized level music!
    soundEngine.startMusic(selectedStartLevel);
    engineRef.current?.setCharacter(selectedCharacter);
    engineRef.current?.startLevel(selectedStartLevel);
    setScreen('playing');
  }, [selectedCharacter, selectedStartLevel]);

  const handleContinueNextLevel = useCallback(() => {
    soundEngine.unlock();
    const nextLvl = Math.min(TOTAL_LEVELS, completedLevel + 1) as LevelId;
    soundEngine.setLevelMood(nextLvl);
    engineRef.current?.startLevel(nextLvl);
    setScreen('playing');
  }, [completedLevel]);

  const handleGiftOpened = useCallback(() => {
    setScreen('gift-card');
  }, []);

  const handlePlayOtherCat = useCallback(() => {
    soundEngine.playSelect();
    // Back on Page 2 (Character Select) -> switch back to indian-jingle-bells.mp3!
    soundEngine.startMenuMusic();
    const nextCat: CharacterId = selectedCharacter === 'murka' ? 'kurt' : 'murka';
    setSelectedCharacter(nextCat);
    setSelectedStartLevel(1);
    engineRef.current?.setCharacter(nextCat);
    engineRef.current?.setPreviewLevel(1);
    engineRef.current?.setScreen('select');
    setScreen('select');
  }, [selectedCharacter]);

  const handleToggleMute = useCallback(() => {
    const nowMuted = soundEngine.toggleMute();
    setMuted(nowMuted);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (screen !== 'playing' && screen !== 'finale-tree') return;
      e.preventDefault();
      soundEngine.unlock();
      engineRef.current?.handlePointerDown(e.clientX, e.clientY);
    },
    [screen],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (screen !== 'playing') return;
      engineRef.current?.handlePointerMove(e.clientX);
    },
    [screen],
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

      <SoundToggle muted={muted} onToggle={handleToggleMute} />

      {screen === 'intro' && (
        <IntroScreen
          onWakeAudio={handleWakeMenuAudio}
          onProceedToSelect={handleProceedToSelect}
        />
      )}

      {screen === 'select' && (
        <StartScreen
          selectedCharacter={selectedCharacter}
          selectedLevel={selectedStartLevel}
          onSelectCharacter={handleSelectCharacter}
          onSelectLevel={handleSelectLevel}
          onBackToIntro={handleBackToIntro}
          onStartMission={handleStartMission}
        />
      )}

      {screen === 'playing' && <HudBar character={selectedCharacter} hud={hud} />}

      {screen === 'level-clear' && (
        <LevelTransitionModal
          completedLevel={completedLevel}
          character={selectedCharacter}
          onContinue={handleContinueNextLevel}
        />
      )}

      {(screen === 'gift-box' || screen === 'gift-card') && (
        <FinaleOverlay
          stage={screen}
          character={selectedCharacter}
          onGiftOpened={handleGiftOpened}
          onPlayOtherCat={handlePlayOtherCat}
        />
      )}
    </div>
  );
};
