import type { LevelId } from '../game/types';

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

// 5 distinct cozy music-box melodies matching each level's scenery
const MELODIES: Record<LevelId, number[]> = {
  // 1: Sleepy midnight apartment lullaby
  1: [
    349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 349.23,
    293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 0,
  ],
  // 2: Starry moonlit rooftops waltz
  2: [
    440.0, 523.25, 659.25, 587.33, 523.25, 493.88, 440.0, 392.0,
    440.0, 523.25, 659.25, 783.99, 698.46, 659.25, 587.33, 0,
  ],
  // 3: Bouncy snowy street & Christmas market chime
  3: [
    523.25, 659.25, 783.99, 659.25, 698.46, 587.33, 523.25, 392.0,
    523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25,
  ],
  // 4: Playful falling snowflakes staccato celesta
  4: [
    783.99, 659.25, 523.25, 659.25, 880.0, 783.99, 659.25, 0,
    698.46, 587.33, 523.25, 587.33, 783.99, 659.25, 523.25, 0,
  ],
  // 5: Grand festive fireplace hall & New Year tree melody
  5: [
    698.46, 880.0, 1046.5, 880.0, 783.99, 698.46, 587.33, 698.46,
    523.25, 698.46, 880.0, 1046.5, 1174.66, 1046.5, 880.0, 698.46,
  ],
};

const BASS_NOTES = [174.61, 146.83, 233.08, 196.0];
const COLLECT_SCALE = [698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91];

class CozySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private currentLevel: LevelId = 1;
  private musicPlaying = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pauseLoopOnly();
        } else if (this.musicPlaying && !this.muted) {
          this.resumeContextIfNeeded();
          this.startLoopTimer();
        }
      });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    if (!this.unlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
        this.unlocked = true;
      } catch {
        // Ignore unlock quirks
      }
    }
  }

  private resumeContextIfNeeded(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.unlock();
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, now, 0.04);
    }
    if (this.muted) {
      this.pauseLoopOnly();
    } else if (this.musicPlaying) {
      this.startLoopTimer();
    }
    return this.muted;
  }

  public setLevelMood(level: LevelId): void {
    const changed = this.currentLevel !== level;
    this.currentLevel = level;
    if (changed && this.musicPlaying && !this.muted) {
      this.pauseLoopOnly();
      this.startLoopTimer();
    }
  }

  public startMusic(level: LevelId = 1): void {
    this.currentLevel = level;
    this.musicPlaying = true;
    if (this.muted) return;
    this.unlock();
    this.startLoopTimer();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.pauseLoopOnly();
  }

  private pauseLoopOnly(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startLoopTimer(): void {
    if (this.musicTimer !== null || this.muted) return;
    const stepMsMap: Record<LevelId, number> = {
      1: 335,
      2: 310,
      3: 280,
      4: 270,
      5: 255,
    };
    this.musicTimer = window.setInterval(() => {
      this.playMusicStep();
    }, stepMsMap[this.currentLevel]);
  }

  private playMusicStep(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted || ctx.state !== 'running') return;

    const melody = MELODIES[this.currentLevel];
    const freq = melody[this.stepIndex % melody.length];
    const now = ctx.currentTime;

    if (freq > 0) {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, now);
      harmGain.gain.setValueAtTime(0.18, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(out);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + 0.62);
      harmonic.stop(now + 0.62);
    }

    if (this.stepIndex % 4 === 0) {
      const bassFreq = BASS_NOTES[Math.floor(this.stepIndex / 4) % BASS_NOTES.length];
      const pad = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const padGain = ctx.createGain();

      pad.type = 'triangle';
      pad.frequency.setValueAtTime(bassFreq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);

      padGain.gain.setValueAtTime(0.001, now);
      padGain.gain.linearRampToValueAtTime(0.048, now + 0.08);
      padGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

      pad.connect(filter);
      filter.connect(padGain);
      padGain.connect(out);

      pad.start(now);
      pad.stop(now + 1.1);
    }

    this.stepIndex = (this.stepIndex + 1) % 16;
  }

  public playSelect(): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    this.playBellNote(587.33, now, 0.11, 0.22);
    this.playBellNote(880.0, now + 0.06, 0.1, 0.28);
  }

  public playJump(isDouble: boolean): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDouble ? 430 : 290, now);
    osc.frequency.exponentialRampToValueAtTime(isDouble ? 760 : 520, now + 0.13);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);

    if (isDouble) {
      this.playBellNote(1174.66, now + 0.04, 0.08, 0.22);
    }
  }

  public playPillowBounce(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);

    this.playBellNote(1046.5, now + 0.06, 0.11, 0.28);
  }

  public playCollect(itemNumber: number): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    const f1 = COLLECT_SCALE[itemNumber % COLLECT_SCALE.length];
    this.playBellNote(f1, now, 0.13, 0.26);
    this.playBellNote(f1 * 1.5, now + 0.05, 0.085, 0.24);
  }

  public playSnowflakeCatch(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    this.playBellNote(1046.5, now, 0.13, 0.32);
    this.playBellNote(1318.5, now + 0.06, 0.12, 0.34);
    this.playBellNote(1567.98, now + 0.12, 0.11, 0.38);
  }

  public playComboActivate(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    [659.25, 880.0, 1174.66].forEach((f, idx) => {
      this.playBellNote(f, now + idx * 0.055, 0.13, 0.3);
    });
  }

  public playLanternLight(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playBellNote(f, now + idx * 0.05, 0.15, 0.42);
    });
  }

  public playGoldenBell(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    this.playBellNote(1174.66, now, 0.19, 0.65);
    this.playBellNote(1760.0, now + 0.03, 0.14, 0.55);
    this.playBellNote(2349.32, now + 0.06, 0.09, 0.45);
  }

  public playIceSlide(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    this.playBellNote(1396.91, now, 0.07, 0.18);
    this.playBellNote(1567.98, now + 0.05, 0.07, 0.2);
  }

  public playMagnetPowerup(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      this.playBellNote(f, now + idx * 0.055, 0.11, 0.34);
    });
  }

  /**
   * Fragile glass Christmas ornament clink + cute surprised cat mew!
   */
  public playOrnamentClink(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    // High glass clink notes
    this.playBellNote(1975.53, now, 0.14, 0.16);
    this.playBellNote(1479.98, now + 0.045, 0.12, 0.2);

    // Quick surprised "mew!"
    const meow = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    meow.type = 'triangle';
    meow.frequency.setValueAtTime(640, now + 0.03);
    meow.frequency.exponentialRampToValueAtTime(430, now + 0.24);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.Q.setValueAtTime(2.2, now);
    gain.gain.setValueAtTime(0.001, now + 0.03);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    meow.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    meow.start(now + 0.03);
    meow.stop(now + 0.28);
  }

  public playBump(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const meow = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    meow.type = 'triangle';
    meow.frequency.setValueAtTime(510, now);
    meow.frequency.linearRampToValueAtTime(710, now + 0.09);
    meow.frequency.exponentialRampToValueAtTime(410, now + 0.32);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(2.4, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.21, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    meow.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    meow.start(now);
    meow.stop(now + 0.36);

    const boing = ctx.createOscillator();
    const bGain = ctx.createGain();
    boing.type = 'sine';
    boing.frequency.setValueAtTime(160, now);
    boing.frequency.exponentialRampToValueAtTime(270, now + 0.12);
    bGain.gain.setValueAtTime(0.12, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    boing.connect(bGain);
    bGain.connect(out);
    boing.start(now);
    boing.stop(now + 0.15);
  }

  public playLevelClear(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || this.muted) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playBellNote(f, now + i * 0.09, 0.15, 0.45);
    });
  }

  public playTreeBat(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || this.muted) return;

    const now = ctx.currentTime;
    this.playBellNote(783.99, now, 0.15, 0.25);
    this.playBellNote(1046.5, now + 0.08, 0.16, 0.35);
    this.playBellNote(1396.91, now + 0.16, 0.16, 0.5);
  }

  public playGiftTap(step: 1 | 2 | 3): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || this.muted) return;

    const now = ctx.currentTime;
    if (step === 1) {
      this.playBellNote(587.33, now, 0.16, 0.3);
      this.playBellNote(880.0, now + 0.06, 0.12, 0.3);
    } else if (step === 2) {
      this.playBellNote(698.46, now, 0.17, 0.32);
      this.playBellNote(1046.5, now + 0.06, 0.15, 0.35);
    } else {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      chord.forEach((f, idx) => {
        this.playBellNote(f, now + idx * 0.075, 0.17, 0.8);
      });
    }
  }

  private playBellNote(freq: number, startTime: number, peakGain: number, duration: number): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out) return;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, startTime);
    overGain.gain.setValueAtTime(0.22, startTime);

    gain.gain.setValueAtTime(0.0008, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(out);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.02);
    overtone.stop(startTime + duration + 0.02);
  }
}

export const soundEngine = new CozySoundEngine();
