import { useEffect, useState } from 'react';

const MUTE_STORAGE_KEY = 'psi_sound_muted';
const MUTE_EVENT = 'psi:sound-muted-change';

let audioCtx: AudioContext | null = null;
let noiseCache: AudioBuffer | null = null;
let lastTickTime = 0;
let lastClickTime = 0;

export type KeyTickKind = 'normal' | 'space' | 'backspace' | 'enter';

/** Detects touch/mobile devices so synthetic clicks & keystrokes only play on phones/tablets. */
export const isMobileDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)')?.matches ?? false;
  const ua = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  );
  return (coarse && noHover) || ua;
};

export const isSoundMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setSoundMuted = (muted: boolean): void => {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(MUTE_EVENT, { detail: muted }));
  if (activeRadioAudio) {
    activeRadioAudio.muted = muted;
  }
  if (activeVintageChain) {
    applyVintageChainParams(activeVintageChain, isVintageRadioFilterEnabled());
  }
  syncAmbientState();
};

export const toggleSoundMuted = (): boolean => {
  const next = !isSoundMuted();
  setSoundMuted(next);
  if (!next) {
    // Soft audible confirmation on mobile; silent relay confirmation on desktop
    if (isMobileDevice()) {
      playClick();
    } else {
      playRelayTick(0.45);
    }
  }
  return next;
};

export const useSoundMuted = (): [boolean, () => void] => {
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setMuted(typeof detail === 'boolean' ? detail : isSoundMuted());
    };
    window.addEventListener(MUTE_EVENT, handler);
    return () => window.removeEventListener(MUTE_EVENT, handler);
  }, []);

  return [muted, () => toggleSoundMuted()];
};

const ensureAudioCtxInstance = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    return audioCtx;
  } catch {
    return null;
  }
};

/** Context that ignores mute — strictly reserved for unmutable boot sequence & ambient mainframe hum. */
const getForceAudioContext = (): AudioContext | null => {
  const ctx = ensureAudioCtxInstance();
  if (!ctx) return null;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
};

const getForceRunningAudioContext = (): AudioContext | null => {
  const ctx = ensureAudioCtxInstance();
  if (!ctx) return null;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx.state === 'running' ? ctx : null;
  } catch {
    return null;
  }
};

/** Unlocks Web Audio on the first user gesture and guarantees the immutable ambient hum starts. */
export const unlockAudioEngine = (): void => {
  const ctx = getForceAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        syncAmbientState();
      })
      .catch(() => {});
  }
  syncAmbientState();
};

const getAudioContext = (): AudioContext | null => {
  if (isSoundMuted()) return null;
  return getForceAudioContext();
};

const getRunningAudioContext = (): AudioContext | null => {
  if (isSoundMuted()) return null;
  return getForceRunningAudioContext();
};

/** Cached 1.5s white noise buffer sliced with random offsets for organic mechanical transients. */
const getNoiseBuffer = (ctx: AudioContext): AudioBuffer => {
  if (noiseCache && noiseCache.sampleRate === ctx.sampleRate) {
    return noiseCache;
  }
  const length = Math.floor(ctx.sampleRate * 1.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseCache = buffer;
  return buffer;
};

/** Fires a short shaped burst of filtered noise to mimic real mechanical switches/relays. */
const scheduleNoiseTransient = (
  ctx: AudioContext,
  start: number,
  duration: number,
  freq: number,
  Q: number,
  peakGain: number,
  filterType: BiquadFilterType = 'bandpass',
  destination?: AudioNode
): void => {
  const buf = getNoiseBuffer(ctx);
  const maxOffset = Math.max(0, buf.duration - duration - 0.02);
  const offset = Math.random() * maxOffset;

  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, start);
  filter.Q.setValueAtTime(Q, start);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.0018, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(destination || ctx.destination);
  src.start(start, offset, duration + 0.005);
};

/** Fires a damped resonant body knock (housing/chassis acoustics). */
const scheduleBodyThud = (
  ctx: AudioContext,
  start: number,
  startFreq: number,
  endFreq: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  destination?: AudioNode
): void => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(destination || ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.006);
};

/** Tiny internal electromagnetic relay tick (used in boot & mute confirmation). */
const playRelayTick = (scale = 1): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  scheduleNoiseTransient(ctx, now, 0.011, 2100 + Math.random() * 450, 2.2, 0.032 * scale);
  scheduleBodyThud(ctx, now, 260, 85, 0.016, 0.025 * scale, 'triangle');
};

/**
 * Tactile keystroke sound — ONLY on mobile/touch devices so desktop users
 * aren't distracted by fake clicks alongside their real physical keyboard.
 */
export const playKeyTick = (kind: KeyTickKind = 'normal'): void => {
  if (!isMobileDevice()) return;
  const nowMs = performance.now();
  if (nowMs - lastTickTime < 28) return;
  lastTickTime = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const jitter = 0.92 + Math.random() * 0.16;

  if (kind === 'space') {
    // Deeper hollow bar snap
    scheduleNoiseTransient(ctx, now, 0.02, 1080 * jitter, 1.5, 0.042 * jitter);
    scheduleBodyThud(ctx, now, 175 * jitter, 68, 0.024, 0.032);
    return;
  }

  if (kind === 'backspace') {
    // Tighter, slightly lower dampening click
    scheduleNoiseTransient(ctx, now, 0.012, 1480 * jitter, 2.0, 0.034 * jitter);
    scheduleBodyThud(ctx, now, 195 * jitter, 76, 0.016, 0.022);
    return;
  }

  if (kind === 'enter') {
    // Mechanical return key snap + tiny double latch
    scheduleNoiseTransient(ctx, now, 0.016, 1750 * jitter, 1.9, 0.048);
    scheduleBodyThud(ctx, now, 210, 68, 0.028, 0.038);
    scheduleNoiseTransient(ctx, now + 0.018, 0.014, 2850, 3.0, 0.02);
    return;
  }

  // Normal character key: crisp mechanical cap click + warm plastic/steel bottom-out
  scheduleNoiseTransient(ctx, now, 0.009 + Math.random() * 0.004, 2150 * jitter, 2.1, 0.032 * jitter);
  scheduleBodyThud(ctx, now, 235 * jitter, 92, 0.012, 0.019 * jitter, 'triangle');
  // Subtle return release micro-tick
  scheduleNoiseTransient(ctx, now + 0.022, 0.005, 3100 * jitter, 2.6, 0.009);
};

/**
 * Subtle tactile UI switch click — ONLY on mobile/touch devices.
 * Completely silent on desktop computers as requested.
 */
export const playClick = (): void => {
  if (!isMobileDevice()) return;
  const nowMs = performance.now();
  if (nowMs - lastClickTime < 40) return;
  lastClickTime = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const jitter = 0.95 + Math.random() * 0.1;

  // Soft damped tactile micro-switch (two-layer transient, zero harsh sine beep)
  scheduleNoiseTransient(ctx, now, 0.008, 1850 * jitter, 1.7, 0.028);
  scheduleBodyThud(ctx, now, 200 * jitter, 78, 0.015, 0.022, 'sine');
};

/** Authentic 1970s teletype/terminal relay clack when a command is submitted. */
export const playCommandExec = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Initial solenoid latch
  scheduleNoiseTransient(ctx, now, 0.014, 1550, 1.8, 0.034);
  scheduleBodyThud(ctx, now, 190, 62, 0.026, 0.028);
  // Subtle release tick
  scheduleNoiseTransient(ctx, now + 0.032, 0.01, 2400, 2.4, 0.018);
};

/** Warm electromechanical bell relay chime on successful operations. */
export const playSuccess = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Small latch click before the warm bell
  scheduleNoiseTransient(ctx, now, 0.009, 2100, 2.2, 0.02);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1900, now);
  filter.connect(ctx.destination);

  [
    { freq: 523.25, offset: 0.01, dur: 0.36, gain: 0.034 },
    { freq: 1046.5, offset: 0.01, dur: 0.18, gain: 0.01 },
    { freq: 659.25, offset: 0.09, dur: 0.42, gain: 0.032 },
  ].forEach(({ freq, offset, dur, gain: peak }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const t = now + offset;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  });
};

/** Realistic chassis-filtered terminal fault buzzer (subtle, grounded, not cartoonish). */
export const playError = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(480, now);
  filter.Q.setValueAtTime(1.8, now);
  filter.connect(ctx.destination);

  // Two slightly detuned pulses mimicking a small 1970s electromechanical buzzer
  [0, 0.115].forEach((offset) => {
    const t = now + offset;
    [152, 160].forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.006);
      g.gain.setValueAtTime(0.019, t + 0.068);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.092);
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  });
};

/** Warm resonant analog chord + relay latch when an enigma is solved. */
export const playEnigmaSolved = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Heavy lock latch opening
  scheduleNoiseTransient(ctx, now, 0.02, 1200, 1.8, 0.045);
  scheduleBodyThud(ctx, now, 130, 48, 0.07, 0.05);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.connect(ctx.destination);

  [293.66, 440, 523.25, 659.25].forEach((freq, idx) => {
    const t = now + 0.05 + idx * 0.095;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
    osc.connect(g);
    g.connect(filter);
    osc.start(t);
    osc.stop(t + 0.75);
  });
};

