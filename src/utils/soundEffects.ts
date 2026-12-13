// Loud, studio-grade Web Audio API sound effects synthesizer for IGNITE 2.0:
// 1) Starting 10-second breaking mask: deep rising anticipation + loud BOOM & glass/stone crack synced to EVERY blast
// 2) Ending final 10 seconds: loud realistic intensifying ticking clock (TICK-tock) signaling time is about to complete + final completion chime/boom

interface ActiveRiserSession {
  stop: () => void;
}

let sharedAudioCtx: AudioContext | null = null;
let masterBoostGain: GainNode | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let noiseBufferCache: AudioBuffer | null = null;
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
      // Louder stage-ready output stage with clean dynamics limiting (no harsh digital clipping)
      masterBoostGain = sharedAudioCtx.createGain();
      masterBoostGain.gain.value = 1.75;

      masterCompressor = sharedAudioCtx.createDynamicsCompressor();
      masterCompressor.threshold.value = -5;
      masterCompressor.knee.value = 10;
      masterCompressor.ratio.value = 10;
      masterCompressor.attack.value = 0.002;
      masterCompressor.release.value = 0.14;

      masterBoostGain.connect(masterCompressor);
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
  return masterBoostGain ?? masterCompressor ?? ctx.destination;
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
    lastOut = (lastOut + 0.06 * white) / 1.06;
    data[i] = Math.max(-1, Math.min(1, lastOut * 2.1 + white * 0.4));
  }
  noiseBufferCache = buffer;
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
 * Starts the loud 10-second cinematic "something big is coming" sub-bass & atmospheric riser.
 */
export function startIntroCountdownRiser(durationSec = 10): void {
  stopIntroCountdownAudio();
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;
  const end = now + Math.max(2, durationSec);

  const riserGain = ctx.createGain();
  riserGain.gain.setValueAtTime(0.0001, now);
  riserGain.gain.exponentialRampToValueAtTime(0.22, now + 0.9);
  riserGain.gain.exponentialRampToValueAtTime(0.48, end - 0.1);
  riserGain.gain.linearRampToValueAtTime(0.0001, end + 0.15);
  riserGain.connect(out);

  // Layer 1: Deep detuned cinematic saw + sub-octave triangle riser sweeping upward
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(3.4, now);
  filter.frequency.setValueAtTime(110, now);
  filter.frequency.exponentialRampToValueAtTime(420, now + durationSec * 0.55);
  filter.frequency.exponentialRampToValueAtTime(1950, end);
  filter.connect(riserGain);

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
  brassGain1.gain.value = 0.42;
  brassOsc1.connect(brassGain1).connect(filter);

  const brassOsc2 = ctx.createOscillator();
  brassOsc2.type = 'sawtooth';
  brassOsc2.frequency.setValueAtTime(74.2, now);
  brassOsc2.frequency.exponentialRampToValueAtTime(148.5, end);
  const brassGain2 = ctx.createGain();
  brassGain2.gain.value = 0.36;
  brassOsc2.connect(brassGain2).connect(filter);

  // Layer 2: Rising atmospheric wind/whoosh swell building toward the final shatter blast
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);
  noiseSrc.loop = true;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.Q.setValueAtTime(1.9, now);
  noiseFilter.frequency.setValueAtTime(200, now);
  noiseFilter.frequency.exponentialRampToValueAtTime(2800, end);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.08, now + durationSec * 0.4);
  noiseGain.gain.exponentialRampToValueAtTime(0.42, end - 0.08);
  noiseGain.gain.linearRampToValueAtTime(0.0001, end + 0.1);

  noiseSrc.connect(noiseFilter).connect(noiseGain).connect(out);

  subOsc.start(now);
  brassOsc1.start(now);
  brassOsc2.start(now);
  noiseSrc.start(now);

  subOsc.stop(end + 0.2);
  brassOsc1.stop(end + 0.2);
  brassOsc2.stop(end + 0.2);
  noiseSrc.stop(end + 0.2);

  let stopped = false;
  activeIntroSession = {
    stop: () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        riserGain.gain.cancelScheduledValues(t);
        riserGain.gain.setTargetAtTime(0.0001, t, 0.03);
        noiseGain.gain.cancelScheduledValues(t);
        noiseGain.gain.setTargetAtTime(0.0001, t, 0.03);
        subOsc.stop(t + 0.12);
        brassOsc1.stop(t + 0.12);
        brassOsc2.stop(t + 0.12);
        noiseSrc.stop(t + 0.12);
      } catch {
        // Already stopped
      }
    },
  };
}

