// High-impact Web Audio API sound effects synthesizer for IGNITE 2.0:
// 1) Starting 10-second countdown: loud blast-synced explosion booms + glass/stone shatter cracks & tension swell
// 2) Ending final 10 seconds: loud, crisp clockwork ticking countdown accelerating into completion alarm

interface ActiveRiserSession {
  stop: () => void;
}

let sharedAudioCtx: AudioContext | null = null;
let masterGainNode: GainNode | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let noiseBufferCache: AudioBuffer | null = null;
let whiteNoiseBufferCache: AudioBuffer | null = null;
let activeIntroSession: ActiveRiserSession | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
      // Boosted auditorium-ready master bus feeding a punchy brickwall compressor
      masterGainNode = sharedAudioCtx.createGain();
      masterGainNode.gain.value = 1.65;

      masterCompressor = sharedAudioCtx.createDynamicsCompressor();
      masterCompressor.threshold.value = -7;
      masterCompressor.knee.value = 10;
      masterCompressor.ratio.value = 10;
      masterCompressor.attack.value = 0.002;
      masterCompressor.release.value = 0.14;

      masterGainNode.connect(masterCompressor);
      masterCompressor.connect(sharedAudioCtx.destination);
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getMasterOutput(ctx: AudioContext): AudioNode {
  return masterGainNode ?? masterCompressor ?? ctx.destination;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.07 * white) / 1.07;
    data[i] = Math.max(-1, Math.min(1, lastOut * 2.6 + white * 0.32));
  }
  noiseBufferCache = buffer;
  return buffer;
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (whiteNoiseBufferCache && whiteNoiseBufferCache.sampleRate === ctx.sampleRate) {
    return whiteNoiseBufferCache;
  }
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  whiteNoiseBufferCache = buffer;
  return buffer;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function stopIntroCountdownAudio(): void {
  if (activeIntroSession) {
    activeIntroSession.stop();
    activeIntroSession = null;
  }
}

/**
 * Starts the continuous 10-second atmospheric sub-bass & tension riser underneath the cracking bombs.
 */
export function startIntroCountdownRiser(durationSec = 10): void {
  stopIntroCountdownAudio();
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;
  const end = now + Math.max(2, durationSec);

  const busGain = ctx.createGain();
  busGain.gain.setValueAtTime(0.0001, now);
  busGain.gain.exponentialRampToValueAtTime(0.18, now + 0.8);
  busGain.gain.exponentialRampToValueAtTime(0.42, end - 0.12);
  busGain.gain.linearRampToValueAtTime(0.0001, end + 0.12);
  busGain.connect(out);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(3.6, now);
  filter.frequency.setValueAtTime(110, now);
  filter.frequency.exponentialRampToValueAtTime(420, now + durationSec * 0.55);
  filter.frequency.exponentialRampToValueAtTime(2100, end);
  filter.connect(busGain);

  const subOsc = ctx.createOscillator();
  subOsc.type = 'triangle';
  subOsc.frequency.setValueAtTime(36.71, now);
  subOsc.frequency.exponentialRampToValueAtTime(73.42, end);
  const subGain = ctx.createGain();
  subGain.gain.value = 0.8;
  subOsc.connect(subGain).connect(filter);

  const brassOsc1 = ctx.createOscillator();
  brassOsc1.type = 'sawtooth';
  brassOsc1.frequency.setValueAtTime(73.42, now);
  brassOsc1.frequency.exponentialRampToValueAtTime(146.83, end);
  const brassGain1 = ctx.createGain();
  brassGain1.gain.value = 0.38;
  brassOsc1.connect(brassGain1).connect(filter);

  const brassOsc2 = ctx.createOscillator();
  brassOsc2.type = 'sawtooth';
  brassOsc2.frequency.setValueAtTime(74.2, now);
  brassOsc2.frequency.exponentialRampToValueAtTime(148.4, end);
  const brassGain2 = ctx.createGain();
  brassGain2.gain.value = 0.34;
  brassOsc2.connect(brassGain2).connect(filter);

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);
  noiseSrc.loop = true;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.Q.setValueAtTime(1.8, now);
  noiseFilter.frequency.setValueAtTime(220, now);
  noiseFilter.frequency.exponentialRampToValueAtTime(2800, end);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.08, now + durationSec * 0.45);
  noiseGain.gain.exponentialRampToValueAtTime(0.36, end - 0.08);
  noiseGain.gain.linearRampToValueAtTime(0.0001, end + 0.1);

  noiseSrc.connect(noiseFilter).connect(noiseGain).connect(out);

  subOsc.start(now);
  brassOsc1.start(now);
  brassOsc2.start(now);
  noiseSrc.start(now);

  subOsc.stop(end + 0.18);
  brassOsc1.stop(end + 0.18);
  brassOsc2.stop(end + 0.18);
  noiseSrc.stop(end + 0.18);

  let stopped = false;
  activeIntroSession = {
    stop: () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        busGain.gain.cancelScheduledValues(t);
        busGain.gain.setTargetAtTime(0.0001, t, 0.025);
        noiseGain.gain.cancelScheduledValues(t);
        noiseGain.gain.setTargetAtTime(0.0001, t, 0.025);
        subOsc.stop(t + 0.1);
        brassOsc1.stop(t + 0.1);
        brassOsc2.stop(t + 0.1);
        noiseSrc.stop(t + 0.1);
      } catch {
        // Already stopped
      }
    },
  };
}