/** Authentic RF static burst & CRT horizontal sync tear for trident glitches. */
export const playGlitch = (intensity = 0.5): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const clamped = Math.max(0.15, Math.min(1, intensity));
  const dur = 0.065 + clamped * 0.11;

  // Band-limited radio tube hiss/crackle
  scheduleNoiseTransient(ctx, now, dur, 1100 + clamped * 1700, 2.8, 0.042 * clamped);
  scheduleNoiseTransient(ctx, now + 0.018, dur * 0.55, 3200, 4.0, 0.022 * clamped);
  // 60Hz mains hum pop
  scheduleBodyThud(ctx, now, 120 + clamped * 60, 52, dur * 0.85, 0.03 * clamped, 'sawtooth');
};

/** Heavy CRT transformer collapse + arcing relay bursts when the facade breaks. */
export const playBreachSequence = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Deep power-supply sag
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(340, now);
  filter.frequency.exponentialRampToValueAtTime(75, now + 1.65);
  filter.connect(ctx.destination);

  const bass = ctx.createOscillator();
  const bGain = ctx.createGain();
  bass.type = 'sawtooth';
  bass.frequency.setValueAtTime(118, now);
  bass.frequency.exponentialRampToValueAtTime(34, now + 1.6);
  bGain.gain.setValueAtTime(0.085, now);
  bGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.72);
  bass.connect(bGain);
  bGain.connect(filter);
  bass.start(now);
  bass.stop(now + 1.76);

  // Staggered arcing relays & static tears
  [0, 0.19, 0.41, 0.69, 1.02, 1.3].forEach((offset, i) => {
    const t = now + offset;
    scheduleNoiseTransient(ctx, t, 0.11, 1350 - i * 130, 1.8, 0.055);
    scheduleBodyThud(ctx, t, 140 - i * 8, 42, 0.08, 0.04);
  });
};

/** Realistic heavy railway brass ticket punch + steel anvil stamp. */
export const playTicketStamp = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // 1. Paper/cardstock shear snap
  scheduleNoiseTransient(ctx, now, 0.022, 2600, 1.6, 0.072, 'highpass');
  // 2. Heavy steel punch thud
  scheduleBodyThud(ctx, now, 175, 42, 0.13, 0.095, 'sine');
  scheduleNoiseTransient(ctx, now + 0.004, 0.045, 620, 1.4, 0.05);
  // 3. Spring-loaded handle rebound click
  scheduleNoiseTransient(ctx, now + 0.085, 0.015, 1950, 2.5, 0.032);
  scheduleBodyThud(ctx, now + 0.085, 290, 120, 0.02, 0.022, 'triangle');

  // Subtle delayed static whisper for the 3301 flash
  window.setTimeout(() => playGlitch(0.38), 115);
};

const scheduleBootChime = (ctx: AudioContext): void => {
  const now = ctx.currentTime;

  // 1. Heavy physical rocker power switch CLUNK
  scheduleNoiseTransient(ctx, now, 0.018, 1350, 1.6, 0.065);
  scheduleBodyThud(ctx, now, 155, 44, 0.065, 0.07);

  // 2. CRT degauss coil hum & gentle transformer swell
  const hum = ctx.createOscillator();
  const humGain = ctx.createGain();
  hum.type = 'sine';
  hum.frequency.setValueAtTime(60, now + 0.02);
  hum.frequency.linearRampToValueAtTime(112, now + 0.25);
  hum.frequency.exponentialRampToValueAtTime(58, now + 0.85);
  humGain.gain.setValueAtTime(0.0001, now + 0.02);
  humGain.gain.linearRampToValueAtTime(0.04, now + 0.12);
  humGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
  hum.connect(humGain);
  humGain.connect(ctx.destination);
  hum.start(now + 0.02);
  hum.stop(now + 0.95);

  // 3. Soft internal cooling fan breath (very gentle low-pass noise)
  scheduleNoiseTransient(ctx, now + 0.06, 0.85, 280, 0.7, 0.012, 'lowpass');

  // 4. Warm relay self-test clicks followed by single chassis POST tone
  [0.14, 0.23, 0.34].forEach((offset) => {
    scheduleNoiseTransient(ctx, now + offset, 0.011, 2000 + Math.random() * 400, 2.2, 0.024);
    scheduleBodyThud(ctx, now + offset, 220, 80, 0.016, 0.018, 'triangle');
  });

  // Single warm 1977 speaker POST confirmation beep
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1350, now + 0.44);
  filter.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(760, now + 0.44);
  gain.gain.setValueAtTime(0.0001, now + 0.44);
  gain.gain.linearRampToValueAtTime(0.036, now + 0.455);
  gain.gain.setValueAtTime(0.034, now + 0.56);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
  osc.connect(gain);
  gain.connect(filter);
  osc.start(now + 0.44);
  osc.stop(now + 0.65);
};

/**
 * Authentic 1977 CRT power switch, degauss coil hum & relay POST startup.
 * Boot audio is intentionally unmutable so opening the terminal always carries its hardware signature.
 */
export const playBootSound = (allowDeferredResume = false): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const ctx = ensureAudioCtxInstance();
    if (!ctx) return false;
    if (ctx.state === 'running') {
      scheduleBootChime(ctx);
      return true;
    }
    if (ctx.state === 'suspended') {
      if (!allowDeferredResume) {
        ctx.resume().catch(() => {});
        return false;
      }
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            scheduleBootChime(ctx);
          }
        })
        .catch(() => {});
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

/** Subtle CRT degauss coil thump & warm tube filament hiss (unmutable during boot). */
export const playCrtWarmup = (): void => {
  const ctx = getForceRunningAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  scheduleBodyThud(ctx, now, 110, 36, 0.28, 0.068, 'sine');
  scheduleNoiseTransient(ctx, now, 0.024, 900, 1.5, 0.028);
  scheduleNoiseTransient(ctx, now + 0.05, 0.85, 340, 0.8, 0.011, 'lowpass');
};

/** Warm chassis-filtered single 1977 terminal POST tone (unmutable during boot). */
export const playPostBeep = (): void => {
  const ctx = getForceRunningAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1320, now);
  filter.connect(ctx.destination);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(760, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.038, now + 0.01);
  gain.gain.setValueAtTime(0.035, now + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

  osc.connect(gain);
  gain.connect(filter);
  osc.start(now);
  osc.stop(now + 0.19);
};

/** Realistic magnetic disk head stepper click (single or subtle micro-double step). */
export const playDiskSeek = (force = false): void => {
  const ctx = force ? getForceRunningAudioContext() : getRunningAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const freq = 950 + Math.random() * 650;
  scheduleNoiseTransient(ctx, now, 0.017, freq, 2.8, 0.026);
  scheduleBodyThud(ctx, now, 185 + Math.random() * 40, 72, 0.018, 0.016, 'triangle');

  if (Math.random() > 0.45) {
    const gap = 0.028 + Math.random() * 0.018;
    scheduleNoiseTransient(ctx, now + gap, 0.013, freq * 1.12, 3.0, 0.018);
  }
};

/** Soft electromechanical counter tick used while memory check advances. */
export const playMemoryTick = (force = false): void => {
  const ctx = force ? getForceRunningAudioContext() : getRunningAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  scheduleNoiseTransient(ctx, now, 0.007, 1900 + Math.random() * 500, 2.6, 0.013);
};

/* -------------------------------------------------------------------------- */
/*  Ambient Station Hum (Transformer + Soft Ventilation)                      */
/* -------------------------------------------------------------------------- */

const AMBIENT_STORAGE_KEY = 'psi_ambient_on';
const AMBIENT_EVENT = 'psi:ambient-change';
const AMBIENT_DUCK_EVENT = 'psi:ambient-duck-change';
const AMBIENT_VOL_KEY = 'psi_ambient_volume';
const AMBIENT_VOL_EVENT = 'psi:ambient-volume-change';
const RADIO_VOL_KEY = 'psi_radio_volume';
const RADIO_VOL_EVENT = 'psi:radio-volume-change';

const AMBIENT_DEFAULT_VOLUME = 85;
const AMBIENT_MIN_VOLUME = 45;
const DUCKED_AMBIENT_SCALAR = 0.16;

const clampVolume = (v: number): number => Math.max(0, Math.min(100, Math.round(v)));
const clampAmbientVolume = (v: number): number =>
  Math.max(AMBIENT_MIN_VOLUME, Math.min(100, Math.round(v)));

export const getAmbientVolume = (): number => {
  try {
    const raw = localStorage.getItem(AMBIENT_VOL_KEY);
    if (raw === null) return AMBIENT_DEFAULT_VOLUME;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampAmbientVolume(parsed) : AMBIENT_DEFAULT_VOLUME;
  } catch {
    return AMBIENT_DEFAULT_VOLUME;
  }
};

export const getRadioVolume = (): number => {
  try {
    const raw = localStorage.getItem(RADIO_VOL_KEY);
    if (raw === null) return 80;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampVolume(parsed) : 80;
  } catch {
    return 80;
  }
};

