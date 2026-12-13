export const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000; // 28,800,000 ms
export const HALF_HOUR_MS = 30 * 60 * 1000; // 1,800,000 ms
export const DOOM_ORBIT_REVOLUTIONS = 3;

export function computeDoomOrbitAngle(
  progress: number,
  revolutions = DOOM_ORBIT_REVOLUTIONS,
): number {
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  // Blend linear orbital velocity with subtle ease-in/out for smooth entry and exit across 3 laps
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const smoothT = t * 0.72 + eased * 0.28;
  return smoothT * Math.PI * 2 * revolutions;
}

export type ReactorAlertPhase = 'normal' | 'amber' | 'critical';

export interface HourlyDoomCrossing {
  minutesDone: number;
  minutesLeft: number;
  hoursDone: number;
  hoursLeft: number;
  message: string;
}

export interface CountdownParts {
  hours: string;
  minutes: string;
  seconds: string;
  milliseconds: string;
  totalRemainingMs: number;
  elapsedMs: number;
  progressRatio: number; // 0 at 8:00:00 -> 1 at 0:00:00
  reactorPhase: ReactorAlertPhase;
  isFinalMinute: boolean;
  isFinalTenSeconds: boolean;
  isComplete: boolean;
}

export function getReactorAlertPhase(remainingMs: number): ReactorAlertPhase {
  const clamped = Math.max(0, remainingMs);
  if (clamped <= 15 * 60_000) return 'critical'; // <= 15 minutes left -> red
  if (clamped <= 60 * 60_000) return 'amber'; // <= 1 hour left -> amber
  return 'normal';
}

function formatDurationMinutes(totalMinutes: number): string {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) {
    return `${mins} ${mins === 1 ? 'min' : 'mins'}`;
  }
  if (mins === 0) {
    return `${hrs} ${hrs === 1 ? 'hour' : 'hours'}`;
  }
  return `${hrs} ${hrs === 1 ? 'hr' : 'hrs'} ${mins} min`;
}

export function formatHourlyDoomMessage(minutesDone: number, minutesLeft: number): string {
  const doneText = formatDurationMinutes(minutesDone);
  if (minutesLeft <= 0) {
    return `${doneText} done — Time is up!`;
  }
  const leftText = formatDurationMinutes(minutesLeft);
  return `${doneText} done, ${leftText} left!`;
}

export function detectHourlyCrossing(
  prevMs: number,
  nextMs: number,
  totalDurationMs = EIGHT_HOURS_MS,
): HourlyDoomCrossing | null {
  if (nextMs >= prevMs) return null;
  const totalHalfHours = Math.max(1, Math.round(totalDurationMs / HALF_HOUR_MS));
  const totalMinutes = totalHalfHours * 30;
  const prevCeil = Math.ceil(Math.max(0, prevMs) / HALF_HOUR_MS);
  const nextCeil = Math.ceil(Math.max(0, nextMs) / HALF_HOUR_MS);
  if (nextCeil < prevCeil && nextCeil < totalHalfHours) {
    const minutesLeft = Math.max(0, nextCeil * 30);
    const minutesDone = Math.min(totalMinutes, Math.max(30, totalMinutes - minutesLeft));
    return {
      minutesDone,
      minutesLeft,
      hoursDone: minutesDone / 60,
      hoursLeft: minutesLeft / 60,
      message: formatHourlyDoomMessage(minutesDone, minutesLeft),
    };
  }
  return null;
}

export interface AnalogClockAngles {
  hourDeg: number;
  minuteDeg: number;
  secondDeg: number;
  digitalTime: string;
  meridiem: 'AM' | 'PM';
  formattedDate: string;
}

export type PeriodicEffectType =
  | 'specular_shine'
  | 'minute_pulse'
  | 'quarter_milestone'
  | 'hourly_resonance'
  | 'final_countdown'
  | 'completion'
  | 'logo_slide';

export interface PeriodicEffectEvent {
  type: PeriodicEffectType;
  label: string;
  detail: string;
}

export interface AgendaItem {
  id: string;
  timeLabel: string;
  startMinutes: number; // minutes since 00:00
  endMinutes: number;
  session: string;
  highlight?: boolean;
  isBuildTime?: boolean;
}

