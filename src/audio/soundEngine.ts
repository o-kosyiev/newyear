import type { LevelId } from '../game/types';

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type AudioSessionNavigator = Navigator & {
  audioSession?: {
    type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
  };
};

const MENU_TARGET_VOL = 0.62;
const LEVEL_MASTER_GAIN = 0.85;
const CROSSFADE_MS = 350;

// 8 distinct cozy music-box melodies matching each level's scenery & mood
const MELODIES: Record<LevelId, number[]> = {
  1: [
    349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 349.23,
    293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 0,
  ],
  2: [
    440.0, 523.25, 659.25, 587.33, 523.25, 493.88, 440.0, 392.0,
    440.0, 523.25, 659.25, 783.99, 698.46, 659.25, 587.33, 0,
  ],
  3: [
    523.25, 659.25, 783.99, 659.25, 698.46, 587.33, 523.25, 392.0,
    523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25,
  ],
  4: [
    783.99, 659.25, 523.25, 659.25, 880.0, 783.99, 659.25, 0,
    698.46, 587.33, 523.25, 587.33, 783.99, 659.25, 523.25, 0,
  ],
  // 5: Uplifting ascending starry Christmas tree climb ("Підкорення ялинки")
  5: [
    523.25, 659.25, 783.99, 1046.5, 880.0, 1046.5, 1174.66, 1046.5,
    659.25, 783.99, 987.77, 1174.66, 1318.5, 1174.66, 1046.5, 783.99,
  ],
  // 6: Sneaky tiptoe staccato stealth motif ("Тихий тигидик")
  6: [
    293.66, 0, 349.23, 0, 440.0, 0, 466.16, 440.0,
    349.23, 0, 329.63, 0, 293.66, 0, 0, 0,
  ],
  // 7: Playful curious cat-in-a-box puzzle melody ("Де сховався подарунок?")
  7: [
    523.25, 587.33, 659.25, 0, 659.25, 783.99, 698.46, 0,
    587.33, 659.25, 523.25, 587.33, 783.99, 0, 1046.5, 0,
  ],
  // 8: Grand festive fireplace hall & New Year tree finale melody
  8: [
    698.46, 880.0, 1046.5, 880.0, 783.99, 698.46, 587.33, 698.46,
    523.25, 698.46, 880.0, 1046.5, 1174.66, 1046.5, 880.0, 698.46,
  ],
  // 9: Bubbly mischievous bathroom splash melody for Kurt's Secret Showerhead Battle!
  9: [
    587.33, 783.99, 987.77, 783.99, 1174.66, 0, 987.77, 783.99,
    659.25, 783.99, 1046.5, 783.99, 1318.5, 0, 1174.66, 987.77,
  ],
  // 10: Sunny breezy Spanish/Mediterranean summer terrace melody for Murka on Mallorca!
  10: [
    659.25, 830.61, 987.77, 1318.5, 1174.66, 987.77, 830.61, 987.77,
    739.99, 880.0, 1108.73, 1318.5, 1174.66, 987.77, 830.61, 659.25,
  ],
};

const BASS_NOTES = [174.61, 146.83, 233.08, 196.0];
const COLLECT_SCALE = [698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91];

class CozySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private menuAudio: HTMLAudioElement | null = null;
  private menuFadeTimer: number | null = null;
  private audioMode: 'intro' | 'select' | 'level' = 'intro';
  private muted = false;
  private gameplayPaused = false;
  private unlocked = false;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private currentLevel: LevelId = 1;
  private musicPlaying = false;
  private lastPurrAt = 0;
  private lastTactileAt = 0;
  private gestureUnlockBound = false;

  constructor() {
    this.bindGlobalFirstGestureUnlock();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.clearMenuFade();
          this.pauseLoopOnly();
          this.menuAudio?.pause();
        } else if (!this.muted) {
          if (this.audioMode === 'intro') {
            this.playMenuElement(true);
          } else if (this.audioMode === 'level' && this.musicPlaying && !this.gameplayPaused) {
            this.resumeContextIfNeeded();
            this.startLoopTimer();
          }
        }
      });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pageshow', () => {
        if (!this.muted && !document.hidden) {
          this.resumeContextIfNeeded();
          if (this.audioMode === 'intro') {
            this.playMenuElement(false);
          } else if (this.audioMode === 'level' && this.musicPlaying && !this.gameplayPaused) {
            this.startLoopTimer();
          }
        }
      });
      window.addEventListener('focus', () => {
        if (!this.muted && !document.hidden && this.audioMode === 'intro') {
          this.playMenuElement(false);
        }
      });
    }
  }

  /**
   * Attaches low-level capture listeners from millisecond 0 (even during PreloaderScreen)
   * so if browser autoplay policy deferred audio, the very first user gesture starts it reliably.
   * Listeners are ONLY removed once `audio.play()` actually resolves (never on transient synchronous `paused=false`).
   */
  private bindGlobalFirstGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureUnlockBound) return;
    this.gestureUnlockBound = true;

    const events = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'];
    const removeAll = () => {
      for (const ev of events) {
        window.removeEventListener(ev, onFirstGesture, true);
      }
    };

    const onFirstGesture = () => {
      this.unlock();
      if (this.audioMode !== 'intro') {
        removeAll();
        return;
      }
      if (!this.muted) {
        void this.playMenuElement(false).then((started) => {
          if (started || this.audioMode !== 'intro') {
            removeAll();
          }
        });
      }
    };

    for (const ev of events) {
      window.addEventListener(ev, onFirstGesture, { capture: true, passive: true });
    }
  }

  private clearMenuFade(): void {
    if (this.menuFadeTimer !== null) {
      window.clearInterval(this.menuFadeTimer);
      this.menuFadeTimer = null;
    }
  }

  private ensureMenuAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.menuAudio) {
      const existing =
        typeof document !== 'undefined'
          ? (document.getElementById('intro-jingle-audio') as HTMLAudioElement | null)
          : null;
      const audio = existing ?? new Audio('./assets/indian-jingle-bells.mp3');
      audio.loop = true;
      audio.preload = 'auto';
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      try {
        audio.volume = MENU_TARGET_VOL;
      } catch {
        // Ignore read-only volume on older iOS devices
      }
      audio.muted = this.muted;

      const tryAutoPlayWhenReady = () => {
        if (this.audioMode === 'intro' && !this.muted && audio.paused) {
          void audio.play().catch(() => {
            // Browser requires first user gesture; bindGlobalFirstGestureUnlock handles it
          });
        }
      };
      audio.addEventListener('canplay', tryAutoPlayWhenReady);
      audio.addEventListener('loadeddata', tryAutoPlayWhenReady);

      this.menuAudio = audio;
    }
    return this.menuAudio;
  }

  private fadeMenuAudioTo(targetVol: number, durationMs: number, stopOnComplete: boolean): void {
    const audio = this.menuAudio;
    if (!audio) return;
    this.clearMenuFade();

    let currentVol = audio.volume;
    try {
      const probe = Math.max(0, Math.min(1, currentVol));
      audio.volume = probe;
    } catch {
      if (stopOnComplete) {
        audio.pause();
        audio.currentTime = 0;
      }
      return;
    }

    const steps = Math.max(1, Math.round(durationMs / 25));
    let step = 0;
    const startVol = currentVol;

    this.menuFadeTimer = window.setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      const nextVol = startVol + (targetVol - startVol) * t;
      try {
        audio.volume = Math.max(0, Math.min(1, nextVol));
      } catch {
        // Ignore if hardware-locked
      }
      if (t >= 1) {
        this.clearMenuFade();
        if (stopOnComplete && this.audioMode !== 'intro') {
          audio.pause();
          audio.currentTime = 0;
        }
      }
    }, 25);
  }

  private playMenuElement(withFadeIn = false): Promise<boolean> {
    const audio = this.ensureMenuAudio();
    if (!audio || this.muted || this.audioMode !== 'intro') {
      return Promise.resolve(false);
    }
    this.clearMenuFade();
    audio.muted = false;

    if (audio.paused) {
      try {
        audio.volume = withFadeIn ? 0.04 : MENU_TARGET_VOL;
      } catch {
        // Ignore hardware-locked iOS volume
      }
      return audio
        .play()
        .then(() => {
          if (withFadeIn && this.audioMode === 'intro' && !this.muted) {
            this.fadeMenuAudioTo(MENU_TARGET_VOL, CROSSFADE_MS, false);
          }
          return !audio.paused;
        })
        .catch(() => {
          // Blocked by fresh-origin autoplay policy until first user gesture
          return false;
        });
    }

    if (withFadeIn) {
      this.fadeMenuAudioTo(MENU_TARGET_VOL, CROSSFADE_MS, false);
    }
    return Promise.resolve(true);
  }

  public isIntroAudioPlaying(): boolean {
    return Boolean(this.menuAudio && !this.menuAudio.paused);
  }

  /**
   * Attempts unmuted autoplay of `indian-jingle-bells.mp3` on Page 1.
   * Resolves `true` if playback is permitted/active (or intentionally muted),
   * or `false` if browser Autoplay Policy threw `NotAllowedError` requiring a user tap.
   */
  public tryAutoplayIntro(): Promise<boolean> {
    this.syncIosAudioSession();
    this.audioMode = 'intro';
    this.gameplayPaused = false;
    this.musicPlaying = false;
    this.pauseLoopOnly();

    if (this.muted) return Promise.resolve(true);
    if (this.isIntroAudioPlaying()) return Promise.resolve(true);

    const playPromise = this.playMenuElement(false);
    const bufferTimeout = new Promise<boolean>((resolve) => {
      window.setTimeout(() => {
        resolve(this.isIntroAudioPlaying());
      }, 480);
    });
    return Promise.race([playPromise, bufferTimeout]);
  }

  private crossfadeOutMenuElement(): void {
    if (!this.menuAudio || this.menuAudio.paused) return;
    this.fadeMenuAudioTo(0, CROSSFADE_MS, true);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : LEVEL_MASTER_GAIN;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /**
   * Configures iOS 17+/26 Safari `navigator.audioSession` to `'playback'` when unmuted
   * so Web Audio API & <audio> play even when the iPhone hardware Ring/Silent switch is on Silent.
   */
  private syncIosAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as AudioSessionNavigator;
      if (nav.audioSession) {
        nav.audioSession.type = this.muted ? 'ambient' : 'playback';
      }
    } catch {
      // Ignore on browsers without W3C AudioSession support
    }
  }

  public unlock(): void {
    this.syncIosAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.resumeContextIfNeeded();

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

  public resumeContextIfNeeded(): void {
    if (!this.ctx) return;
    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume().catch(() => {
        // Will retry on next user tap
      });
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncIosAudioSession();
    const audio = this.ensureMenuAudio();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : LEVEL_MASTER_GAIN, now);
    }
    if (audio) {
      audio.muted = this.muted;
      if (this.muted) audio.pause();
    }
    if (this.muted) {
      this.pauseLoopOnly();
    }
  }

  public toggleMute(): boolean {
    this.unlock();
    this.muted = !this.muted;
    this.syncIosAudioSession();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : LEVEL_MASTER_GAIN, now, 0.05);
    }
    if (this.menuAudio) {
      this.menuAudio.muted = this.muted;
    }
    if (this.muted) {
      this.clearMenuFade();
      this.pauseLoopOnly();
      this.menuAudio?.pause();
    } else if (this.audioMode === 'intro') {
      this.playMenuElement(true);
    } else if (this.audioMode === 'level' && this.musicPlaying && !this.gameplayPaused) {
      this.resumeContextIfNeeded();
      this.startLoopTimer();
    }
    return this.muted;
  }

  public setGameplayPaused(paused: boolean): void {
    this.gameplayPaused = paused;
    if (this.audioMode !== 'level') return;
    if (paused) {
      this.pauseLoopOnly();
    } else if (this.musicPlaying && !this.muted) {
      this.resumeContextIfNeeded();
      this.startLoopTimer();
    }
  }

  /**
   * Plays indian-jingle-bells.mp3 STRICTLY on Page 1 (Intro briefing screen).
   */
  public startIntroMusic(): void {
    this.syncIosAudioSession();
    const wasOther = this.audioMode !== 'intro';
    this.audioMode = 'intro';
    this.gameplayPaused = false;
    this.musicPlaying = false;
    this.pauseLoopOnly();
    this.playMenuElement(wasOther);
  }

  /**
   * Enters Page 2 (Character & Level Select): smoothly fades out indian-jingle-bells.mp3
   * and stops gameplay music so only crisp UI chimes & cat purring play.
   */
  public enterSelectScreen(): void {
    this.audioMode = 'select';
    this.gameplayPaused = false;
    this.musicPlaying = false;
    this.pauseLoopOnly();
    this.crossfadeOutMenuElement();
  }

  public setLevelMood(level: LevelId): void {
    const changed = this.currentLevel !== level;
    this.currentLevel = level;
    if (
      changed &&
      this.audioMode === 'level' &&
      this.musicPlaying &&
      !this.gameplayPaused &&
      !this.muted
    ) {
      this.pauseLoopOnly();
      this.startLoopTimer();
    }
  }

  /**
   * Smoothly crossfades out indian-jingle-bells.mp3 (~350ms) and fades in synthesized Web Audio melody.
   */
  public startMusic(level: LevelId = 1): void {
    this.audioMode = 'level';
    this.gameplayPaused = false;
    this.crossfadeOutMenuElement();
    this.currentLevel = level;
    this.musicPlaying = true;
    if (this.muted) return;

    this.unlock();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.05, now);
      this.masterGain.gain.linearRampToValueAtTime(LEVEL_MASTER_GAIN, now + CROSSFADE_MS / 1000);
    }
    this.startLoopTimer();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.gameplayPaused = false;
    this.pauseLoopOnly();
    this.clearMenuFade();
    if (this.menuAudio) {
      this.menuAudio.pause();
      this.menuAudio.currentTime = 0;
    }
  }

  private pauseLoopOnly(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startLoopTimer(): void {
    if (this.musicTimer !== null || this.muted || this.gameplayPaused) return;
    const stepMsMap: Record<LevelId, number> = {
      1: 335,
      2: 310,
      3: 280,
      4: 270,
      5: 255,
      6: 295,
      7: 275,
      8: 250,
      9: 240,
      10: 235,
    };
    this.musicTimer = window.setInterval(() => {
      this.playMusicStep();
    }, stepMsMap[this.currentLevel]);
  }

  private playMusicStep(): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted || this.gameplayPaused || ctx.state !== 'running') return;

    const melody = MELODIES[this.currentLevel];
    const freq = melody[this.stepIndex % melody.length];
    const now = ctx.currentTime;
    const isStealth = this.currentLevel === 6;

    if (freq > 0) {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmGain = ctx.createGain();

      osc.type = isStealth ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, now);
      harmGain.gain.setValueAtTime(isStealth ? 0.1 : 0.18, now);

      const dur = isStealth ? 0.24 : 0.58;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isStealth ? 0.055 : 0.07, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(out);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + dur + 0.03);
      harmonic.stop(now + dur + 0.03);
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
      padGain.gain.linearRampToValueAtTime(0.045, now + 0.08);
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

  /**
   * Warm, cozy synthesized cat purr (25 Hz rumble modulation) when petting Murka or Kurt!
   */
  public playPurr(): void {
    this.unlock();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const nowMs = performance.now();
    if (nowMs - this.lastPurrAt < 580) return;
    this.lastPurrAt = nowMs;

    const now = ctx.currentTime;
    const dur = 0.68;

    const carrier = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(56, now);
    carrier.frequency.linearRampToValueAtTime(64, now + dur * 0.55);
    carrier.frequency.linearRampToValueAtTime(52, now + dur);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(195, now);
    filter.Q.setValueAtTime(2.4, now);

    // 25 Hz AM purr rattle
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(25, now);
    lfoDepth.gain.setValueAtTime(0.11, now);
    modGain.gain.setValueAtTime(0.13, now);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.95, now + 0.09);
    env.gain.setValueAtTime(0.9, now + dur - 0.16);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    lfo.connect(lfoDepth);
    lfoDepth.connect(modGain.gain);

    carrier.connect(filter);
    filter.connect(modGain);
    modGain.connect(env);
    env.connect(out);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + dur + 0.03);
    lfo.stop(now + dur + 0.03);

    // Tiny affectionate soft chirp overtone
    this.playBellNote(659.25, now + 0.08, 0.045, 0.24);
  }

  /**
   * Classic home two-tone doorbell ("Дзінь-дон!") triggering Kurt's fridge dash!
   */
  public playDoorbell(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    this.playBellNote(659.25, now, 0.17, 0.42); // E5 Ding
    this.playBellNote(523.25, now + 0.24, 0.18, 0.62); // C5 Dong
  }

  /**
   * Playful plastic LEGO brick tumble clatter when knocked off a shelf!
   */
  public playLegoClatter(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const clicks = [980, 1340, 830, 1160];
    clicks.forEach((freq, idx) => {
      const t = now + idx * 0.048;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.58, t + 0.042);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.055);
    });
  }

  /**
   * Metallic hollow shower hose bat + droplet sparkles when Kurt swats the showerhead!
   */
  public playShowerBat(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.22);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.25);

    this.playBellNote(1318.5, now + 0.05, 0.09, 0.22);
    this.playBellNote(1567.98, now + 0.11, 0.08, 0.22);
  }

  /**
   * Cute crisp pine-needle nibble ("Хрум-хрум!") for Murka chewing Christmas branches!
   */
  public playTreeNibble(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    [0, 0.09].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 0 ? 420 : 510, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.055);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.065);
    });
    this.playBellNote(880.0, now + 0.14, 0.09, 0.22);
  }

  /**
   * Cute rubber ducky squeak ("Пік-кря!") in Kurt's Secret Bathtub Round!
   */
  public playRubberDuck(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    [0, 0.11].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 780 : 940, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 1120 : 720, t + 0.08);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.095);
    });
  }

  /**
   * Funny synthesized seagull squawk ("Каа-ар!") when Murka shoos a seagull on Mallorca!
   */
  public playSeagullSquawk(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.linearRampToValueAtTime(1260, now + 0.05);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.24);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(3.2, now);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.28);

    this.playBellNote(1046.5, now + 0.04, 0.09, 0.22);
  }

  /**
   * Dramatic epic boss-warning fanfare when the Final Mega-Seagull Boss enters on Mallorca!
   */
  public playBossWarning(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    // Dramatic low brass/timpani pulses + minor warning motif
    [0, 0.28, 0.56].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const freq = idx === 2 ? 220 : 196;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.22);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, t);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    });

    this.playBellNote(587.33, now + 0.62, 0.14, 0.36);
    this.playBellNote(698.46, now + 0.76, 0.16, 0.48);
  }

  /**
   * Triumphant fanfare burst when Murka defeats the Mega-Seagull Boss!
   */
  public playBossDefeat(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      this.playBellNote(f, now + idx * 0.065, 0.16, 0.52);
    });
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

  public playStealthWarn(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    this.playBellNote(659.25, now, 0.12, 0.18);
    this.playBellNote(698.46, now + 0.14, 0.14, 0.22);
  }

  public playStealthLook(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    this.playBellNote(440.0, now, 0.14, 0.25);
    this.playBellNote(880.0, now + 0.04, 0.11, 0.28);
  }

  public playStealthSafe(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    this.playBellNote(783.99, now, 0.1, 0.22);
    this.playBellNote(1046.5, now + 0.07, 0.11, 0.28);
  }

  public playBoxShuffle(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playBoxCorrect(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    [587.33, 783.99, 987.77, 1174.66].forEach((f, idx) => {
      this.playBellNote(f, now + idx * 0.065, 0.15, 0.36);
    });
  }

  public playBoxWrong(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.muted) return;
    const now = ctx.currentTime;
    this.playBellNote(392.0, now, 0.13, 0.22);
    this.playBellNote(329.63, now + 0.11, 0.13, 0.28);
  }

  public playOrnamentClink(): void {
    this.resumeContextIfNeeded();
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted) return;

    const now = ctx.currentTime;
    this.playBellNote(1975.53, now, 0.14, 0.16);
    this.playBellNote(1479.98, now + 0.045, 0.12, 0.2);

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

  /**
   * Subtle 15ms low-frequency sub-bass transient (66 Hz -> 40 Hz) coupled to iPhone stereo
   * speakers to reinforce physical tactile feel without muddying music or clicking.
   */
  public playTactilePulse(style: 'light' | 'medium' | 'success' = 'light'): void {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || this.muted || ctx.state !== 'running') return;

    const perfNow = performance.now();
    if (perfNow - this.lastTactileAt < 55) return;
    this.lastTactileAt = perfNow;

    const triggerThump = (startAt: number, peak: number, startHz: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, startAt);
      osc.frequency.exponentialRampToValueAtTime(38, startAt + dur);

      gain.gain.setValueAtTime(0.0008, startAt);
      gain.gain.linearRampToValueAtTime(peak, startAt + 0.0025);
      gain.gain.exponentialRampToValueAtTime(0.0008, startAt + dur);

      osc.connect(gain);
      gain.connect(out);
      osc.start(startAt);
      osc.stop(startAt + dur + 0.005);
    };

    const now = ctx.currentTime;
    if (style === 'success') {
      triggerThump(now, 0.14, 68, 0.016);
      triggerThump(now + 0.055, 0.17, 76, 0.019);
    } else if (style === 'medium') {
      triggerThump(now, 0.14, 66, 0.016);
    } else {
      triggerThump(now, 0.095, 62, 0.013);
    }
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
