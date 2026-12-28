import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import { LEVELS, TOTAL_LEVELS } from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';

interface LevelTransitionModalProps {
  completedLevel: LevelId;
  character: CharacterId;
  onContinue: () => void;
}

export const LevelTransitionModal: React.FC<LevelTransitionModalProps> = ({
  completedLevel,
  character,
  onContinue,
}) => {
  const nextLevelId = Math.min(TOTAL_LEVELS, completedLevel + 1) as LevelId;
  const nextLevel = LEVELS[nextLevelId];
  const cat = CHARACTERS[character];
  const happyImg =
    character === 'murka' ? ASSET_PATHS['murka-happy'] : ASSET_PATHS['kurt-happy'];

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="cozy-modal-card">
        <span className="level-badge">
          ✨ Рівень {completedLevel} із {TOTAL_LEVELS} пройдено!
        </span>
        <img src={happyImg} alt={cat.name} className="finale-cat-img" draggable={false} />
        <h2 className="modal-title">{cat.name} прямує далі!</h2>

        <div className="next-level-box">
          <p className="next-level-name">
            Далі — {nextLevel.shortLabel}: «{nextLevel.title}»
          </p>
          <p className="next-level-tip">{nextLevel.introTip}</p>
        </div>

        <button type="button" className="primary-btn" onClick={onContinue}>
          Біжимо далі! 🐾
        </button>
      </div>
    </div>
  );
};