interface AmbientNodes {
  master: GainNode;
  hum60: OscillatorNode;
  hum120: OscillatorNode;
  hum180: OscillatorNode;
  hum240: OscillatorNode;
  vent: AudioBufferSourceNode;
  hiss: AudioBufferSourceNode;
  tickTimer: number | null;
}

let ambientNodes: AmbientNodes | null = null;
let activeRadioStop: (() => void) | null = null;
let activeRadioVolGain: GainNode | null = null;
let activeRadioEndTimer: number | null = null;
let activeRadioAudio: HTMLAudioElement | null = null;
const activeRadioAudios = new Set<HTMLAudioElement>();
let customAmbientUrl: string | null = null;
let customAmbientAudio: HTMLAudioElement | null = null;
let customAmbientFadeTimer: number | null = null;
let isAmbientDucked = false;

const killRadioAudioElement = (el: HTMLAudioElement): void => {
  activeRadioAudios.delete(el);
  try {
    el.pause();
    el.currentTime = 0;
  } catch {
    // ignore pause/seek errors
  }
  try {
    el.removeAttribute('src');
    el.load();
  } catch {
    // ignore unload errors
  }
};

const getRadioGainScalar = (): number => getRadioVolume() / 100;
const getAmbientGainScalar = (): number => getAmbientVolume() / 100;
const getEffectiveAmbientGain = (): number =>
  Math.max(0.0001, getAmbientGainScalar() * (isAmbientDucked ? DUCKED_AMBIENT_SCALAR : 1));

const fadeCustomAmbientTo = (target: number, durationMs = 280): void => {
  if (!customAmbientAudio) return;
  if (customAmbientFadeTimer !== null) {
    window.clearInterval(customAmbientFadeTimer);
    customAmbientFadeTimer = null;
  }
  const el = customAmbientAudio;
  const clampedTarget = Math.max(0, Math.min(1, target));
  const start = el.volume;
  const diff = clampedTarget - start;
  if (Math.abs(diff) < 0.005) {
    el.volume = clampedTarget;
    return;
  }
  const steps = Math.max(4, Math.round(durationMs / 25));
  let step = 0;
  customAmbientFadeTimer = window.setInterval(() => {
    if (customAmbientAudio !== el) {
      if (customAmbientFadeTimer !== null) {
        window.clearInterval(customAmbientFadeTimer);
        customAmbientFadeTimer = null;
      }
      return;
    }
    step += 1;
    const progress = Math.min(1, step / steps);
    el.volume = Math.max(0, Math.min(1, start + diff * progress));
    if (progress >= 1 && customAmbientFadeTimer !== null) {
      window.clearInterval(customAmbientFadeTimer);
      customAmbientFadeTimer = null;
    }
  }, 25);
};

/** Smoothly lowers ambient mainframe hum while music/radio/tapes play, and restores when stopped. */
const updateAmbientDucking = (): void => {
  const shouldDuck = Boolean(
    !isSoundMuted() && (activeRadioAudio || activeRadioStop || activeRadioEndTimer !== null)
  );
  if (shouldDuck !== isAmbientDucked) {
    isAmbientDucked = shouldDuck;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(AMBIENT_DUCK_EVENT, { detail: shouldDuck }));
    }
  }
  const target = getEffectiveAmbientGain();
  if (ambientNodes && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      ambientNodes.master.gain.cancelScheduledValues(now);
      ambientNodes.master.gain.setTargetAtTime(target, now, shouldDuck ? 0.14 : 0.48);
    } catch {
      // ignore audio errors
    }
  }
  if (customAmbientAudio) {
    fadeCustomAmbientTo(target, shouldDuck ? 180 : 520);
  }
};

export const useAmbientDucked = (): boolean => {
  const [ducked, setDucked] = useState<boolean>(() => isAmbientDucked);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setDucked(typeof detail === 'boolean' ? detail : isAmbientDucked);
    };
    window.addEventListener(AMBIENT_DUCK_EVENT, handler);
    return () => window.removeEventListener(AMBIENT_DUCK_EVENT, handler);
  }, []);

  return ducked;
};

export const setAmbientVolume = (percent: number): void => {
  const clamped = clampAmbientVolume(percent);
  try {
    localStorage.setItem(AMBIENT_VOL_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
  const target = getEffectiveAmbientGain();
  if (ambientNodes && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      ambientNodes.master.gain.cancelScheduledValues(now);
      ambientNodes.master.gain.setTargetAtTime(target, now, 0.05);
    } catch {
      // ignore audio errors
    }
  }
  if (customAmbientAudio) {
    fadeCustomAmbientTo(target, 120);
  }
  window.dispatchEvent(new CustomEvent(AMBIENT_VOL_EVENT, { detail: clamped }));
};

export const setRadioVolume = (percent: number): void => {
  const clamped = clampVolume(percent);
  try {
    localStorage.setItem(RADIO_VOL_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
  if (activeRadioVolGain && audioCtx) {
    try {
      const now = audioCtx.currentTime;
      activeRadioVolGain.gain.cancelScheduledValues(now);
      activeRadioVolGain.gain.setTargetAtTime(Math.max(0.0001, clamped / 100), now, 0.03);
    } catch {
      // ignore audio errors
    }
  }
  if (activeRadioAudio) {
    activeRadioAudio.volume = clamped / 100;
  }
  if (activeVintageChain) {
    applyVintageChainParams(activeVintageChain, isVintageRadioFilterEnabled());
  }
  window.dispatchEvent(new CustomEvent(RADIO_VOL_EVENT, { detail: clamped }));
};

export const useAmbientVolume = (): [number, (percent: number) => void] => {
  const [volume, setVol] = useState<number>(() => getAmbientVolume());

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      setVol(typeof detail === 'number' ? detail : getAmbientVolume());
    };
    window.addEventListener(AMBIENT_VOL_EVENT, handler);
    return () => window.removeEventListener(AMBIENT_VOL_EVENT, handler);
  }, []);

  return [volume, setAmbientVolume];
};

export const useRadioVolume = (): [number, (percent: number) => void] => {
  const [volume, setVol] = useState<number>(() => getRadioVolume());

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      setVol(typeof detail === 'number' ? detail : getRadioVolume());
    };
    window.addEventListener(RADIO_VOL_EVENT, handler);
    return () => window.removeEventListener(RADIO_VOL_EVENT, handler);
  }, []);

  return [volume, setRadioVolume];
};

/** Stops any currently playing radio stream cleanly and restores ambient volume. */
export const stopActiveRadio = (): void => {
  if (activeRadioEndTimer !== null) {
    window.clearTimeout(activeRadioEndTimer);
    activeRadioEndTimer = null;
  }
  activeRadioVolGain = null;
  if (activeVintageChain) {
    const chain = activeVintageChain;
    activeVintageChain = null;
    try {
      chain.disconnect();
    } catch {
      // ignore cleanup errors
    }
  }
  if (activeRadioStop) {
    const fn = activeRadioStop;
    activeRadioStop = null;
    try {
      fn();
    } catch {
      // ignore cleanup errors
    }
  }
  if (activeRadioAudio) {
    const el = activeRadioAudio;
    activeRadioAudio = null;
    killRadioAudioElement(el);
  }
  if (activeRadioAudios.size > 0) {
    const leftover = Array.from(activeRadioAudios);
    activeRadioAudios.clear();
    leftover.forEach((el) => killRadioAudioElement(el));
  }
  updateAmbientDucking();
};

/** Ambient vintage computer sound is immutable and always active. */
export const isAmbientEnabled = (): boolean => true;

const createWarmNoiseBuffer = (ctx: AudioContext, durationSec = 4): AudioBuffer => {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Soft brown-ish filtered noise for ventilation airflow
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.025 * white) / 1.025;
    data[i] = last * 3.2;
  }
  return buffer;
};