export function clampRemainingMs(ms: number, maxDurationMs = EIGHT_HOURS_MS): number {
  if (!Number.isFinite(ms)) return maxDurationMs;
  if (ms <= 0) return 0;
  if (ms >= maxDurationMs) return maxDurationMs;
  return Math.floor(ms);
}

export function calculateRemainingMsFromRatio(
  ratio: number,
  totalDurationMs = EIGHT_HOURS_MS,
): number {
  if (!Number.isFinite(ratio)) return totalDurationMs;
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  return clampRemainingMs(Math.round((1 - clampedRatio) * totalDurationMs), totalDurationMs);
}

export function shouldTriggerIgnitionBlast(
  wasRunning: boolean,
  nextRunning: boolean,
  remainingMs: number,
  hasIgnited: boolean,
  totalDurationMs = EIGHT_HOURS_MS,
): boolean {
  if (wasRunning || !nextRunning || hasIgnited) return false;
  return remainingMs >= totalDurationMs - 1_500;
}

export function isWholeHourCheckpoint(crossing: HourlyDoomCrossing): boolean {
  return crossing.minutesDone > 0 && crossing.minutesDone % 60 === 0;
}

export interface BlastBannerCopy {
  headline: string;
  subtext: string;
}

export function getBlastBannerText(
  mode: 'start' | 'hourly',
  crossing?: HourlyDoomCrossing,
): BlastBannerCopy {
  if (mode === 'start' || !crossing) {
    return {
      headline: 'IGNITED',
      subtext: '8-Hour Challenge Started',
    };
  }
  const hrsDone = Math.round(crossing.hoursDone);
  const hrsLeft = Math.max(0, Math.round(crossing.hoursLeft));
  if (hrsLeft <= 0) {
    return {
      headline: 'TIME COMPLETE',
      subtext: `${hrsDone} Hours Completed`,
    };
  }
  return {
    headline: `${hrsDone} ${hrsDone === 1 ? 'HOUR' : 'HOURS'} DONE`,
    subtext: `${hrsLeft} ${hrsLeft === 1 ? 'Hour' : 'Hours'} Remaining`,
  };
}

export const DOOM_WELCOME_MESSAGE = 'Welcome to Doomsday!';
export const DOOM_WELCOME_DURATION_MS = 6_400;

export interface DoomWelcomeState {
  phase: 'rising' | 'speaking' | 'returning' | 'complete';
  phaseProgress: number;
  scale: number;
  bubbleOpacity: number;
}

export function computeDoomWelcomeState(
  elapsedMs: number,
  totalMs = DOOM_WELCOME_DURATION_MS,
): DoomWelcomeState {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  if (safeElapsed >= totalMs) {
    return {
      phase: 'complete',
      phaseProgress: 1,
      scale: 1,
      bubbleOpacity: 0,
    };
  }

  const riseMs = Math.round(totalMs * 0.15); // ~960ms
  const returnMs = Math.round(totalMs * 0.16); // ~1024ms
  const speakMs = Math.max(500, totalMs - riseMs - returnMs); // ~4416ms
  const peakScale = 3.15;

  if (safeElapsed < riseMs) {
    const t = safeElapsed / riseMs;
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    return {
      phase: 'rising',
      phaseProgress: eased,
      scale: 1 + (peakScale - 1) * eased,
      bubbleOpacity: Math.max(0, (t - 0.65) / 0.35),
    };
  }

  if (safeElapsed < riseMs + speakMs) {
    const speakElapsed = safeElapsed - riseMs;
    const t = speakElapsed / speakMs;
    const fadeIn = Math.min(1, speakElapsed / 220);
    const fadeOut = speakElapsed > speakMs - 380 ? Math.max(0, (speakMs - speakElapsed) / 380) : 1;
    return {
      phase: 'speaking',
      phaseProgress: t,
      scale: peakScale,
      bubbleOpacity: Math.min(fadeIn, fadeOut),
    };
  }

  const retElapsed = safeElapsed - riseMs - speakMs;
  const t = Math.min(1, retElapsed / returnMs);
  const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  return {
    phase: 'returning',
    phaseProgress: eased,
    scale: peakScale - (peakScale - 1) * eased,
    bubbleOpacity: 0,
  };
}

export const INTRO_MASK_CRACK_DURATION_MS = 10_000;
export const FINAL_TENSION_WINDOW_MS = 10_000;
export const FINAL_EXPLOSION_DURATION_MS = 2_300;

