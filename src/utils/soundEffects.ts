// High-impact, auditorium-grade Web Audio API sound effects synthesizer for IGNITE 2.0:
// 1) Starting 10-second countdown: intense theatrical BRAAAM riser + loud blast-synced explosion booms & shatter cracks
// 2) Ending final 10 seconds: NON-TICKING apocalyptic reactor overload siren, rising war-horn & core pulse -> massive bomb detonation into blackout silence

interface ActiveRiserSession {
  stop: () => void;
}

let sharedAudioCtx: AudioContext | null = null;
let masterInputGain: GainNode | null = null;
let masterSaturator: WaveShaperNode | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let noiseBufferCache: AudioBuffer | null = null;
let whiteNoiseBufferCache: AudioBuffer | null = null;
let activeIntroSession: ActiveRiserSession | null = null;

/**
 * Warm analog-style soft-clipping saturator curve that boosts perceived loudness (LUFS),
 * adds punchy low-mid harmonics for laptop/PA speakers, and prevents harsh digital clipping.
 */
function createSaturationCurve(drive = 2.6): Float32Array<ArrayBuffer> {
  const samples = 2048;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();

      // Auditorium-loud mastering chain: Hot Bus Gain -> Warm Soft-Clip Saturator -> Brickwall Limiter
      masterInputGain = sharedAudioCtx.createGain();
      masterInputGain.gain.value = 2.55;

      masterSaturator = sharedAudioCtx.createWaveShaper();
      masterSaturator.curve = createSaturationCurve(2.4);
      masterSaturator.oversample = '2x';

      masterCompressor = sharedAudioCtx.createDynamicsCompressor();
      masterCompressor.threshold.value = -4;
      masterCompressor.knee.value = 6;
      masterCompressor.ratio.value = 16;
      masterCompressor.attack.value = 0.001;
      masterCompressor.release.value = 0.09;

      const makeupGain = sharedAudioCtx.createGain();
      makeupGain.gain.value = 1.28;

      masterInputGain.connect(masterSaturator);
      masterSaturator.connect(masterCompressor);
      masterCompressor.connect(makeupGain);
      makeupGain.connect(sharedAudioCtx.destination);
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
  return masterInputGain ?? masterCompressor ?? ctx.destination;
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
    lastOut = (lastOut + 0.075 * white) / 1.075;
    data[i] = Math.max(-1, Math.min(1, lastOut * 2.8 + white * 0.38));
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
 * Starts an intense, room-filling 10-second theatrical BRAAAM & turbine riser
 * building massive anticipation while bombs crack the Dr. Doom mask.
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
  busGain.gain.exponentialRampToValueAtTime(0.28, now + 0.55);
  busGain.gain.exponentialRampToValueAtTime(0.64, end - 0.12);
  busGain.gain.linearRampToValueAtTime(0.0001, end + 0.12);
  busGain.connect(out);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(4.5, now);
  filter.frequency.setValueAtTime(140, now);
  filter.frequency.exponentialRampToValueAtTime(580, now + durationSec * 0.5);
  filter.frequency.exponentialRampToValueAtTime(3400, end);
  filter.connect(busGain);

  const oscSpecs: Array<{ type: OscillatorType; startHz: number; endHz: number; gain: number }> = [
    { type: 'triangle', startHz: 36.71, endHz: 73.42, gain: 0.9 },
    { type: 'sawtooth', startHz: 73.42, endHz: 146.83, gain: 0.52 },
    { type: 'sawtooth', startHz: 74.4, endHz: 148.8, gain: 0.48 },
    { type: 'sawtooth', startHz: 110.0, endHz: 220.0, gain: 0.36 },
    { type: 'sawtooth', startHz: 146.83, endHz: 293.66, gain: 0.24 },
  ];

  const oscillators: OscillatorNode[] = [];
  for (const spec of oscSpecs) {
    const osc = ctx.createOscillator();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.startHz, now);
    osc.frequency.exponentialRampToValueAtTime(spec.endHz, end);
    const g = ctx.createGain();
    g.gain.value = spec.gain;
    osc.connect(g).connect(filter);
    osc.start(now);
    osc.stop(end + 0.18);
    oscillators.push(osc);
  }

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getNoiseBuffer(ctx);
  noiseSrc.loop = true;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.Q.setValueAtTime(1.5, now);
  noiseFilter.frequency.setValueAtTime(240, now);
  noiseFilter.frequency.exponentialRampToValueAtTime(3800, end);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.14, now + durationSec * 0.4);
  noiseGain.gain.exponentialRampToValueAtTime(0.56, end - 0.08);
  noiseGain.gain.linearRampToValueAtTime(0.0001, end + 0.1);

  noiseSrc.connect(noiseFilter).connect(noiseGain).connect(out);
  noiseSrc.start(now);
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
        for (const osc of oscillators) {
          osc.stop(t + 0.1);
        }
        noiseSrc.stop(t + 0.1);
      } catch {
        // Already stopped
      }
    },
  };
}

