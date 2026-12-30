import React, { useEffect, useState } from 'react';
import { ASSET_PATHS } from '../game/assets';
import { triggerHaptic } from '../utils/haptics';

interface IntroScreenProps {
  onWakeAudio: () => void;
  onProceedToSelect: () => void;
}

function getFestiveYearBadgeText(): string {
  const target = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const diffMs = target - Date.now();
  if (diffMs <= 0) {
    return '✨ З Новим 2027 роком! 🎄';
  }
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const totalHours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (totalHours >= 72) {
    return '🎄 Новорічний сюрприз 2027 ✨';
  }
  if (totalHours >= 24) {
    const days = Math.floor(totalHours / 24);
    const remHours = totalHours % 24;
    return `🎄 До 2027 року: ${days} дн ${remHours} год ✨`;
  }
  if (totalHours >= 1) {
    return `🎄 До 2027 року: ${totalHours} год ${mins} хв ✨`;
  }
  return `🎄 До 2027 року: ${totalMinutes} хв ✨`;
}

export const IntroScreen: React.FC<IntroScreenProps> = ({
  onWakeAudio,
  onProceedToSelect,
}) => {
  const [badgeText, setBadgeText] = useState<string>(() => getFestiveYearBadgeText());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBadgeText(getFestiveYearBadgeText());
    }, 20000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="screen-overlay"
      onPointerDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('button')) {
          onWakeAudio();
        }
      }}
    >
      <div className="screen-inner">
        <header className="hero-header">
          <div className="year-pill">{badgeText}</div>
          <h1 className="hero-title">Нічна місія: Операція Подарунок</h1>
          <p className="hero-subtitle">
            Поки всі сплять, пухнасті агенти вирушають до ялинки!
          </p>
        </header>

        <section className="intro-briefing-card" aria-label="Правила місії">
          <div className="intro-cats-duo">
            <img
              src={ASSET_PATHS['murka-innocent']}
              alt="Мурка"
              className="intro-duo-img"
              draggable={false}
            />
            <img
              src={ASSET_PATHS['prop-secret-gift']}
              alt="Подарунок"
              className="intro-gift-center"
              draggable={false}
            />
            <img
              src={ASSET_PATHS['kurt-innocent']}
              alt="Курт"
              className="intro-duo-img"
              draggable={false}
            />
          </div>

          <ul className="intro-rules-list">
            <li>
              <span className="intro-rule-icon">🗺️</span>
              <span>
                <strong>8 святкових рівнів:</strong> проведи Мурку або Курта від нічної кухні й
                дахів до Головної Ялинки.
              </span>
            </li>
            <li>
              <span className="intro-rule-icon">🍊</span>
              <span>
                <strong>Смаколики та іграшки:</strong> збирай рибки, мандаринки й сніжинки, але
                оминай скляні ялинкові кульки.
              </span>
            </li>
            <li>
              <span className="intro-rule-icon">🎁</span>
              <span>
                <strong>Сюрприз у фіналі:</strong> збий подарунок із ялинки, дізнайся підказку та
                відкрий бонус-історії котиків!
              </span>
            </li>
          </ul>
        </section>

        <footer className="start-footer">
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              triggerHaptic('medium');
              onProceedToSelect();
            }}
          >
            Обрати котика 🐾
          </button>
        </footer>
      </div>
    </div>
  );
};
