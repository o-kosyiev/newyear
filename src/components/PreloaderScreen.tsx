import React from 'react';
import { HapticButton } from './HapticButton';
import { triggerHaptic } from '../utils/haptics';

interface PreloaderScreenProps {
  percent: number;
  readyForTap?: boolean;
  onOpenWithSound?: () => void;
}

export const PreloaderScreen: React.FC<PreloaderScreenProps> = ({
  percent,
  readyForTap = false,
  onOpenWithSound,
}) => {
  const handleUnlockClick = () => {
    if (!readyForTap || !onOpenWithSound) return;
    onOpenWithSound();
  };

  if (readyForTap) {
    return (
      <div
        className="preloader-backdrop ready-gate"
        role="dialog"
        aria-modal="true"
        aria-label="Відкрити новорічний сюрприз"
        onClick={() => {
          triggerHaptic('medium');
          handleUnlockClick();
        }}
      >
        <div className="preloader-card ready-card">
          <div className="preloader-paws" aria-hidden="true">
            🎁 ✨ 🎄
          </div>
          <h2 className="preloader-title">Новорічний сюрприз готовий!</h2>
          <p className="preloader-sub">
            Тапни, щоб відкрити листівку зі святковою музикою 🔊
          </p>
          <HapticButton
            className="primary-btn preloader-open-btn"
            haptic="medium"
            onClick={(e) => {
              e.stopPropagation();
              handleUnlockClick();
            }}
          >
            Відкрити сюрприз 🐾🎵
          </HapticButton>
        </div>
      </div>
    );
  }

  return (
    <div className="preloader-backdrop" role="status" aria-live="polite">
      <div className="preloader-card">
        <div className="preloader-paws" aria-hidden="true">
          🐾 ✨ 🎄
        </div>
        <h2 className="preloader-title">Будимо пухнастих агентів…</h2>
        <p className="preloader-sub">Готуємо гірлянди, мандаринки та ялинку</p>
        <div className="preloader-track">
          <div className="preloader-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="preloader-pct">{percent}%</span>
      </div>
    </div>
  );
};
