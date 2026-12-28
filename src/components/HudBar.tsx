import React from 'react';
import { ASSET_PATHS } from '../game/assets';
import type { CharacterId, HudSnapshot } from '../game/types';

interface HudBarProps {
  character: CharacterId;
  hud: HudSnapshot;
}

export const HudBar: React.FC<HudBarProps> = ({ character, hud }) => {
  const avatarSrc =
    character === 'murka' ? ASSET_PATHS['murka-portrait'] : ASSET_PATHS['kurt-portrait'];
  const percent = Math.min(100, Math.round((hud.collected / hud.target) * 100));
  const questComplete = hud.questTarget > 0 && hud.questDone >= hud.questTarget;

  return (
    <>
      <div className="hud-layer">
        <div className="hud-card">
          <img src={avatarSrc} alt="" className="hud-avatar" draggable={false} />
          <div className="hud-progress-col">
            <div className="hud-top-row">
              <span className="hud-zone-label">{hud.zoneLabel}</span>
              <span className="hud-count">
                {hud.collected} / {hud.target} 🎄
              </span>
            </div>
            <div className="hud-bar-track">
              <div className="hud-bar-fill" style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>

        {(hud.questTarget > 0 ||
          hud.comboActive ||
          hud.magnetSecondsLeft > 0 ||
          hud.slowMoSecondsLeft > 0) && (
          <div className="hud-subpills">
            {hud.questTarget > 0 && (
              <div className={`quest-pill ${questComplete ? 'done' : ''}`}>
                {hud.questIcon} Завдання: {hud.questDone} / {hud.questTarget}{' '}
                {questComplete ? '✓' : ''}
              </div>
            )}

            {hud.comboActive && <div className="combo-pill">🔥 Комбо x2</div>}

            {hud.magnetSecondsLeft > 0 && (
              <div className="magnet-pill">🌟 Магніт: {hud.magnetSecondsLeft}с</div>
            )}

            {hud.slowMoSecondsLeft > 0 && (
              <div className="slowmo-pill">❄️ Сніговий спокій: {hud.slowMoSecondsLeft}с</div>
            )}
          </div>
        )}
      </div>

      {hud.hintText && <div className="tap-hint-pill">{hud.hintText}</div>}
    </>
  );
};