const startAmbientNodes = (): void => {
  if (ambientNodes) {
    updateAmbientDucking();
    return;
  }
  const ctx = getForceAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.connect(ctx.destination);

  // Noticeable warm 1977 mainframe transformer hum (60 / 120 / 180 / 240 Hz)
  // Harmonics ensure presence even on laptop/mobile speakers without clipping.
  const humFilter = ctx.createBiquadFilter();
  humFilter.type = 'lowpass';
  humFilter.frequency.setValueAtTime(320, now);
  humFilter.connect(master);

  const hum60 = ctx.createOscillator();
  hum60.type = 'sine';
  hum60.frequency.setValueAtTime(60, now);
  const hum60Gain = ctx.createGain();
  hum60Gain.gain.setValueAtTime(0.056, now);
  hum60.connect(hum60Gain);
  hum60Gain.connect(humFilter);
  hum60.start(now);

  const hum120 = ctx.createOscillator();
  hum120.type = 'triangle';
  hum120.frequency.setValueAtTime(120, now);
  const hum120Gain = ctx.createGain();
  hum120Gain.gain.setValueAtTime(0.032, now);
  hum120.connect(hum120Gain);
  hum120Gain.connect(humFilter);
  hum120.start(now);

  const hum180 = ctx.createOscillator();
  hum180.type = 'sine';
  hum180.frequency.setValueAtTime(180, now);
  const hum180Gain = ctx.createGain();
  hum180Gain.gain.setValueAtTime(0.015, now);
  hum180.connect(hum180Gain);
  hum180Gain.connect(humFilter);
  hum180.start(now);

  const hum240 = ctx.createOscillator();
  hum240.type = 'triangle';
  hum240.frequency.setValueAtTime(240, now);
  const hum240Gain = ctx.createGain();
  hum240Gain.gain.setValueAtTime(0.008, now);
  hum240.connect(hum240Gain);
  hum240Gain.connect(humFilter);
  hum240.start(now);

  // Present 1977 steel chassis cooling fan & ventilation bed
  const vent = ctx.createBufferSource();
  vent.buffer = createWarmNoiseBuffer(ctx, 4.5);
  vent.loop = true;
  const ventFilter = ctx.createBiquadFilter();
  ventFilter.type = 'bandpass';
  ventFilter.frequency.setValueAtTime(310, now);
  ventFilter.Q.setValueAtTime(0.68, now);
  const ventGain = ctx.createGain();
  ventGain.gain.setValueAtTime(0.115, now);
  vent.connect(ventFilter);
  ventFilter.connect(ventGain);
  ventGain.connect(master);
  vent.start(now);

  // Soft cathode tube & chassis air-rush texture (non-piercing upper sheen)
  const hiss = ctx.createBufferSource();
  hiss.buffer = getNoiseBuffer(ctx);
  hiss.loop = true;
  const hissFilter = ctx.createBiquadFilter();
  hissFilter.type = 'bandpass';
  hissFilter.frequency.setValueAtTime(2600, now);
  hissFilter.Q.setValueAtTime(1.05, now);
  const hissGain = ctx.createGain();
  hissGain.gain.setValueAtTime(0.009, now);
  hiss.connect(hissFilter);
  hissFilter.connect(hissGain);
  hissGain.connect(master);
  hiss.start(now);

  // Occasional subtle internal relay / magnetic disk tick when idle (suppressed while audio plays)
  const nodes: AmbientNodes = { master, hum60, hum120, hum180, hum240, vent, hiss, tickTimer: null };
  const scheduleIdleTick = () => {
    const delayMs = 8000 + Math.floor(Math.random() * 10500);
    nodes.tickTimer = window.setTimeout(() => {
      if (ambientNodes === nodes && !isAmbientDucked) {
        playDiskSeek(true);
      }
      if (ambientNodes === nodes) {
        scheduleIdleTick();
      }
    }, delayMs);
  };
  scheduleIdleTick();

  master.gain.linearRampToValueAtTime(getEffectiveAmbientGain(), now + 1.0);
  ambientNodes = nodes;
};

const stopAmbientNodes = (): void => {
  if (!ambientNodes) return;
  const nodes = ambientNodes;
  ambientNodes = null;
  if (nodes.tickTimer) {
    window.clearTimeout(nodes.tickTimer);
    nodes.tickTimer = null;
  }
  try {
    const ctx = audioCtx;
    if (ctx) {
      const now = ctx.currentTime;
      nodes.master.gain.cancelScheduledValues(now);
      nodes.master.gain.setValueAtTime(Math.max(0.0001, nodes.master.gain.value), now);
      nodes.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      window.setTimeout(() => {
        try {
          nodes.hum60.stop();
          nodes.hum120.stop();
          nodes.hum180.stop();
          nodes.hum240.stop();
          nodes.vent.stop();
          nodes.hiss.stop();
          nodes.master.disconnect();
        } catch {
          // ignore already stopped
        }
      }, 520);
      return;
    }
    nodes.hum60.stop();
    nodes.hum120.stop();
    nodes.hum180.stop();
    nodes.hum240.stop();
    nodes.vent.stop();
    nodes.hiss.stop();
    nodes.master.disconnect();
  } catch {
    // ignore cleanup errors
  }
};

const stopCustomAmbientAudio = (): void => {
  if (customAmbientFadeTimer !== null) {
    window.clearInterval(customAmbientFadeTimer);
    customAmbientFadeTimer = null;
  }
  if (!customAmbientAudio) return;
  const el = customAmbientAudio;
  customAmbientAudio = null;
  try {
    el.pause();
    el.src = '';
  } catch {
    // ignore cleanup errors
  }
};

/** Sets an optional real audio loop URL for the station ambient sound (null = use built-in hum/fan). */
export const setCustomAmbientUrl = (url: string | null): void => {
  if (customAmbientUrl === url) return;
  customAmbientUrl = url;
  stopCustomAmbientAudio();
  syncAmbientState();
};

/** Ensures the immutable vintage computer ambient sound is always running (never muted by SFX mute). */
export const syncAmbientState = (): void => {
  if (typeof window === 'undefined') return;

  if (customAmbientUrl) {
    stopAmbientNodes();
    if (!customAmbientAudio || customAmbientAudio.getAttribute('data-src') !== customAmbientUrl) {
      stopCustomAmbientAudio();
      const audio = new Audio(customAmbientUrl);
      audio.setAttribute('data-src', customAmbientUrl);
      audio.loop = true;
      audio.volume = getEffectiveAmbientGain();
      audio.muted = false;
      customAmbientAudio = audio;
      audio.play().catch(() => {
        // Browser may require a user gesture before autoplay; retried on next pointer/key event
      });
    } else {
      customAmbientAudio.muted = false;
      fadeCustomAmbientTo(getEffectiveAmbientGain(), 200);
      if (customAmbientAudio.paused) {
        customAmbientAudio.play().catch(() => {});
      }
    }
    return;
  }

  stopCustomAmbientAudio();
  startAmbientNodes();
  updateAmbientDucking();
};

const VINTAGE_FILTER_KEY = 'psi_vintage_radio_filter';
const VINTAGE_FILTER_EVENT = 'psi:vintage-filter-change';

interface ActiveVintageChain {
  hissGain: GainNode;
  hissSrc: AudioBufferSourceNode;
  disconnect: () => void;
}

let activeVintageChain: ActiveVintageChain | null = null;

export const isVintageRadioFilterEnabled = (): boolean => {
  try {
    const raw = localStorage.getItem(VINTAGE_FILTER_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
};

const applyVintageChainParams = (chain: ActiveVintageChain, enabled: boolean): void => {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const targetGain =
    enabled && !isSoundMuted() ? Math.max(0.0001, 0.0075 * getRadioGainScalar()) : 0.0001;
  try {
    chain.hissGain.gain.setTargetAtTime(targetGain, now, 0.05);
  } catch {
    // ignore audio param errors
  }
};

export const setVintageRadioFilterEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(VINTAGE_FILTER_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
  if (activeVintageChain) {
    applyVintageChainParams(activeVintageChain, enabled);
  }
  window.dispatchEvent(new CustomEvent(VINTAGE_FILTER_EVENT, { detail: enabled }));
};

export const useVintageRadioFilter = (): [boolean, (next: boolean) => void] => {
  const [enabled, setEnabled] = useState<boolean>(() => isVintageRadioFilterEnabled());

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setEnabled(typeof detail === 'boolean' ? detail : isVintageRadioFilterEnabled());
    };
    window.addEventListener(VINTAGE_FILTER_EVENT, handler);
    return () => window.removeEventListener(VINTAGE_FILTER_EVENT, handler);
  }, []);

  return [enabled, setVintageRadioFilterEnabled];
};

/**
 * Adds a subtle optional analog AM/FM carrier hiss bed alongside native HTMLAudioElement
 * playback. We intentionally DO NOT call createMediaElementSource(audio), because
 * capturing HTMLAudioElement into Web Audio silently mutes uploaded/blob music whenever
 * AudioContext is suspended (mobile, tab switch, async chunk download, iframe sandbox).
 */
const attachVintageHissBed = (): ActiveVintageChain | null => {
  if (isSoundMuted()) return null;
  const ctx = getRunningAudioContext();
  if (!ctx) return null;

  try {
    const hissSrc = ctx.createBufferSource();
    hissSrc.buffer = getNoiseBuffer(ctx);
    hissSrc.loop = true;

    const hissBp = ctx.createBiquadFilter();
    hissBp.type = 'bandpass';
    hissBp.frequency.setValueAtTime(1650, ctx.currentTime);
    hissBp.Q.setValueAtTime(1.1, ctx.currentTime);

    const hissGain = ctx.createGain();
    hissGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    hissSrc.connect(hissBp);
    hissBp.connect(hissGain);
    hissGain.connect(ctx.destination);
    hissSrc.start(ctx.currentTime);

    const chain: ActiveVintageChain = {
      hissGain,
      hissSrc,
      disconnect: () => {
        try {
          hissSrc.stop();
        } catch {
          // ignore
        }
        try {
          hissSrc.disconnect();
          hissBp.disconnect();
          hissGain.disconnect();
        } catch {
          // ignore
        }
      },
    };
    applyVintageChainParams(chain, isVintageRadioFilterEnabled());
    activeVintageChain = chain;
    return chain;
  } catch {
    return null;
  }
};

