import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  COLLEGE_HEADER_SRC,
  IGNITE_EVENT_INFO,
  PES_NEXT_LOGO_SRC,
} from '../data/igniteEvent';
import type {
  DoomWelcomeAnnouncement,
  HourlyDoomAnnouncement,
} from '../hooks/useChronometer';
import type {
  AnalogClockAngles,
  BlastBannerCopy,
  CountdownParts,
  PeriodicEffectEvent,
} from '../utils/timerLogic';
import { ArcReactorClock } from './ArcReactorClock';
import { DoomHourlyPatrol } from './DoomHourlyPatrol';
import { DoomProgressBar } from './DoomProgressBar';
import { DoomWelcomeIntro } from './DoomWelcomeIntro';
import { FlipCountdown } from './FlipCountdown';
import { IgnitionBlastEffect } from './IgnitionBlastEffect';
import { NightSkyStage3D } from './NightSkyStage3D';
import { PartnerLogoSlider } from './PartnerLogoSlider';

interface PresentationStageProps {
  countdown: CountdownParts;
  clock: AnalogClockAngles;
  isRunning: boolean;
  activeLogoIndex: number;
  shineKey: number;
  pulseKey: number;
  ignitionBlastKey?: number;
  blastBanner?: BlastBannerCopy;
  activeBanner: PeriodicEffectEvent | null;
  activeHourlyDoom?: HourlyDoomAnnouncement | null;
  onCompleteHourlyDoom?: () => void;
  activeDoomWelcome?: DoomWelcomeAnnouncement | null;
  onCompleteDoomWelcome?: () => void;
  starDriftEnabled: boolean;
  onToggleRun?: () => void;
  onResetTime?: () => void;
  onSeekProgress?: (ratio: number, isDragging: boolean) => void;
}

