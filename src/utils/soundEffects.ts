// Synthesized sound effects + Birthday Celebration (Applause + Happy Birthday melody) via Web Audio API

let sharedCtx: AudioContext | null = null;
let celebrationNodes: AudioNode[] = [];
let celebrationTimeouts: number[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      sharedCtx = new AudioContextClass();
    }
  }
  if (sharedCtx && sharedCtx.state !== 'running') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function unlockSoundEffects(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state !== 'running') {
    ctx.resume().catch(() => {});
  }
}

export function stopCelebration(): void {
  for (const id of celebrationTimeouts) {
    window.clearTimeout(id);
  }
  celebrationTimeouts = [];
  for (const node of celebrationNodes) {
    try {
      node.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }
  celebrationNodes = [];
}

export function playSnuffSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const bufferSize = Math.floor(ctx.sampleRate * 0.14);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.exponentialRampToValueAtTime(180, now + 0.14);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

export function playRelightSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);

  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.15);
}

export function playCelebrationChime(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  stopCelebration();

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.9, ctx.currentTime);
  masterGain.connect(ctx.destination);
  celebrationNodes.push(masterGain);

  const now = ctx.currentTime + 0.05;

  // 1. Warm Layered Applause (~5.2 seconds)
  const clapBufferLen = Math.floor(ctx.sampleRate * 0.065);
  const clapBuffer = ctx.createBuffer(1, clapBufferLen, ctx.sampleRate);
  const clapData = clapBuffer.getChannelData(0);
  for (let i = 0; i < clapBufferLen; i++) {
    const env = Math.exp(-i / (ctx.sampleRate * 0.011));
    clapData[i] = (Math.random() * 2 - 1) * env;
  }

  // Schedule 68 staggered realistic hand-claps
  const totalClaps = 68;
  for (let i = 0; i < totalClaps; i++) {
    const progress = i / totalClaps;
    const offset = progress * 4.8 + (Math.random() - 0.5) * 0.07;
    const start = now + Math.max(0, offset);

    // Swell up quickly then gradually fade out
    const swell =
      progress < 0.15
        ? 0.4 + (progress / 0.15) * 0.6
        : progress > 0.65
          ? Math.max(0.08, 1 - (progress - 0.65) / 0.35)
          : 1;

    const src = ctx.createBufferSource();
    src.buffer = clapBuffer;
    src.playbackRate.setValueAtTime(0.85 + Math.random() * 0.35, start);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950 + Math.random() * 1450, start);
    bp.Q.setValueAtTime(1.4 + Math.random() * 1.2, start);

    const g = ctx.createGain();
    g.gain.setValueAtTime((0.06 + Math.random() * 0.07) * swell, start);

    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    src.start(start);
  }

  // Soft background crowd applause shimmer
  const washLen = Math.floor(ctx.sampleRate * 4.6);
  const washBuffer = ctx.createBuffer(1, washLen, ctx.sampleRate);
  const washData = washBuffer.getChannelData(0);
  for (let i = 0; i < washLen; i++) {
    washData[i] = Math.random() * 2 - 1;
  }
  const washSrc = ctx.createBufferSource();
  washSrc.buffer = washBuffer;

  const washFilter = ctx.createBiquadFilter();
  washFilter.type = 'bandpass';
  washFilter.frequency.setValueAtTime(1400, now);
  washFilter.Q.setValueAtTime(0.7, now);

  const washGain = ctx.createGain();
  washGain.gain.setValueAtTime(0.001, now);
  washGain.gain.linearRampToValueAtTime(0.065, now + 0.35);
  washGain.gain.setValueAtTime(0.06, now + 2.8);
  washGain.gain.exponentialRampToValueAtTime(0.001, now + 4.6);

  washSrc.connect(washFilter);
  washFilter.connect(washGain);
  washGain.connect(masterGain);
  washSrc.start(now);

  // 2. Classic "Happy Birthday / Cumpleaños Feliz" Melody in F Major (Octave 5 for crystal-clear mobile speakers)
  const C5 = 523.25;
  const D5 = 587.33;
  const E5 = 659.25;
  const F5 = 698.46;
  const G5 = 783.99;
  const A5 = 880.0;
  const Bb5 = 932.33;
  const C6 = 1046.5;

  // [frequency, startBeat, durationBeats]
  const beat = 0.31;
  const melody: Array<[number, number, number]> = [
    // "Cum-ple-a-ños fe-liz"
    [C5, 0.0, 0.7],
    [C5, 0.75, 0.35],
    [D5, 1.15, 0.9],
    [C5, 2.15, 0.9],
    [F5, 3.15, 0.9],
    [E5, 4.15, 1.7],

    // "te de-se-a-mos a ti"
    [C5, 6.2, 0.7],
    [C5, 6.95, 0.35],
    [D5, 7.35, 0.9],
    [C5, 8.35, 0.9],
    [G5, 9.35, 0.9],
    [F5, 10.35, 1.7],

    // "cum-ple-a-ños fe-liz"
    [C5, 12.4, 0.7],
    [C5, 13.15, 0.35],
    [C6, 13.55, 0.9],
    [A5, 14.55, 0.9],
    [F5, 15.55, 0.9],
    [E5, 16.55, 0.9],
    [D5, 17.55, 1.5],

    // "que los cum-plas fe-liz"
    [Bb5, 19.4, 0.7],
    [Bb5, 20.15, 0.35],
    [A5, 20.55, 0.9],
    [F5, 21.55, 0.9],
    [G5, 22.55, 0.9],
    [F5, 23.55, 2.2],
  ];

  // Gentle warm chord accompaniment under each phrase
  const chords: Array<[number[], number, number]> = [
    [[349.23, 440.0], 1.15, 2.8], // F
    [[329.63, 392.0], 4.15, 1.8], // C
    [[329.63, 392.0], 7.35, 2.8], // C
    [[349.23, 440.0], 10.35, 1.8], // F
    [[349.23, 440.0], 13.55, 2.8], // F
    [[349.23, 466.16], 16.55, 2.2], // Bb/F
    [[349.23, 440.0], 20.55, 1.8], // F
    [[329.63, 392.0], 22.55, 0.9], // C
    [[349.23, 440.0], 23.55, 2.3], // F
  ];

  const melodyStart = now + 0.15;

  for (const [freq, startBeat, durBeats] of melody) {
    const t0 = melodyStart + startBeat * beat;
    const dur = durBeats * beat;

    // Primary warm bell tone
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);

    // Subtle shimmer harmonic
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, t0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.04, t0 + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur + 0.08);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.001, t0);
    overGain.gain.linearRampToValueAtTime(0.045, t0 + 0.015);
    overGain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur * 0.6);

    osc.connect(g);
    overtone.connect(overGain);
    g.connect(masterGain);
    overGain.connect(masterGain);

    osc.start(t0);
    osc.stop(t0 + dur + 0.1);
    overtone.start(t0);
    overtone.stop(t0 + dur + 0.1);
  }

  for (const [freqs, startBeat, durBeats] of chords) {
    const t0 = melodyStart + startBeat * beat;
    const dur = durBeats * beat;
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.045, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }
  }

  const cleanupMs = (melodyStart - ctx.currentTime + 26 * beat) * 1000 + 300;
  const timeoutId = window.setTimeout(() => {
    stopCelebration();
  }, cleanupMs);
  celebrationTimeouts.push(timeoutId);
}