export interface FinalExplosionProgress {
  stage: 'exploding' | 'blank';
  progress: number;
  blackoutOpacity: number;
}

export function computeFinalExplosionStage(
  elapsedMs: number,
  durationMs = FINAL_EXPLOSION_DURATION_MS,
): FinalExplosionProgress {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  if (durationMs <= 0 || safeElapsed >= durationMs) {
    return {
      stage: 'blank',
      progress: 1,
      blackoutOpacity: 1,
    };
  }
  const progress = safeElapsed / durationMs;
  // Explosion fills the screen first, then dark blackout overtakes smoothly from 38% -> 94%
  const blackoutRaw = (progress - 0.38) / 0.56;
  const blackoutOpacity = Math.min(1, Math.max(0, blackoutRaw));
  return {
    stage: 'exploding',
    progress,
    blackoutOpacity,
  };
}

/**
 * Detects exact whole-second audio cue triggers exclusively within the final 10 seconds
 * (returns 10, 9, 8, ..., 1 on downward boundary crossings, and 0 on completion; null otherwise).
 */
export function detectFinalTenSecondCue(prevMs: number, nextMs: number): number | null {
  if (nextMs >= prevMs) return null;
  if (prevMs > 0 && nextMs <= 0) return 0;
  if (nextMs > FINAL_TENSION_WINDOW_MS || nextMs <= 0) return null;

  const prevSec = Math.ceil(prevMs / 1000);
  const nextSec = Math.ceil(nextMs / 1000);
  if (nextSec < prevSec && nextSec >= 1 && nextSec <= 10) {
    return nextSec;
  }
  return null;
}

export interface IntroCrackState {
  progress: number;
  countdownSeconds: number;
  stage: 'cracking' | 'shattering' | 'complete';
  activeCrackCount: number;
}

export function computeIntroCrackProgress(
  elapsedMs: number,
  totalCracks = 14,
  durationMs = INTRO_MASK_CRACK_DURATION_MS,
): IntroCrackState {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const progress = durationMs > 0 ? Math.min(1, safeElapsed / durationMs) : 1;
  if (progress >= 1) {
    return {
      progress: 1,
      countdownSeconds: 0,
      stage: 'complete',
      activeCrackCount: totalCracks,
    };
  }
  const remainingMs = Math.max(0, durationMs - safeElapsed);
  const countdownSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
  const stage: IntroCrackState['stage'] = progress >= 0.86 ? 'shattering' : 'cracking';
  const crackRatio = Math.min(1, progress / 0.84);
  const activeCrackCount = Math.min(totalCracks, Math.max(1, Math.ceil(crackRatio * totalCracks)));
  return {
    progress,
    countdownSeconds,
    stage,
    activeCrackCount,
  };
}

export function shouldShowIntroMask(
  remainingMs: number,
  isRunning: boolean,
  autostartParam: boolean,
  totalDurationMs = EIGHT_HOURS_MS,
): boolean {
  if (autostartParam) return false;
  if (isRunning) return false;
  return remainingMs >= totalDurationMs - 1_500;
}

export function formatCountdown(
  remainingMs: number,
  totalDurationMs = EIGHT_HOURS_MS,
): CountdownParts {
  const clamped = clampRemainingMs(remainingMs, totalDurationMs);
  const hoursNum = Math.floor(clamped / 3_600_000);
  const minutesNum = Math.floor((clamped % 3_600_000) / 60_000);
  const secondsNum = Math.floor((clamped % 60_000) / 1_000);
  const millisNum = clamped % 1_000;

  const elapsedMs = Math.max(0, totalDurationMs - clamped);
  const progressRatio = totalDurationMs > 0 ? Math.min(1, Math.max(0, elapsedMs / totalDurationMs)) : 1;

  return {
    hours: String(hoursNum).padStart(2, '0'),
    minutes: String(minutesNum).padStart(2, '0'),
    seconds: String(secondsNum).padStart(2, '0'),
    milliseconds: String(millisNum).padStart(3, '0'),
    totalRemainingMs: clamped,
    elapsedMs,
    progressRatio,
    reactorPhase: getReactorAlertPhase(clamped),
    isFinalMinute: clamped > 0 && clamped <= 60_000,
    isFinalTenSeconds: clamped > 0 && clamped <= 10_000,
    isComplete: clamped === 0,
  };
}