/** Plays a real uploaded/linked audio file for any radio station, synced to live Radio volume, ducking ambient hum & optional AM/FM hiss. */
export const playCustomRadioAudio = (
  url: string,
  options?: { loop?: boolean; onEnded?: () => void; onError?: () => void }
): (() => void) => {
  stopActiveRadio();
  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.loop = Boolean(options?.loop);
  audio.volume = getRadioGainScalar();
  audio.muted = isSoundMuted();
  activeRadioAudio = audio;
  activeRadioAudios.add(audio);
  const vintageChain = attachVintageHissBed();
  let disposed = false;

  const handleEnded = () => {
    if (disposed || activeRadioAudio !== audio) return;
    disposed = true;
    teardownSelf();
    killRadioAudioElement(audio);
    updateAmbientDucking();
    options?.onEnded?.();
  };

  const handleError = () => {
    if (disposed || activeRadioAudio !== audio) return;
    disposed = true;
    console.warn('Falha ao carregar áudio da rádio:', url);
    teardownSelf();
    killRadioAudioElement(audio);
    updateAmbientDucking();
    options?.onError?.();
  };

  const teardownSelf = () => {
    audio.removeEventListener('ended', handleEnded);
    audio.removeEventListener('error', handleError);
    activeRadioAudios.delete(audio);
    if (vintageChain) {
      if (activeVintageChain === vintageChain) {
        activeVintageChain = null;
      }
      vintageChain.disconnect();
    }
    if (activeRadioAudio === audio) {
      activeRadioAudio = null;
    }
    if (activeRadioStop === stop) {
      activeRadioStop = null;
    }
  };

  const stop = () => {
    if (disposed) return;
    disposed = true;
    teardownSelf();
    killRadioAudioElement(audio);
    updateAmbientDucking();
  };

  audio.addEventListener('ended', handleEnded);
  audio.addEventListener('error', handleError);

  activeRadioStop = stop;
  updateAmbientDucking();
  audio.play().catch((err) => {
    if (disposed || activeRadioAudio !== audio) return;
    disposed = true;
    console.warn('Falha ao reproduzir áudio da rádio:', err);
    teardownSelf();
    killRadioAudioElement(audio);
    updateAmbientDucking();
    options?.onError?.();
  });
  return stop;
};

/** Plays a custom audio file for the overload frequency with customizable crash/reboot timing. */
export const playCustomOverloadAudio = (
  url: string,
  onOverload?: () => void,
  onComplete?: () => void,
  options?: { durationSec?: number; playUntilEnd?: boolean }
): (() => void) => {
  stopActiveRadio();
  const timers: number[] = [];
  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.loop = false;
  audio.volume = getRadioGainScalar();
  audio.muted = isSoundMuted();
  activeRadioAudio = audio;
  activeRadioAudios.add(audio);
  const vintageChain = attachVintageHissBed();

  let disposed = false;
  let overloadFired = false;
  let completeFired = false;
  let fallbackCompleteTimer: number | null = null;
  let scheduledFromMetadata = false;

  const clearAllTimers = () => {
    if (fallbackCompleteTimer !== null) {
      window.clearTimeout(fallbackCompleteTimer);
      fallbackCompleteTimer = null;
    }
    timers.forEach((t) => window.clearTimeout(t));
    timers.length = 0;
  };

  const scheduleFallbackReboot = () => {
    if (disposed || scheduledFromMetadata) return;
    clearAllTimers();
    timers.push(window.setTimeout(fireOverload, Math.max(1200, fallbackDurMs - leadMs)));
    fallbackCompleteTimer = window.setTimeout(fireComplete, fallbackDurMs);
  };

  const handleLoadedMetadata = () => {
    if (disposed || !options?.playUntilEnd) return;
    if (Number.isFinite(audio.duration) && audio.duration > 1.5) {
      scheduledFromMetadata = true;
      if (fallbackCompleteTimer !== null) {
        window.clearTimeout(fallbackCompleteTimer);
        fallbackCompleteTimer = null;
      }
      const durMs = Math.min(300000, Math.round(audio.duration * 1000));
      const glitchAt = Math.max(500, durMs - 1450);
      timers.push(window.setTimeout(fireOverload, glitchAt));
      fallbackCompleteTimer = window.setTimeout(fireComplete, durMs + 1500);
    }
  };

  const handleEnded = () => {
    if (disposed) return;
    fireComplete();
  };

  const handleError = () => {
    if (disposed) return;
    scheduleFallbackReboot();
  };

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    clearAllTimers();
    audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
    audio.removeEventListener('ended', handleEnded);
    audio.removeEventListener('error', handleError);
    activeRadioAudios.delete(audio);
    if (vintageChain) {
      if (activeVintageChain === vintageChain) {
        activeVintageChain = null;
      }
      vintageChain.disconnect();
    }
    if (activeRadioAudio === audio) {
      activeRadioAudio = null;
    }
    if (activeRadioStop === cleanup) {
      activeRadioStop = null;
    }
    killRadioAudioElement(audio);
    updateAmbientDucking();
  };

  const fireOverload = () => {
    if (disposed || overloadFired) return;
    overloadFired = true;
    onOverload?.();
  };

  const fireComplete = () => {
    if (disposed || completeFired) return;
    completeFired = true;
    fireOverload();
    cleanup();
    onComplete?.();
  };

  const fallbackDurMs = Math.max(4000, Math.min(180000, Math.round((options?.durationSec ?? 7) * 1000)));
  const leadMs = Math.min(1450, Math.floor(fallbackDurMs * 0.35));

  audio.addEventListener('loadedmetadata', handleLoadedMetadata);
  audio.addEventListener('ended', handleEnded);
  audio.addEventListener('error', handleError);

  if (options?.playUntilEnd) {
    // Generous safety cap until loadedmetadata supplies exact track duration
    fallbackCompleteTimer = window.setTimeout(fireComplete, 300000);
  } else {
    timers.push(window.setTimeout(fireOverload, Math.max(1200, fallbackDurMs - leadMs)));
    fallbackCompleteTimer = window.setTimeout(fireComplete, fallbackDurMs);
  }

  activeRadioStop = cleanup;
  updateAmbientDucking();
  audio.play().catch(() => {
    if (disposed) return;
    if (options?.playUntilEnd) {
      scheduleFallbackReboot();
    }
  });
  return cleanup;
};

/** Ambient sound is immutable; kept as no-op compatibility shims that always report true. */
export const setAmbientEnabled = (_enabled: boolean): void => {
  try {
    localStorage.setItem(AMBIENT_STORAGE_KEY, 'true');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(AMBIENT_EVENT, { detail: true }));
  syncAmbientState();
};

export const toggleAmbientEnabled = (): boolean => {
  setAmbientEnabled(true);
  return true;
};

export const useAmbientSound = (): [boolean, () => void] => {
  const [enabled] = useState<boolean>(true);
  return [enabled, () => toggleAmbientEnabled()];
};

/* -------------------------------------------------------------------------- */
/*  Matrix Printer Feed (Ticket Issuance Animation)                           */
/* -------------------------------------------------------------------------- */

/** Realistic dot-matrix head pass & tractor-feed paper advance clicks. */
export const playPrinterFeed = (passes = 6): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  for (let p = 0; p < passes; p++) {
    const base = now + p * 0.145;
    // Rapid print-head pin buzz across the line
    for (let i = 0; i < 6; i++) {
      scheduleNoiseTransient(
        ctx,
        base + i * 0.015,
        0.01,
        1650 + ((p + i) % 3) * 320,
        2.6,
        0.022
      );
    }
    // Tractor-feed paper ratchet step
    scheduleBodyThud(ctx, base + 0.1, 140, 62, 0.024, 0.02, 'triangle');
    scheduleNoiseTransient(ctx, base + 0.1, 0.012, 920, 2.0, 0.016);
  }
};

/* -------------------------------------------------------------------------- */
/*  AM Radio Tuner & Authentic CW Morse Transmission                          */
/* -------------------------------------------------------------------------- */

const MORSE_TABLE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.',
  G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
  M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
  Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
};

/** Encodes plain uppercase text into readable Morse dots & dashes. */
export const encodeToMorse = (text: string): string =>
  text
    .toUpperCase()
    .split('')
    .map((ch) => (ch === ' ' ? '/' : MORSE_TABLE[ch] || ''))
    .filter(Boolean)
    .join(' ');

/** Realistic AM radio dial sweep + crackle. */
export const playRadioTune = (hasSignal: boolean): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const buf = getNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.setValueAtTime(3.2, now);
  bp.frequency.setValueAtTime(2400, now);
  bp.frequency.exponentialRampToValueAtTime(hasSignal ? 920 : 1450, now + 0.36);

  const rVol = getRadioGainScalar();
  if (rVol <= 0.001) return;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime((hasSignal ? 0.036 : 0.044) * rVol, now + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, now + (hasSignal ? 0.42 : 0.58));

  src.connect(bp);
  bp.connect(g);
  g.connect(ctx.destination);
  src.start(now, Math.random() * 0.6, 0.65);

  if (hasSignal) {
    // Faint AM carrier lock-in whistle
    const carrier = ctx.createOscillator();
    const cg = ctx.createGain();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(1080, now + 0.14);
    carrier.frequency.exponentialRampToValueAtTime(640, now + 0.32);
    cg.gain.setValueAtTime(0.0001, now + 0.14);
    cg.gain.linearRampToValueAtTime(0.012 * rVol, now + 0.22);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    carrier.connect(cg);
    cg.connect(ctx.destination);
    carrier.start(now + 0.14);
    carrier.stop(now + 0.45);
  }
};

