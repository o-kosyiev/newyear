import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTER_LIST } from '../game/characters';
import { LEVEL_LIST, TOTAL_LEVELS } from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';

interface StartScreenProps {
  selectedCharacter: CharacterId;
  selectedLevel: LevelId;
  maxUnlockedLevel: LevelId;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectLevel: (lvl: LevelId) => void;
  onBackToIntro: () => void;
  onStartMission: () => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  selectedCharacter,
  selectedLevel,
  maxUnlockedLevel,
  onSelectCharacter,
  onSelectLevel,
  onBackToIntro,
  onStartMission,
}) => {
  const routeHeader =
    maxUnlockedLevel >= TOTAL_LEVELS
      ? 'Маршрут місії (усі 8 рівнів відкрито!) 🎄'
      : `Маршрут місії (відкрито ${maxUnlockedLevel} із ${TOTAL_LEVELS}) 🎄`;

  return (
    <div className="screen-overlay">
      <button
        type="button"
        className="back-intro-btn"
        onClick={onBackToIntro}
        aria-label="Повернутися до опису місії"
      >
        ← Опис
      </button>
      <div className="screen-inner">
        <header className="hero-header hero-header--with-back">
          <div className="year-pill">✨ Новорічний сюрприз 2027 ✨</div>
          <h1 className="hero-title">Нічна місія: Операція Подарунок</h1>
          <p className="hero-subtitle">
            Обери пухнастого агента, щоб дістатися до ялинки!
          </p>
        </header>

        <div className="cards-grid" role="radiogroup" aria-label="Вибір котика">
          {CHARACTER_LIST.map((cat) => {
            const isSelected = cat.id === selectedCharacter;
            const avatarSrc =
              cat.id === 'murka' ? ASSET_PATHS['murka-portrait'] : ASSET_PATHS['kurt-portrait'];

            return (
              <button
                key={cat.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`cat-card ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelectCharacter(cat.id)}
              >
                {isSelected && <span className="selected-badge">Обрано 🐾</span>}
                <div className="cat-avatar-wrap">
                  <img
                    src={avatarSrc}
                    alt={cat.name}
                    className="cat-avatar-img"
                    draggable={false}
                  />
                </div>
                <h2 className="cat-name">{cat.name}</h2>
                <span className="cat-perk-pill">{cat.perkBadge}</span>
                <p className="cat-bio">{cat.description}</p>
              </button>
            );
          })}
        </div>

        <footer className="start-footer">
          <div className="level-selector-box">
            <span className="level-selector-label">{routeHeader}</span>
            <div className="level-chips-grid" role="radiogroup" aria-label="Вибір рівня">
              {LEVEL_LIST.map((lvl) => {
                const locked = lvl.id > maxUnlockedLevel;
                const active = !locked && lvl.id === selectedLevel;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-disabled={locked}
                    disabled={locked}
                    title={
                      locked
                        ? `Пройди попередній рівень, щоб відкрити рівень ${lvl.id}`
                        : lvl.title
                    }
                    className={`level-chip ${active ? 'active' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => {
                      if (!locked) onSelectLevel(lvl.id);
                    }}
                  >
                    {locked ? `${lvl.id} • 🔒` : lvl.chipLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="button" className="primary-btn" onClick={onStartMission}>
            Почати місію 🐾
          </button>
        </footer>
      </div>
    </div>
  );
};