/**
 * Loud, visceral blast-synced explosion BOOM + glass/stone fracture crackle.
 * Triggered at the exact millisecond each visual cracking bomb detonates on the mask.
 */
export function playCrackBombBlast(power = 1, isFinal = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;
  const p = Math.min(2.0, Math.max(0.65, power));

  // 1. Immediate chest-thumping sub-bass detonation boom
  const subOsc = ctx.createOscillator();
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(isFinal ? 155 : 128 + p * 22, now);
  subOsc.frequency.exponentialRampToValueAtTime(isFinal ? 22 : 28, now + (isFinal ? 1.55 : 0.62));

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.linearRampToValueAtTime(isFinal ? 0.92 : Math.min(0.76, 0.48 * p), now + 0.006);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 1.85 : 0.72));

  subOsc.connect(subGain).connect(out);
  subOsc.start(now);
  subOsc.stop(now + (isFinal ? 1.95 : 0.78));

  // 2. Mid-bass punch transient for crisp auditorium boom clarity
  const punchOsc = ctx.createOscillator();
  punchOsc.type = 'triangle';
  punchOsc.frequency.setValueAtTime(isFinal ? 210 : 175, now);
  punchOsc.frequency.exponentialRampToValueAtTime(42, now + (isFinal ? 0.48 : 0.22));

  const punchGain = ctx.createGain();
  punchGain.gain.setValueAtTime(0.0001, now);
  punchGain.gain.linearRampToValueAtTime(isFinal ? 0.58 : Math.min(0.44, 0.3 * p), now + 0.004);
  punchGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 0.56 : 0.26));

  punchOsc.connect(punchGain).connect(out);
  punchOsc.start(now);
  punchOsc.stop(now + (isFinal ? 0.6 : 0.3));

  // 3. Explosive pressure wave & detonation roar (filtered broadband blast)
  const roarSrc = ctx.createBufferSource();
  roarSrc.buffer = getNoiseBuffer(ctx);
  const roarFilter = ctx.createBiquadFilter();
  roarFilter.type = 'lowpass';
  roarFilter.Q.value = 1.4;
  roarFilter.frequency.setValueAtTime(isFinal ? 4600 : 3200, now);
  roarFilter.frequency.exponentialRampToValueAtTime(140, now + (isFinal ? 1.45 : 0.55));

  const roarGain = ctx.createGain();
  roarGain.gain.setValueAtTime(0.0001, now);
  roarGain.gain.linearRampToValueAtTime(isFinal ? 0.72 : Math.min(0.55, 0.36 * p), now + 0.005);
  roarGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 1.55 : 0.62));

  roarSrc.connect(roarFilter).connect(roarGain).connect(out);
  roarSrc.start(now);
  roarSrc.stop(now + (isFinal ? 1.62 : 0.68));

  // 4. Realistic sharp glass/stone cracking snap & splintering debris shards
  const shardBursts = isFinal ? 7 : 3;
  for (let i = 0; i < shardBursts; i++) {
    const t = now + i * (isFinal ? 0.042 : 0.028) + Math.random() * 0.015;
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = getWhiteNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 2.4 + Math.random() * 2.5;
    hp.frequency.setValueAtTime(2400 + Math.random() * 3800, t);

    const snapGain = ctx.createGain();
    const peak = (isFinal ? 0.34 : 0.2) * (1 - i / (shardBursts + 2));
    snapGain.gain.setValueAtTime(0.0001, t);
    snapGain.gain.linearRampToValueAtTime(peak, t + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055 + Math.random() * 0.045);

    snapSrc.connect(hp).connect(snapGain).connect(out);
    snapSrc.start(t);
    snapSrc.stop(t + 0.12);
  }
}

