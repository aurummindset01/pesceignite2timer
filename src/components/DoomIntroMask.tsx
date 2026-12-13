import { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import {
  COLLEGE_HEADER_SRC,
  DOOM_MASK_BG_SRC,
  IGNITE_EVENT_INFO,
  PES_NEXT_LOGO_SRC,
} from '../data/igniteEvent';
import {
  INTRO_MASK_CRACK_DURATION_MS,
  computeIntroCrackProgress,
} from '../utils/timerLogic';

interface DoomIntroMaskProps {
  onRevealComplete: () => void;
  autoStart?: boolean;
}

interface Point2D {
  x: number;
  y: number;
}

interface MaskShard {
  pts: [Point2D, Point2D, Point2D];
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  tileCanvas: HTMLCanvasElement | null;
  vx: number;
  vy: number;
  vRot: number;
  crackAtMs: number;
  jitterSeed: number;
}

interface BombEvent {
  triggerMs: number;
  xRatio: number;
  yRatio: number;
  power: number;
  fired: boolean;
  isFinal?: boolean;
}

interface ActiveBlast {
  x: number;
  y: number;
  startMs: number;
  durationMs: number;
  maxRadius: number;
  power: number;
}

interface CrackVein {
  points: Point2D[];
  bornMs: number;
  width: number;
}

interface Spark {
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
  hue: 'white' | 'gold' | 'amber' | 'ember';
}

function easeOutExpo(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function createBombSchedule(): BombEvent[] {
  return [
    { triggerMs: 120, xRatio: 0.5, yRatio: 0.48, power: 1.0, fired: false },
    { triggerMs: 920, xRatio: 0.34, yRatio: 0.38, power: 0.85, fired: false },
    { triggerMs: 1750, xRatio: 0.67, yRatio: 0.42, power: 0.9, fired: false },
    { triggerMs: 2550, xRatio: 0.44, yRatio: 0.64, power: 0.95, fired: false },
    { triggerMs: 3300, xRatio: 0.58, yRatio: 0.28, power: 0.9, fired: false },
    { triggerMs: 4050, xRatio: 0.24, yRatio: 0.56, power: 0.95, fired: false },
    { triggerMs: 4750, xRatio: 0.77, yRatio: 0.58, power: 1.0, fired: false },
    { triggerMs: 5400, xRatio: 0.5, yRatio: 0.36, power: 1.05, fired: false },
    { triggerMs: 6000, xRatio: 0.36, yRatio: 0.72, power: 1.0, fired: false },
    { triggerMs: 6550, xRatio: 0.65, yRatio: 0.7, power: 1.05, fired: false },
    { triggerMs: 7050, xRatio: 0.22, yRatio: 0.28, power: 1.0, fired: false },
    { triggerMs: 7500, xRatio: 0.79, yRatio: 0.3, power: 1.05, fired: false },
    { triggerMs: 7920, xRatio: 0.46, yRatio: 0.52, power: 1.15, fired: false },
    { triggerMs: 8300, xRatio: 0.55, yRatio: 0.45, power: 1.2, fired: false },
    { triggerMs: 8620, xRatio: 0.5, yRatio: 0.48, power: 1.85, fired: false, isFinal: true },
  ];
}

function buildSourceBackdrop(
  width: number,
  height: number,
  img: HTMLImageElement | null,
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const octx = off.getContext('2d');
  if (!octx) return off;

  if (img && img.complete && img.naturalWidth > 0) {
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    octx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
  } else {
    octx.fillStyle = '#090B10';
    octx.fillRect(0, 0, width, height);
  }

  // Match the formal cinematic edge vignette of the curtain
  const vig = octx.createLinearGradient(0, 0, 0, height);
  vig.addColorStop(0, 'rgba(5,6,9,0.55)');
  vig.addColorStop(0.28, 'rgba(5,6,9,0.1)');
  vig.addColorStop(0.68, 'rgba(5,6,9,0.16)');
  vig.addColorStop(1, 'rgba(5,6,9,0.68)');
  octx.fillStyle = vig;
  octx.fillRect(0, 0, width, height);
  return off;
}

function generateShards(
  width: number,
  height: number,
  sourceBackdrop: HTMLCanvasElement,
): MaskShard[] {
  const cols = 4;
  const rows = 3;
  const grid: Point2D[][] = [];

  for (let r = 0; r <= rows; r++) {
    const row: Point2D[] = [];
    for (let c = 0; c <= cols; c++) {
      const baseX = (c / cols) * width;
      const baseY = (r / rows) * height;
      const jitterX =
        c === 0 || c === cols ? 0 : (Math.random() - 0.5) * (width / cols) * 0.42;
      const jitterY =
        r === 0 || r === rows ? 0 : (Math.random() - 0.5) * (height / rows) * 0.42;
      row.push({ x: baseX + jitterX, y: baseY + jitterY });
    }
    grid.push(row);
  }

  const centerX = width * 0.5;
  const centerY = height * 0.48;
  const maxDist = Math.hypot(centerX, centerY);
  const shards: MaskShard[] = [];

  const pushTri = (a: Point2D, b: Point2D, c: Point2D) => {
    const cx = (a.x + b.x + c.x) / 3;
    const cy = (a.y + b.y + c.y) / 3;
    const minX = Math.floor(Math.min(a.x, b.x, c.x));
    const minY = Math.floor(Math.min(a.y, b.y, c.y));
    const maxX = Math.ceil(Math.max(a.x, b.x, c.x));
    const maxY = Math.ceil(Math.max(a.y, b.y, c.y));
    const tileW = Math.max(2, maxX - minX);
    const tileH = Math.max(2, maxY - minY);

    // Pre-slice this shard once into a tight offscreen canvas for ultra-fast 60fps blitting
    const tile = document.createElement('canvas');
    tile.width = tileW;
    tile.height = tileH;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.beginPath();
      tctx.moveTo(a.x - minX, a.y - minY);
      tctx.lineTo(b.x - minX, b.y - minY);
      tctx.lineTo(c.x - minX, c.y - minY);
      tctx.closePath();
      tctx.clip();
      tctx.drawImage(sourceBackdrop, -minX, -minY);
    }

    const dx = cx - centerX;
    const dy = cy - centerY;
    const dist = Math.hypot(dx, dy) || 1;
    const normDist = dist / maxDist;
    const speed = 14 + (1 - normDist * 0.35) * 18 + Math.random() * 10;

    shards.push({
      pts: [a, b, c],
      cx,
      cy,
      minX,
      minY,
      tileCanvas: tile,
      vx: (dx / dist) * speed + (Math.random() - 0.5) * 4,
      vy: (dy / dist) * speed - 3.5 + (Math.random() - 0.5) * 4,
      vRot: (Math.random() - 0.5) * 0.085,
      crackAtMs: 350 + normDist * 6000 + Math.random() * 800,
      jitterSeed: Math.random() * Math.PI * 2,
    });
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = grid[r][c];
      const tr = grid[r][c + 1];
      const bl = grid[r + 1][c];
      const br = grid[r + 1][c + 1];
      if ((r + c) % 2 === 0) {
        pushTri(tl, tr, br);
        pushTri(tl, br, bl);
      } else {
        pushTri(tl, tr, bl);
        pushTri(tr, br, bl);
      }
    }
  }

  return shards;
}

