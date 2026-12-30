import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { ASSET_PATHS } from '../game/assets';
import { CHARACTERS } from '../game/characters';
import type { CharacterId, GameScreen } from '../game/types';
import { triggerHaptic } from '../utils/haptics';
import { shareOrDownloadKeepsakeCard } from '../utils/keepsakeCard';

interface FinaleOverlayProps {
  stage: Extract<GameScreen, 'gift-box' | 'gift-card'>;
  character: CharacterId;
  allSecretsCleared: boolean;
  onGiftOpened: () => void;
  onPlaySecretRound: () => void;
  onReplayFinalLevel: () => void;
  onPlayOtherCat: () => void;
  onQuitToMenu: () => void;
}

const CONFETTI_COLORS = ['#ffd666', '#ff8c42', '#ff6b7a', '#59d999', '#fff0b8'];

export const FinaleOverlay: React.FC<FinaleOverlayProps> = ({
  stage,
  character,
  allSecretsCleared,
  onGiftOpened,
  onPlaySecretRound,
  onReplayFinalLevel,
  onPlayOtherCat,
  onQuitToMenu,
}) => {
  const [tapCount, setTapCount] = useState(0);
  const [shakeClass, setShakeClass] = useState('');
  const [keepsakeStatus, setKeepsakeStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const tapsRef = useRef(0);
  const openTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 34 }, (_, idx) => ({
        id: idx,
        left: `${(idx * 29) % 100}%`,
        delay: `${(idx % 9) * 0.14}s`,
        duration: `${2.2 + (idx % 5) * 0.35}s`,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      })),
    [],
  );

  const handleGiftTap = () => {
    if (tapsRef.current >= 3) return;
    const nextTap = (tapsRef.current + 1) as 1 | 2 | 3;
    tapsRef.current = nextTap;

    triggerHaptic(nextTap === 3 ? 'success' : 'medium');
    setTapCount(nextTap);
    soundEngine.playGiftTap(nextTap);

    setShakeClass('');
    window.requestAnimationFrame(() => {
      setShakeClass(nextTap === 1 ? 'shaking-1' : 'shaking-2');
    });

    if (nextTap === 3) {
      openTimerRef.current = window.setTimeout(() => {
        onGiftOpened();
      }, 360);
    }
  };

  if (stage === 'gift-box') {
    return (
      <div
        className="modal-backdrop"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gift-stage">
          <h2 className="gift-prompt-title">
            Ура! Місію виконано! Тапни по подарунку, щоб відкрити 🎁
          </h2>

          <button
            type="button"
            className={`gift-tap-button ${shakeClass}`}
            onClick={handleGiftTap}
            aria-label="Відкрити подарунок"
          >
            <img
              src={ASSET_PATHS['prop-secret-gift']}
              alt="Святковий подарунок"
              className="gift-box-img"
              draggable={false}
            />
          </button>

          <div className="tap-dots" aria-label={`Тапів: ${tapCount} з 3`}>
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className={`tap-dot ${tapCount >= step ? 'filled' : ''}`}
              />
            ))}
          </div>

          <p className="modal-text">
            {tapCount === 0 && 'Залишилось 3 тапи ✨'}
            {tapCount === 1 && 'Стрічка вже розв’язується... Ще 2 тапи! 🎀'}
            {tapCount === 2 && 'Ще один останній тап! 🌟'}
            {tapCount >= 3 && 'Відкриваємо... 🎉'}
          </p>
        </div>
      </div>
    );
  }

  const primaryCatImg =
    character === 'murka' ? ASSET_PATHS['murka-happy'] : ASSET_PATHS['kurt-happy'];
  const buddyCatImg =
    character === 'murka' ? ASSET_PATHS['kurt-happy'] : ASSET_PATHS['murka-happy'];
  const otherCatName = character === 'murka' ? CHARACTERS.kurt.name : CHARACTERS.murka.name;

  const handleSaveKeepsake = async () => {
    if (keepsakeStatus === 'saving') return;
    triggerHaptic('medium');
    soundEngine.playSelect();
    setKeepsakeStatus('saving');
    try {
      const outcome = await shareOrDownloadKeepsakeCard({
        heroCharacter: character,
        allSecretsCleared,
      });
      setKeepsakeStatus(outcome === 'cancelled' ? 'idle' : 'saved');
    } catch {
      setKeepsakeStatus('idle');
    }
  };

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="confetti-burst" aria-hidden="true">
        {confettiPieces.map((p) => (
          <span
            key={p.id}
            className="confetti-piece"
            style={{
              left: p.left,
              backgroundColor: p.color,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}
      </div>

      <div className="cozy-modal-card finale-card-compact">
        {allSecretsCleared && (
          <span className="level-badge gold-badge">
            🏆 100% • Усі котячі таємниці відкрито!
          </span>
        )}
        <div className="finale-cats-row">
          <img src={primaryCatImg} alt="" className="finale-cat-img" draggable={false} />
          <img src={buddyCatImg} alt="" className="finale-cat-img" draggable={false} />
        </div>

        <h2 className="modal-title">З Новим 2027 роком! ✨</h2>

        <p className="modal-text">
          Ти чудово впоралась (і котики теж)! Але головний сюрприз не в телефоні...
        </p>

        <div className="secret-hint-box">
          🎄 Підказка: маленький подарунок уже чекає на тебе під ялинкою! Зазирни туди прямо
          зараз 👀🎁
        </div>

        <div className="modal-actions-stack">
          <button
            type="button"
            className={`primary-btn ${
              character === 'murka' ? 'secret-mallorca-btn' : 'secret-bath-btn'
            }`}
            onClick={() => {
              triggerHaptic('medium');
              onPlaySecretRound();
            }}
          >
            {character === 'murka'
              ? '🏝️ Таємний раунд Мурки: Майорка!'
              : '🚿 Таємний раунд Курта: Ванна!'}
          </button>

          <button
            type="button"
            className={`keepsake-btn ${keepsakeStatus === 'saved' ? 'saved' : ''}`}
            disabled={keepsakeStatus === 'saving'}
            onClick={() => void handleSaveKeepsake()}
          >
            {keepsakeStatus === 'saving'
              ? '✨ Готуємо листівку...'
              : keepsakeStatus === 'saved'
                ? '✅ Листівку збережено на пам’ять!'
                : '📸 Зберегти листівку на пам’ять'}
          </button>

          <button
            type="button"
            className="secondary-btn compact-secondary-btn"
            onClick={() => {
              triggerHaptic('light');
              onPlayOtherCat();
            }}
          >
            Зіграти за іншого котика ({otherCatName}) 🐾
          </button>

          <div className="modal-subactions-row">
            <button
              type="button"
              className="secondary-btn subtle"
              onClick={() => {
                triggerHaptic('light');
                onReplayFinalLevel();
              }}
            >
              🔄 Ще раз фінал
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