/**
 * Massive, visceral blast-synced explosion BOOM + cannon punch + glass/stone fracture crackle.
 * Triggered at the exact millisecond each visual cracking bomb detonates on the mask.
 */
export function playCrackBombBlast(power = 1, isFinal = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;
  const p = Math.min(2.3, Math.max(0.75, power));

  // 1. Massive chest-shaking sub-bass detonation boom
  const subOsc = ctx.createOscillator();
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(isFinal ? 185 : 142 + p * 26, now);
  subOsc.frequency.exponentialRampToValueAtTime(isFinal ? 18 : 26, now + (isFinal ? 1.95 : 0.72));

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.linearRampToValueAtTime(isFinal ? 1.45 : Math.min(1.08, 0.72 * p), now + 0.004);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 2.25 : 0.84));

  subOsc.connect(subGain).connect(out);
  subOsc.start(now);
  subOsc.stop(now + (isFinal ? 2.35 : 0.9));

  // 2. Heavy mid-bass cannon slam
  const punchOsc = ctx.createOscillator();
  punchOsc.type = 'sawtooth';
  punchOsc.frequency.setValueAtTime(isFinal ? 275 : 210 + p * 20, now);
  punchOsc.frequency.exponentialRampToValueAtTime(36, now + (isFinal ? 0.65 : 0.26));

  const punchFilter = ctx.createBiquadFilter();
  punchFilter.type = 'lowpass';
  punchFilter.frequency.setValueAtTime(isFinal ? 1550 : 980, now);
  punchFilter.frequency.exponentialRampToValueAtTime(110, now + (isFinal ? 0.65 : 0.26));

  const punchGain = ctx.createGain();
  punchGain.gain.setValueAtTime(0.0001, now);
  punchGain.gain.linearRampToValueAtTime(isFinal ? 1.05 : Math.min(0.72, 0.48 * p), now + 0.003);
  punchGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 0.72 : 0.3));

  punchOsc.connect(punchFilter).connect(punchGain).connect(out);
  punchOsc.start(now);
  punchOsc.stop(now + (isFinal ? 0.78 : 0.34));

  // 3. Explosive shockwave concussion roar
  const roarSrc = ctx.createBufferSource();
  roarSrc.buffer = getNoiseBuffer(ctx);
  const roarFilter = ctx.createBiquadFilter();
  roarFilter.type = 'lowpass';
  roarFilter.Q.value = 1.6;
  roarFilter.frequency.setValueAtTime(isFinal ? 6200 : 3900, now);
  roarFilter.frequency.exponentialRampToValueAtTime(110, now + (isFinal ? 1.85 : 0.64));

  const roarGain = ctx.createGain();
  roarGain.gain.setValueAtTime(0.0001, now);
  roarGain.gain.linearRampToValueAtTime(isFinal ? 1.25 : Math.min(0.84, 0.56 * p), now + 0.003);
  roarGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinal ? 2.0 : 0.74));

  roarSrc.connect(roarFilter).connect(roarGain).connect(out);
  roarSrc.start(now);
  roarSrc.stop(now + (isFinal ? 2.1 : 0.8));

  // 4. Sharp shattering fracture cracks & flying debris crunch
  const shardBursts = isFinal ? 10 : 4;
  for (let i = 0; i < shardBursts; i++) {
    const t = now + i * (isFinal ? 0.036 : 0.024) + Math.random() * 0.012;
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = getWhiteNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.0 + Math.random() * 2.4;
    bp.frequency.setValueAtTime(2200 + Math.random() * 4400, t);

    const snapGain = ctx.createGain();
    const peak = (isFinal ? 0.56 : 0.32) * (1 - i / (shardBursts + 2));
    snapGain.gain.setValueAtTime(0.0001, t);
    snapGain.gain.linearRampToValueAtTime(peak, t + 0.0015);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065 + Math.random() * 0.05);

    snapSrc.connect(bp).connect(snapGain).connect(out);
    snapSrc.start(t);
    snapSrc.stop(t + 0.14);
  }
}

