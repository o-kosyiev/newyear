import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { FinaleOverlay } from './components/FinaleOverlay';
import { HudBar } from './components/HudBar';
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
  zoneLabel: 'Рівень 1/5 • Нічна кухня',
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
  const [screen, setScreen] = useState<GameScreen>('select');
  const [completedLevel, setCompletedLevel] = useState<LevelId>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    void preloadAllAssets();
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
        e.code === 'KeyD'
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

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    soundEngine.playSelect();
    setSelectedCharacter(id);
    engineRef.current?.setCharacter(id);
  }, []);

  const handleSelectLevel = useCallback((lvl: LevelId) => {
    soundEngine.playSelect();
    setSelectedStartLevel(lvl);
    engineRef.current?.setPreviewLevel(lvl);
  }, []);

  const handleStartMission = useCallback(() => {
    soundEngine.unlock();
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
    const nextCat: CharacterId = selectedCharacter === 'murka' ? 'kurt' : 'murka';
    setSelectedCharacter(nextCat);
    setSelectedStartLevel(1);
    soundEngine.setLevelMood(1);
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
      if (screen !== 'playing') return;
      e.preventDefault();
      soundEngine.unlock();
      engineRef.current?.handlePointerDown(e.clientX);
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

      {screen === 'select' && (
        <StartScreen
          selectedCharacter={selectedCharacter}
          selectedLevel={selectedStartLevel}
          onSelectCharacter={handleSelectCharacter}
          onSelectLevel={handleSelectLevel}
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
