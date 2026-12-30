import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import {
  isSecretLevel,
  KURT_SECRET_LEVEL_ID,
  LEVELS,
  MURKA_SECRET_LEVEL_ID,
  TOTAL_LEVELS,
} from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';
import { triggerHaptic } from '../utils/haptics';

interface LevelTransitionModalProps {
  completedLevel: LevelId;
  character: CharacterId;
  murkaSecretCleared: boolean;
  kurtSecretCleared: boolean;
  onContinue: () => void;
  onReplayLevel: () => void;
  onPlayOtherSecret: () => void;
  onQuitToMenu: () => void;
}

export const LevelTransitionModal: React.FC<LevelTransitionModalProps> = ({
  completedLevel,
  character,
  murkaSecretCleared,
  kurtSecretCleared,
  onContinue,
  onReplayLevel,
  onPlayOtherSecret,
  onQuitToMenu,
}) => {
  const cat = CHARACTERS[character];
  const happyImg =
    character === 'murka' ? ASSET_PATHS['murka-happy'] : ASSET_PATHS['kurt-happy'];

  if (isSecretLevel(completedLevel)) {
    const isMallorca = completedLevel === MURKA_SECRET_LEVEL_ID;
    const isBath = completedLevel === KURT_SECRET_LEVEL_ID;
    const allSecretsCleared = murkaSecretCleared && kurtSecretCleared;

    return (
      <div
        className="modal-backdrop"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cozy-modal-card">
          <span className={`level-badge ${allSecretsCleared ? 'gold-badge' : ''}`}>
            {allSecretsCleared
              ? '🏆 100% • Усі котячі таємниці 2027 розкрито!'
              : '🌟 Таємний бонус-раунд пройдено!'}
          </span>
          <img src={happyImg} alt={cat.name} className="finale-cat-img" draggable={false} />
          <h2 className="modal-title">
            {isMallorca
              ? 'Сніданок на Майорці врятовано! 🏝️🏆'
              : 'Підступну лійку переможено! 🚿🏆'}
          </h2>

          <div className="next-level-box secret-highlight">
            <p className="next-level-name">
              {allSecretsCleared
                ? '🌟 Мурка й Курт виконали абсолютно всі місії!'
                : isMallorca
                  ? '🥐 Жодна нахабна чайка не відібрала круасани!'
                  : '🫧 Ванна кімната повністю під контролем Курта!'}
            </p>
            <p className="next-level-tip">
              {allSecretsCleared
                ? 'Пройдено всі 8 новорічних рівнів, сонячну Майорку Мурки та битву Курта у ванні! Справжня котяча легенда 2027 року ✨'
                : isMallorca
                  ? 'Мурка захистила готельний столик біля моря! Хочеш тепер випробувати таємну битву Курта з лійкою у ванні?'
                  : isBath
                    ? 'Курт показав лійці, хто тут головний! Хочеш тепер захистити сніданок із Муркою на сонячній Майорці?'
                    : ''}
            </p>
          </div>

          <div className="modal-actions-stack">
            <button
              type="button"
              className={`primary-btn ${isMallorca ? 'secret-bath-btn' : 'secret-mallorca-btn'}`}
              onClick={() => {
                triggerHaptic('medium');
                onPlayOtherSecret();
              }}
            >
              {isMallorca
                ? '🚿 Таємний раунд Курта: Ванна!'
                : '🏝️ Таємний раунд Мурки: Майорка!'}
            </button>

            <div className="modal-subactions-row">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  triggerHaptic('light');
                  onReplayLevel();
                }}
              >
                🔄 Ще раз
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
  }

  const nextLevelId = Math.min(TOTAL_LEVELS, completedLevel + 1) as LevelId;
  const nextLevel = LEVELS[nextLevelId];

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

        <div className="modal-actions-stack">
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              triggerHaptic('medium');
              onContinue();
            }}
          >
            Наступний рівень ({nextLevelId}/{TOTAL_LEVELS}) 🐾
          </button>

          <div className="modal-subactions-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                triggerHaptic('light');
                onReplayLevel();
              }}
            >
              🔄 Ще раз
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