export function PresentationStage({
  countdown,
  clock,
  isRunning,
  activeLogoIndex,
  shineKey,
  pulseKey,
  ignitionBlastKey = 0,
  blastBanner,
  activeBanner,
  activeHourlyDoom = null,
  onCompleteHourlyDoom,
  activeDoomWelcome = null,
  onCompleteDoomWelcome,
  starDriftEnabled,
  onToggleRun,
  onResetTime,
  onSeekProgress,
}: PresentationStageProps) {
  const isPatrolling = Boolean(activeHourlyDoom || activeDoomWelcome);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (ignitionBlastKey <= 0) return;
    setIsShaking(true);
    const id = window.setTimeout(() => setIsShaking(false), 500);
    return () => window.clearTimeout(id);
  }, [ignitionBlastKey]);

  return (
    <section
      aria-label="IGNITE 2.0 8-Hour Innovation Challenge Presentation"
      data-testid="presentation-stage"
      data-running={isRunning ? 'true' : 'false'}
      data-reactor-phase={countdown.reactorPhase}
      className="relative w-full h-full overflow-hidden flex flex-col"
    >
      {/* Full-Screen Seamless Three.js Starry Night Sky & Periodic Falling Asteroids */}
      <NightSkyStage3D
        starDriftEnabled={starDriftEnabled}
        pulseSignal={pulseKey}
      />

      {/* Exact Laptop-Fit Full-Viewport Frame (Zero Scrolling): Inward-Padded Top Header + PES NEXT | Generous Middle Showcase | Inward-Padded Bigger Bottom Organisers */}
      <div
        className={`relative z-10 flex w-full max-w-[1440px] mx-auto h-full flex-col justify-between px-4 sm:px-6 lg:px-8 xl:px-10 ${
          isShaking ? 'animate-ignition-shake' : ''
        }`}
        style={{
          paddingTop: 'clamp(16px, 3vh, 32px)',
          paddingBottom: 'clamp(16px, 3vh, 32px)',
        }}
      >
        {/* TOP BAND (Centered College Header + PES NEXT Logo side-by-side, with discreet Reset Time button on far right) */}
        <header className="relative w-full flex items-center justify-center shrink-0">
          <div className="flex items-center justify-center gap-4 sm:gap-6 max-w-[70%]">
            <img
              src={COLLEGE_HEADER_SRC}
              alt="People's Education Trust (R.), P.E.S. College of Engineering, Mandya"
              referrerPolicy="no-referrer"
              className="w-auto object-contain drop-shadow-[0_3px_14px_rgba(0,0,0,0.9)]"
              style={{ height: 'clamp(48px, 8.4vh, 76px)' }}
            />
            <span
              aria-hidden="true"
              className="hidden sm:block w-px bg-white/20 shrink-0"
              style={{ height: 'clamp(30px, 5.2vh, 48px)' }}
            />
            <img
              src={PES_NEXT_LOGO_SRC}
              alt="PES NEXT — Innovation & Incubation Centre"
              referrerPolicy="no-referrer"
              className="w-auto object-contain drop-shadow-[0_3px_14px_rgba(0,0,0,0.9)] shrink-0"
              style={{ height: 'clamp(34px, 5.8vh, 54px)' }}
            />
          </div>

          {(onToggleRun || onResetTime) && (
            <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5 shrink-0">
              {onToggleRun && (
                <button
                  type="button"
                  onClick={onToggleRun}
                  aria-label={isRunning ? 'Pause 8-hour timer' : 'Start 8-hour timer'}
                  title={isRunning ? 'Pause countdown' : 'Start countdown'}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] sm:text-xs font-medium tracking-[0.06em] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4B28C] ${
                    isRunning
                      ? 'border-white/15 bg-[#0A0C12]/80 text-[#D8D3CA] hover:border-[#C69C6D]/70 hover:text-white'
                      : 'border-[#C69C6D]/70 bg-[#C69C6D]/20 text-[#FFF5E6] hover:bg-[#C69C6D]/30 hover:border-[#E5C69F]'
                  }`}
                >
                  {isRunning ? (
                    <Pause className="h-3.5 w-3.5 text-[#D4B28C]" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current text-[#E5C69F]" />
                  )}
                  <span>{isRunning ? 'Pause' : 'Start'}</span>
                </button>
              )}

              {onResetTime && (
                <button
                  type="button"
                  onClick={onResetTime}
                  aria-label="Reset 8-hour timer"
                  title="Reset timer to 08:00:00"
                  className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#0A0C12]/80 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium tracking-[0.06em] text-[#D8D3CA] hover:border-[#C69C6D]/70 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4B28C]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#D4B28C]" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          )}
        </header>

        {/* MIDDLE PORTION (Generous Hero Size: Bigger Arc Reactor Left | Bigger IGNITE 2.0 Title + Larger Flip Countdown + Cute Dr. Doom Progress Bar Right) */}
        <div className="flex-1 min-h-0 flex items-center py-1">
          <div className="grid w-full grid-cols-1 lg:grid-cols-[clamp(300px,31vw,445px)_1fr] items-center gap-4 lg:gap-6 xl:gap-9">
            {/* Left Column: Larger Upright Arc Reactor Analog Clock + Local Time */}
            <div className="flex items-center justify-center">
              <ArcReactorClock
                clock={clock}
                pulseKey={pulseKey}
                reactorPhase={countdown.reactorPhase}
                isUrgent={countdown.isFinalMinute}
              />
            </div>

            {/* Right Column: Bigger IGNITE 2.0 Heading + Large Split-Flap Countdown + Cute Dr. Doom Progress Bar */}
            <div className="flex flex-col justify-center min-w-0">
              {/* Commanding IGNITE 2.0 Title & Event Details */}
              <div className="mb-3 lg:mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
                <div className="flex flex-col">
                  <h1
                    className="font-display font-bold tracking-[0.12em] text-white leading-none"
                    style={{ fontSize: 'clamp(2.5rem, 4.4vw, 4.3rem)' }}
                  >
                    {IGNITE_EVENT_INFO.name}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#C7C1B8]">
                    <span>{IGNITE_EVENT_INFO.date}</span>
                    <span aria-hidden="true" className="text-[#A87C4F]">
                      ·
                    </span>
                    <span>{IGNITE_EVENT_INFO.venue}</span>
                  </div>
                </div>

                {/* Brief Milestone Toast (only shown on non-hourly milestones so Doom's hourly speech owns the hourly spotlight) */}
                {activeBanner && !isPatrolling && (
                  <div
                    key={`banner-${pulseKey}-${activeBanner.type}`}
                    role="status"
                    aria-live="polite"
                    className="text-xs sm:text-sm font-medium text-[#E8C89E] tracking-[0.06em]"
                  >
                    {activeBanner.label}
                  </div>
                )}
              </div>

              {/* Large Mechanical Split-Flap 8-Hour Countdown */}
              <FlipCountdown countdown={countdown} shineKey={shineKey} />

              {/* Horizontal Completion Level Bar with Cute Dr. Doom perched above the dot point */}
              <DoomProgressBar
                progressRatio={countdown.progressRatio}
                isRunning={isRunning}
                reactorPhase={countdown.reactorPhase}
                isPatrolling={isPatrolling}
                onSeekProgress={onSeekProgress}
              />
            </div>
          </div>
        </div>

        {/* BOTTOM BAND (Compact Organisers Strip proportioned cleanly for laptop screens with zero overflow) */}
        <PartnerLogoSlider activeIndex={activeLogoIndex} />
      </div>

      {/* Initial Start Dr. Doom Enlargement & "Welcome to Doomsday!" Reveal */}
      <DoomWelcomeIntro
        event={activeDoomWelcome}
        onComplete={() => onCompleteDoomWelcome?.()}
      />

      {/* 30-Minute Dr. Doom Enlargement, Glowing Lights, 360° Arc Reactor Clock Revolution & Announcement Callout */}
      <DoomHourlyPatrol
        event={activeHourlyDoom}
        reactorPhase={countdown.reactorPhase}
        onComplete={() => onCompleteHourlyDoom?.()}
      />

      {/* Initial Start & Every 1-Hour Interval Bomb-Blast Shockwave & Glowing Ember Sparks */}
      <IgnitionBlastEffect
        blastKey={ignitionBlastKey}
        headline={blastBanner?.headline}
        subtext={blastBanner?.subtext}
      />
    </section>
  );
}
