import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import { LEVELS } from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';
import { HapticButton } from './HapticButton';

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
          <HapticButton
            className="primary-btn"
            haptic="medium"
            onClick={onResume}
          >
            Продовжити місію ▶️
          </HapticButton>
          <div className="modal-subactions-row">
            <HapticButton
              className="secondary-btn"
              haptic="light"
              onClick={onRestartLevel}
            >
              🔄 Заново
            </HapticButton>
            <HapticButton
              className="secondary-btn subtle"
              haptic="light"
              onClick={onQuitToMenu}
            >
              🏠 У меню
            </HapticButton>
          </div>
        </div>
      </div>
    </div>
  );
};