/** Plays an authentic low-volume CW Morse code broadcast over faint AM static. */
export const playMorseMessage = (text: string, startDelaySec = 0.34, onEnded?: () => void): void => {
  stopActiveRadio();
  const ctx = getAudioContext();
  if (!ctx) {
    if (onEnded) {
      activeRadioEndTimer = window.setTimeout(() => {
        activeRadioEndTimer = null;
        updateAmbientDucking();
        onEnded();
      }, 3500);
      updateAmbientDucking();
    }
    return;
  }
  const now = ctx.currentTime + startDelaySec;
  const unit = 0.072; // 72ms dot length (~16 WPM, clear & atmospheric)

  const volNode = ctx.createGain();
  volNode.gain.setValueAtTime(Math.max(0.0001, getRadioGainScalar()), now);
  volNode.connect(ctx.destination);
  activeRadioVolGain = volNode;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(640, now);
  filter.Q.setValueAtTime(4.0, now);
  filter.connect(volNode);

  let cursor = now;
  const clean = text.toUpperCase().slice(0, 12);
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === ' ') {
      cursor += unit * 4;
      continue;
    }
    const code = MORSE_TABLE[ch];
    if (!code) continue;
    for (let j = 0; j < code.length; j++) {
      const sym = code[j];
      const dur = sym === '-' ? unit * 3 : unit;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, cursor);
      g.gain.setValueAtTime(0.0001, cursor);
      g.gain.linearRampToValueAtTime(0.036, cursor + 0.006);
      g.gain.setValueAtTime(0.034, cursor + dur - 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);
      osc.connect(g);
      g.connect(filter);
      osc.start(cursor);
      osc.stop(cursor + dur + 0.01);
      cursor += dur + unit;
    }
    cursor += unit * 2;
  }

  // Subtle background static bed underneath the Morse transmission
  const totalDur = Math.max(0.4, cursor - now + 0.25);
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  noise.loop = true;
  const nbp = ctx.createBiquadFilter();
  nbp.type = 'bandpass';
  nbp.frequency.setValueAtTime(1150, now);
  nbp.Q.setValueAtTime(1.4, now);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, now);
  ng.gain.linearRampToValueAtTime(0.014, now + 0.08);
  ng.gain.setValueAtTime(0.014, now + totalDur - 0.12);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
  noise.connect(nbp);
  nbp.connect(ng);
  ng.connect(volNode);
  noise.start(now, Math.random() * 0.4, totalDur + 0.02);

  activeRadioStop = () => {
    try {
      volNode.gain.cancelScheduledValues(ctx.currentTime);
      volNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      noise.stop();
      volNode.disconnect();
    } catch {
      // ignore
    }
  };
  updateAmbientDucking();
  activeRadioEndTimer = window.setTimeout(() => {
    activeRadioEndTimer = null;
    if (activeRadioVolGain === volNode) activeRadioVolGain = null;
    activeRadioStop = null;
    updateAmbientDucking();
    onEnded?.();
  }, Math.round((startDelaySec + totalDur + 0.15) * 1000));
};

/** Very subtle distant relay tick & static sigh for rare atmospheric events / 03:01. */
export const playTelemetryWhisper = (): void => {
  const ctx = getRunningAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  scheduleNoiseTransient(ctx, now, 0.01, 1800, 2.2, 0.02);
  scheduleNoiseTransient(ctx, now + 0.04, 0.22, 980, 1.8, 0.014);
};

/**
 * Original quirky lo-fi FM bossa-synth radio loop (inspired by the eerie-cheerful
 * pocket-radio mood of old lab terminals). Runs ~5.8s, warps & overloads at the end,
 * then calls onOverload/onComplete so the terminal can crash & reboot seamlessly.
 */
export const playRadioOverloadLoop = (
  onOverload?: () => void,
  onComplete?: () => void
): (() => void) => {
  stopActiveRadio();
  const timers: number[] = [];
  let disposed = false;
  let stopAudioGraph: (() => void) | null = null;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    timers.forEach((t) => window.clearTimeout(t));
    timers.length = 0;
    if (stopAudioGraph) {
      const fn = stopAudioGraph;
      stopAudioGraph = null;
      fn();
    }
    if (activeRadioStop === cleanup) {
      activeRadioStop = null;
    }
    activeRadioVolGain = null;
    updateAmbientDucking();
  };

  // Fallback timing even if audio is muted so the gameplay sequence always works
  const overloadMs = 5400;
  const completeMs = 6850;
  if (onOverload) {
    timers.push(
      window.setTimeout(() => {
        if (!disposed) onOverload();
      }, overloadMs)
    );
  }
  timers.push(
    window.setTimeout(() => {
      if (disposed) return;
      cleanup();
      onComplete?.();
    }, completeMs)
  );

  activeRadioStop = cleanup;
  updateAmbientDucking();

  const ctx = getAudioContext();
  if (!ctx) return cleanup;

  const now = ctx.currentTime + 0.12;
  const step = 0.19; // ~158 BPM eighth-note bouncy Latin/bossa feel

  // Lo-fi pocket FM radio speaker chain (bandpass + slight saturation)
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(340, now);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(2150, now);
  lp.Q.setValueAtTime(1.6, now);

  const volNode = ctx.createGain();
  volNode.gain.setValueAtTime(Math.max(0.0001, getRadioGainScalar()), now);
  volNode.connect(ctx.destination);
  activeRadioVolGain = volNode;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.85, now + 0.28);

  hp.connect(lp);
  lp.connect(master);
  master.connect(volNode);

  // Subtle FM static bed behind the music
  const staticDur = 6.7;
  const staticSrc = ctx.createBufferSource();
  staticSrc.buffer = getNoiseBuffer(ctx);
  staticSrc.loop = true;
  const staticBp = ctx.createBiquadFilter();
  staticBp.type = 'bandpass';
  staticBp.frequency.setValueAtTime(1600, now);
  staticBp.Q.setValueAtTime(1.1, now);
  const staticGain = ctx.createGain();
  staticGain.gain.setValueAtTime(0.011, now);
  staticGain.gain.setValueAtTime(0.011, now + 5.1);
  staticGain.gain.linearRampToValueAtTime(0.065, now + 6.0);
  staticGain.gain.exponentialRampToValueAtTime(0.0001, now + staticDur);
  staticSrc.connect(staticBp);
  staticBp.connect(staticGain);
  staticGain.connect(master);
  staticSrc.start(now, Math.random() * 0.5, staticDur + 0.05);

  // Original cheerful-yet-uncanny melody (C major / Am bossa cadence, 28 steps)
  const melodyHz: Array<number | null> = [
    523.25, null, 659.25, 587.33, 523.25, null, 392.0, null,
    440.0, null, 523.25, 493.88, 392.0, null, 329.63, null,
    587.33, null, 659.25, 587.33, 523.25, 440.0, 392.0, null,
    493.88, 523.25, 587.33, null,
  ];
  const bassHz: Array<number | null> = [
    130.81, null, null, 196.0, 130.81, null, null, 196.0,
    110.0, null, null, 164.81, 110.0, null, null, 164.81,
    146.83, null, null, 220.0, 146.83, null, null, 196.0,
    196.0, null, 146.83, null,
  ];
  const percHits: Array<'kick' | 'shaker' | null> = [
    'kick', 'shaker', 'shaker', 'kick', 'shaker', 'shaker', 'kick', 'shaker',
    'kick', 'shaker', 'shaker', 'kick', 'shaker', 'shaker', 'kick', 'shaker',
    'kick', 'shaker', 'shaker', 'kick', 'shaker', 'shaker', 'kick', 'shaker',
    'kick', 'shaker', 'kick', 'shaker',
  ];

  // Play melody with gentle tape wobble ramping into overload warp on the last steps
  melodyHz.forEach((freq, idx) => {
    if (!freq) return;
    const t = now + idx * step;
    const warp = idx >= 22 ? 1 - (idx - 21) * 0.055 : 1 + Math.sin(idx * 0.9) * 0.004;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * warp, t);
    if (idx >= 24) {
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, t + step * 1.15);
    }
    const peak = idx >= 25 ? 0.045 : 0.055;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.88);
    osc.connect(g);
    g.connect(hp);
    osc.start(t);
    osc.stop(t + step * 1.2);
  });

  // Bouncy FM bass line
  bassHz.forEach((freq, idx) => {
    if (!freq) return;
    const t = now + idx * step;
    const warp = idx >= 22 ? 1 - (idx - 21) * 0.06 : 1;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq * warp, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.022, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + step * 1.35);
    osc.connect(g);
    g.connect(hp);
    osc.start(t);
    osc.stop(t + step * 1.4);
  });

  // Subtle lo-fi bossa percussion (muted rim/shaker through radio filter)
  percHits.forEach((hit, idx) => {
    if (!hit) return;
    const t = now + idx * step;
    if (hit === 'shaker') {
      scheduleNoiseTransient(ctx, t, 0.025, 3100, 1.5, 0.014, 'bandpass', master);
    } else {
      scheduleBodyThud(ctx, t, 140, 56, 0.05, 0.025, 'sine', master);
    }
  });

  // Final overloaded power-down drop at ~5.3s
  const crashAt = now + 5.25;
  lp.frequency.setValueAtTime(2150, crashAt);
  lp.frequency.exponentialRampToValueAtTime(160, crashAt + 1.15);

  const droop = ctx.createOscillator();
  const droopGain = ctx.createGain();
  droop.type = 'sawtooth';
  droop.frequency.setValueAtTime(165, crashAt);
  droop.frequency.exponentialRampToValueAtTime(36, crashAt + 1.15);
  droopGain.gain.setValueAtTime(0.0001, crashAt);
  droopGain.gain.linearRampToValueAtTime(0.06, crashAt + 0.05);
  droopGain.gain.exponentialRampToValueAtTime(0.0001, crashAt + 1.25);
  droop.connect(droopGain);
  droopGain.connect(lp);
  droop.start(crashAt);
  droop.stop(crashAt + 1.3);

  [0, 0.16, 0.34, 0.56].forEach((offset, i) => {
    scheduleNoiseTransient(ctx, crashAt + offset, 0.1, 1450 - i * 210, 2.0, 0.048, 'bandpass', master);
  });

  stopAudioGraph = () => {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      staticSrc.stop();
      master.disconnect();
      volNode.disconnect();
    } catch {
      // ignore
    }
  };
  return cleanup;
};

