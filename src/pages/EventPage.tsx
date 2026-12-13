import { useEffect } from 'react';
import { PresentationStage } from '../components/PresentationStage';
import { useChronometer } from '../hooks/useChronometer';

export function EventPage() {
  const chronometer = useChronometer({
    storageKey: 'ignite_2_0_stage_timer_v2',
    initialRunning: false,
    autoEffects: true,
    logoIntervalMs: 4800,
    shineIntervalMs: 9000,
  });

  // Silent keyboard controls (Space toggles pause/resume, R resets to 08:00:00) with zero visible UI controls
  useEffect(() => {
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
  }, [chronometer.toggleRunning, chronometer.resetTimer]);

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
        starDriftEnabled={chronometer.starDriftEnabled}
        onToggleRun={chronometer.toggleRunning}
        onResetTime={() => chronometer.resetTimer(undefined, false)}
        onSeekProgress={chronometer.seekToProgress}
      />
    </main>
  );
}