/**
 * Loud, punchy BOOM + realistic glass/stone cracking sound synchronized to the exact moment EACH bomb blasts.
 */
export function playCrackBombBlast(power = 1.0, isFinal = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;
  const p = Math.min(2.0, Math.max(0.7, power));

  if (isFinal) {
    stopIntroCountdownAudio();
  }

  // 1. Loud punchy explosive sub-bass BOOM right at the blast impact
  const boomOsc = ctx.createOscillator();
  boomOsc.type = 'sine';
  boomOsc.frequency.setValueAtTime(isFinal ? 155 : 125 + p * 18, now);
  boomOsc.frequency.exponentialRampToValueAtTime(isFinal ? 22 : 28, now + (isFinal ? 1.55 : 0.48));

  const boomGain = ctx.createGain();
  boomGain.gain.setValueAtTime(0.0001, now);
  boomGain.gain.linearRampToValueAtTime(isFinal ? 0.85 : Math.min(0.68, 0.42 * p), now + 0.01);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 1.95 : 0.62));

  boomOsc.connect(boomGain).connect(out);
  boomOsc.start(now);
  boomOsc.stop(now + (isFinal ? 2.0 : 0.68));

  // 2. Mid-punch explosive blast body (low-pass filtered noise blast wave)
  const blastNoise = ctx.createBufferSource();
  blastNoise.buffer = getNoiseBuffer(ctx);
  const blastFilter = ctx.createBiquadFilter();
  blastFilter.type = 'lowpass';
  blastFilter.frequency.setValueAtTime(isFinal ? 3600 : 1800, now);
  blastFilter.frequency.exponentialRampToValueAtTime(140, now + (isFinal ? 1.35 : 0.42));

  const blastGain = ctx.createGain();
  blastGain.gain.setValueAtTime(0.0001, now);
  blastGain.gain.linearRampToValueAtTime(isFinal ? 0.72 : Math.min(0.5, 0.34 * p), now + 0.008);
  blastGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 1.5 : 0.48));

  blastNoise.connect(blastFilter).connect(blastGain).connect(out);
  blastNoise.start(now);
  blastNoise.stop(now + (isFinal ? 1.55 : 0.52));

  // 3. Realistic brittle glass/obsidian cracking & shattering splinter transients
  const crackCount = isFinal ? 6 : 3;
  for (let i = 0; i < crackCount; i++) {
    const offset = i * (isFinal ? 0.055 : 0.032) + Math.random() * 0.018;
    const t = now + offset;
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 3.2;
    hp.frequency.setValueAtTime(2400 + Math.random() * 2800, t);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.0001, t);
    cGain.gain.linearRampToValueAtTime(isFinal ? 0.46 : 0.28, t + 0.003);
    cGain.gain.exponentialRampToValueAtTime(0.0001, t + (isFinal ? 0.18 : 0.09));

    crackSrc.connect(hp).connect(cGain).connect(out);
    crackSrc.start(t);
    crackSrc.stop(t + 0.22);
  }

  // 4. On final shatter blast: huge theatrical brassy reveal chord swelling behind the shattering shards
  if (isFinal) {
    const chordFilter = ctx.createBiquadFilter();
    chordFilter.type = 'lowpass';
    chordFilter.frequency.setValueAtTime(1800, now);
    chordFilter.frequency.exponentialRampToValueAtTime(300, now + 2.3);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
    chordFilter.connect(chordGain).connect(out);

    for (const freq of [73.42, 110.0, 146.83, 220.0]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(chordFilter);
      osc.start(now);
      osc.stop(now + 2.55);
    }
  }
}

