import React from 'react';

interface SoundToggleProps {
  muted: boolean;
  onToggle: () => void;
}

export const SoundToggle: React.FC<SoundToggleProps> = ({ muted, onToggle }) => {
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onToggle();
  };

  return (
    <button
      type="button"
      className="sound-toggle"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      aria-label={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
      title={muted ? 'Увімкнути звук' : 'Вимкнути звук'}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
};
