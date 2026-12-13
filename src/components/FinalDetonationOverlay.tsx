import { useEffect, useRef } from 'react';
import {
  FINAL_EXPLOSION_DURATION_MS,
  computeFinalExplosionStage,
} from '../utils/timerLogic';

export type CompletionBlastStage = 'none' | 'exploding' | 'blank';

interface FinalDetonationOverlayProps {
  stage: CompletionBlastStage;
  onExplosionFinished: () => void;
}

interface BlastSpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  drag: number;
  gravity: number;
  hue: 'white' | 'gold' | 'amber' | 'crimson';
}

interface BlastSmoke {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  growRate: number;
  life: number;
  maxLife: number;
  opacity: number;
}

function easeOutExpo(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

export function FinalDetonationOverlay({
  stage,
  onExplosionFinished,
}: FinalDetonationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFinishedRef = useRef(onExplosionFinished);
  onFinishedRef.current = onExplosionFinished;

  useEffect(() => {
    if (stage !== 'exploding') return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      const id = window.setTimeout(() => {
        onFinishedRef.current();
      }, 450);
      return () => window.clearTimeout(id);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxRadius = Math.hypot(width, height) * 0.92;

    const sparks: BlastSpark[] = [];
    for (let i = 0; i < 180; i++) {
      const angle = (Math.PI * 2 * i) / 180 + (Math.random() - 0.5) * 0.14;
      const speed = 7 + Math.random() * 28;
      const roll = Math.random();
      const hue: BlastSpark['hue'] =
        roll < 0.25 ? 'white' : roll < 0.55 ? 'gold' : roll < 0.8 ? 'amber' : 'crimson';
      sparks.push({
        x: cx,
        y: cy,
        prevX: cx,
        prevY: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.2 + Math.random() * 4.2,
        life: 0,
        maxLife: 0.7 + Math.random() * 1.15,
        drag: 0.945 + Math.random() * 0.03,
        gravity: 0.12 + Math.random() * 0.12,
        hue,
      });
    }

    const smokeClouds: BlastSmoke[] = [];
    for (let i = 0; i < 28; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 7.5;
      smokeClouds.push({
        x: cx + (Math.random() - 0.5) * 60,
        y: cy + (Math.random() - 0.5) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 36 + Math.random() * 68,
        growRate: 3.4 + Math.random() * 3.8,
        life: 0,
        maxLife: 1.2 + Math.random() * 1.0,
        opacity: 0.36 + Math.random() * 0.28,
      });
    }

    const startTime = performance.now();
    let prevNow = startTime;
    let rafId = 0;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const dtSec = Math.min(0.05, Math.max(0.008, (now - prevNow) / 1000));
      prevNow = now;
      const stepFactor = dtSec * 60;

      const state = computeFinalExplosionStage(elapsed, FINAL_EXPLOSION_DURATION_MS);
      if (state.stage === 'blank') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
        onFinishedRef.current();
        return;
      }

      const t = state.progress;
      const shakePower = Math.max(0, 34 * Math.pow(1 - Math.min(1, t * 1.45), 2));
      const shakeX = shakePower > 0.3 ? (Math.random() - 0.5) * shakePower : 0;
      const shakeY = shakePower > 0.3 ? (Math.random() - 0.5) * shakePower : 0;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. Expanding blackout veil that consumes the page into total pitch black
      if (state.blackoutOpacity > 0.001) {
        ctx.fillStyle = `rgba(0, 0, 0, ${state.blackoutOpacity.toFixed(3)})`;
        ctx.fillRect(-40, -40, width + 80, height + 80);
      }

      // 2. Heavy dark blast smoke billowing outward before dissolving into pitch black
      const effectFade = Math.max(0, 1 - Math.max(0, (t - 0.58) / 0.42));
      for (let i = smokeClouds.length - 1; i >= 0; i--) {
        const s = smokeClouds[i];
        s.life += dtSec;
        if (s.life >= s.maxLife) {
          smokeClouds.splice(i, 1);
          continue;
        }
        s.x += s.vx * stepFactor;
        s.y += s.vy * stepFactor;
        s.vx *= Math.pow(0.955, stepFactor);
        s.vy *= Math.pow(0.955, stepFactor);
        s.radius += s.growRate * stepFactor;

        const ratio = 1 - s.life / s.maxLife;
        const alpha = s.opacity * ratio * effectFade;
        const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radius);
        grad.addColorStop(0, `rgba(26, 16, 12, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(12, 10, 12, ${(alpha * 0.65).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Blinding nuclear/bomb fireball core + multi-ring shockwaves
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const blastRad = 28 + easeOutExpo(Math.min(1, t * 1.35)) * maxRadius;
      const fireAlpha = Math.pow(Math.max(0, 1 - t * 1.18), 1.55);

      if (fireAlpha > 0.005) {
        const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, blastRad * 0.85);
        coreGrad.addColorStop(0, `rgba(255, 255, 252, ${Math.min(1, fireAlpha * 1.25).toFixed(3)})`);
        coreGrad.addColorStop(0.22, `rgba(255, 224, 130, ${(fireAlpha * 0.96).toFixed(3)})`);
        coreGrad.addColorStop(0.52, `rgba(244, 114, 24, ${(fireAlpha * 0.68).toFixed(3)})`);
        coreGrad.addColorStop(0.8, `rgba(185, 28, 28, ${(fireAlpha * 0.34).toFixed(3)})`);
        coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, blastRad * 0.85, 0, Math.PI * 2);
        ctx.fill();

        // Primary pressure shockwave ring
        ctx.beginPath();
        ctx.arc(cx, cy, blastRad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 238, 200, ${(fireAlpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, 26 * (1 - t * 0.72));
        ctx.stroke();

        // Secondary fiery concussion ring
        const ring2Rad = Math.max(12, blastRad * 0.68);
        ctx.beginPath();
        ctx.arc(cx, cy, ring2Rad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(249, 115, 22, ${(fireAlpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.5, 16 * (1 - t * 0.65));
        ctx.stroke();
      }

      // 4. High-velocity incandescent explosion sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life += dtSec;
        if (p.life >= p.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        p.prevX = p.x;
        p.prevY = p.y;
        p.vx *= Math.pow(p.drag, stepFactor);
        p.vy = p.vy * Math.pow(p.drag, stepFactor) + p.gravity * stepFactor;
        p.x += p.vx * stepFactor;
        p.y += p.vy * stepFactor;

        const lifeRatio = 1 - p.life / p.maxLife;
        const alpha = Math.pow(lifeRatio, 1.15) * effectFade;
        if (alpha <= 0.01) continue;

        const rgb =
          p.hue === 'white'
            ? '255, 252, 244'
            : p.hue === 'gold'
              ? '253, 218, 134'
              : p.hue === 'amber'
                ? '245, 148, 38'
                : '239, 68, 68';

        const tailX = p.prevX - p.vx * 1.6;
        const tailY = p.prevY - p.vy * 1.6;
        ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.94).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, p.size * lifeRatio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
      ctx.restore();

      // 5. Initial blinding white-hot flash right at 00:00:00 detonation
      if (t < 0.24) {
        const flash = Math.pow(1 - t / 0.24, 1.6);
        ctx.fillStyle = `rgba(255, 250, 236, ${(flash * 0.92).toFixed(3)})`;
        ctx.fillRect(-40, -40, width + 80, height + 80);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [stage]);

  if (stage === 'none') return null;

  if (stage === 'blank') {
    return (
      <div
        data-testid="final-blank-screen"
        data-completion-stage="blank"
        aria-label="Event completed — screen blank"
        className="fixed inset-0 z-[100] bg-black"
      />
    );
  }

  return (
    <div
      data-testid="final-detonation-overlay"
      data-completion-stage="exploding"
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
