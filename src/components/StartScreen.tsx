import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTER_LIST } from '../game/characters';
import {
  getCharacterSecretLevel,
  isSecretLevel,
  LEVEL_LIST,
  TOTAL_LEVELS,
} from '../game/levels';
import type { CharacterId, LevelId } from '../game/types';
import { triggerHaptic } from '../utils/haptics';
import { HapticButton, IosSwitchOverlay } from './HapticButton';

interface StartScreenProps {
  selectedCharacter: CharacterId;
  selectedLevel: LevelId;
  maxUnlockedLevel: LevelId;
  secretUnlocked: boolean;
  mainCampaignCleared: boolean;
  murkaSecretCleared: boolean;
  kurtSecretCleared: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectLevel: (lvl: LevelId) => void;
  onPetCat: () => void;
  onBackToIntro: () => void;
  onStartMission: () => void;
}

const MURKA_PET_LINES = [
  'Мур-мур… ще за вушком! 💛',
  'Пухнастий хвіст тішиться! ✨',
  'Де тут смачна ялинка? 🎄😹',
  'Мрію про Майорку! 🏝️💕',
];

const KURT_PET_LINES = [
  'Пурр… начальник тішиться! 💛',
  'Час скидати Лего! 🧱😸',
  'Холодильник під охороною! 🐾',
  'До паркуру готовий! ✨',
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
  mainCampaignCleared,
  murkaSecretCleared,
  kurtSecretCleared,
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
    }, 175);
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
    (isMoveStroke: boolean, fromNativeSwitch = false) => {
      const now = performance.now();
      if (isMoveStroke && now - lastStrokeAtRef.current < 420) return;
      lastStrokeAtRef.current = now;

      if (!isMoveStroke) {
        triggerHaptic('light', { skipNativeSwitch: fromNativeSwitch });
      }
      onPetCat();
      setIsPurring(true);
      setBounceTick((t) => t + 1);
      setPetPhraseIdx((idx) => idx + 1);

      const symbols = ['💛', '💕', '✨', '🐾'];
      const newHeart: PetHeart = {
        id: nextHeartIdRef.current++,
        offsetX: Math.round((Math.random() - 0.5) * 70),
        symbol: symbols[nextHeartIdRef.current % symbols.length],
      };
      setHearts((prev) => [...prev.slice(-5), newHeart]);

      if (purrTimeoutRef.current !== null) {
        window.clearTimeout(purrTimeoutRef.current);
      }
      purrTimeoutRef.current = window.setTimeout(() => {
        setIsPurring(false);
      }, 2000);
    },
    [onPetCat],
  );

  const stageSpriteSrc = isPurring
    ? ASSET_PATHS[`${selectedCharacter}-happy`]
    : ASSET_PATHS[`${selectedCharacter}-run-${walkFrame}`];

  const activePhrases = selectedCharacter === 'murka' ? MURKA_PET_LINES : KURT_PET_LINES;
  const currentSpeech = activePhrases[petPhraseIdx % activePhrases.length];

  const charSecretLevel = getCharacterSecretLevel(selectedCharacter);
  const isSecretSelected = isSecretLevel(selectedLevel);
  const allSecretsCleared = murkaSecretCleared && kurtSecretCleared;
  const activeCatSecretCleared =
    selectedCharacter === 'murka' ? murkaSecretCleared : kurtSecretCleared;

  const secretButtonLabel = !secretUnlocked
    ? '🔒 Бонус-раунд (після 8 рівня)'
    : selectedCharacter === 'murka'
      ? activeCatSecretCleared
        ? '🏝️ Бонус: Літо на Майорці ✅'
        : '🏝️ Бонус: Літо на Майорці'
      : activeCatSecretCleared
        ? '🚿 Бонус: Битва у ванні ✅'
        : '🚿 Бонус: Битва у ванні';

  const startCtaLabel = isSecretSelected
    ? 'Грати бонус-раунд ✨'
    : selectedLevel === 1
      ? 'Почати місію 🐾'
      : `Грати рівень ${selectedLevel} 🐾`;

  return (
    <div className="screen-overlay select-screen-overlay">
      <HapticButton
        className="back-intro-btn"
        haptic="light"
        onClick={onBackToIntro}
        aria-label="Повернутися до опису місії"
      >
        ← Опис
      </HapticButton>
      <div className="screen-inner select-screen-inner">
        <header className="hero-header select-compact-header">
          <h1 className="select-title">Обери пухнастого агента</h1>
        </header>

        <div className="cards-grid" role="radiogroup" aria-label="Вибір котика">
          {CHARACTER_LIST.map((cat) => {
            const isSelected = cat.id === selectedCharacter;
            const avatarSrc =
              cat.id === 'murka' ? ASSET_PATHS['murka-portrait'] : ASSET_PATHS['kurt-portrait'];

            return (
              <HapticButton
                key={cat.id}
                role="radio"
                aria-checked={isSelected}
                haptic="light"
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
                <p className="cat-bio">{cat.description}</p>
              </HapticButton>
            );
          })}
        </div>

        {/* Clean, airy foreground petting stage — speech bubble pops only on touch! */}
        <div
          className={`menu-pet-stage ${isPurring ? 'purring' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Погладити котика"
          onPointerDown={(e) => {
            e.stopPropagation();
            const fromNativeSwitch =
              (e.target as HTMLElement | null)?.classList?.contains('ios-haptic-switch-input') ??
              false;
            isDraggingPetRef.current = true;
            triggerPetReaction(false, fromNativeSwitch);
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
          {isPurring ? (
            <div className="pet-speech-bubble active">{currentSpeech}</div>
          ) : (
            <span className="pet-idle-caption">погладь котика ✨</span>
          )}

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
          <IosSwitchOverlay scaleX={10} scaleY={6} touchAction="none" />
        </div>

        <footer className="start-footer">
          <div className="level-selector-box">
            <span className={`level-selector-label ${allSecretsCleared ? 'hundred-pct' : ''}`}>
              {allSecretsCleared
                ? '🏆 100% • Усі котячі таємниці відкрито!'
                : maxUnlockedLevel >= TOTAL_LEVELS
                  ? 'Рівні місії'
                  : `Рівні місії (${maxUnlockedLevel}/${TOTAL_LEVELS})`}
            </span>
            <div className="level-chips-grid" role="radiogroup" aria-label="Вибір рівня">
              {LEVEL_LIST.map((lvl) => {
                const locked = lvl.id > maxUnlockedLevel;
                const active = !locked && lvl.id === selectedLevel;
                const cleared =
                  !locked &&
                  (lvl.id < maxUnlockedLevel ||
                    (lvl.id === TOTAL_LEVELS && mainCampaignCleared));
                return (
                  <HapticButton
                    key={lvl.id}
                    role="radio"
                    aria-checked={active}
                    aria-disabled={locked}
                    disabled={locked}
                    haptic="light"
                    title={
                      locked
                        ? `Пройди попередній рівень, щоб відкрити рівень ${lvl.id}`
                        : lvl.title
                    }
                    className={`level-chip ${active ? 'active' : ''} ${locked ? 'locked' : ''} ${
                      cleared && !active ? 'cleared' : ''
                    }`}
                    onClick={() => {
                      if (!locked) {
                        onSelectLevel(lvl.id);
                      }
                    }}
                  >
                    {locked ? `${lvl.id} • 🔒` : lvl.chipLabel}
                  </HapticButton>
                );
              })}
            </div>

            <HapticButton
              role="radio"
              aria-checked={isSecretSelected}
              aria-disabled={!secretUnlocked}
              disabled={!secretUnlocked}
              haptic="light"
              className={`kurt-secret-chip ${
                selectedCharacter === 'murka' ? 'mallorca' : 'bath'
              } ${isSecretSelected ? 'active' : ''} ${!secretUnlocked ? 'locked' : ''}`}
              onClick={() => {
                if (secretUnlocked) {
                  onSelectLevel(charSecretLevel);
                }
              }}
            >
              {secretButtonLabel}
            </HapticButton>
          </div>

          <HapticButton
            className="primary-btn"
            haptic="medium"
            onClick={onStartMission}
          >
            {startCtaLabel}
          </HapticButton>
        </footer>
      </div>
    </div>
  );
};
