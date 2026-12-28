import React from 'react';
import { ASSET_PATHS } from '../game/assets';

interface IntroScreenProps {
  onWakeAudio: () => void;
  onProceedToSelect: () => void;
}

export const IntroScreen: React.FC<IntroScreenProps> = ({
  onWakeAudio,
  onProceedToSelect,
}) => {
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
          <div className="year-pill">🎄 Новорічний сюрприз 2027 ✨</div>
          <h1 className="hero-title">Нічна місія: Операція Подарунок</h1>
          <p className="hero-subtitle">
            Поки всі сплять у новорічну ніч, пухнасті агенти виходять на секретне завдання!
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
                <strong>Пройди всі 8 рівнів:</strong> від тихої квартири, зимових дахів і ярмарку
                до камінної зали з Головною Ялинкою!
              </span>
            </li>
            <li>
              <span className="intro-rule-icon">🍊</span>
              <span>
                <strong>Збирай смаколики:</strong> рибки, мандаринки й чарівні сніжинки, але
                оминай скляні ялинкові кульки!
              </span>
            </li>
            <li>
              <span className="intro-rule-icon">👀</span>
              <span>
                <strong>Котяча хитрість без стресу:</strong> підкорюй високу ялинку, крадися повз
                сплячу господиню, вгадуй коробки й грай без «Game Over»!
              </span>
            </li>
            <li>
              <span className="intro-rule-icon">🎁</span>
              <span>
                <strong>Головна нагорода + секрети:</strong> збий подарунок із ялинки у фіналі,
                дізнайся, де чекає сюрприз, і відкрий таємні раунди котиків!
              </span>
            </li>
          </ul>
        </section>

        <footer className="start-footer">
          <button type="button" className="primary-btn" onClick={onProceedToSelect}>
            Обрати пухнастого агента 🐾
          </button>
        </footer>
      </div>
    </div>
  );
};
