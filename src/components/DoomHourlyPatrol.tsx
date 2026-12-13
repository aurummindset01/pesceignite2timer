import { useEffect, useRef, useState } from 'react';
import { DR_DOOM_SRC } from '../data/igniteEvent';
import type { HourlyDoomAnnouncement } from '../hooks/useChronometer';
import {
  DOOM_ORBIT_REVOLUTIONS,
  computeDoomOrbitAngle,
  type ReactorAlertPhase,
} from '../utils/timerLogic';

interface DoomHourlyPatrolProps {
  event: HourlyDoomAnnouncement | null;
  reactorPhase: ReactorAlertPhase;
  onComplete: () => void;
}

function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

const LAUNCH_MS = 1150;
const ORBIT_MS = 4500; // 3 full revolutions (~1.5s per lap) around the Arc Reactor
const RETURN_MS = 1150;
const SPEAK_MS = 5200;
const TOTAL_MS = LAUNCH_MS + ORBIT_MS + RETURN_MS + SPEAK_MS;

const TRAIL_COUNT = 6;
const ORB_ANGLES_DEG = [0, 60, 120, 180, 240, 300];

export function DoomHourlyPatrol({
  event,
  reactorPhase,
  onComplete,
}: DoomHourlyPatrolProps) {
  const actorRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const lightRingRef = useRef<HTMLDivElement | null>(null);
  const trailRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [stage, setStage] = useState<'orbiting' | 'speaking'>('orbiting');

  useEffect(() => {
    if (!event) return;

    setStage('orbiting');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startTime = performance.now();
    let rafId = 0;
    let spokeTriggered = false;

    const getOriginCenter = () => {
      const originEl = document.querySelector('[data-doom-origin="true"]');
      if (originEl) {
        const r = originEl.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      return { x: window.innerWidth * 0.55, y: window.innerHeight * 0.68 };
    };

    const getClockMetrics = () => {
      const clockEl = document.querySelector('[data-arc-reactor="true"]');
      if (clockEl) {
        const r = clockEl.getBoundingClientRect();
        return {
          cx: r.left + r.width / 2,
          cy: r.top + r.height / 2,
          radius: Math.min(r.width, r.height) * 0.53,
        };
      }
      return {
        cx: window.innerWidth * 0.2,
        cy: window.innerHeight * 0.48,
        radius: 170,
      };
    };

    const startOrigin = getOriginCenter();
    const trailHistory: Array<{ x: number; y: number; scale: number }> = [];

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const actor = actorRef.current;
      const aura = auraRef.current;
      const lightRing = lightRingRef.current;
      const bubble = bubbleRef.current;

      if (elapsed >= TOTAL_MS) {
        onCompleteRef.current();
        return;
      }

      const clock = getClockMetrics();
      const liveOrigin = getOriginCenter();

      // Orbit entry/exit point on the right edge (3 o'clock) of the Arc Reactor
      const orbitStartX = clock.cx + clock.radius;
      const orbitStartY = clock.cy;

      let x = liveOrigin.x;
      let y = liveOrigin.y;
      let scale = 1;
      let tiltDeg = 0;
      let auraOpacity = 0;
      let ringOpacity = 0;
      let trailOpacity = 0;
      let bubbleOpacity = 0;

      if (prefersReducedMotion) {
        x = liveOrigin.x;
        y = liveOrigin.y;
        scale = 1.35;
        auraOpacity = 0.75;
        ringOpacity = 0.75;
        if (!spokeTriggered) {
          spokeTriggered = true;
          setStage('speaking');
        }
        const fadeOut = elapsed > TOTAL_MS - 500 ? Math.max(0, (TOTAL_MS - elapsed) / 500) : 1;
        bubbleOpacity = fadeOut;
      } else if (elapsed < LAUNCH_MS) {
        // Phase 1: Enlarge with glowing lights and fly from indicator dot to Arc Reactor orbit
        const t = easeInOutCubic(elapsed / LAUNCH_MS);
        const arcLift = Math.sin(t * Math.PI) * -58;
        x = startOrigin.x + (orbitStartX - startOrigin.x) * t;
        y = startOrigin.y + (orbitStartY - startOrigin.y) * t + arcLift;
        scale = 1 + 1.25 * t; // grows to 2.25x
        tiltDeg = -10 * Math.sin(t * Math.PI);
        auraOpacity = 0.35 + t * 0.65;
        ringOpacity = t * 0.95;
        trailOpacity = t * 0.9;
      } else if (elapsed < LAUNCH_MS + ORBIT_MS) {
        // Phase 2: 3 full 360-degree clockwise revolutions around the Arc Reactor clock with luminous trail
        const t = (elapsed - LAUNCH_MS) / ORBIT_MS;
        const angle = computeDoomOrbitAngle(t, DOOM_ORBIT_REVOLUTIONS);
        x = clock.cx + Math.cos(angle) * clock.radius;
        y = clock.cy + Math.sin(angle) * clock.radius;
        scale = 2.25 + Math.sin(angle * 2) * 0.08;
        tiltDeg = Math.sin(angle) * 10;
        auraOpacity = 0.92 + Math.sin(elapsed * 0.014) * 0.08;
        ringOpacity = 1;
        trailOpacity = 1;
      } else if (elapsed < LAUNCH_MS + ORBIT_MS + RETURN_MS) {
        // Phase 3: Return smoothly from clock orbit back to Dr. Doom's original dot position
        const t = easeInOutCubic((elapsed - LAUNCH_MS - ORBIT_MS) / RETURN_MS);
        const arcLift = Math.sin(t * Math.PI) * -46;
        x = orbitStartX + (liveOrigin.x - orbitStartX) * t;
        y = orbitStartY + (liveOrigin.y - orbitStartY) * t + arcLift;
        scale = 2.25 - 0.9 * t; // settles to 1.35x on landing to announce
        tiltDeg = 8 * Math.sin(t * Math.PI);
        auraOpacity = (1 - t) * 0.55 + 0.45;
        ringOpacity = (1 - t) * 0.6 + 0.35;
        trailOpacity = Math.max(0, 1 - t * 1.15);
      } else {
        // Phase 4: Back at original position, announce time done & time left with subtle glowing aura
        if (!spokeTriggered) {
          spokeTriggered = true;
          setStage('speaking');
        }
        const speakElapsed = elapsed - (LAUNCH_MS + ORBIT_MS + RETURN_MS);
        const fadeOutStart = SPEAK_MS - 500;
        const settleT =
          speakElapsed > fadeOutStart
            ? easeInOutCubic((speakElapsed - fadeOutStart) / 500)
            : 0;
        x = liveOrigin.x;
        y = liveOrigin.y - (1 - settleT) * 6;
        scale = 1.35 - 0.35 * settleT;
        tiltDeg = 0;
        auraOpacity = (1 - settleT) * (0.65 + Math.sin(speakElapsed * 0.008) * 0.12);
        ringOpacity = (1 - settleT) * 0.5;
        trailOpacity = 0;
        const fadeIn = Math.min(1, speakElapsed / 240);
        bubbleOpacity = fadeIn * (1 - settleT);
      }

      // Record position history for the glowing orbital light trail
      trailHistory.unshift({ x, y, scale });
      const maxHistory = TRAIL_COUNT * 4 + 2;
      if (trailHistory.length > maxHistory) {
        trailHistory.length = maxHistory;
      }

      for (let i = 0; i < TRAIL_COUNT; i++) {
        const node = trailRefs.current[i];
        if (!node) continue;
        const sample = trailHistory[Math.min(trailHistory.length - 1, (i + 1) * 3)];
        if (!sample || trailOpacity <= 0.01) {
          node.style.opacity = '0';
          continue;
        }
        const falloff = 1 - (i + 1) / (TRAIL_COUNT + 1);
        const sizeScale = sample.scale * (0.52 + falloff * 0.46);
        node.style.transform = `translate3d(${sample.x}px, ${sample.y}px, 0) translate(-50%, -50%) scale(${sizeScale.toFixed(3)})`;
        node.style.opacity = (trailOpacity * falloff * 0.78).toFixed(3);
      }

      if (actor) {
        actor.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${tiltDeg.toFixed(2)}deg)`;
      }
      if (aura) {
        const pulseScale = 1 + Math.sin(elapsed * 0.01) * 0.09;
        aura.style.opacity = auraOpacity.toFixed(3);
        aura.style.transform = `scale(${pulseScale.toFixed(3)})`;
      }
      if (lightRing) {
        const spinDeg = (elapsed * 0.24) % 360;
        lightRing.style.opacity = ringOpacity.toFixed(3);
        lightRing.style.transform = `rotate(${spinDeg.toFixed(2)}deg)`;
      }
      if (bubble) {
        // Keep speech bubble safely inside viewport horizontally even near 0% or 100%
        const safeX = Math.min(Math.max(x, 195), window.innerWidth - 195);
        const bubbleY = Math.max(76, y - 58);
        bubble.style.transform = `translate3d(${safeX}px, ${bubbleY}px, 0) translate(-50%, -100%)`;
        bubble.style.opacity = bubbleOpacity.toFixed(3);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [event?.id]);

  if (!event) return null;

  const accentBorder =
    reactorPhase === 'critical'
      ? 'border-[#EF4444]/80 shadow-[0_0_28px_rgba(239,68,68,0.45),0_12px_36px_rgba(0,0,0,0.9)]'
      : reactorPhase === 'amber'
        ? 'border-[#F59E0B]/80 shadow-[0_0_28px_rgba(245,158,11,0.42),0_12px_36px_rgba(0,0,0,0.9)]'
        : 'border-[#E5C69F]/85 shadow-[0_0_28px_rgba(229,198,159,0.36),0_12px_36px_rgba(0,0,0,0.9)]';

  const auraBackground =
    reactorPhase === 'critical'
      ? 'radial-gradient(circle, rgba(254,202,202,0.8) 0%, rgba(239,68,68,0.52) 34%, rgba(220,38,38,0.18) 58%, rgba(5,6,9,0) 76%)'
      : reactorPhase === 'amber'
        ? 'radial-gradient(circle, rgba(254,243,199,0.82) 0%, rgba(245,158,11,0.52) 34%, rgba(217,119,6,0.18) 58%, rgba(5,6,9,0) 76%)'
        : 'radial-gradient(circle, rgba(255,248,235,0.82) 0%, rgba(229,198,159,0.52) 34%, rgba(168,124,79,0.2) 58%, rgba(5,6,9,0) 76%)';

  const trailBackground =
    reactorPhase === 'critical'
      ? 'radial-gradient(circle, rgba(254,226,226,0.9) 0%, rgba(239,68,68,0.55) 42%, rgba(220,38,38,0) 75%)'
      : reactorPhase === 'amber'
        ? 'radial-gradient(circle, rgba(254,249,195,0.9) 0%, rgba(245,158,11,0.55) 42%, rgba(217,119,6,0) 75%)'
        : 'radial-gradient(circle, rgba(255,250,240,0.9) 0%, rgba(212,178,140,0.55) 42%, rgba(168,124,79,0) 75%)';

  const orbGlowStyle =
    reactorPhase === 'critical'
      ? {
          backgroundColor: '#FEE2E2',
          boxShadow: '0 0 10px 3px rgba(239,68,68,0.95), 0 0 20px 6px rgba(220,38,38,0.6)',
        }
      : reactorPhase === 'amber'
        ? {
            backgroundColor: '#FEF3C7',
            boxShadow: '0 0 10px 3px rgba(245,158,11,0.95), 0 0 20px 6px rgba(217,119,6,0.6)',
          }
        : {
            backgroundColor: '#FFF9EC',
            boxShadow: '0 0 10px 3px rgba(229,198,159,0.95), 0 0 20px 6px rgba(198,156,109,0.65)',
          };

  const ringBorderColor =
    reactorPhase === 'critical'
      ? 'rgba(248,113,113,0.65)'
      : reactorPhase === 'amber'
        ? 'rgba(251,191,36,0.65)'
        : 'rgba(229,198,159,0.68)';

  const doomRimDropShadow =
    reactorPhase === 'critical'
      ? 'drop-shadow(0 0 10px rgba(252,165,165,0.85)) drop-shadow(0 0 22px rgba(239,68,68,0.7)) drop-shadow(0 10px 18px rgba(0,0,0,0.9))'
      : reactorPhase === 'amber'
        ? 'drop-shadow(0 0 10px rgba(253,230,138,0.85)) drop-shadow(0 0 22px rgba(245,158,11,0.68)) drop-shadow(0 10px 18px rgba(0,0,0,0.9))'
        : 'drop-shadow(0 0 10px rgba(255,244,224,0.82)) drop-shadow(0 0 22px rgba(212,178,140,0.65)) drop-shadow(0 10px 18px rgba(0,0,0,0.9))';

  const badgeTextColor =
    reactorPhase === 'critical'
      ? 'text-[#FCA5A5]'
      : reactorPhase === 'amber'
        ? 'text-[#FCD34D]'
        : 'text-[#E5C69F]';

  const checkpointLabel =
    event.minutesDone % 60 === 0 ? 'Dr. Doom · Hourly Update' : 'Dr. Doom · 30-Min Update';

  return (
    <div
      data-testid="doom-hourly-patrol"
      data-patrol-stage={stage}
      data-glow-active="true"
      data-orbit-revolutions={DOOM_ORBIT_REVOLUTIONS}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      {/* Glowing Orbital Light Trail following Dr. Doom's flight path */}
      {Array.from({ length: TRAIL_COUNT }).map((_, i) => (
        <div
          key={`doom-trail-${i}`}
          ref={(el) => {
            trailRefs.current[i] = el;
          }}
          aria-hidden="true"
          className="fixed left-0 top-0 h-11 w-11 rounded-full will-change-transform"
          style={{
            background: trailBackground,
            opacity: 0,
            transform: 'translate3d(-200px, -200px, 0)',
            filter: 'blur(2px)',
          }}
        />
      ))}

      {/* Enlarged Orbiting Dr. Doom Figure with Multi-Layered Glowing Lights */}
      <div
        ref={actorRef}
        className="fixed left-0 top-0 will-change-transform flex items-center justify-center"
        style={{ transform: 'translate3d(-200px, -200px, 0)' }}
      >
        {/* Outer Radiant Halo & Pulsing Light Bloom */}
        <div
          ref={auraRef}
          aria-hidden="true"
          className="absolute -inset-7 rounded-full"
          style={{ background: auraBackground, opacity: 0, filter: 'blur(3px)' }}
        />

        {/* Rotating Orbital Ring of 6 Glowing Light Orbs around Dr. Doom */}
        <div
          ref={lightRingRef}
          aria-hidden="true"
          className="absolute -inset-4 rounded-full"
          style={{
            opacity: 0,
            border: `1.5px solid ${ringBorderColor}`,
            boxShadow: `0 0 14px ${ringBorderColor}, inset 0 0 10px ${ringBorderColor}`,
          }}
        >
          {ORB_ANGLES_DEG.map((deg, idx) => (
            <span
              key={deg}
              className="absolute left-1/2 top-1/2 block rounded-full"
              style={{
                width: idx % 2 === 0 ? '6px' : '4.5px',
                height: idx % 2 === 0 ? '6px' : '4.5px',
                transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-41px)`,
                ...orbGlowStyle,
              }}
            />
          ))}
        </div>

        {/* Illuminated Cute Dr. Doom */}
        <img
          src={DR_DOOM_SRC}
          alt="Dr. Doom 30-minute milestone patrol"
          referrerPolicy="no-referrer"
          className="relative z-10 h-[50px] sm:h-[54px] w-auto object-contain"
          style={{ filter: doomRimDropShadow }}
        />
      </div>

      {/* Speech Announcement Bubble shown upon returning to original position */}
      <div
        ref={bubbleRef}
        role="status"
        aria-live="assertive"
        data-testid="doom-hourly-speech"
        className="fixed left-0 top-0 z-50 will-change-transform"
        style={{ opacity: 0, transform: 'translate3d(-200px, -200px, 0)' }}
      >
        <div
          className={`relative rounded-xl border bg-[#0B0D14]/95 px-5 py-3 backdrop-blur-md ${accentBorder}`}
        >
          <p
            className={`text-[10px] font-semibold uppercase tracking-[0.2em] ${badgeTextColor}`}
          >
            {checkpointLabel}
          </p>
          <p className="mt-0.5 font-display text-base sm:text-lg font-bold tracking-[0.04em] text-white whitespace-nowrap">
            {event.message}
          </p>
          {/* Speech pointer tail */}
          <span
            aria-hidden="true"
            className={`absolute left-1/2 -bottom-[7px] h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b bg-[#0B0D14] ${
              reactorPhase === 'critical'
                ? 'border-[#EF4444]/80'
                : reactorPhase === 'amber'
                  ? 'border-[#F59E0B]/80'
                  : 'border-[#E5C69F]/85'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