function generateCrackVeins(
  bx: number,
  by: number,
  bornMs: number,
  count: number,
  reach: number,
): CrackVein[] {
  const veins: CrackVein[] = [];
  for (let i = 0; i < count; i++) {
    const baseAngle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const segments = 4 + Math.floor(Math.random() * 2);
    const pts: Point2D[] = [{ x: bx, y: by }];
    let currX = bx;
    let currY = by;
    let angle = baseAngle;
    const stepLen = reach / segments;

    for (let s = 0; s < segments; s++) {
      angle += (Math.random() - 0.5) * 0.72;
      const len = stepLen * (0.72 + Math.random() * 0.55);
      currX += Math.cos(angle) * len;
      currY += Math.sin(angle) * len;
      pts.push({ x: currX, y: currY });
    }

    veins.push({
      points: pts,
      bornMs,
      width: 1.5 + Math.random() * 2.1,
    });
  }
  return veins;
}

export function DoomIntroMask({ onRevealComplete, autoStart = false }: DoomIntroMaskProps) {
  const [phase, setPhase] = useState<'masked' | 'cracking' | 'shattering'>('masked');
  const [countdownNum, setCountdownNum] = useState<number>(10);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onRevealCompleteRef = useRef(onRevealComplete);
  onRevealCompleteRef.current = onRevealComplete;

  const isRevealing = phase !== 'masked';

  // A remote ESP32 start automatically runs the same 10-second intro sequence.
  useEffect(() => {
    if (autoStart) {
      setCountdownNum(10);
      setPhase('cracking');
    }
  }, [autoStart]);

  // Preload Dr. Doom mask image cleanly so Canvas shard slicing is instantaneous
  useEffect(() => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = DOOM_MASK_BG_SRC;
    imgRef.current = img;
  }, []);

  useEffect(() => {
    if (!isRevealing) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      let sec = 10;
      const interval = window.setInterval(() => {
        sec -= 1;
        setCountdownNum(Math.max(1, sec));
        if (sec <= 0) {
          window.clearInterval(interval);
          onRevealCompleteRef.current();
        }
      }, 1000);
      return () => window.clearInterval(interval);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const sourceBackdrop = buildSourceBackdrop(width, height, imgRef.current);
    const shards = generateShards(width, height, sourceBackdrop);
    const bombs = createBombSchedule();
    const activeBlasts: ActiveBlast[] = [];
    const veins: CrackVein[] = [];
    const sparks: Spark[] = [];

    const startTime = performance.now();
    let prevNow = startTime;
    let shakeEnergy = 0;
    let lastCountdownShown = 10;
    let enteredShatter = false;
    let rafId = 0;

    const spawnSparks = (bx: number, by: number, count: number, power: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = (4.5 + Math.random() * 16) * power;
        const roll = Math.random();
        const hue: Spark['hue'] =
          roll < 0.24 ? 'white' : roll < 0.58 ? 'gold' : roll < 0.84 ? 'amber' : 'ember';
        sparks.push({
          x: bx,
          y: by,
          prevX: bx,
          prevY: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: (1.6 + Math.random() * 3.1) * Math.min(1.4, power),
          life: 0,
          maxLife: 0.65 + Math.random() * 0.9,
          drag: 0.945 + Math.random() * 0.03,
          gravity: 0.08 + Math.random() * 0.08,
          hue,
        });
      }
    };

    const render = (now: number) => {
      const elapsed = now - startTime;
      const dtSec = Math.min(0.05, Math.max(0.008, (now - prevNow) / 1000));
      prevNow = now;
      const stepFactor = dtSec * 60;

      const state = computeIntroCrackProgress(elapsed, bombs.length, INTRO_MASK_CRACK_DURATION_MS);

      if (state.stage === 'complete') {
        ctx.clearRect(0, 0, width, height);
        onRevealCompleteRef.current();
        return;
      }

      if (state.countdownSeconds !== lastCountdownShown) {
        lastCountdownShown = state.countdownSeconds;
        setCountdownNum(state.countdownSeconds);
      }

      if (state.stage === 'shattering' && !enteredShatter) {
        enteredShatter = true;
        setPhase('shattering');
      }

      // Fire scheduled cracking bombs across the 10 seconds
      for (const bomb of bombs) {
        if (!bomb.fired && elapsed >= bomb.triggerMs) {
          bomb.fired = true;
          const bx = bomb.xRatio * width;
          const by = bomb.yRatio * height;
          shakeEnergy = Math.min(20, shakeEnergy + (bomb.isFinal ? 20 : 9 * bomb.power));

          activeBlasts.push({
            x: bx,
            y: by,
            startMs: elapsed,
            durationMs: bomb.isFinal ? 1320 : 780,
            maxRadius: bomb.isFinal
              ? Math.hypot(width, height) * 0.82
              : Math.min(width, height) * (0.28 + bomb.power * 0.14),
            power: bomb.power,
          });

          if (!bomb.isFinal) {
            veins.push(
              ...generateCrackVeins(
                bx,
                by,
                elapsed,
                5 + Math.floor(bomb.power * 2),
                Math.min(width, height) * (0.2 + bomb.power * 0.12),
              ),
            );
          }

          spawnSparks(bx, by, bomb.isFinal ? 110 : 26, bomb.isFinal ? 1.45 : bomb.power);
        }
      }

      shakeEnergy *= Math.pow(0.86, stepFactor);
      const shakeX = shakeEnergy > 0.2 ? (Math.random() - 0.5) * shakeEnergy : 0;
      const shakeY = shakeEnergy > 0.2 ? (Math.random() - 0.5) * shakeEnergy : 0;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(shakeX, shakeY);

      const shatterStartMs = 8620;
      const shatterElapsed = Math.max(0, elapsed - shatterStartMs);
      const shatterT = Math.min(1, shatterElapsed / (INTRO_MASK_CRACK_DURATION_MS - shatterStartMs));
      const preCrackProgress = Math.min(1, elapsed / shatterStartMs);

      // 1. Blit pre-sliced Dr. Doom mask shards (widening glowing cracks let the real website peek through!)
      for (const shard of shards) {
        if (!shard.tileCanvas) continue;
        const isCracked = elapsed >= shard.crackAtMs;
        let offsetX = 0;
        let offsetY = 0;
        let rot = 0;
        let shardScale = 1;
        let shardAlpha = 1;

        if (shatterElapsed > 0) {
          const flyStep = shatterElapsed / 16.67;
          offsetX = shard.vx * flyStep;
          offsetY = shard.vy * flyStep + 0.14 * flyStep * flyStep;
          rot = shard.vRot * flyStep;
          shardScale = Math.max(0.75, 1 - shatterT * 0.22);
          shardAlpha = Math.max(0, 1 - Math.pow(shatterT, 1.35));
        } else if (isCracked) {
          const localCrack = Math.min(1, (elapsed - shard.crackAtMs) / 2200);
          const dirX = shard.cx - width * 0.5;
          const dirY = shard.cy - height * 0.48;
          const dist = Math.hypot(dirX, dirY) || 1;
          const spread = (1.5 + preCrackProgress * 13) * localCrack;
          const tremble = Math.sin(elapsed * 0.045 + shard.jitterSeed) * (0.4 + shakeEnergy * 0.18);
          offsetX = (dirX / dist) * spread + tremble;
          offsetY = (dirY / dist) * spread + tremble;
          rot = Math.sin(shard.jitterSeed) * 0.018 * localCrack;
          shardScale = 1 - 0.014 * localCrack;
        }

        if (shardAlpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = shardAlpha;
        ctx.translate(shard.cx + offsetX, shard.cy + offsetY);
        ctx.rotate(rot);
        ctx.scale(shardScale, shardScale);
        ctx.drawImage(shard.tileCanvas, shard.minX - shard.cx, shard.minY - shard.cy);

        // Fast dual-pass glowing molten edge (zero shadowBlur overhead)
        if (isCracked || shatterElapsed > 0) {
          const edgeGlow =
            shatterElapsed > 0 ? shardAlpha : Math.min(1, (elapsed - shard.crackAtMs) / 450);
          ctx.beginPath();
          ctx.moveTo(shard.pts[0].x - shard.cx, shard.pts[0].y - shard.cy);
          ctx.lineTo(shard.pts[1].x - shard.cx, shard.pts[1].y - shard.cy);
          ctx.lineTo(shard.pts[2].x - shard.cx, shard.pts[2].y - shard.cy);
          ctx.closePath();

          ctx.strokeStyle = `rgba(245, 130, 32, ${(edgeGlow * 0.45).toFixed(3)})`;
          ctx.lineWidth = shatterElapsed > 0 ? 5.5 : 4.2 + preCrackProgress * 2.4;
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 224, 150, ${(edgeGlow * 0.92).toFixed(3)})`;
          ctx.lineWidth = shatterElapsed > 0 ? 2 : 1.4 + preCrackProgress * 0.9;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Jagged molten glowing crack veins across the mask prior to shatter
      if (shatterT < 0.45 && veins.length > 0) {
        const veinFade = shatterElapsed > 0 ? Math.max(0, 1 - shatterT / 0.45) : 1;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (const v of veins) {
          const age = Math.max(0, elapsed - v.bornMs);
          const grow = Math.min(1, age / 240);
          const pulse = 0.72 + Math.sin(elapsed * 0.015 + v.bornMs) * 0.28;
          const totalSegs = v.points.length - 1;
          const drawSegs = Math.max(1, Math.ceil(totalSegs * grow));

          ctx.beginPath();
          ctx.moveTo(v.points[0].x, v.points[0].y);
          for (let i = 1; i <= drawSegs; i++) {
            ctx.lineTo(v.points[i].x, v.points[i].y);
          }

          // Wide soft orange halo
          ctx.strokeStyle = `rgba(240, 118, 28, ${(0.34 * pulse * veinFade).toFixed(3)})`;
          ctx.lineWidth = v.width * 4.5;
          ctx.stroke();

          // Bright molten amber inner glow
          ctx.strokeStyle = `rgba(251, 184, 62, ${(0.72 * pulse * veinFade).toFixed(3)})`;
          ctx.lineWidth = v.width * 2.1;
          ctx.stroke();

          // White-hot crack core
          ctx.strokeStyle = `rgba(255, 250, 232, ${(0.95 * veinFade).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, v.width * 0.75);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Active cracking bomb fireballs, flashes, and expanding shockwave rings
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = activeBlasts.length - 1; i >= 0; i--) {
        const b = activeBlasts[i];
        const age = elapsed - b.startMs;
        if (age >= b.durationMs) {
          activeBlasts.splice(i, 1);
          continue;
        }
        const bt = age / b.durationMs;
        const rad = 18 + easeOutExpo(bt) * b.maxRadius;
        const alpha = Math.pow(1 - bt, 1.7);

        // Molten bomb core bloom
        const coreGrad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad * 0.65);
        coreGrad.addColorStop(0, `rgba(255, 253, 245, ${(alpha * 0.95).toFixed(3)})`);
        coreGrad.addColorStop(0.28, `rgba(255, 210, 110, ${(alpha * 0.82).toFixed(3)})`);
        coreGrad.addColorStop(0.6, `rgba(240, 118, 28, ${(alpha * 0.42).toFixed(3)})`);
        coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad * 0.65, 0, Math.PI * 2);
        ctx.fill();

        // Outer soft shockwave halo + crisp bright shockwave ring
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 148, 38, ${(alpha * 0.42).toFixed(3)})`;
        ctx.lineWidth = Math.max(2.5, (b.power > 1.4 ? 22 : 12) * (1 - bt * 0.68));
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 242, 208, ${(alpha * 0.94).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, (b.power > 1.4 ? 10 : 5) * (1 - bt * 0.72));
        ctx.stroke();
      }

      // 4. Flying incandescent bomb sparks & fiery debris streaks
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
        const alpha = Math.pow(lifeRatio, 1.1);
        const rgb =
          p.hue === 'white'
            ? '255, 252, 240'
            : p.hue === 'gold'
              ? '253, 218, 134'
              : p.hue === 'amber'
                ? '245, 148, 38'
                : '234, 88, 32';

        const tailX = p.prevX - p.vx * 1.5;
        const tailY = p.prevY - p.vy * 1.5;
        ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.9).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, p.size * lifeRatio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 252, 244, ${(alpha * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, p.size * 0.55 * lifeRatio), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isRevealing]);

  const handleStartClick = () => {
    if (phase !== 'masked') return;
    setCountdownNum(10);
    setPhase('cracking');
  };

  return (
    <div
      data-testid="doom-intro-mask"
      data-mask-stage={phase}
      className="fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* Initial Full-Screen Dr. Doom Mask Curtain (before clicking Start) */}
      {phase === 'masked' && (
        <div className="relative flex h-full w-full flex-col justify-between bg-[#050609]">
          {/* Reference Dr. Doom Full-Bleed Mask Image */}
          <img
            src={DOOM_MASK_BG_SRC}
            alt="IGNITE 2.0 Dr. Doom Stage Mask"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />

          {/* Cinematic Formal Edge Vignette (keeps Dr. Doom's silhouette & golden storm light crisp) */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(5,6,9,0.78) 0%, rgba(5,6,9,0.12) 26%, rgba(5,6,9,0.18) 60%, rgba(5,6,9,0.9) 100%)',
            }}
          />

          {/* Top Institutional Header */}
          <header
            className="relative z-10 flex w-full items-center justify-center px-6"
            style={{ paddingTop: 'clamp(16px, 3vh, 30px)' }}
          >
            <div className="flex items-center justify-center gap-4 sm:gap-6">
              <img
                src={COLLEGE_HEADER_SRC}
                alt="People's Education Trust (R.), P.E.S. College of Engineering, Mandya"
                referrerPolicy="no-referrer"
                className="w-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]"
                style={{ height: 'clamp(46px, 8vh, 74px)' }}
              />
              <span
                aria-hidden="true"
                className="hidden sm:block w-px bg-white/25 shrink-0"
                style={{ height: 'clamp(28px, 5vh, 46px)' }}
              />
              <img
                src={PES_NEXT_LOGO_SRC}
                alt="PES NEXT — Innovation & Incubation Centre"
                referrerPolicy="no-referrer"
                className="w-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)] shrink-0"
                style={{ height: 'clamp(32px, 5.6vh, 52px)' }}
              />
            </div>
          </header>

          {/* Bottom-Center Title & Commanding START Trigger */}
          <div
            className="relative z-10 flex flex-col items-center text-center px-6"
            style={{ paddingBottom: 'clamp(28px, 6vh, 56px)' }}
          >
            <h1
              className="font-display font-bold tracking-[0.18em] text-white leading-none drop-shadow-[0_6px_26px_rgba(0,0,0,0.95)]"
              style={{ fontSize: 'clamp(2.4rem, 4.8vw, 4.4rem)' }}
            >
              {IGNITE_EVENT_INFO.name}
            </h1>
            <p className="mt-2 text-xs sm:text-sm tracking-[0.22em] uppercase text-[#E5C69F] drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
              8-Hour Innovation Challenge · {IGNITE_EVENT_INFO.date}
            </p>

            <button
              type="button"
              onClick={handleStartClick}
              aria-label="Start IGNITE 2.0 Challenge"
              className="group mt-6 inline-flex items-center gap-3 rounded-lg border border-[#E5C69F]/85 bg-[#0A0C12]/88 px-8 py-3.5 font-display text-sm sm:text-base font-bold uppercase tracking-[0.24em] text-[#FFF8EB] backdrop-blur-md shadow-[0_0_34px_rgba(198,156,109,0.42),0_12px_32px_rgba(0,0,0,0.9)] transition-all duration-200 hover:scale-[1.03] hover:border-[#FCD34D] hover:bg-[#141720]/95 hover:shadow-[0_0_46px_rgba(245,158,11,0.6),0_14px_36px_rgba(0,0,0,0.95)] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FCD34D]"
            >
              <Play className="h-4 w-4 sm:h-5 sm:w-5 fill-current text-[#FCD34D] transition-transform duration-200 group-hover:translate-x-0.5" />
              <span>Start</span>
            </button>
          </div>
        </div>
      )}

      {/* 10-Second Cracking-Bomb Fracture & Shatter Canvas */}
      {isRevealing && (
        <>
          <canvas
            ref={canvasRef}
            data-testid="doom-mask-crack-canvas"
            className="pointer-events-none block h-full w-full"
          />

          {/* Bold 10 -> 1 Launch Countdown Overlaid While Bombs Crack the Mask */}
          {phase === 'cracking' && (
            <div
              role="status"
              aria-live="assertive"
              data-testid="doom-mask-countdown"
              className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center text-center"
            >
              <div className="rounded-2xl border border-[#FCD34D]/55 bg-[#07090E]/70 px-10 py-5 backdrop-blur-sm shadow-[0_0_54px_rgba(245,158,11,0.35),0_16px_44px_rgba(0,0,0,0.88)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.34em] text-[#FCD34D]">
                  Igniting Challenge
                </p>
                <p
                  className="mt-1 font-display font-bold tabular-nums leading-none text-[#FFF9EE] drop-shadow-[0_0_24px_rgba(251,191,36,0.85)]"
                  style={{ fontSize: 'clamp(4rem, 9vw, 7rem)' }}
                >
                  {countdownNum}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