/**
 * 91.5 FM — Rádio Capela São Judas: solemn lo-fi reed organ hymn chords
 * with distant bell chime and gentle AM radio warmth.
 */
export const playChapelRadio = (onEnded?: () => void): void => {
  stopActiveRadio();
  const ctx = getAudioContext();
  if (!ctx) {
    if (onEnded) {
      activeRadioEndTimer = window.setTimeout(() => {
        activeRadioEndTimer = null;
        onEnded();
      }, 12200);
    }
    return;
  }

  const now = ctx.currentTime + 0.25;
  const volNode = ctx.createGain();
  volNode.gain.setValueAtTime(Math.max(0.0001, getRadioGainScalar()), now);
  volNode.connect(ctx.destination);
  activeRadioVolGain = volNode;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(0.95, now + 0.8);
  master.connect(volNode);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(760, now);
  filter.Q.setValueAtTime(0.9, now);
  filter.connect(master);

  // Soft static bed behind the chapel broadcast
  const totalDur = 12.2;
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  noise.loop = true;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.011, now);
  nGain.gain.setValueAtTime(0.011, now + totalDur - 1.2);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
  noise.connect(nGain);
  nGain.connect(filter);
  noise.start(now, Math.random() * 0.5, totalDur + 0.2);

  // Solemn organ progression: Dm -> C -> Bb -> A7
  const chords = [
    [146.83, 220.0, 261.63, 349.23],
    [130.81, 196.0, 261.63, 329.63],
    [116.54, 174.61, 233.08, 293.66],
    [110.0, 164.81, 220.0, 277.18],
  ];
  const oscs: OscillatorNode[] = [];
  const chordLen = 2.8;

  chords.forEach((notes, ci) => {
    const t = now + ci * chordLen;
    notes.forEach((freq) => {
      // Slightly detuned dual reed voice for warm church-organ chorus
      [-0.45, 0.45].forEach((detune) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq + detune, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.018, t + 0.45);
        g.gain.setValueAtTime(0.016, t + chordLen - 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t + chordLen + 0.35);
        osc.connect(g);
        g.connect(filter);
        osc.start(t);
        osc.stop(t + chordLen + 0.4);
        oscs.push(osc);
      });
    });
  });

  // Distant chapel bell at start & end
  [0.1, 8.6].forEach((offset) => {
    const t = now + offset;
    const bell = ctx.createOscillator();
    const bg = ctx.createGain();
    bell.type = 'sine';
    bell.frequency.setValueAtTime(587.33, t);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.022, t + 0.02);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    bell.connect(bg);
    bg.connect(filter);
    bell.start(t);
    bell.stop(t + 2.7);
    oscs.push(bell);
  });

  activeRadioStop = () => {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      noise.stop();
      oscs.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      master.disconnect();
      volNode.disconnect();
    } catch {
      // ignore
    }
  };
  updateAmbientDucking();
  activeRadioEndTimer = window.setTimeout(() => {
    activeRadioEndTimer = null;
    if (activeRadioVolGain === volNode) activeRadioVolGain = null;
    activeRadioStop = null;
    updateAmbientDucking();
    onEnded?.();
  }, Math.round((totalDur + 0.4) * 1000));
};

/**
 * 101.9 AM — Corujão Notícias: late-night 1977 newsroom chime intro
 * followed by authentic shortwave teletype ticker bed.
 */
export const playNewsRadio = (onEnded?: () => void): void => {
  stopActiveRadio();
  const ctx = getAudioContext();
  if (!ctx) {
    if (onEnded) {
      activeRadioEndTimer = window.setTimeout(() => {
        activeRadioEndTimer = null;
        onEnded();
      }, 8600);
    }
    return;
  }

  const now = ctx.currentTime + 0.2;
  const volNode = ctx.createGain();
  volNode.gain.setValueAtTime(Math.max(0.0001, getRadioGainScalar()), now);
  volNode.connect(ctx.destination);
  activeRadioVolGain = volNode;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(1.0, now + 0.12);
  master.connect(volNode);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1250, now);
  bp.Q.setValueAtTime(1.1, now);
  bp.connect(master);

  // Classic 3-tone AM news bulletin pip-pip-pip chime
  [
    { f: 523.25, o: 0, d: 0.14 },
    { f: 659.25, o: 0.18, d: 0.14 },
    { f: 783.99, o: 0.36, d: 0.28 },
  ].forEach(({ f, o, d }) => {
    const t = now + o;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.036, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g);
    g.connect(bp);
    osc.start(t);
    osc.stop(t + d + 0.02);
  });

  // AM newsroom background static
  const totalDur = 8.4;
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  noise.loop = true;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.016, now);
  ng.gain.setValueAtTime(0.016, now + totalDur - 0.8);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
  noise.connect(ng);
  ng.connect(bp);
  noise.start(now, Math.random() * 0.4, totalDur + 0.1);

  // Rhythmic distant teletype printer ticks
  for (let i = 0; i < 48; i++) {
    if (i % 7 === 0) continue; // brief word gap
    const t = now + 0.72 + i * 0.145;
    scheduleNoiseTransient(ctx, t, 0.012, 1850 + ((i % 4) * 260), 2.5, 0.016, 'bandpass', master);
  }

  activeRadioStop = () => {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      noise.stop();
      master.disconnect();
      volNode.disconnect();
    } catch {
      // ignore
    }
  };
  updateAmbientDucking();
  activeRadioEndTimer = window.setTimeout(() => {
    activeRadioEndTimer = null;
    if (activeRadioVolGain === volNode) activeRadioVolGain = null;
    activeRadioStop = null;
    updateAmbientDucking();
    onEnded?.();
  }, Math.round((totalDur + 0.35) * 1000));
};

/**
 * 98.4 FM — Rádio Neblina: warm, soothing late-night FM lounge Rhodes melody.
 * Completely safe — never crashes or overloads the terminal.
 */
