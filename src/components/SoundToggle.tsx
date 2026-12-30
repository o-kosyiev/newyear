import React from 'react';
import { HapticButton } from './HapticButton';

interface SoundToggleProps {
  muted: boolean;
  onToggle: () => void;
}

export const SoundToggle: React.FC<SoundToggleProps> = ({ muted, onToggle }) => {
  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
  };

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    onToggle();
  };

  return (
    <HapticButton
      className="sound-toggle"
      haptic="light"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
      title={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
    >
      {muted ? '🔇' : '🔊'}
    </HapticButton>
  );
};