/**
 * Loud, crisp, escalating mechanical ticking sound ("TICK-tock") played ONLY during the final 10 seconds
 * to build unmistakable urgency that time is about to complete, resolving in a loud completion chime at 0.
 */
export function playFinalTenSecondTension(secondsLeft: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;

  // Completion (00:00:00.000): loud resonant completion chime & deep bass boom
  if (secondsLeft <= 0) {
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(110, now);
    subOsc.frequency.exponentialRampToValueAtTime(26, now + 1.6);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.75, now + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    subOsc.connect(subGain).connect(out);
    subOsc.start(now);
    subOsc.stop(now + 2.2);

    const chimeFreqs = [587.33, 880.0, 1174.66, 1760.0];
    for (let i = 0; i < chimeFreqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(chimeFreqs[i], now);
      const gain = ctx.createGain();
      const peak = 0.34 / (i * 0.7 + 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 - i * 0.25);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 2.5);
    }
    return;
  }

  const clamped = Math.min(10, Math.max(1, secondsLeft));
  const urgency = (11 - clamped) / 10; // 0.1 at 10s -> 1.0 at 1s

  /**
   * Realistic loud mechanical clock tick/tock: crisp sharp click + resonant wooden/metal clock escapement body.
   */
  const scheduleClockTick = (offsetSec: number, isTock: boolean, intensity: number) => {
    const t = now + offsetSec;

    // Sharp mechanical click transient (bandpass noise burst)
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = getNoiseBuffer(ctx);
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.Q.value = 4.2;
    clickFilter.frequency.setValueAtTime(isTock ? 1850 + urgency * 450 : 2550 + urgency * 650, t);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, t);
    clickGain.gain.linearRampToValueAtTime((0.52 + urgency * 0.26) * intensity, t + 0.002);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

    clickSrc.connect(clickFilter).connect(clickGain).connect(out);
    clickSrc.start(t);
    clickSrc.stop(t + 0.05);

    // Resonant metallic/woodblock clock-tick pitch snap
    const snapOsc = ctx.createOscillator();
    snapOsc.type = 'triangle';
    const basePitch = isTock ? 1180 + urgency * 260 : 1620 + urgency * 380;
    snapOsc.frequency.setValueAtTime(basePitch, t);
    snapOsc.frequency.exponentialRampToValueAtTime(basePitch * 0.42, t + 0.032);

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.0001, t);
    snapGain.gain.linearRampToValueAtTime((0.36 + urgency * 0.22) * intensity, t + 0.002);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);

    snapOsc.connect(snapGain).connect(out);
    snapOsc.start(t);
    snapOsc.stop(t + 0.065);
  };

  // Primary loud TICK on the second + crisp TO-CK on the half-second (accelerates to rapid double-ticking in final 3s)
  scheduleClockTick(0, false, 1.0);
  scheduleClockTick(0.5, true, 0.72);
  if (clamped <= 3) {
    scheduleClockTick(0.25, true, 0.65);
    scheduleClockTick(0.75, false, 0.88);
  }

  // Subtle low countdown pulse thump underneath each second so the urgency builds toward completion
  const pulseOsc = ctx.createOscillator();
  pulseOsc.type = 'sine';
  pulseOsc.frequency.setValueAtTime(84 + urgency * 24, now);
  pulseOsc.frequency.exponentialRampToValueAtTime(38, now + 0.22);

  const pulseGain = ctx.createGain();
  pulseGain.gain.setValueAtTime(0.0001, now);
  pulseGain.gain.linearRampToValueAtTime(0.24 + urgency * 0.26, now + 0.008);
  pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

  pulseOsc.connect(pulseGain).connect(out);
  pulseOsc.start(now);
  pulseOsc.stop(now + 0.3);
}
