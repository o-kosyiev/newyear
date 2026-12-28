import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import { LEVELS } from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';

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
    <div className="modal-backdrop pause-backdrop" role="dialog" aria-modal="true">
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
        <h2 className="modal-title">Місію призупинено 🐾</h2>
        <p className="modal-text">
          {cat.name} тихенько перепочиває на килимку й чекає на твій сигнал!
        </p>

        <div className="pause-actions-col">
          <button type="button" className="primary-btn" onClick={onResume}>
            Продовжити місію ▶️
          </button>
          <button type="button" className="secondary-btn" onClick={onRestartLevel}>
            Почати цей рівень заново 🔄
          </button>
          <button type="button" className="secondary-btn subtle" onClick={onQuitToMenu}>
            До вибору котика та рівня 🏠
          </button>
        </div>
      </div>
    </div>
  );
};
