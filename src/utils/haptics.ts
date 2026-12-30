import { soundEngine } from '../audio/soundEngine';

/**
 * Cross-platform tactile feedback helper optimized for iPhone Safari (iOS 18 – iOS 26.5+/27):
 * 1. Direct physical tap overlays (`<HapticButton>` / `<IosSwitchOverlay>`) use a live,
 *    transparent `<input type="checkbox" switch>` directly under the user's finger so
 *    iOS 26.5+ WebKit fires the hardware Taptic Engine natively on physical touch.
 * 2. `triggerHaptic()` provides `navigator.vibrate` on Chromium/Android, an in-viewport
 *    `<input switch>` + `<label>` fallback for iOS 18–26.4 programmatic pulses, and a subtle
 *    15ms low-frequency stereo sub-bass tactile micro-thump via Web Audio.
 */

export type HapticStyle = 'light' | 'medium' | 'success';

let cachedIsIos: boolean | null = null;
let switchLabelEl: HTMLLabelElement | null = null;
let lastPulseAt = 0;

export function isIosTouchDevice(): boolean {
  if (cachedIsIos !== null) return cachedIsIos;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIPhoneOrIPad = /iPhone|iPad|iPod/i.test(ua);
  const isIPadDesktopMode = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  cachedIsIos = isIPhoneOrIPad || isIPadDesktopMode;
  return cachedIsIos;
}

function ensureIosSwitchLabel(): HTMLLabelElement | null {
  if (typeof document === 'undefined') return null;
  if (switchLabelEl && switchLabelEl.isConnected) return switchLabelEl;

  // Keep inside viewport with opacity: 0 (never offscreen -9999px, display:none, or pointer-events:none)
  // so WebKit keeps the RenderThemeIOS switch control alive.
  const holder = document.createElement('div');
  holder.style.cssText =
    'position:fixed;left:2px;bottom:2px;width:38px;height:24px;opacity:0;z-index:-1;overflow:hidden;';

  const inputId = 'nichna-misiya-taptic-switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = inputId;
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.setAttribute('switch', '');

  const label = document.createElement('label');
  label.htmlFor = inputId;
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'display:block;width:38px;height:24px;';

  holder.appendChild(input);
  holder.appendChild(label);
  document.body.appendChild(holder);
  switchLabelEl = label;
  return switchLabelEl;
}

export interface TriggerHapticOptions {
  /** True when a direct-tap `<input type="checkbox" switch>` overlay already handled this tap. */
  skipNativeSwitch?: boolean;
}

export function triggerHaptic(
  style: HapticStyle = 'light',
  options?: TriggerHapticOptions,
): void {
  if (typeof window === 'undefined') return;

  const now = performance.now();
  const minGap = style === 'light' ? 55 : 45;
  if (now - lastPulseAt < minGap) return;
  lastPulseAt = now;

  // Subtle acoustic-tactile low-frequency micro-thump when sound is active
  soundEngine.playTactilePulse(style);

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const pattern =
        style === 'success' ? [14, 40, 22] : style === 'medium' ? 16 : 10;
      navigator.vibrate(pattern);
      return;
    }
  } catch {
    // Fall through to iOS WebKit switch haptics
  }

  if (options?.skipNativeSwitch) {
    return;
  }

  try {
    const label = ensureIosSwitchLabel();
    label?.click();
  } catch {
    // Ignore on unsupported browsers
  }
}
