import { useCallback, useEffect, useRef, useState } from 'react';
import { PARTNER_LOGOS } from '../data/igniteEvent';
import {
  DOOM_WELCOME_MESSAGE,
  EIGHT_HOURS_MS,
  advanceLogoIndex,
  calculateRemainingMsFromRatio,
  clampRemainingMs,
  computeClockHands,
  detectFinalTenSecondCue,
  detectHourlyCrossing,
  detectPeriodicEffect,
  formatCountdown,
  getBlastBannerText,
  isWholeHourCheckpoint,
  shouldTriggerIgnitionBlast,
  type AnalogClockAngles,
  type BlastBannerCopy,
  type CountdownParts,
  type HourlyDoomCrossing,
  type PeriodicEffectEvent,
} from '../utils/timerLogic';
import { playFinalTenSecondTension } from '../utils/soundEffects';
import type { CompletionBlastStage } from '../components/FinalDetonationOverlay';

export interface HourlyDoomAnnouncement extends HourlyDoomCrossing {
  id: number;
}

export interface DoomWelcomeAnnouncement {
  id: number;
  message: string;
}

export interface EffectLogEntry {
  id: number;
  timestamp: string;
  label: string;
  detail: string;
}

interface UseChronometerOptions {
  storageKey?: string;
  initialRunning?: boolean;
  autoEffects?: boolean;
  logoIntervalMs?: number;
  shineIntervalMs?: number;
}

interface PersistedTimerState {
  remainingMs: number;
  isRunning: boolean;
  savedAt: number;
}

function loadPersistedState(storageKey?: string): { remainingMs: number; isRunning: boolean } | null {
  if (!storageKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedTimerState;
    if (typeof parsed.remainingMs !== 'number') return null;
    if (parsed.isRunning && typeof parsed.savedAt === 'number') {
      const elapsedSinceSave = Math.max(0, Date.now() - parsed.savedAt);
      const adjusted = clampRemainingMs(parsed.remainingMs - elapsedSinceSave);
      return { remainingMs: adjusted, isRunning: adjusted > 0 };
    }
    return {
      remainingMs: clampRemainingMs(parsed.remainingMs),
      isRunning: Boolean(parsed.isRunning) && parsed.remainingMs > 0,
    };
  } catch {
    return null;
  }
}

