import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import { KURT_SECRET_LEVEL_ID, LEVELS, TOTAL_LEVELS } from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';

interface LevelTransitionModalProps {
  completedLevel: LevelId;
  character: CharacterId;
  maxUnlockedLevel: LevelId;
  onContinue: () => void;
  onReplayLevel: () => void;
  onPlayKurtSecret: () => void;
}

export const LevelTransitionModal: React.FC<LevelTransitionModalProps> = ({
  completedLevel,
  character,
  maxUnlockedLevel,
  onContinue,
  onReplayLevel,
  onPlayKurtSecret,
}) => {
  const cat = CHARACTERS[character];
  const happyImg =
    character === 'murka' ? ASSET_PATHS['murka-happy'] : ASSET_PATHS['kurt-happy'];

  const isKurtSecretCompleted = completedLevel === KURT_SECRET_LEVEL_ID;
  const offerKurtSecretNow = character === 'kurt' && completedLevel === 1;

  const resumeLevelId: LevelId = isKurtSecretCompleted
    ? ((maxUnlockedLevel >= 2 ? 2 : 1) as LevelId)
    : (Math.min(TOTAL_LEVELS, completedLevel + 1) as LevelId);
  const nextLevel = LEVELS[resumeLevelId];

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="cozy-modal-card">
        <span className="level-badge">
          {isKurtSecretCompleted
            ? '🚿 Таємну місію Курта виконано!'
            : `✨ Рівень ${completedLevel} із ${TOTAL_LEVELS} пройдено!`}
        </span>
        <img src={happyImg} alt={cat.name} className="finale-cat-img" draggable={false} />
        <h2 className="modal-title">
          {isKurtSecretCompleted
            ? 'Підступну лійку переможено! 🏆'
            : offerKurtSecretNow
              ? 'Курт почув булькання у ванні! 🚿'
              : `${cat.name} прямує далі!`}
        </h2>

        {offerKurtSecretNow ? (
          <div className="next-level-box secret-highlight">
            <p className="next-level-name">
              🕵️‍♂️ Відкрито ексклюзивний раунд Курта: «Підступна Лійка»!
            </p>
            <p className="next-level-tip">
              Дорогою з кухні Курт помітив у ванні свого головного ворога — лійку від душу, яка
              виринає з-під води й бризкається! Розберемося з нею чи одразу на дахи?
            </p>
          </div>
        ) : (
          <div className="next-level-box">
            <p className="next-level-name">
              Далі — {nextLevel.shortLabel}: «{nextLevel.title}»
            </p>
            <p className="next-level-tip">{nextLevel.introTip}</p>
          </div>
        )}

        <div className="modal-actions-stack">
          {offerKurtSecretNow && (
            <button
              type="button"
              className="primary-btn secret-bath-btn"
              onClick={onPlayKurtSecret}
            >
              🚿 Таємний раунд: Битва з лійкою!
            </button>
          )}

          <button
            type="button"
            className={offerKurtSecretNow ? 'secondary-btn' : 'primary-btn'}
            onClick={onContinue}
          >
            {offerKurtSecretNow
              ? 'Одразу на Рівень 2 (Зимові Дахи) 🐾'
              : isKurtSecretCompleted
                ? `До маршруту (${nextLevel.shortLabel}) 🐾`
                : 'Біжимо далі! 🐾'}
          </button>

          <button type="button" className="secondary-btn subtle" onClick={onReplayLevel}>
            Спробувати цей раунд ще раз 🔄
          </button>
        </div>
      </div>
    </div>
  );
};
