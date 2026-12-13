import { useCallback, useEffect, useState } from 'react';
import { DoomIntroMask } from '../components/DoomIntroMask';
import { PresentationStage } from '../components/PresentationStage';
import { useChronometer } from '../hooks/useChronometer';
import { shouldShowIntroMask } from '../utils/timerLogic';

export function EventPage() {
  const chronometer = useChronometer({
    storageKey: 'ignite_2_0_stage_timer_v2',
    initialRunning: false,
    autoEffects: true,
    logoIntervalMs: 4800,
    shineIntervalMs: 9000,
  });

  const [showIntroMask, setShowIntroMask] = useState<boolean>(() => {
    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';
    return shouldShowIntroMask(
      chronometer.countdown.totalRemainingMs,
      chronometer.isRunning,
      autostart,
    );
  });

  const handleMaskRevealComplete = useCallback(() => {
    setShowIntroMask(false);
    chronometer.startAfterIntroMask();
  }, [chronometer.startAfterIntroMask]);

  // Silent keyboard controls (Space toggles pause/resume, R resets to 08:00:00) once mask is cleared
  useEffect(() => {
    if (showIntroMask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        chronometer.toggleRunning();
      } else if (e.key === 'r' || e.key === 'R') {
        chronometer.resetTimer(undefined, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIntroMask, chronometer.toggleRunning, chronometer.resetTimer]);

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
        onResetTime={() => chronometer.resetTimer(undefined, false)}
        onSeekProgress={chronometer.seekToProgress}
      />

      {showIntroMask && <DoomIntroMask onRevealComplete={handleMaskRevealComplete} />}
    </main>
  );
}