/**
 * High-energy metallic pulse for reduced-motion fallback.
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
  const baseFreq = 260 * Math.pow(2, progress * 0.8);
  pingOsc.frequency.setValueAtTime(baseFreq, now);
  pingOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + 0.18);

  const pingGain = ctx.createGain();
  pingGain.gain.setValueAtTime(0.0001, now);
  pingGain.gain.linearRampToValueAtTime(0.24 + progress * 0.18, now + 0.005);
  pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

  pingOsc.connect(pingGain).connect(out);
  pingOsc.start(now);
  pingOsc.stop(now + 0.26);
}

/**
 * Thunderous IMAX shatter explosion + massive low-brass BRAAAM chord drop when the mask blasts open.
 */
export function playIntroRevealImpact(): void {
  stopIntroCountdownAudio();
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;

  playCrackBombBlast(2.15, true);

  const echoOsc = ctx.createOscillator();
  echoOsc.type = 'sine';
  echoOsc.frequency.setValueAtTime(92, now + 0.09);
  echoOsc.frequency.exponentialRampToValueAtTime(22, now + 1.9);

  const echoGain = ctx.createGain();
  echoGain.gain.setValueAtTime(0.0001, now + 0.09);
  echoGain.gain.linearRampToValueAtTime(0.85, now + 0.11);
  echoGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

  echoOsc.connect(echoGain).connect(out);
  echoOsc.start(now + 0.09);
  echoOsc.stop(now + 2.3);

  const chordFilter = ctx.createBiquadFilter();
  chordFilter.type = 'lowpass';
  chordFilter.Q.value = 2.4;
  chordFilter.frequency.setValueAtTime(2600, now);
  chordFilter.frequency.exponentialRampToValueAtTime(340, now + 2.5);

  const chordGain = ctx.createGain();
  chordGain.gain.setValueAtTime(0.0001, now);
  chordGain.gain.linearRampToValueAtTime(0.54, now + 0.025);
  chordGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.75);
  chordFilter.connect(chordGain).connect(out);

  for (const freq of [36.71, 73.42, 74.15, 110.0, 146.83, 148.1]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(chordFilter);
    osc.start(now);
    osc.stop(now + 2.85);
  }
}

/**
 * NON-TICKING, ULTRA-INTENSE final 10-second apocalyptic reactor overload & war-horn countdown (10 -> 1),
 * culminating at 00:00:00.000 in a massive catastrophic bomb explosion that blasts into blackout silence.
 */
