import React, { useCallback, useRef } from 'react';
import { type HapticStyle, isIosTouchDevice, triggerHaptic } from '../utils/haptics';

interface IosSwitchOverlayProps {
  scaleX?: number;
  scaleY?: number;
  touchAction?: 'manipulation' | 'none';
  className?: string;
}

const attachWebkitSwitchAttr = (el: HTMLInputElement | null): void => {
  if (el && !el.hasAttribute('switch')) {
    el.setAttribute('switch', '');
  }
};

/**
 * Transparent native `<input type="checkbox" switch>` overlay scaled inside an `overflow: hidden`
 * hit box so a physical finger tap on iPhone Safari (including iOS 26.5+) lands directly on
 * the native WebKit switch control and triggers the hardware Taptic Engine.
 */
export const IosSwitchOverlay: React.FC<IosSwitchOverlayProps> = ({
  scaleX = 11,
  scaleY = 11,
  touchAction = 'manipulation',
  className,
}) => {
  if (!isIosTouchDevice()) return null;

  return (
    <span
      className={`ios-haptic-clip ${className ?? ''}`.trim()}
      aria-hidden="true"
    >
      <input
        ref={attachWebkitSwitchAttr}
        type="checkbox"
        tabIndex={-1}
        aria-hidden="true"
        className="ios-haptic-switch-input"
        style={{
          transform: `scale(${scaleX}, ${scaleY})`,
          touchAction,
        }}
        {...({ switch: '' } as Record<string, string>)}
      />
    </span>
  );
};

export interface HapticButtonProps {
  children: React.ReactNode;
  className?: string;
  haptic?: HapticStyle;
  disabled?: boolean;
  role?: React.AriaRole;
  title?: string;
  'aria-label'?: string;
  'aria-checked'?: boolean;
  'aria-disabled'?: boolean;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
}

export const HapticButton: React.FC<HapticButtonProps> = ({
  children,
  className,
  haptic = 'light',
  disabled = false,
  role,
  title,
  'aria-label': ariaLabel,
  'aria-checked': ariaChecked,
  'aria-disabled': ariaDisabled,
  onClick,
  onPointerDown,
}) => {
  const lastActivateAtRef = useRef(0);
  const useIosOverlay = isIosTouchDevice();

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (disabled) {
        e.preventDefault();
        return;
      }
      const now = performance.now();
      if (now - lastActivateAtRef.current < 50) return;
      lastActivateAtRef.current = now;

      const targetEl = e.target as HTMLElement | null;
      const fromNativeSwitch =
        targetEl?.classList?.contains('ios-haptic-switch-input') ?? false;
      triggerHaptic(haptic, { skipNativeSwitch: fromNativeSwitch });
      onClick?.(e);
    },
    [disabled, haptic, onClick],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerHaptic(haptic);
        onClick?.(e as unknown as React.MouseEvent<HTMLElement>);
      }
    },
    [disabled, haptic, onClick],
  );

  if (useIosOverlay) {
    return (
      <div
        data-haptic-btn="true"
        role={role ?? 'button'}
        tabIndex={disabled ? -1 : 0}
        title={title}
        aria-label={ariaLabel}
        aria-checked={ariaChecked}
        aria-disabled={ariaDisabled ?? (disabled || undefined)}
        className={className}
        onPointerDown={onPointerDown}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        {children}
        {!disabled && <IosSwitchOverlay />}
      </div>
    );
  }

  return (
    <button
      type="button"
      role={role}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-checked={ariaChecked}
      aria-disabled={ariaDisabled}
      className={className}
      onPointerDown={onPointerDown}
      onClick={handleClick}
    >
      {children}
    </button>
  );
};