/**
 * Crisp metallic countdown pulse for reduced-motion fallback (on full animation, booms sync directly to blasts).
 */
export function playIntroCountdownTick(secondsLeft: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;
  const clamped = Math.min(10, Math.max(1, secondsLeft));
  const progress = (11 - clamped) / 10;

  const pingOsc = ctx.createOscillator();
  pingOsc.type = 'triangle';
  const baseFreq = 260 * Math.pow(2, progress * 0.75);
  pingOsc.frequency.setValueAtTime(baseFreq, now);
  pingOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.16);

  const pingGain = ctx.createGain();
  pingGain.gain.setValueAtTime(0.0001, now);
  pingGain.gain.linearRampToValueAtTime(0.14 + progress * 0.12, now + 0.006);
  pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

  pingOsc.connect(pingGain).connect(out);
  pingOsc.start(now);
  pingOsc.stop(now + 0.24);
}

/**
 * Massive theatrical shatter reveal boom + brassy chord drop triggered right when the mask shatters open.
 */
export function playIntroRevealImpact(): void {
  stopIntroCountdownAudio();
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;

  // Massive blast boom at the shatter moment
  playCrackBombBlast(1.9, true);

  // Epic brassy power-fifth chord swell (D2 + A2 + D3)
  const chordFilter = ctx.createBiquadFilter();
  chordFilter.type = 'lowpass';
  chordFilter.frequency.setValueAtTime(1850, now);
  chordFilter.frequency.exponentialRampToValueAtTime(320, now + 2.2);

  const chordGain = ctx.createGain();
  chordGain.gain.setValueAtTime(0.0001, now);
  chordGain.gain.linearRampToValueAtTime(0.28, now + 0.04);
  chordGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
  chordFilter.connect(chordGain).connect(out);

  for (const freq of [73.42, 110.0, 146.83]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(chordFilter);
    osc.start(now);
    osc.stop(now + 2.45);
  }
}

/**
 * Loud, sharp clockwork TICKING sound played ONLY during the final 10 seconds (10 -> 1 -> 0)
 * so the room clearly hears time ticking down to completion.
 */