export function computeClockHands(date: Date): AnalogClockAngles {
  const hours24 = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  const millis = date.getMilliseconds();

  const smoothSeconds = seconds + millis / 1000;
  const smoothMinutes = minutes + smoothSeconds / 60;
  const smoothHours = (hours24 % 12) + smoothMinutes / 60;

  const secondDeg = smoothSeconds * 6; // 360 / 60
  const minuteDeg = smoothMinutes * 6;
  const hourDeg = smoothHours * 30; // 360 / 12

  const meridiem: 'AM' | 'PM' = hours24 >= 12 ? 'PM' : 'AM';
  const displayHour = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const digitalTime = `${String(displayHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const formattedDate = `${String(date.getDate()).padStart(2, '0')} ${months[date.getMonth()]} ${date.getFullYear()}`;

  return {
    hourDeg,
    minuteDeg,
    secondDeg,
    digitalTime,
    meridiem,
    formattedDate,
  };
}

/**
 * Detects whether stepping from prevMs down to nextMs crossed a formal
 * milestone boundary (completion, hourly, quarter-hour, final minute, or minute).
 */
export function detectPeriodicEffect(
  prevMs: number,
  nextMs: number,
): PeriodicEffectEvent | null {
  if (nextMs >= prevMs) return null;

  if (prevMs > 0 && nextMs <= 0) {
    return {
      type: 'completion',
      label: 'Time Concluded',
      detail: 'The 8-hour IGNITE 2.0 innovation sprint has reached 00:00:00.000.',
    };
  }

  // Final minute entry
  if (prevMs > 60_000 && nextMs <= 60_000) {
    return {
      type: 'final_countdown',
      label: 'Final Minute',
      detail: '60 seconds remaining — final polish and prototype freeze.',
    };
  }

  // Hourly boundary (e.g., crossing 7:00:00, 6:00:00 ... 1:00:00)
  const prevHourBucket = Math.floor((prevMs - 1) / 3_600_000);
  const nextHourBucket = Math.floor((nextMs - 1) / 3_600_000);
  if (nextHourBucket < prevHourBucket && prevHourBucket >= 1) {
    const hoursLeft = prevHourBucket;
    return {
      type: 'hourly_resonance',
      label: `${hoursLeft} ${hoursLeft === 1 ? 'Hour' : 'Hours'} Remaining`,
      detail: `Hourly harmonic resonance triggered at ${String(hoursLeft).padStart(2, '0')}:00:00.`,
    };
  }

  // Quarter-hour milestone (every 15 minutes)
  const prevQuarter = Math.floor((prevMs - 1) / 900_000);
  const nextQuarter = Math.floor((nextMs - 1) / 900_000);
  if (nextQuarter < prevQuarter) {
    const totalMins = prevQuarter * 15;
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return {
      type: 'quarter_milestone',
      label: `${h}h ${String(m).padStart(2, '0')}m Checkpoint`,
      detail: '15-minute formal milestone pulse wave completed.',
    };
  }

  // Minute boundary pulse
  const prevMinute = Math.floor((prevMs - 1) / 60_000);
  const nextMinute = Math.floor((nextMs - 1) / 60_000);
  if (nextMinute < prevMinute) {
    return {
      type: 'minute_pulse',
      label: 'Minute Cadence Pulse',
      detail: 'Automated 60-second architectural ring shimmer.',
    };
  }

  return null;
}

export function advanceLogoIndex(currentIndex: number, total: number, step = 1): number {
  if (total <= 0) return 0;
  return ((currentIndex + step) % total + total) % total;
}

export function getActiveAgendaSession(
  schedule: AgendaItem[],
  minutesSinceMidnight: number,
): { current: AgendaItem | null; next: AgendaItem | null } {
  for (let i = 0; i < schedule.length; i++) {
    const item = schedule[i];
    if (minutesSinceMidnight >= item.startMinutes && minutesSinceMidnight < item.endMinutes) {
      return {
        current: item,
        next: schedule[i + 1] ?? null,
      };
    }
    if (minutesSinceMidnight < item.startMinutes) {
      return {
        current: null,
        next: item,
      };
    }
  }
  return {
    current: null,
    next: null,
  };
}
