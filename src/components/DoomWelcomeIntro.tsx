import { useEffect, useRef, useState } from 'react';
import { DR_DOOM_SRC } from '../data/igniteEvent';
import {
  DOOM_WELCOME_DURATION_MS,
  DOOM_WELCOME_MESSAGE,
  computeDoomWelcomeState,
} from '../utils/timerLogic';

export interface DoomWelcomeEvent {
  id: number;
  message: string;
}

interface DoomWelcomeIntroProps {
  event: DoomWelcomeEvent | null;
  onComplete: () => void;
}

const ORB_ANGLES_DEG = [0, 60, 120, 180, 240, 300];

export function DoomWelcomeIntro({ event, onComplete }: DoomWelcomeIntroProps) {
  const actorRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [stage, setStage] = useState<'rising' | 'speaking' | 'returning'>('rising');

  useEffect(() => {
    if (!event) return;

    setStage('rising');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startTime = performance.now();
    let rafId = 0;
    let lastStage: 'rising' | 'speaking' | 'returning' = 'rising';

    const getOriginCenter = () => {
      const originEl = document.querySelector('[data-doom-origin="true"]');
      if (originEl) {
        const r = originEl.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      return { x: window.innerWidth * 0.42, y: window.innerHeight * 0.68 };
    };

    const startOrigin = getOriginCenter();

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const state = computeDoomWelcomeState(elapsed, DOOM_WELCOME_DURATION_MS);

      if (state.phase === 'complete') {
        onCompleteRef.current();
        return;
      }

      if (state.phase !== lastStage) {
        lastStage = state.phase;
        setStage(state.phase);
      }

      const liveOrigin = getOriginCenter();
      // Center-stage hero hover spot slightly lower-center so the big countdown & header remain visible behind Dr. Doom
      const heroX = window.innerWidth * 0.5;
      const heroY = window.innerHeight * 0.54;

      let x = heroX;
      let y = heroY;
      let scale = state.scale;
      let tiltDeg = 0;
      let auraOpacity = 0.92;
      let ringOpacity = 0.95;
      let bubbleOpacity = state.bubbleOpacity;

      if (prefersReducedMotion) {
        x = heroX;
        y = heroY;
        scale = 2.6;
        auraOpacity = 0.85;
        ringOpacity = 0.85;
        bubbleOpacity = elapsed > DOOM_WELCOME_DURATION_MS - 400
          ? Math.max(0, (DOOM_WELCOME_DURATION_MS - elapsed) / 400)
          : 1;
      } else if (state.phase === 'rising') {
        const t = state.phaseProgress;
        const lift = Math.sin(t * Math.PI) * -44;
        x = startOrigin.x + (heroX - startOrigin.x) * t;
        y = startOrigin.y + (heroY - startOrigin.y) * t + lift;
        tiltDeg = -7 * Math.sin(t * Math.PI);
        auraOpacity = 0.25 + t * 0.72;
        ringOpacity = t * 0.96;
      } else if (state.phase === 'speaking') {
        const bob = Math.sin(elapsed * 0.0055) * 7;
        x = heroX;
        y = heroY + bob;
        scale = state.scale + Math.sin(elapsed * 0.007) * 0.06;
        tiltDeg = Math.sin(elapsed * 0.004) * 3.2;
        auraOpacity = 0.9 + Math.sin(elapsed * 0.01) * 0.1;
        ringOpacity = 1;
      } else {
        const t = state.phaseProgress;
        const lift = Math.sin(t * Math.PI) * -36;
        x = heroX + (liveOrigin.x - heroX) * t;
        y = heroY + (liveOrigin.y - heroY) * t + lift;
        tiltDeg = 6 * Math.sin(t * Math.PI);
        auraOpacity = (1 - t) * 0.85;
        ringOpacity = (1 - t) * 0.9;
      }

      if (actorRef.current) {
        actorRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)}) rotate(${tiltDeg.toFixed(2)}deg)`;
      }
      if (auraRef.current) {
        const pulseScale = 1 + Math.sin(elapsed * 0.009) * 0.1;
        auraRef.current.style.opacity = auraOpacity.toFixed(3);
        auraRef.current.style.transform = `scale(${pulseScale.toFixed(3)})`;
      }
      if (ringRef.current) {
        const spinDeg = (elapsed * 0.18) % 360;
        ringRef.current.style.opacity = ringOpacity.toFixed(3);
        ringRef.current.style.transform = `rotate(${spinDeg.toFixed(2)}deg)`;
      }
      if (bubbleRef.current) {
        const safeX = Math.min(Math.max(x, 220), window.innerWidth - 220);
        const bubbleY = Math.max(92, y - 108);
        const popScale = 0.92 + Math.min(1, bubbleOpacity) * 0.08;
        bubbleRef.current.style.transform = `translate3d(${safeX}px, ${bubbleY}px, 0) translate(-50%, -100%) scale(${popScale.toFixed(3)})`;
        bubbleRef.current.style.opacity = bubbleOpacity.toFixed(3);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [event?.id]);

  if (!event) return null;

  return (
    <div
      data-testid="doom-welcome-intro"
      data-welcome-stage={stage}
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      {/* Enlarged Center-Stage Dr. Doom with Radiant Emerald-Gold Glow */}
      <div
        ref={actorRef}
        className="fixed left-0 top-0 will-change-transform flex items-center justify-center"
        style={{ transform: 'translate3d(-200px, -200px, 0)' }}
      >
        {/* Luminous Pulsing Aura */}
        <div
          ref={auraRef}
          aria-hidden="true"
          className="absolute -inset-8 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(255,250,235,0.85) 0%, rgba(167,243,208,0.42) 30%, rgba(212,178,140,0.34) 56%, rgba(5,6,9,0) 76%)',
            opacity: 0,
            filter: 'blur(3px)',
          }}
        />

        {/* Rotating Halo Ring of 6 Glowing Lights */}
        <div
          ref={ringRef}
          aria-hidden="true"
          className="absolute -inset-4 rounded-full"
          style={{
            opacity: 0,
            border: '1.5px solid rgba(229,198,159,0.72)',
            boxShadow:
              '0 0 16px rgba(110,231,183,0.45), inset 0 0 12px rgba(229,198,159,0.55)',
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
                backgroundColor: idx % 2 === 0 ? '#FFF9EC' : '#A7F3D0',
                boxShadow:
                  idx % 2 === 0
                    ? '0 0 10px 3px rgba(229,198,159,0.95), 0 0 20px 6px rgba(198,156,109,0.65)'
                    : '0 0 10px 3px rgba(52,211,153,0.9), 0 0 18px 5px rgba(16,185,129,0.55)',
              }}
            />
          ))}
        </div>

        {/* Enlarged Cute Dr. Doom */}
        <img
          src={DR_DOOM_SRC}
          alt="Dr. Doom welcoming participants to Doomsday"
          referrerPolicy="no-referrer"
          className="relative z-10 h-[52px] sm:h-[56px] w-auto object-contain"
          style={{
            filter:
              'drop-shadow(0 0 12px rgba(255,244,224,0.85)) drop-shadow(0 0 24px rgba(52,211,153,0.45)) drop-shadow(0 12px 20px rgba(0,0,0,0.92))',
          }}
        />
      </div>

      {/* Dramatic Speech Bubble: "Welcome to Doomsday!" */}
      <div
        ref={bubbleRef}
        role="status"
        aria-live="assertive"
        data-testid="doom-welcome-speech"
        className="fixed left-0 top-0 z-50 will-change-transform"
        style={{ opacity: 0, transform: 'translate3d(-200px, -200px, 0)' }}
      >
        <div className="relative rounded-2xl border border-[#E5C69F]/90 bg-[#0A0D14]/94 px-7 py-4 backdrop-blur-md shadow-[0_0_40px_rgba(229,198,159,0.38),0_0_24px_rgba(52,211,153,0.22),0_16px_42px_rgba(0,0,0,0.94)] text-center">
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.26em] text-[#6EE7B7]">
            Dr. Doom · IGNITE 2.0
          </p>
          <p className="mt-1 font-display text-xl sm:text-3xl font-bold tracking-[0.06em] text-[#FFFDF7] whitespace-nowrap drop-shadow-[0_0_16px_rgba(229,198,159,0.55)]">
            {event.message || DOOM_WELCOME_MESSAGE}
          </p>
          {/* Speech pointer tail */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -bottom-[8px] h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r border-b border-[#E5C69F]/90 bg-[#0A0D14]"
          />
        </div>
      </div>
    </div>
  );
}