export const playSafeMusicRadio = (onEnded?: () => void): void => {
  stopActiveRadio();
  const ctx = getAudioContext();
  if (!ctx) {
    if (onEnded) {
      activeRadioEndTimer = window.setTimeout(() => {
        activeRadioEndTimer = null;
        onEnded();
      }, 12800);
    }
    return;
  }

  const now = ctx.currentTime + 0.22;
  const volNode = ctx.createGain();
  volNode.gain.setValueAtTime(Math.max(0.0001, getRadioGainScalar()), now);
  volNode.connect(ctx.destination);
  activeRadioVolGain = volNode;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(1.0, now + 0.45);
  master.connect(volNode);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(220, now);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(2200, now);
  hp.connect(lp);
  lp.connect(master);

  // Gentle vintage FM hiss
  const totalDur = 12.6;
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  noise.loop = true;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.008, now);
  ng.gain.setValueAtTime(0.008, now + totalDur - 1.4);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
  noise.connect(ng);
  ng.connect(hp);
  noise.start(now, Math.random() * 0.5, totalDur + 0.2);

  const beat = 0.48; // ~125 BPM smooth late-night pulse
  const chords = [
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0],  // G
    [164.81, 196.0, 246.94, 293.66], // Em7
  ];
  const oscs: OscillatorNode[] = [];

  chords.forEach((notes, ci) => {
    const t = now + ci * beat * 6;
    notes.forEach((freq) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.02, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 5.6);
      osc.connect(g);
      g.connect(hp);
      osc.start(t);
      osc.stop(t + beat * 5.8);
      oscs.push(osc);
    });
  });

  // Dreamy Rhodes-like lead notes
  const lead: Array<number | null> = [
    523.25, null, 659.25, 587.33, 523.25, null,
    440.0, null, 523.25, 493.88, 392.0, null,
    493.88, null, 587.33, 523.25, 440.0, null,
    392.0, 440.0, 493.88, null, 392.0, null,
  ];
  lead.forEach((freq, idx) => {
    if (!freq) return;
    const t = now + idx * beat;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.032, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 1.45);
    osc.connect(g);
    g.connect(hp);
    osc.start(t);
    osc.stop(t + beat * 1.6);
    oscs.push(osc);
  });

  // Soft brushed snare/shaker pulse
  for (let i = 0; i < 24; i++) {
    const t = now + i * beat;
    if (i % 2 === 1) {
      scheduleNoiseTransient(ctx, t, 0.035, 3200, 1.3, 0.01, 'bandpass', master);
    } else if (i % 4 === 0) {
      scheduleBodyThud(ctx, t, 115, 48, 0.06, 0.018, 'sine', master);
    }
  }

  activeRadioStop = () => {
    try {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      noise.stop();
      oscs.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      master.disconnect();
      volNode.disconnect();
    } catch {
      // ignore
    }
  };
  updateAmbientDucking();
  activeRadioEndTimer = window.setTimeout(() => {
    activeRadioEndTimer = null;
    if (activeRadioVolGain === volNode) activeRadioVolGain = null;
    activeRadioStop = null;
    updateAmbientDucking();
    onEnded?.();
  }, Math.round((totalDur + 0.4) * 1000));
};

/**
 * 103.7 MHz — Boletim da Estação Zero: calm railway station chime + faint AM carrier.
 */
export const playStationBeaconRadio = (onEnded?: () => void): void => {
  stopActiveRadio();
  const ctx = getAudioContext();
  if (!ctx) {
    if (onEnded) {
      activeRadioEndTimer = window.setTimeout(() => {
        activeRadioEndTimer = null;
        onEnded();
      }, 5200);
    }
    return;
  }

  const now = ctx.currentTime + 0.18;
  const volNode = ctx.createGain();
  volNode.gain.setValueAtTime(Math.max(0.0001, getRadioGainScalar()), now);
  volNode.connect(ctx.destination);
  activeRadioVolGain = volNode;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(980, now);
  bp.Q.setValueAtTime(1.2, now);
  bp.connect(volNode);

  // Soft 2-tone railway platform announcement chime
  [
    { f: 440, o: 0.0, d: 0.55 },
    { f: 349.23, o: 0.55, d: 0.85 },
  ].forEach(({ f, o, d }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now + o);
    g.gain.setValueAtTime(0.0001, now + o);
    g.gain.linearRampToValueAtTime(0.038, now + o + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + o + d);
    osc.connect(g);
    g.connect(bp);
    osc.start(now + o);
    osc.stop(now + o + d + 0.05);
  });

  const totalDur = 5.0;
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  noise.loop = true;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.012, now);
  ng.gain.setValueAtTime(0.012, now + totalDur - 0.8);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);
  noise.connect(ng);
  ng.connect(bp);
  noise.start(now, Math.random() * 0.4, totalDur + 0.1);

  activeRadioStop = () => {
    try {
      volNode.gain.cancelScheduledValues(ctx.currentTime);
      volNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      noise.stop();
      volNode.disconnect();
    } catch {
      // ignore
    }
  };
  updateAmbientDucking();
  activeRadioEndTimer = window.setTimeout(() => {
    activeRadioEndTimer = null;
    if (activeRadioVolGain === volNode) activeRadioVolGain = null;
    activeRadioStop = null;
    updateAmbientDucking();
    onEnded?.();
  }, Math.round((totalDur + 0.25) * 1000));
};

/** Physical 1977 5.25" floppy disk latch insertion + brief stepper head seek buzz. */
export const playFloppyInsert = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // 1. Soft plastic slide scrape
    const slide = ctx.createBufferSource();
    slide.buffer = getNoiseBuffer(ctx);
    const slideBp = ctx.createBiquadFilter();
    slideBp.type = 'bandpass';
    slideBp.frequency.setValueAtTime(1150, now);
    slideBp.frequency.linearRampToValueAtTime(720, now + 0.085);
    slideBp.Q.setValueAtTime(2.0, now);
    const slideG = ctx.createGain();
    slideG.gain.setValueAtTime(0.0001, now);
    slideG.gain.linearRampToValueAtTime(0.06, now + 0.015);
    slideG.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    slide.connect(slideBp);
    slideBp.connect(slideG);
    slideG.connect(ctx.destination);
    slide.start(now, Math.random() * 0.2, 0.12);

    // 2. Heavy latch clunk
    const clunk = ctx.createOscillator();
    const clunkG = ctx.createGain();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(175, now + 0.075);
    clunk.frequency.exponentialRampToValueAtTime(52, now + 0.155);
    clunkG.gain.setValueAtTime(0.0001, now + 0.075);
    clunkG.gain.linearRampToValueAtTime(0.14, now + 0.082);
    clunkG.gain.exponentialRampToValueAtTime(0.0001, now + 0.165);
    clunk.connect(clunkG);
    clunkG.connect(ctx.destination);
    clunk.start(now + 0.075);
    clunk.stop(now + 0.18);

    // 3. Three quick stepper head seeks ("tk-tk-tk")
    [0.21, 0.285, 0.355].forEach((offset, idx) => {
      const seek = ctx.createOscillator();
      const seekBp = ctx.createBiquadFilter();
      const seekG = ctx.createGain();
      seek.type = 'square';
      seek.frequency.setValueAtTime(idx === 2 ? 92 : 112, now + offset);
      seekBp.type = 'bandpass';
      seekBp.frequency.setValueAtTime(640, now + offset);
      seekBp.Q.setValueAtTime(2.6, now + offset);
      seekG.gain.setValueAtTime(0.0001, now + offset);
      seekG.gain.linearRampToValueAtTime(0.032, now + offset + 0.006);
      seekG.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.048);
      seek.connect(seekBp);
      seekBp.connect(seekG);
      seekG.connect(ctx.destination);
      seek.start(now + offset);
      seek.stop(now + offset + 0.055);
    });
  } catch {
    // ignore audio errors
  }
};

/** Crisp spring eject pop + release click when removing a floppy disk. */
export const playFloppyEject = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // 1. Release latch click
    const tick = ctx.createOscillator();
    const tickG = ctx.createGain();
    tick.type = 'square';
    tick.frequency.setValueAtTime(520, now);
    tick.frequency.exponentialRampToValueAtTime(130, now + 0.03);
    tickG.gain.setValueAtTime(0.045, now);
    tickG.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    tick.connect(tickG);
    tickG.connect(ctx.destination);
    tick.start(now);
    tick.stop(now + 0.04);

    // 2. Spring pop & outward slide
    const pop = ctx.createOscillator();
    const popG = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(95, now + 0.025);
    pop.frequency.exponentialRampToValueAtTime(235, now + 0.085);
    popG.gain.setValueAtTime(0.0001, now + 0.025);
    popG.gain.linearRampToValueAtTime(0.085, now + 0.038);
    popG.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);
    pop.connect(popG);
    popG.connect(ctx.destination);
    pop.start(now + 0.025);
    pop.stop(now + 0.125);

    const out = ctx.createBufferSource();
    out.buffer = getNoiseBuffer(ctx);
    const outBp = ctx.createBiquadFilter();
    outBp.type = 'bandpass';
    outBp.frequency.setValueAtTime(900, now + 0.03);
    outBp.frequency.linearRampToValueAtTime(1550, now + 0.12);
    outBp.Q.setValueAtTime(1.8, now + 0.03);
    const outG = ctx.createGain();
    outG.gain.setValueAtTime(0.0001, now + 0.03);
    outG.gain.linearRampToValueAtTime(0.045, now + 0.045);
    outG.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    out.connect(outBp);
    outBp.connect(outG);
    outG.connect(ctx.destination);
    out.start(now + 0.03, Math.random() * 0.25, 0.14);
  } catch {
    // ignore audio errors
  }
};

/** Short retro PC-speaker chirp when a rogue RAM-draining popup spawns. */
export const playPopupAlert = (urgent = false): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    const baseFreq = urgent ? 920 : 620;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.setValueAtTime(urgent ? 1240 : 480, now + 0.045);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(urgent ? 0.032 : 0.022, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.105);
  } catch {
    // ignore audio errors
  }
};

/** Crisp switch snap when a player dismisses a RAM popup. */
export const playPopupClose = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    scheduleNoiseTransient(ctx, now, 0.012, 2200, 2.1, 0.03);
    scheduleBodyThud(ctx, now, 340, 120, 0.028, 0.032, 'triangle');
  } catch {
    // ignore audio errors
  }
};

/** Subtle urgent memory-full warning beep when RAM exceeds 80%. */
export const playRamCriticalBeep = (): void => {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.025, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  } catch {
    // ignore audio errors
  }
};
