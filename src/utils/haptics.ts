/**
 * Cross-platform tactile feedback helper optimized for iPhone Safari (iOS 17.4+ / 18 / 26)
 * using WebKit's native `<input type="checkbox" switch>` Taptic Engine pulse,
 * with `navigator.vibrate` fallback on Chromium/Android devices.
 */

export type HapticStyle = 'light' | 'medium' | 'success';

let switchLabelEl: HTMLLabelElement | null = null;
let lastPulseAt = 0;

function ensureIosSwitchLabel(): HTMLLabelElement | null {
  if (typeof document === 'undefined') return null;
  if (switchLabelEl && switchLabelEl.isConnected) return switchLabelEl;

  const holder = document.createElement('div');
  holder.setAttribute('aria-hidden', 'true');
  holder.style.cssText =
    'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';

  const label = document.createElement('label');
  const inputId = 'nichna-misiya-taptic-switch';
  label.htmlFor = inputId;

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = inputId;
  input.tabIndex = -1;
  input.setAttribute('switch', '');

  label.appendChild(input);
  holder.appendChild(label);
  document.body.appendChild(holder);
  switchLabelEl = label;
  return switchLabelEl;
}

/**
 * Call strictly inside synchronous user gesture handlers (click / pointerdown)
 * so iOS Safari fires the hardware Taptic Engine cleanly.
 */
export function triggerHaptic(style: HapticStyle = 'light'): void {
  if (typeof window === 'undefined') return;

  const now = performance.now();
  const minGap = style === 'light' ? 75 : 55;
  if (now - lastPulseAt < minGap) return;
  lastPulseAt = now;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const pattern =
        style === 'success' ? [14, 40, 22] : style === 'medium' ? 16 : 9;
      navigator.vibrate(pattern);
      return;
    }
  } catch {
    // Fallback to iOS WebKit switch haptics below
  }

  try {
    const label = ensureIosSwitchLabel();
    label?.click();
  } catch {
    // Ignore on unsupported browsers
  }
}
