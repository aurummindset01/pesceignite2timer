import { useEffect, useRef, useState } from 'react';
import type { CountdownParts } from '../utils/timerLogic';

interface FlipDigitProps {
  value: string;
  size?: 'large' | 'compact';
  fast?: boolean;
  accentTone?: 'none' | 'bronze' | 'amber' | 'critical';
}

function FlipDigit({
  value,
  size = 'large',
  fast = false,
  accentTone = 'none',
}: FlipDigitProps) {
  const [current, setCurrent] = useState(value);
  const [previous, setPrevious] = useState(value);
  const [flipId, setFlipId] = useState(0);
  const prevRef = useRef(value);

  useEffect(() => {
    if (value !== prevRef.current) {
      setPrevious(prevRef.current);
      setCurrent(value);
      prevRef.current = value;
      setFlipId((id) => id + 1);
    }
  }, [value]);

  const tileStyle =
    size === 'large'
      ? {
          width: 'clamp(46px, 6.2vw, 96px)',
          height: 'clamp(72px, min(9.8vw, 20vh), 148px)',
          fontSize: 'clamp(2.2rem, min(5.8vw, 11.8vh), 5.5rem)',
          perspective: '560px',
          background: 'linear-gradient(180deg, #171920 0%, #0D0F14 50%, #14161D 100%)',
          boxShadow:
            '0 10px 26px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.8)',
        }
      : {
          width: 'clamp(32px, 4.0vw, 60px)',
          height: 'clamp(50px, min(6.6vw, 13.4vh), 98px)',
          fontSize: 'clamp(1.45rem, min(3.4vw, 7vh), 3.15rem)',
          perspective: '520px',
          background: 'linear-gradient(180deg, #171920 0%, #0D0F14 50%, #14161D 100%)',
          boxShadow:
            '0 10px 26px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.8)',
        };

  const textColor =
    accentTone === 'critical'
      ? 'text-[#FCA5A5]'
      : accentTone === 'amber'
        ? 'text-[#FCD34D]'
        : accentTone === 'bronze'
          ? 'text-[#E5C69F]'
          : 'text-[#FAF8F5]';
  const topAnim = fast ? 'animate-flip-top-fast' : 'animate-flip-top';
  const bottomAnim = fast ? 'animate-flip-bottom-fast' : 'animate-flip-bottom';

  return (
    <div
      className="relative rounded-[8px] font-mono font-semibold tabular-nums select-none shrink-0"
      style={tileStyle}
    >
      {/* Static Upper Half (Next/Current Digit) */}
      <div className="absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-[7px] bg-gradient-to-b from-[#1A1D25] to-[#111319] border-t border-x border-white/10">
        <span
          className={`flex h-[200%] w-full items-center justify-center leading-none transition-colors duration-1000 ${textColor}`}
        >
          {current}
        </span>
      </div>

      {/* Static Lower Half (Previous Digit during first half of flip, then covered by unfolding flap) */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-[7px] bg-gradient-to-b from-[#0E1016] to-[#161922] border-b border-x border-white/10">
        <span
          className={`flex h-[200%] -translate-y-1/2 w-full items-center justify-center leading-none transition-colors duration-1000 ${textColor}`}
        >
          {flipId > 0 ? previous : current}
        </span>
      </div>

      {/* Animated Upper Flap Folding Down (Previous Digit top half) */}
      {flipId > 0 && (
        <div
          key={`top-${flipId}`}
          aria-hidden="true"
          className={`${topAnim} absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-[7px] bg-gradient-to-b from-[#1C2029] to-[#12151C] border-t border-x border-white/12 z-10`}
        >
          <span
            className={`flex h-[200%] w-full items-center justify-center leading-none ${textColor}`}
          >
            {previous}
          </span>
        </div>
      )}

      {/* Animated Lower Flap Unfolding Into Place (Current Digit bottom half) */}
      {flipId > 0 && (
        <div
          key={`bot-${flipId}`}
          aria-hidden="true"
          className={`${bottomAnim} absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-[7px] bg-gradient-to-b from-[#101219] to-[#181C26] border-b border-x border-white/12 z-20`}
        >
          <span
            className={`flex h-[200%] -translate-y-1/2 w-full items-center justify-center leading-none ${textColor}`}
          >
            {current}
          </span>
        </div>
      )}

      {/* Mechanical Split Seam & Left/Right Hinge Pins */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-black/85 z-30 shadow-[0_1px_0_rgba(255,255,255,0.06)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0.5 top-1/2 -translate-y-1/2 h-3 w-[3px] rounded-full bg-[#2E323D] z-30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0.5 top-1/2 -translate-y-1/2 h-3 w-[3px] rounded-full bg-[#2E323D] z-30"
      />
    </div>
  );
}

interface FlipCountdownProps {
  countdown: CountdownParts;
  shineKey: number;
}

export function FlipCountdown({ countdown, shineKey }: FlipCountdownProps) {
  const [h1, h2] = countdown.hours.split('');
  const [m1, m2] = countdown.minutes.split('');
  const [s1, s2] = countdown.seconds.split('');
  const [ms1, ms2, ms3] = countdown.milliseconds.split('');

  const phase = countdown.reactorPhase;
  const msTone = phase === 'critical' ? 'critical' : phase === 'amber' ? 'amber' : 'bronze';
  const secTone = countdown.isFinalMinute ? msTone : 'none';

  const dividerDotClass =
    phase === 'critical'
      ? 'bg-[#EF4444]/90 shadow-[0_0_9px_rgba(239,68,68,0.6)]'
      : phase === 'amber'
        ? 'bg-[#F59E0B]/90 shadow-[0_0_9px_rgba(245,158,11,0.55)]'
        : 'bg-[#C69C6D]/90 shadow-[0_0_8px_rgba(198,156,109,0.5)]';

  return (
    <div
      data-testid="countdown-readout"
      className="relative overflow-hidden py-2 select-none"
    >
      {/* Automated / Triggered Diagonal Specular Shine Sweep */}
      {shineKey > 0 && (
        <div
          key={`shine-${shineKey}`}
          aria-hidden="true"
          className="animate-specular-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 z-40"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,248,236,0.14) 45%, rgba(212,178,140,0.24) 52%, rgba(255,255,255,0) 100%)',
          }}
        />
      )}

      <div className="flex flex-nowrap items-end justify-center lg:justify-start gap-1.5 sm:gap-2 lg:gap-2.5">
        {/* HRS */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <FlipDigit value={h1} />
            <FlipDigit value={h2} />
          </div>
          <span className="mt-2 text-[11px] sm:text-xs font-medium tracking-[0.22em] uppercase text-[#A39E96]">
            HRS
          </span>
        </div>

        {/* Colon Divider */}
        <div
          aria-hidden="true"
          className="flex flex-col items-center justify-center self-center -mt-6 gap-3.5 sm:gap-4 px-0.5"
        >
          <span className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full transition-colors duration-1000 ${dividerDotClass}`} />
          <span className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full transition-colors duration-1000 ${dividerDotClass}`} />
        </div>

        {/* MINS */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <FlipDigit value={m1} />
            <FlipDigit value={m2} />
          </div>
          <span className="mt-2 text-[11px] sm:text-xs font-medium tracking-[0.22em] uppercase text-[#A39E96]">
            MINS
          </span>
        </div>

        {/* Colon Divider */}
        <div
          aria-hidden="true"
          className="flex flex-col items-center justify-center self-center -mt-6 gap-3.5 sm:gap-4 px-0.5"
        >
          <span className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full transition-colors duration-1000 ${dividerDotClass}`} />
          <span className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full transition-colors duration-1000 ${dividerDotClass}`} />
        </div>

        {/* SECS */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <FlipDigit value={s1} accentTone={secTone} />
            <FlipDigit value={s2} accentTone={secTone} />
          </div>
          <span className="mt-2 text-[11px] sm:text-xs font-medium tracking-[0.22em] uppercase text-[#A39E96]">
            SECS
          </span>
        </div>

        {/* Decimal Point */}
        <div aria-hidden="true" className="pb-7 sm:pb-8 px-0.5">
          <span className={`block h-2 w-2 rounded-full transition-colors duration-1000 ${dividerDotClass}`} />
        </div>

        {/* MILLISEC */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1">
            <FlipDigit value={ms1} size="compact" fast accentTone={msTone} />
            <FlipDigit value={ms2} size="compact" fast accentTone={msTone} />
            <FlipDigit value={ms3} size="compact" fast accentTone={msTone} />
          </div>
          <span className="mt-2 text-[11px] sm:text-xs font-medium tracking-[0.22em] uppercase text-[#A39E96]">
            MS
          </span>
        </div>
      </div>
    </div>
  );
}