export function playFinalTenSecondTension(secondsLeft: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;

  // Completion (00:00:00.000): loud decisive completion bell/alarm + final impact boom
  if (secondsLeft <= 0) {
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(118, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + 1.6);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.75, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);

    subOsc.connect(subGain).connect(out);
    subOsc.start(now);
    subOsc.stop(now + 2.1);

    // Clear triple-bell completion chime + resonant gong
    const bellFreqs = [587.33, 880.0, 1174.66, 1760.0];
    for (let i = 0; i < bellFreqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(bellFreqs[i], now);

      const gain = ctx.createGain();
      const peak = 0.28 / (i * 0.65 + 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6 - i * 0.25);

      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 2.7);
    }
    return;
  }

  const clamped = Math.min(10, Math.max(1, secondsLeft));
  const urgency = (11 - clamped) / 10; // 0.1 at 10s -> 1.0 at 1s

  // Synthesize an unmistakable, loud mechanical clockwork TICK / TOCK
  const scheduleClockTick = (
    offsetSec: number,
    isTock: boolean,
    gainScale: number,
    pitchBoost = 0,
  ) => {
    const t = now + offsetSec;

    // 1) Sharp mechanical escapement click transient (filtered white noise)
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = getWhiteNoiseBuffer(ctx);

    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.Q.value = 3.2;
    clickFilter.frequency.setValueAtTime((isTock ? 2400 : 3400) + urgency * 900 + pitchBoost, t);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, t);
    clickGain.gain.linearRampToValueAtTime((0.46 + urgency * 0.22) * gainScale, t + 0.0015);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

    clickSrc.connect(clickFilter).connect(clickGain).connect(out);
    clickSrc.start(t);
    clickSrc.stop(t + 0.04);

    // 2) Crisp woodblock / brass clockwork body ping (gives unmistakable tick-tock tone)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    const startFreq = (isTock ? 1120 : 1580) + urgency * 480 + pitchBoost * 0.5;
    bodyOsc.frequency.setValueAtTime(startFreq, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(startFreq * 0.52, t + 0.045);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, t);
    bodyGain.gain.linearRampToValueAtTime((0.42 + urgency * 0.2) * gainScale, t + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

    bodyOsc.connect(bodyGain).connect(out);
    bodyOsc.start(t);
    bodyOsc.stop(t + 0.08);

    // 3) Tight metallic watch-bezel overtone for projection in a large hall
    const rimOsc = ctx.createOscillator();
    rimOsc.type = 'sine';
    rimOsc.frequency.setValueAtTime((isTock ? 2250 : 2980) + urgency * 620, t);

    const rimGain = ctx.createGain();
    rimGain.gain.setValueAtTime(0.0001, t);
    rimGain.gain.linearRampToValueAtTime((0.16 + urgency * 0.1) * gainScale, t + 0.0015);
    rimGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);

    rimOsc.connect(rimGain).connect(out);
    rimOsc.start(t);
    rimOsc.stop(t + 0.06);
  };

  // Primary loud TICK right on the second mark
  scheduleClockTick(0, false, 1.0, 0);

  // Escalating ticking urgency as completion nears:
  if (clamped <= 3) {
    // Final 3 seconds: urgent quadruple-speed ticking (tick-tock-tick-tock)
    scheduleClockTick(0.25, true, 0.78, 120);
    scheduleClockTick(0.5, false, 0.94, 220);
    scheduleClockTick(0.75, true, 0.86, 340);
  } else if (clamped <= 6) {
    // 6s -> 4s: crisp loud double-beat TICK-TOCK
    scheduleClockTick(0.5, true, 0.76, 80);
  } else {
    // 10s -> 7s: steady authoritative TICK with lighter half-second TOCK
    scheduleClockTick(0.5, true, 0.45, 0);
  }

  // Subtle tight low-end pulse on each full second so the ticking feels heavy and final
  const pulseOsc = ctx.createOscillator();
  pulseOsc.type = 'sine';
  pulseOsc.frequency.setValueAtTime(84 + urgency * 24, now);
  pulseOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

  const pulseGain = ctx.createGain();
  pulseGain.gain.setValueAtTime(0.0001, now);
  pulseGain.gain.linearRampToValueAtTime(0.22 + urgency * 0.18, now + 0.005);
  pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

  pulseOsc.connect(pulseGain).connect(out);
  pulseOsc.start(now);
  pulseOsc.stop(now + 0.22);
}
