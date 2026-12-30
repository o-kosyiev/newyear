import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import { LEVELS } from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';
import { triggerHaptic } from '../utils/haptics';

interface PauseModalProps {
  character: CharacterId;
  level: LevelId;
  onResume: () => void;
  onRestartLevel: () => void;
  onQuitToMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  character,
  level,
  onResume,
  onRestartLevel,
  onQuitToMenu,
}) => {
  const cat = CHARACTERS[character];
  const lvl = LEVELS[level];
  const avatarSrc =
    character === 'murka' ? ASSET_PATHS['murka-innocent'] : ASSET_PATHS['kurt-innocent'];

  return (
    <div
      className="modal-backdrop pause-backdrop"
      role="dialog"
      aria-modal="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="cozy-modal-card pause-modal-card">
        <span className="level-badge">
          ⏸ Пауза • {lvl.shortLabel}
        </span>
        <img
          src={avatarSrc}
          alt={cat.name}
          className="pause-cat-img"
          draggable={false}
        />
        <h2 className="modal-title">«{lvl.title}»</h2>
        <div className="pause-tip-box">
          <strong>Підказка керування:</strong> {lvl.startHint}
        </div>

        <div className="pause-actions-col">
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              triggerHaptic('medium');
              onResume();
            }}
          >
            Продовжити місію ▶️
          </button>
          <div className="modal-subactions-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                triggerHaptic('light');
                onRestartLevel();
              }}
            >
              🔄 Заново
            </button>
            <button
              type="button"
              className="secondary-btn subtle"
              onClick={() => {
                triggerHaptic('light');
                onQuitToMenu();
              }}
            >
              🏠 У меню
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
