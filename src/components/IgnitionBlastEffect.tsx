import { useEffect, useRef, useState } from 'react';

interface IgnitionBlastEffectProps {
  blastKey: number;
  headline?: string;
  subtext?: string;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  size: number;
  life: number;
  maxLife: number;
  drag: number;
  gravity: number;
  hue: 'white' | 'gold' | 'amber' | 'ember';
}

interface BlastRay {
  angle: number;
  lengthFactor: number;
  width: number;
  speed: number;
}

const BLAST_DURATION_MS = 3200;

function easeOutExpo(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3);
}

export function IgnitionBlastEffect({
  blastKey,
  headline = 'IGNITED',
  subtext = '8-Hour Challenge Started',
}: IgnitionBlastEffectProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const badgeRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (blastKey > 0) {
      setActive(true);
    }
  }, [blastKey]);

  useEffect(() => {
    if (!active || blastKey <= 0) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startTime = performance.now();
    let rafId = 0;

    if (prefersReducedMotion) {
      const timeout = window.setTimeout(() => setActive(false), 1400);
      return () => window.clearTimeout(timeout);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      const fallback = window.setTimeout(() => setActive(false), BLAST_DURATION_MS);
      return () => window.clearTimeout(fallback);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const fallback = window.setTimeout(() => setActive(false), BLAST_DURATION_MS);
      return () => window.clearTimeout(fallback);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Primary detonation epicenter centered on the presentation stage; secondary synchronized surge at Arc Reactor core
    const centerX = width * 0.5;
    const centerY = height * 0.48;
    const maxRadius = Math.hypot(width, height) * 0.74;

    const reactorEl = document.querySelector('[data-arc-reactor="true"]');
    let reactorX = width * 0.21;
    let reactorY = height * 0.48;
    if (reactorEl) {
      const r = reactorEl.getBoundingClientRect();
      reactorX = r.left + r.width / 2;
      reactorY = r.top + r.height / 2;
    }

    // Generate 145 incandescent blast sparks & fiery debris streaks
    const particles: SparkParticle[] = [];
    const sparkCount = 145;
    for (let i = 0; i < sparkCount; i++) {
      const fromReactor = i >= 105;
      const ox = fromReactor ? reactorX : centerX;
      const oy = fromReactor ? reactorY : centerY;
      const groupSize = fromReactor ? 40 : 105;
      const angle =
        (Math.PI * 2 * (i % groupSize)) / groupSize + (Math.random() - 0.5) * 0.24;
      const speed = fromReactor
        ? 4.5 + Math.random() * 12
        : 6.5 + Math.random() * 23;
      const roll = Math.random();
      const hue: SparkParticle['hue'] =
        roll < 0.24 ? 'white' : roll < 0.56 ? 'gold' : roll < 0.82 ? 'amber' : 'ember';

      particles.push({
        x: ox,
        y: oy,
        prevX: ox,
        prevY: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.8 + Math.random() * 3.6,
        life: 0,
        maxLife: 1.35 + Math.random() * 1.55,
        drag: 0.955 + Math.random() * 0.028,
        gravity: 0.048 + Math.random() * 0.075,
        hue,
      });
    }

    // Volumetric radial blast rays (god rays flaring out at detonation)
    const rays: BlastRay[] = Array.from({ length: 24 }, (_, i) => ({
      angle: (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.14,
      lengthFactor: 0.48 + Math.random() * 0.54,
      width: 5 + Math.random() * 16,
      speed: 0.8 + Math.random() * 0.5,
    }));

    let prevNow = startTime;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const dtSec = Math.min(0.05, Math.max(0.008, (now - prevNow) / 1000));
      prevNow = now;
      const stepFactor = dtSec * 60;

      if (elapsed >= BLAST_DURATION_MS) {
        ctx.clearRect(0, 0, width, height);
        setActive(false);
        return;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 1. Initial blinding incandescent blast flash (0 -> 1050ms)
      if (elapsed < 1050) {
        const flashT = elapsed / 1050;
        const flashAlpha = Math.pow(1 - flashT, 1.95) * 0.9;
        const flashRadius = maxRadius * (0.3 + easeOutExpo(flashT) * 0.88);

        const flashGrad = ctx.createRadialGradient(
          centerX,
          centerY,
          0,
          centerX,
          centerY,
          flashRadius,
        );
        flashGrad.addColorStop(0, `rgba(255, 253, 244, ${flashAlpha.toFixed(3)})`);
        flashGrad.addColorStop(0.24, `rgba(255, 224, 152, ${(flashAlpha * 0.86).toFixed(3)})`);
        flashGrad.addColorStop(0.54, `rgba(234, 138, 36, ${(flashAlpha * 0.48).toFixed(3)})`);
        flashGrad.addColorStop(0.8, `rgba(180, 62, 18, ${(flashAlpha * 0.2).toFixed(3)})`);
        flashGrad.addColorStop(1, 'rgba(5, 6, 9, 0)');

        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Molten plasma fireball core bloom (0 -> 1500ms)
      if (elapsed < 1500) {
        const coreT = elapsed / 1500;
        const coreRadius = 46 + easeOutExpo(coreT) * Math.min(width, height) * 0.52;
        const coreAlpha = Math.pow(1 - coreT, 1.65) * 0.94;

        const coreGrad = ctx.createRadialGradient(
          centerX,
          centerY,
          coreRadius * 0.08,
          centerX,
          centerY,
          coreRadius,
        );
        coreGrad.addColorStop(0, `rgba(255, 255, 255, ${coreAlpha.toFixed(3)})`);
        coreGrad.addColorStop(0.26, `rgba(255, 212, 118, ${(coreAlpha * 0.9).toFixed(3)})`);
        coreGrad.addColorStop(0.55, `rgba(245, 130, 32, ${(coreAlpha * 0.54).toFixed(3)})`);
        coreGrad.addColorStop(0.82, `rgba(185, 58, 18, ${(coreAlpha * 0.24).toFixed(3)})`);
        coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Synchronized Arc Reactor detonation flare on left (0 -> 1300ms)
      if (elapsed < 1300) {
        const rT = elapsed / 1300;
        const rRad = 36 + easeOutExpo(rT) * 320;
        const rAlpha = Math.pow(1 - rT, 1.75) * 0.82;
        const rGrad = ctx.createRadialGradient(reactorX, reactorY, 0, reactorX, reactorY, rRad);
        rGrad.addColorStop(0, `rgba(255, 250, 236, ${rAlpha.toFixed(3)})`);
        rGrad.addColorStop(0.42, `rgba(251, 191, 36, ${(rAlpha * 0.58).toFixed(3)})`);
        rGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rGrad;
        ctx.beginPath();
        ctx.arc(reactorX, reactorY, rRad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Radial volumetric blast rays shooting outward (0 -> 1050ms)
      if (elapsed < 1050) {
        const rayT = elapsed / 1050;
        const rayAlpha = Math.pow(1 - rayT, 1.55) * 0.62;
        for (const ray of rays) {
          const rayLen =
            maxRadius * ray.lengthFactor * easeOutCubic(Math.min(1, rayT * ray.speed * 1.45));
          const x2 = centerX + Math.cos(ray.angle) * rayLen;
          const y2 = centerY + Math.sin(ray.angle) * rayLen;
          const grad = ctx.createLinearGradient(centerX, centerY, x2, y2);
          grad.addColorStop(0, `rgba(255, 248, 224, ${rayAlpha.toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(245, 178, 86, ${(rayAlpha * 0.48).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(245, 158, 11, 0)');

          ctx.strokeStyle = grad;
          ctx.lineWidth = ray.width * (1 - rayT * 0.5);
          ctx.beginPath();
          ctx.moveTo(centerX, centerY);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      // 5. Three staggered expanding plasma shockwave rings
      const rings = [
        { delay: 0, duration: 1350, maxR: maxRadius * 1.08, width: 14, color: '255, 245, 214' },
        { delay: 120, duration: 1600, maxR: maxRadius * 0.98, width: 9, color: '245, 174, 72' },
        { delay: 250, duration: 1850, maxR: maxRadius * 0.88, width: 5, color: '220, 96, 38' },
      ];
      for (const ring of rings) {
        const local = elapsed - ring.delay;
        if (local <= 0 || local >= ring.duration) continue;
        const rt = local / ring.duration;
        const radius = 26 + easeOutExpo(rt) * ring.maxR;
        const alpha = Math.pow(1 - rt, 1.65) * 0.92;

        ctx.strokeStyle = `rgba(${ring.color}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, ring.width * (1 - rt * 0.68));
        ctx.shadowColor = `rgba(${ring.color}, ${(alpha * 0.85).toFixed(3)})`;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // 6. High-velocity glowing ember sparks & incandescent debris streaks
      for (const p of particles) {
        p.life += dtSec;
        if (p.life >= p.maxLife) continue;

        p.prevX = p.x;
        p.prevY = p.y;
        p.vx *= Math.pow(p.drag, stepFactor);
        p.vy = p.vy * Math.pow(p.drag, stepFactor) + p.gravity * stepFactor;
        p.x += p.vx * stepFactor;
        p.y += p.vy * stepFactor;

        const lifeRatio = 1 - p.life / p.maxLife;
        const alpha = Math.pow(lifeRatio, 1.05);

        const rgb =
          p.hue === 'white'
            ? '255, 252, 242'
            : p.hue === 'gold'
              ? '253, 218, 134'
              : p.hue === 'amber'
                ? '245, 148, 38'
                : '234, 88, 32';

        // Fiery motion streak tail
        const tailX = p.prevX - p.vx * 1.65;
        const tailY = p.prevY - p.vy * 1.65;
        const streakGrad = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
        streakGrad.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
        streakGrad.addColorStop(1, `rgba(${rgb}, 0)`);

        ctx.strokeStyle = streakGrad;
        ctx.lineWidth = Math.max(1, p.size * lifeRatio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        // Bright ember head dot
        ctx.fillStyle = `rgba(255, 252, 242, ${(alpha * 0.96).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size * 0.62 * lifeRatio), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      // 7. Brief commanding "IGNITED · 8-HOUR CHALLENGE STARTED" stamp that fades cleanly out
      const badge = badgeRef.current;
      if (badge) {
        if (elapsed < 90 || elapsed > 2350) {
          badge.style.opacity = '0';
        } else if (elapsed < 280) {
          const t = easeOutCubic((elapsed - 90) / 190);
          badge.style.opacity = t.toFixed(3);
          badge.style.transform = `translate(-50%, -50%) scale(${(1.28 - 0.28 * t).toFixed(3)})`;
        } else if (elapsed < 1750) {
          badge.style.opacity = '1';
          badge.style.transform = 'translate(-50%, -50%) scale(1)';
        } else {
          const t = (elapsed - 1750) / 600;
          badge.style.opacity = Math.max(0, 1 - t).toFixed(3);
          badge.style.transform = `translate(-50%, -50%) scale(${(1 + t * 0.08).toFixed(3)})`;
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [active, blastKey]);

  if (!active || blastKey <= 0) return null;

  return (
    <div
      data-testid="ignition-blast-effect"
      data-blast-active="true"
      aria-live="assertive"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      <canvas ref={canvasRef} className="h-full w-full block" />

      <div
        ref={badgeRef}
        role="status"
        className="fixed left-1/2 top-[48%] z-50 flex flex-col items-center text-center will-change-transform"
        style={{ opacity: 0, transform: 'translate(-50%, -50%) scale(1.2)' }}
      >
        <div className="rounded-xl border border-[#FCD34D]/65 bg-[#090B11]/85 px-7 py-3.5 backdrop-blur-md shadow-[0_0_48px_rgba(245,158,11,0.45),0_14px_40px_rgba(0,0,0,0.92)]">
          <p className="font-display text-2xl sm:text-3xl font-bold tracking-[0.26em] text-[#FFF8EB] drop-shadow-[0_0_16px_rgba(251,191,36,0.85)]">
            {headline}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.24em] text-[#FCD34D]">
            {subtext}
          </p>
        </div>
      </div>
    </div>
  );
}
