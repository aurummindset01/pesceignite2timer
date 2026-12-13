import { useCallback, useEffect, useRef, useState } from 'react';
import { DoomIntroMask } from '../components/DoomIntroMask';
import { PresentationStage } from '../components/PresentationStage';
import { useChronometer } from '../hooks/useChronometer';
import { shouldShowIntroMask, EIGHT_HOURS_MS } from '../utils/timerLogic';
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
    const startedAtMs = new Date(state.started_at).getTime();
    if (!Number.isFinite(startedAtMs)) return;

    lastRemoteStartRef.current = state.started_at;
    const elapsedMs = Math.max(0, Date.now() - startedAtMs);
    chronometer.resetTimer(EIGHT_HOURS_MS, false);
    chronometer.seekToProgress(Math.min(1, elapsedMs / EIGHT_HOURS_MS), false);
    chronometer.toggleRunning();

    if (fromRealtime) {
      remoteIntroRef.current = true;
      setShowIntroMask(true);
    } else {
      remoteIntroRef.current = false;
      setShowIntroMask(false);
    }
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
    if (remoteIntroRef.current) {
      remoteIntroRef.current = false;
      return;
    }
    chronometer.startAfterIntroMask();
  }, [chronometer.startAfterIntroMask]);

  const handleResetTime = useCallback(() => {
    remoteIntroRef.current = false;
    lastRemoteStartRef.current = null;
    chronometer.resetTimer(EIGHT_HOURS_MS, false);
    setShowIntroMask(true);
    resetRemoteTimerState().catch((error) => {
      console.error('Could not reset the shared Supabase timer:', error);
    });
  }, [chronometer.resetTimer]);

  useEffect(() => {
    if (showIntroMask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        chronometer.toggleRunning();
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetTime();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIntroMask, chronometer.toggleRunning, handleResetTime]);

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
        starDriftEnabled={chronometer.starDriftEnabled}
        onToggleRun={chronometer.toggleRunning}
        onResetTime={handleResetTime}
        onSeekProgress={chronometer.seekToProgress}
      />
      {showIntroMask && (
        <DoomIntroMask autoStart={remoteIntroRef.current} onRevealComplete={handleMaskRevealComplete} />
      )}
    </main>
  );
}