export function useChronometer(options: UseChronometerOptions = {}) {
  const {
    storageKey,
    initialRunning = false,
    autoEffects: initialAutoEffects = true,
    logoIntervalMs = 4800,
    shineIntervalMs = 9000,
  } = options;

  const restored = loadPersistedState(storageKey);

  const [remainingMs, setRemainingMs] = useState<number>(
    restored ? restored.remainingMs : EIGHT_HOURS_MS,
  );
  const [isRunning, setIsRunning] = useState<boolean>(
    restored ? restored.isRunning : initialRunning,
  );
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [autoEffects, setAutoEffects] = useState<boolean>(initialAutoEffects);
  const [starDriftEnabled, setStarDriftEnabled] = useState<boolean>(true);

  const [clock, setClock] = useState<AnalogClockAngles>(() => computeClockHands(new Date()));
  const [activeLogoIndex, setActiveLogoIndex] = useState<number>(0);
  const [shineKey, setShineKey] = useState<number>(1);
  const [pulseKey, setPulseKey] = useState<number>(0);
  const [ignitionBlastKey, setIgnitionBlastKey] = useState<number>(0);
  const [blastBanner, setBlastBanner] = useState<BlastBannerCopy>(() => getBlastBannerText('start'));
  const [activeBanner, setActiveBanner] = useState<PeriodicEffectEvent | null>(null);
  const [activeHourlyDoom, setActiveHourlyDoom] = useState<HourlyDoomAnnouncement | null>(null);
  const [activeDoomWelcome, setActiveDoomWelcome] = useState<DoomWelcomeAnnouncement | null>(null);
  const [lastSoundCue, setLastSoundCue] = useState<string | null>(null);
  const [completionBlastStage, setCompletionBlastStage] = useState<CompletionBlastStage>(() =>
    restored && restored.remainingMs <= 0 ? 'blank' : 'none',
  );
  const [effectLogs, setEffectLogs] = useState<EffectLogEntry[]>([
    {
      id: 1,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label: 'System Initialized',
      detail: '8-hour IGNITE 2.0 chronometer armed with automated specular sweep and partner slide cycle.',
    },
  ]);

  const remainingRef = useRef(remainingMs);
  const isRunningRef = useRef(isRunning);
  const isScrubbingRef = useRef(false);
  const resumedFromZeroRef = useRef(false);
  const hasIgnitedRef = useRef(restored ? restored.remainingMs < EIGHT_HOURS_MS - 1500 : false);
  const speedRef = useRef(speedMultiplier);
  const autoEffectsRef = useRef(autoEffects);
  const bannerTimerRef = useRef<number | null>(null);
  const doomLaunchDelayTimerRef = useRef<number | null>(null);
  const doomWelcomeTimerRef = useRef<number | null>(null);
  const logIdRef = useRef<number>(2);
  const hourlyDoomIdRef = useRef<number>(1);
  const doomWelcomeIdRef = useRef<number>(1);

  remainingRef.current = remainingMs;
  isRunningRef.current = isRunning;
  speedRef.current = speedMultiplier;
  autoEffectsRef.current = autoEffects;

  const pushLog = useCallback((label: string, detail: string) => {
    const id = logIdRef.current++;
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setEffectLogs((prev) => [{ id, timestamp, label, detail }, ...prev.slice(0, 5)]);
  }, []);

  const showBanner = useCallback((event: PeriodicEffectEvent, durationMs = 4200) => {
    setActiveBanner(event);
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setActiveBanner(null);
    }, durationMs);
  }, []);

  const triggerShine = useCallback(
    (source = 'Manual') => {
      setShineKey((k) => k + 1);
      pushLog('Specular Shine Sweep', `${source} metallic highlight reflection swept across countdown numerals.`);
    },
    [pushLog],
  );

  const triggerPulse = useCallback(
    (event: PeriodicEffectEvent) => {
      setPulseKey((k) => k + 1);
      setShineKey((k) => k + 1);
      showBanner(event, event.type === 'hourly_resonance' || event.type === 'completion' ? 5400 : 3800);
      pushLog(event.label, event.detail);
    },
    [pushLog, showBanner],
  );

  const clearHourlyDoom = useCallback(() => {
    setActiveHourlyDoom(null);
  }, []);

  const clearDoomWelcome = useCallback(() => {
    setActiveDoomWelcome(null);
  }, []);

  const completeFinalExplosion = useCallback(() => {
    setCompletionBlastStage('blank');
  }, []);

  const scheduleDoomWelcome = useCallback((delayMs: number) => {
    if (doomWelcomeTimerRef.current) {
      window.clearTimeout(doomWelcomeTimerRef.current);
      doomWelcomeTimerRef.current = null;
    }
    doomWelcomeTimerRef.current = window.setTimeout(() => {
      doomWelcomeTimerRef.current = null;
      const id = doomWelcomeIdRef.current++;
      setActiveDoomWelcome({ id, message: DOOM_WELCOME_MESSAGE });
    }, delayMs);
  }, []);

  const cycleLogo = useCallback(
    (step = 1, manual = false) => {
      setActiveLogoIndex((prev) => {
        const next = advanceLogoIndex(prev, PARTNER_LOGOS.length, step);
        if (manual) {
          const logo = PARTNER_LOGOS[next];
          pushLog('Partner Logo Slide', `Transitioned partner spotlight to ${logo.name}.`);
        }
        return next;
      });
    },
    [pushLog],
  );

  const selectLogoIndex = useCallback(
    (index: number) => {
      const clamped = advanceLogoIndex(index, PARTNER_LOGOS.length, 0);
      setActiveLogoIndex(clamped);
    },
    [],
  );

  // Persist timer state for Official Event page
  useEffect(() => {
    if (!storageKey) return;
    try {
      const payload: PersistedTimerState = {
        remainingMs,
        isRunning,
        savedAt: Date.now(),
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, isRunning, Math.floor(remainingMs / 1000)]);

  // High-resolution wall-clock delta loop for both 8-hour countdown and real-time analog clock
  useEffect(() => {
    let rafId = 0;
    let lastPerf = performance.now();
    let lastUiPush = 0;

    const loop = (now: number) => {
      const delta = Math.min(Math.max(now - lastPerf, 0), 250);
      lastPerf = now;

      if (isRunningRef.current && !isScrubbingRef.current && remainingRef.current > 0) {
        const prev = remainingRef.current;
        const next = clampRemainingMs(prev - delta * speedRef.current);
        remainingRef.current = next;

        if (autoEffectsRef.current) {
          // On exact completion (00:00:00.000): stop timer, explode the final bomb, and turn page blank
          if (next === 0) {
            if (doomLaunchDelayTimerRef.current) {
              window.clearTimeout(doomLaunchDelayTimerRef.current);
              doomLaunchDelayTimerRef.current = null;
            }
            setActiveBanner(null);
            setActiveHourlyDoom(null);
            setActiveDoomWelcome(null);
            playFinalTenSecondTension(0);
            setLastSoundCue('final-0');
            setCompletionBlastStage('exploding');
          } else {
            const hourlyCross = detectHourlyCrossing(prev, next);
            if (hourlyCross) {
              if (doomLaunchDelayTimerRef.current) {
                window.clearTimeout(doomLaunchDelayTimerRef.current);
                doomLaunchDelayTimerRef.current = null;
              }

              if (isWholeHourCheckpoint(hourlyCross)) {
                // On every 1-hour interval: trigger bomb blast FIRST, then launch Dr. Doom's 3 revolutions right after
                setBlastBanner(getBlastBannerText('hourly', hourlyCross));
                setIgnitionBlastKey((k) => k + 1);
                setPulseKey((k) => k + 1);
                setShineKey((k) => k + 1);
                doomLaunchDelayTimerRef.current = window.setTimeout(() => {
                  doomLaunchDelayTimerRef.current = null;
                  const id = hourlyDoomIdRef.current++;
                  setActiveHourlyDoom({ id, ...hourlyCross });
                }, 1900);
              } else {
                // Half-hour checkpoint: Dr. Doom orbits immediately
                const id = hourlyDoomIdRef.current++;
                setActiveHourlyDoom({ id, ...hourlyCross });
              }
            }

            const periodic = detectPeriodicEffect(prev, next);
            if (periodic) {
              triggerPulse(periodic);
            }

            // Intense non-ticking overload tension ONLY during the final 10 seconds (10..1)
            const finalTenCue = detectFinalTenSecondCue(prev, next);
            if (finalTenCue !== null && finalTenCue > 0) {
              playFinalTenSecondTension(finalTenCue);
              setLastSoundCue(`final-${finalTenCue}`);
            }
          }
        }

        if (next === 0) {
          isRunningRef.current = false;
          setIsRunning(false);
        }
      }

      // Push React state at ~30Hz (~33ms) so milliseconds and sweep hand stay super fluid
      // while remaining gentle on CPU in software-WebGL environments
      if (now - lastUiPush >= 33) {
        lastUiPush = now;
        setRemainingMs(remainingRef.current);
        setClock(computeClockHands(new Date()));
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (doomLaunchDelayTimerRef.current) {
        window.clearTimeout(doomLaunchDelayTimerRef.current);
      }
      if (doomWelcomeTimerRef.current) {
        window.clearTimeout(doomWelcomeTimerRef.current);
      }
    };
  }, [triggerPulse]);

  // Automated Periodic Specular Shine Sweep
  useEffect(() => {
    if (!autoEffects) return;
    const id = window.setInterval(() => {
      setShineKey((k) => k + 1);
    }, shineIntervalMs);
    return () => window.clearInterval(id);
  }, [autoEffects, shineIntervalMs]);

  // Automated Timed Partner Logo Slide Carousel
  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveLogoIndex((prev) => advanceLogoIndex(prev, PARTNER_LOGOS.length, 1));
    }, logoIntervalMs);
    return () => window.clearInterval(id);
  }, [logoIntervalMs]);

  const toggleRunning = useCallback(() => {
    setIsRunning((prev) => {
      let currentMs = remainingRef.current;
      if (!prev && currentMs <= 0) {
        currentMs = EIGHT_HOURS_MS;
        remainingRef.current = EIGHT_HOURS_MS;
        hasIgnitedRef.current = false;
        setRemainingMs(EIGHT_HOURS_MS);
      }
      const next = !prev;
      isRunningRef.current = next;

      if (shouldTriggerIgnitionBlast(prev, next, currentMs, hasIgnitedRef.current)) {
        hasIgnitedRef.current = true;
        setBlastBanner(getBlastBannerText('start'));
        setIgnitionBlastKey((k) => k + 1);
        setPulseKey((k) => k + 1);
        setShineKey((k) => k + 1);
        scheduleDoomWelcome(2100);
      }

      return next;
    });
  }, [scheduleDoomWelcome]);

  const startAfterIntroMask = useCallback(() => {
    hasIgnitedRef.current = true;
    remainingRef.current = EIGHT_HOURS_MS;
    setRemainingMs(EIGHT_HOURS_MS);
    isRunningRef.current = true;
    setIsRunning(true);
    setCompletionBlastStage('none');
    setPulseKey((k) => k + 1);
    setShineKey((k) => k + 1);
    scheduleDoomWelcome(250);
  }, [scheduleDoomWelcome]);

  const resetTimer = useCallback(
    (targetMs = EIGHT_HOURS_MS, autoStart = false) => {
      if (doomLaunchDelayTimerRef.current) {
        window.clearTimeout(doomLaunchDelayTimerRef.current);
        doomLaunchDelayTimerRef.current = null;
      }
      if (doomWelcomeTimerRef.current) {
        window.clearTimeout(doomWelcomeTimerRef.current);
        doomWelcomeTimerRef.current = null;
      }
      const clamped = clampRemainingMs(targetMs);
      remainingRef.current = clamped;
      setRemainingMs(clamped);
      isRunningRef.current = autoStart;
      setIsRunning(autoStart);
      hasIgnitedRef.current = clamped < EIGHT_HOURS_MS - 1500;
      setActiveBanner(null);
      setActiveHourlyDoom(null);
      setActiveDoomWelcome(null);
      setLastSoundCue(null);
      setCompletionBlastStage('none');
      if (clamped === EIGHT_HOURS_MS) {
        pushLog('Chronometer Reset', 'Restored countdown duration to 08:00:00.000.');
      } else {
        const parts = formatCountdown(clamped);
        pushLog(
          'Time Checkpoint Loaded',
          `Positioned sample countdown at ${parts.hours}:${parts.minutes}:${parts.seconds}.${parts.milliseconds}.`,
        );
      }
    },
    [pushLog],
  );

  const seekToProgress = useCallback(
    (ratio: number, isDragging = false) => {
      if (doomLaunchDelayTimerRef.current) {
        window.clearTimeout(doomLaunchDelayTimerRef.current);
        doomLaunchDelayTimerRef.current = null;
      }
      if (doomWelcomeTimerRef.current) {
        window.clearTimeout(doomWelcomeTimerRef.current);
        doomWelcomeTimerRef.current = null;
      }
      const targetMs = calculateRemainingMsFromRatio(ratio, EIGHT_HOURS_MS);
      if (!isScrubbingRef.current && remainingRef.current <= 0) {
        resumedFromZeroRef.current = true;
      }

      isScrubbingRef.current = isDragging;
      remainingRef.current = targetMs;
      setRemainingMs(targetMs);
      setActiveBanner(null);
      setActiveHourlyDoom(null);
      setActiveDoomWelcome(null);

      if (!isDragging) {
        const shouldResume = resumedFromZeroRef.current;
        resumedFromZeroRef.current = false;
        if (targetMs <= 0) {
          isRunningRef.current = false;
          setIsRunning(false);
          playFinalTenSecondTension(0);
          setLastSoundCue('final-0');
          setCompletionBlastStage('exploding');
        } else {
          setCompletionBlastStage('none');
          if (shouldResume) {
            isRunningRef.current = true;
            setIsRunning(true);
          }
        }
      } else if (targetMs > 0) {
        setCompletionBlastStage('none');
      }
    },
    [],
  );

  const countdown: CountdownParts = formatCountdown(remainingMs);

  return {
    countdown,
    clock,
    isRunning,
    speedMultiplier,
    setSpeedMultiplier,
    autoEffects,
    setAutoEffects,
    starDriftEnabled,
    setStarDriftEnabled,
    activeLogoIndex,
    selectLogoIndex,
    cycleLogo,
    shineKey,
    pulseKey,
    ignitionBlastKey,
    blastBanner,
    activeBanner,
    activeHourlyDoom,
    clearHourlyDoom,
    activeDoomWelcome,
    clearDoomWelcome,
    completionBlastStage,
    completeFinalExplosion,
    lastSoundCue,
    effectLogs,
    toggleRunning,
    startAfterIntroMask,
    resetTimer,
    seekToProgress,
    triggerShine,
    triggerPulse,
  };
}
