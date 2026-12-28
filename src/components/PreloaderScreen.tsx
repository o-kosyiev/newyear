import React from 'react';

interface PreloaderScreenProps {
  percent: number;
}

export const PreloaderScreen: React.FC<PreloaderScreenProps> = ({ percent }) => {
  return (
    <div className="preloader-backdrop" role="status" aria-live="polite">
      <div className="preloader-card">
        <div className="preloader-paws" aria-hidden="true">
          🐾 ✨ 🎄
        </div>
        <h2 className="preloader-title">Будимо пухнастих агентів…</h2>
        <p className="preloader-sub">Готуємо гірлянди, мандаринки та ялинку</p>
        <div className="preloader-track">
          <div className="preloader-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="preloader-pct">{percent}%</span>
      </div>
    </div>
  );
};
