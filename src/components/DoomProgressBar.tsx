import { useCallback, useRef, useState } from 'react';
import { DR_DOOM_SRC } from '../data/igniteEvent';
import {
  calculateRemainingMsFromRatio,
  formatCountdown,
  type ReactorAlertPhase,
} from '../utils/timerLogic';

interface DoomProgressBarProps {
  progressRatio: number; // 0 (start, 8:00:00) -> 1 (complete, 0:00:00)
  isRunning: boolean;
  reactorPhase: ReactorAlertPhase;
  isPatrolling?: boolean;
  onSeekProgress?: (ratio: number, isDragging: boolean) => void;
}

export function DoomProgressBar({
  progressRatio,
  isRunning,
  reactorPhase,
  isPatrolling = false,
  onSeekProgress,
}: DoomProgressBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const clamped = Math.min(1, Math.max(0, progressRatio));
  const percentNum = clamped * 100;
  const percentText = percentNum.toFixed(1);

  const isAmber = reactorPhase === 'amber';
  const isCritical = reactorPhase === 'critical';

  const getRatioFromClientX = useCallback((clientX: number): number => {
    const track = trackRef.current;
    if (!track) return clamped;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return clamped;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  }, [clamped]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!onSeekProgress) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      activePointerIdRef.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
      const nextRatio = getRatioFromClientX(e.clientX);
      setHoverRatio(nextRatio);
      onSeekProgress(nextRatio, true);
    },
    [getRatioFromClientX, onSeekProgress],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!onSeekProgress) return;
      const nextRatio = getRatioFromClientX(e.clientX);
      setHoverRatio(nextRatio);
      if (activePointerIdRef.current === e.pointerId) {
        onSeekProgress(nextRatio, true);
      }
    },
    [getRatioFromClientX, onSeekProgress],
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!onSeekProgress || activePointerIdRef.current !== e.pointerId) return;
      const nextRatio = getRatioFromClientX(e.clientX);
      activePointerIdRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsDragging(false);
      onSeekProgress(nextRatio, false);
    },
    [getRatioFromClientX, onSeekProgress],
  );

  const handlePointerLeave = useCallback(() => {
    if (activePointerIdRef.current === null) {
      setHoverRatio(null);
    }
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!onSeekProgress) return;
      // 1 minute step (or 15 minutes with Shift)
      const stepMs = e.shiftKey ? 15 * 60_000 : 60_000;
      const stepRatio = stepMs / (8 * 3_600_000);
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        onSeekProgress(Math.min(1, clamped + stepRatio), false);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        onSeekProgress(Math.max(0, clamped - stepRatio), false);
      } else if (e.key === 'Home') {
        e.preventDefault();
        onSeekProgress(0, false);
      } else if (e.key === 'End') {
        e.preventDefault();
        onSeekProgress(1, false);
      }
    },
    [clamped, onSeekProgress],
  );

  const previewRatio = isDragging ? clamped : hoverRatio;
  const previewParts =
    previewRatio !== null
      ? formatCountdown(calculateRemainingMsFromRatio(previewRatio))
      : null;

  const fillGradient = isCritical
    ? 'linear-gradient(90deg, #7F1D1D 0%, #DC2626 55%, #FCA5A5 100%)'
    : isAmber
      ? 'linear-gradient(90deg, #78350F 0%, #D97706 55%, #FCD34D 100%)'
      : 'linear-gradient(90deg, #4B321C 0%, #9A6B3E 52%, #E5C69F 100%)';

  const fillShadow = isCritical
    ? '0 0 16px rgba(239, 68, 68, 0.58)'
    : isAmber
      ? '0 0 16px rgba(245, 158, 11, 0.55)'
      : '0 0 14px rgba(212, 178, 140, 0.5)';

  const dotClass = isCritical
    ? 'border-[#FEE2E2] bg-[#EF4444] shadow-[0_0_14px_rgba(239,68,68,0.92)]'
    : isAmber
      ? 'border-[#FEF3C7] bg-[#F59E0B] shadow-[0_0_14px_rgba(245,158,11,0.9)]'
      : 'border-[#FFF8EE] bg-[#C69C6D] shadow-[0_0_14px_rgba(229,198,159,0.9)]';

  const labelColor = isCritical
    ? 'text-[#F87171]'
    : isAmber
      ? 'text-[#FBBF24]'
      : 'text-[#C69C6D]';

  const currentParts = formatCountdown(calculateRemainingMsFromRatio(clamped));

  return (
    <div
      data-testid="doom-progress-bar"
      data-dragging={isDragging ? 'true' : 'false'}
      className="relative mt-4 lg:mt-5 w-full select-none px-4 sm:px-5"
    >
      {/* Top completion readout + live cursor scrub target preview */}
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs tabular-nums">
        <span
          className={`tracking-[0.16em] uppercase font-medium transition-colors duration-1000 ${labelColor}`}
        >
          Completion Level
        </span>

        <div className="flex items-baseline gap-3">
          {previewParts && (
            <span
              data-testid="doom-scrub-preview"
              className="font-mono text-xs tracking-[0.06em] text-[#E5C69F]"
            >
              {isDragging ? 'Setting ' : 'Jump to '}
              {previewParts.hours}:{previewParts.minutes}:{previewParts.seconds}
            </span>
          )}
          <span className="font-mono text-sm font-medium text-white">
            {percentText}%
          </span>
        </div>
      </div>

      {/* Interactive Slider Zone: Drag or click anywhere on Dr. Doom, the dot, or the track */}
      <div
        role="slider"
        tabIndex={onSeekProgress ? 0 : undefined}
        aria-label="Completion Level — click or drag to move timer position"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Number(percentText)}
        aria-valuetext={`${percentText}% complete, ${currentParts.hours}:${currentParts.minutes}:${currentParts.seconds} remaining`}
        data-testid="doom-progress-slider"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        className={`group relative pt-[54px] sm:pt-[60px] pb-2 touch-none outline-none focus-visible:ring-2 focus-visible:ring-[#D4B28C]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#050609] rounded-md ${
          onSeekProgress
            ? isDragging
              ? 'cursor-grabbing'
              : 'cursor-pointer'
            : ''
        }`}
      >
        {/* Cute Dr. Doom (transparent background) riding directly above the dot point */}
        <div
          data-doom-origin="true"
          className={`absolute top-0 z-20 -translate-x-1/2 flex flex-col items-center ${
            isDragging
              ? 'transition-none -translate-y-1 scale-105 cursor-grabbing'
              : 'transition-[left,opacity,transform] duration-150 ease-out cursor-grab'
          } ${isPatrolling ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
          style={{ left: `${percentNum}%` }}
        >
          <img
            src={DR_DOOM_SRC}
            alt="Dr. Doom completion indicator"
            draggable={false}
            referrerPolicy="no-referrer"
            className={`h-[48px] sm:h-[54px] w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)] ${
              isRunning && !isPatrolling && !isDragging ? 'animate-doom-bob' : ''
            }`}
          />
        </div>

        {/* Clean Horizontal Completion Bar (measured by trackRef for exact 0%..100% cursor mapping) */}
        <div
          ref={trackRef}
          data-testid="doom-progress-track"
          className="relative h-[10px] w-full rounded-full bg-white/10 border border-white/12 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] group-hover:border-white/25 transition-colors"
        >
          {/* Completed Progress Fill */}
          <div
            className={`h-full rounded-full ${
              isDragging
                ? 'transition-none'
                : 'transition-[width,background] duration-150 ease-out'
            }`}
            style={{
              width: `${percentNum}%`,
              background: fillGradient,
              boxShadow: fillShadow,
            }}
          />

          {/* Subtle Hover Position Hairline */}
          {hoverRatio !== null && !isDragging && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-20 h-4 w-[2px] rounded-full bg-white/65"
              style={{ left: `${hoverRatio * 100}%` }}
            />
          )}

          {/* Glowing Leading Dot Point directly beneath Dr. Doom */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-30 flex items-center justify-center ${
              isDragging
                ? 'transition-none'
                : 'transition-[left] duration-150 ease-out'
            }`}
            style={{ left: `${percentNum}%` }}
          >
            <span
              className={`h-4 w-4 rounded-full border-2 transition-[transform,box-shadow,background-color,border-color] duration-200 ${dotClass} ${
                isDragging
                  ? 'scale-125 ring-4 ring-white/25'
                  : 'group-hover:scale-115'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