export function playFinalTenSecondTension(secondsLeft: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const out = getMasterOutput(ctx);
  const now = ctx.currentTime;

  // COMPLETION (00:00:00.000): Catastrophic bomb detonation -> rolling blast shockwave -> system power-down into blank silence
  if (secondsLeft <= 0) {
    // 1. Primary catastrophic bomb detonation blast
    playCrackBombBlast(2.3, true);

    // 2. Massive secondary concussion shockwave + deep seismic aftershock (140ms after core detonation)
    const afterSub = ctx.createOscillator();
    afterSub.type = 'sine';
    afterSub.frequency.setValueAtTime(118, now + 0.14);
    afterSub.frequency.exponentialRampToValueAtTime(16, now + 2.1);

    const afterSubGain = ctx.createGain();
    afterSubGain.gain.setValueAtTime(0.0001, now + 0.14);
    afterSubGain.gain.linearRampToValueAtTime(1.15, now + 0.17);
    afterSubGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.25);

    afterSub.connect(afterSubGain).connect(out);
    afterSub.start(now + 0.14);
    afterSub.stop(now + 2.3);

    // 3. Prolonged explosive firestorm roar decaying into complete blackout silence
    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = getNoiseBuffer(ctx);
    fireSrc.loop = true;

    const fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.Q.value = 1.2;
    fireFilter.frequency.setValueAtTime(2800, now + 0.08);
    fireFilter.frequency.exponentialRampToValueAtTime(95, now + 2.15);

    const fireGain = ctx.createGain();
    fireGain.gain.setValueAtTime(0.0001, now + 0.08);
    fireGain.gain.linearRampToValueAtTime(0.95, now + 0.12);
    fireGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.25);

    fireSrc.connect(fireFilter).connect(fireGain).connect(out);
    fireSrc.start(now + 0.08);
    fireSrc.stop(now + 2.3);

    // 4. Dramatic reactor power-down pitch collapse as the page shuts off to pitch black
    const powerDownOsc = ctx.createOscillator();
    powerDownOsc.type = 'sawtooth';
    powerDownOsc.frequency.setValueAtTime(520, now + 0.35);
    powerDownOsc.frequency.exponentialRampToValueAtTime(28, now + 2.05);

    const powerFilter = ctx.createBiquadFilter();
    powerFilter.type = 'lowpass';
    powerFilter.frequency.setValueAtTime(1900, now + 0.35);
    powerFilter.frequency.exponentialRampToValueAtTime(80, now + 2.05);

    const powerGain = ctx.createGain();
    powerGain.gain.setValueAtTime(0.0001, now + 0.35);
    powerGain.gain.linearRampToValueAtTime(0.46, now + 0.42);
    powerGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);

    powerDownOsc.connect(powerFilter).connect(powerGain).connect(out);
    powerDownOsc.start(now + 0.35);
    powerDownOsc.stop(now + 2.2);
    return;
  }

  // FINAL 10 -> 1 SECONDS: ZERO TICKING!
  // Instead: intense apocalyptic war-horn BRAAAM + rising nuclear overload siren + pounding reactor core surges!
  const clamped = Math.min(10, Math.max(1, secondsLeft));
  const urgency = (11 - clamped) / 10; // 0.1 at 10s -> 1.0 at 1s

  // 1. Ominous Reactor Overload Siren / Critical Meltdown Klaxon Sweep (climbs higher and louder every second)
  const sirenBaseHz = 290 * Math.pow(2, urgency * 0.95);
  const sirenFilter = ctx.createBiquadFilter();
  sirenFilter.type = 'bandpass';
  sirenFilter.Q.value = 2.2;
  sirenFilter.frequency.setValueAtTime(sirenBaseHz * 1.6, now);
  sirenFilter.frequency.exponentialRampToValueAtTime(sirenBaseHz * 3.1, now + 0.88);

  const sirenGain = ctx.createGain();
  sirenGain.gain.setValueAtTime(0.0001, now);
  sirenGain.gain.linearRampToValueAtTime(0.32 + urgency * 0.44, now + 0.08);
  sirenGain.gain.exponentialRampToValueAtTime(0.18 + urgency * 0.28, now + 0.65);
  sirenGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.96);
  sirenFilter.connect(sirenGain).connect(out);

  // Dual detuned siren oscillators with menacing upward pitch glide
  for (const ratio of [1, 1.009, 1.498]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(sirenBaseHz * ratio, now);
    osc.frequency.exponentialRampToValueAtTime(sirenBaseHz * ratio * (1.14 + urgency * 0.12), now + 0.92);
    osc.connect(sirenFilter);
    osc.start(now);
    osc.stop(now + 0.98);
  }

  // 2. Massive Theatrical Doom War-Horn / BRAAAM Surge on every second
  const hornFilter = ctx.createBiquadFilter();
  hornFilter.type = 'lowpass';
  hornFilter.Q.value = 3.2;
  hornFilter.frequency.setValueAtTime(340 + urgency * 1500, now);
  hornFilter.frequency.exponentialRampToValueAtTime(160 + urgency * 420, now + 0.85);

  const hornGain = ctx.createGain();
  hornGain.gain.setValueAtTime(0.0001, now);
  hornGain.gain.linearRampToValueAtTime(0.36 + urgency * 0.42, now + 0.045);
  hornGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
  hornFilter.connect(hornGain).connect(out);

  const hornRoot = 55 * Math.pow(2, urgency * 0.35); // Deep A1 climbing relentlessly toward detonation
  for (const mult of [1, 1.012, 2, 3]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hornRoot * mult, now);
    osc.connect(hornFilter);
    osc.start(now);
    osc.stop(now + 0.94);
  }

  // 3. Heavy Seismic Reactor Core Charge Throb (accelerates to surging double-throb in final 4 seconds)
  const scheduleCoreSurge = (offsetSec: number, scale: number) => {
    const t = now + offsetSec;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(115 + urgency * 45, t);
    subOsc.frequency.exponentialRampToValueAtTime(30, t + 0.36);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.linearRampToValueAtTime((0.68 + urgency * 0.48) * scale, t + 0.014);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

    subOsc.connect(subGain).connect(out);
    subOsc.start(t);
    subOsc.stop(t + 0.46);
  };

  scheduleCoreSurge(0, 1.0);
  if (clamped <= 4) {
    scheduleCoreSurge(0.48, 0.92);
  }

  // 4. Surging Turbine / Plasma Overload Roar swelling rapidly during the final 5 seconds
  if (clamped <= 5) {
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = getNoiseBuffer(ctx);

    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.Q.value = 1.6;
    roarFilter.frequency.setValueAtTime(480 + urgency * 1800, now);
    roarFilter.frequency.exponentialRampToValueAtTime(1600 + urgency * 3200, now + 0.95);

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.0001, now);
    roarGain.gain.linearRampToValueAtTime(0.28 + urgency * 0.46, now + 0.3);
    roarGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.98);

    roarSrc.connect(roarFilter).connect(roarGain).connect(out);
    roarSrc.start(now);
    roarSrc.stop(now + 1.0);
  }
}
