import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTER_LIST } from '../game/characters';
import {
  getCharacterSecretLevel,
  isSecretLevel,
  LEVEL_LIST,
  MURKA_SECRET_LEVEL_ID,
  TOTAL_LEVELS,
} from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';

interface StartScreenProps {
  selectedCharacter: CharacterId;
  selectedLevel: LevelId;
  maxUnlockedLevel: LevelId;
  secretUnlocked: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectLevel: (lvl: LevelId) => void;
  onPetCat: () => void;
  onBackToIntro: () => void;
  onStartMission: () => void;
}

const MURKA_PET_LINES = [
  'Мур-мур-мур… Почухай ще за вушком! 💛',
  'Пухнастий хвіст задоволений! 🐾✨',
  'Мурка заряджена гризти ялинку! 🎄😹',
  'Мрію про круасан на Майорці! 🏝️💕',
];

const KURT_PET_LINES = [
  'Пурр-мурр… Начальник задоволений! 💛',
  'Ще трохи — і піду скидати Лего! 🧱😸',
  'Холодильник і ванна під контролем! 🚿🐾',
  'Мур-паркур активовано! ✨🐾',
];

interface PetHeart {
  id: number;
  offsetX: number;
  symbol: string;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  selectedCharacter,
  selectedLevel,
  maxUnlockedLevel,
  secretUnlocked,
  onSelectCharacter,
  onSelectLevel,
  onPetCat,
  onBackToIntro,
  onStartMission,
}) => {
  const [walkFrame, setWalkFrame] = useState<1 | 2 | 3>(1);
  const [isPurring, setIsPurring] = useState(false);
  const [petPhraseIdx, setPetPhraseIdx] = useState(0);
  const [hearts, setHearts] = useState<PetHeart[]>([]);
  const [bounceTick, setBounceTick] = useState(0);

  const isDraggingPetRef = useRef(false);
  const lastStrokeAtRef = useRef(0);
  const purrTimeoutRef = useRef<number | null>(null);
  const nextHeartIdRef = useRef(1);

  useEffect(() => {
    const id = window.setInterval(() => {
      setWalkFrame((prev) => ((prev % 3) + 1) as 1 | 2 | 3);
    }, 165);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (purrTimeoutRef.current !== null) {
        window.clearTimeout(purrTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setIsPurring(false);
    setPetPhraseIdx(0);
  }, [selectedCharacter]);

  const triggerPetReaction = useCallback(
    (isMoveStroke: boolean) => {
      const now = performance.now();
      if (isMoveStroke && now - lastStrokeAtRef.current < 420) return;
      lastStrokeAtRef.current = now;

      onPetCat();
      setIsPurring(true);
      setBounceTick((t) => t + 1);
      setPetPhraseIdx((idx) => idx + 1);

      const symbols = ['💛', '💕', '✨', '🐾'];
      const newHeart: PetHeart = {
        id: nextHeartIdRef.current++,
        offsetX: Math.round((Math.random() - 0.5) * 76),
        symbol: symbols[nextHeartIdRef.current % symbols.length],
      };
      setHearts((prev) => [...prev.slice(-5), newHeart]);

      if (purrTimeoutRef.current !== null) {
        window.clearTimeout(purrTimeoutRef.current);
      }
      purrTimeoutRef.current = window.setTimeout(() => {
        setIsPurring(false);
      }, 2100);
    },
    [onPetCat],
  );

  const routeHeader =
    maxUnlockedLevel >= TOTAL_LEVELS
      ? 'Маршрут місії (усі 8 рівнів відкрито!) 🎄'
      : `Маршрут місії (відкрито ${maxUnlockedLevel} із ${TOTAL_LEVELS}) 🎄`;

  const stageSpriteSrc = isPurring
    ? ASSET_PATHS[`${selectedCharacter}-happy`]
    : ASSET_PATHS[`${selectedCharacter}-run-${walkFrame}`];

  const activePhrases = selectedCharacter === 'murka' ? MURKA_PET_LINES : KURT_PET_LINES;
  const currentSpeech = activePhrases[petPhraseIdx % activePhrases.length];

  const charSecretLevel = getCharacterSecretLevel(selectedCharacter);
  const isSecretSelected = isSecretLevel(selectedLevel);

  const secretButtonLabel = !secretUnlocked
    ? '🔒 Таємний бонус-раунд котика (після 8 рівня)'
    : selectedCharacter === 'murka'
      ? '🏝️ Таємний раунд Мурки: Літо на Майорці!'
      : '🚿 Таємний раунд Курта: Битва з лійкою у ванні!';

  const startCtaLabel = isSecretSelected
    ? selectedLevel === MURKA_SECRET_LEVEL_ID
      ? '🏝️ Почати таємний раунд Мурки!'
      : '🚿 Почати таємний раунд Курта!'
    : selectedLevel === 1
      ? 'Почати місію 🐾'
      : `Грати Рівень ${selectedLevel} із ${TOTAL_LEVELS} 🐾`;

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

        {/* Bright foreground interactive petting stage */}
        <div
          className={`menu-pet-stage ${isPurring ? 'purring' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Погладити котика"
          onPointerDown={(e) => {
            e.stopPropagation();
            isDraggingPetRef.current = true;
            triggerPetReaction(false);
          }}
          onPointerMove={(e) => {
            if (!isDraggingPetRef.current) return;
            e.stopPropagation();
            triggerPetReaction(true);
          }}
          onPointerUp={() => {
            isDraggingPetRef.current = false;
          }}
          onPointerCancel={() => {
            isDraggingPetRef.current = false;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerPetReaction(false);
            }
          }}
        >
          <div className={`pet-speech-bubble ${isPurring ? 'active' : ''}`}>
            {isPurring ? currentSpeech : '✨ Тапни або погладь котика 🐾'}
          </div>

          <div className="pet-cat-figure" key={bounceTick}>
            <div className="pet-cat-glow" aria-hidden="true" />
            <img
              src={stageSpriteSrc}
              alt={selectedCharacter === 'murka' ? 'Мурка' : 'Курт'}
              className={`pet-cat-sprite ${isPurring ? 'happy' : ''}`}
              draggable={false}
            />
            {hearts.map((h) => (
              <span
                key={h.id}
                className="pet-floating-heart"
                style={{ left: `calc(50% + ${h.offsetX}px)` }}
                aria-hidden="true"
              >
                {h.symbol}
              </span>
            ))}
          </div>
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

            <button
              type="button"
              role="radio"
              aria-checked={isSecretSelected}
              aria-disabled={!secretUnlocked}
              disabled={!secretUnlocked}
              className={`kurt-secret-chip ${
                selectedCharacter === 'murka' ? 'mallorca' : 'bath'
              } ${isSecretSelected ? 'active' : ''} ${!secretUnlocked ? 'locked' : ''}`}
              onClick={() => {
                if (secretUnlocked) onSelectLevel(charSecretLevel);
              }}
            >
              {secretButtonLabel}
            </button>
          </div>

          <button type="button" className="primary-btn" onClick={onStartMission}>
            {startCtaLabel}
          </button>
        </footer>
      </div>
    </div>
  );
};
