import { useCallback, useEffect, useRef, useState } from 'react';
import { DoomIntroMask } from '../components/DoomIntroMask';
import { FinalDetonationOverlay } from '../components/FinalDetonationOverlay';
import { PresentationStage } from '../components/PresentationStage';
import { useChronometer } from '../hooks/useChronometer';
import { shouldShowIntroMask, EIGHT_HOURS_MS } from '../utils/timerLogic';
import { stopIntroCountdownAudio, unlockAudioContext } from '../utils/soundEffects';
import {
  fetchRemoteTimerState,
  resetRemoteTimerState,
  useTimerRealtime,
  type RemoteTimerState,
} from '../lib/remoteTimer';

export function EventPage() {
  const chronometer = useChronometer({
    storageKey: 'ignite_2_0_stage_timer_v2',
    initialRunning: false,
    autoEffects: true,
    logoIntervalMs: 4800,
    shineIntervalMs: 9000,
  });

  const [showIntroMask, setShowIntroMask] = useState<boolean>(() => {
    const autostart = typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';
    return shouldShowIntroMask(chronometer.countdown.totalRemainingMs, chronometer.isRunning, autostart);
  });

  const lastRemoteStartRef = useRef<string | null>(null);
  const remoteIntroRef = useRef(false);

  const applyRemoteState = useCallback((state: RemoteTimerState, fromRealtime = false) => {
    if (!state.is_running) {
      if (lastRemoteStartRef.current !== null) {
        lastRemoteStartRef.current = null;
        remoteIntroRef.current = false;
        chronometer.resetTimer(EIGHT_HOURS_MS, false);
        setShowIntroMask(true);
      }
      return;
    }

    if (!state.started_at || lastRemoteStartRef.current === state.started_at) return;
    const buttonPressedAtMs = new Date(state.started_at).getTime();
    if (!Number.isFinite(buttonPressedAtMs)) return;

    lastRemoteStartRef.current = state.started_at;
    chronometer.resetTimer(EIGHT_HOURS_MS, false);

    if (fromRealtime) {
      // The physical button starts ONLY the intro. The eight-hour chronometer
      // remains stopped until the mask's full countdown/crack/shatter sequence ends.
      remoteIntroRef.current = true;
      setShowIntroMask(true);
      return;
    }

    // On a page reload, restore the main timer relative to the moment the
    // ten-second intro would have completed.
    remoteIntroRef.current = false;
    const mainTimerStartedAtMs = buttonPressedAtMs + 10_000;
    const elapsedMs = Math.max(0, Date.now() - mainTimerStartedAtMs);
    if (Date.now() < mainTimerStartedAtMs) {
      setShowIntroMask(true);
      remoteIntroRef.current = true;
      return;
    }
    chronometer.seekToProgress(Math.min(1, elapsedMs / EIGHT_HOURS_MS), false);
    if (elapsedMs < EIGHT_HOURS_MS) {
      chronometer.toggleRunning();
    }
    setShowIntroMask(false);
  }, [chronometer.resetTimer, chronometer.seekToProgress, chronometer.toggleRunning]);

  useTimerRealtime((state) => applyRemoteState(state, true));

  useEffect(() => {
    let cancelled = false;
    fetchRemoteTimerState()
      .then((state) => { if (!cancelled && state) applyRemoteState(state, false); })
      .catch((error) => console.error('Could not restore Supabase timer state:', error));
    return () => { cancelled = true; };
  }, [applyRemoteState]);

  const handleMaskRevealComplete = useCallback(() => {
    setShowIntroMask(false);
    remoteIntroRef.current = false;
    // Both manual and ESP32 starts begin the main event timer only after
    // the ten-second mask countdown and shattering animation have completed.
    chronometer.startAfterIntroMask();
  }, [chronometer.startAfterIntroMask]);

  const handleResetTime = useCallback(() => {
    stopIntroCountdownAudio();
    remoteIntroRef.current = false;
    lastRemoteStartRef.current = null;
    chronometer.resetTimer(EIGHT_HOURS_MS, false);
    setShowIntroMask(true);
    resetRemoteTimerState().catch((error) => {
      console.error('Could not reset the shared Supabase timer:', error);
    });
  }, [chronometer.resetTimer]);

  // Passively unlock Web Audio API on first user interaction
  useEffect(() => {
    const unlock = () => unlockAudioContext();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (showIntroMask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space' && chronometer.completionBlastStage === 'none') {
        e.preventDefault();
        chronometer.toggleRunning();
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetTime();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIntroMask, chronometer.completionBlastStage, chronometer.toggleRunning, handleResetTime]);

  if (chronometer.completionBlastStage === 'blank' && !showIntroMask) {
    return (
      <main
        data-testid="final-blank-screen"
        data-completion-stage="blank"
        data-last-sound-cue={chronometer.lastSoundCue ?? ''}
        className="fixed inset-0 h-full w-full bg-black overflow-hidden"
      />
    );
  }

  return (
    <main className="relative z-10 h-full w-full overflow-hidden flex flex-col">
      <PresentationStage
        countdown={chronometer.countdown}
        clock={chronometer.clock}
        isRunning={chronometer.isRunning}
        activeLogoIndex={chronometer.activeLogoIndex}
        shineKey={chronometer.shineKey}
        pulseKey={chronometer.pulseKey}
        ignitionBlastKey={chronometer.ignitionBlastKey}
        blastBanner={chronometer.blastBanner}
        activeBanner={chronometer.activeBanner}
        activeHourlyDoom={chronometer.activeHourlyDoom}
        onCompleteHourlyDoom={chronometer.clearHourlyDoom}
        activeDoomWelcome={chronometer.activeDoomWelcome}
        onCompleteDoomWelcome={chronometer.clearDoomWelcome}
        lastSoundCue={chronometer.lastSoundCue}
        starDriftEnabled={chronometer.starDriftEnabled}
        onResetTime={handleResetTime}
        onSeekProgress={chronometer.seekToProgress}
      />
      {showIntroMask && (
        <DoomIntroMask autoStart={remoteIntroRef.current} onRevealComplete={handleMaskRevealComplete} />
      )}
      <FinalDetonationOverlay
        stage={chronometer.completionBlastStage}
        onExplosionFinished={chronometer.completeFinalExplosion}
      />
    </main>
  );
}
