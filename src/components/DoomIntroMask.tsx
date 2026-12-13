import { useCallback, useEffect, useRef, useState } from 'react';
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
import {
  playCrackBombBlast,
  playIntroCountdownTick,
  playIntroRevealImpact,
  startIntroCountdownRiser,
  stopIntroCountdownAudio,
  unlockAudioContext,
} from '../utils/soundEffects';

interface DoomIntroMaskProps {
  onRevealComplete: () => void;
  autoStart?: boolean;
}

interface Point2D {
  x: number;
  y: number;
}

interface MaskShard {
  pts: Point2D[];
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  tileCanvas: HTMLCanvasElement | null;
  vx: number;
  vy: number;
  vRot: number;
  tiltXSpeed: number;
  tiltYSpeed: number;
  tiltPhase: number;
  zSpeed: number;
  crackAtMs: number;
  breakEarly: boolean;
  jitterSeed: number;
  mass: number;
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
  isFinal?: boolean;
}

interface CrackBranch {
  points: Point2D[];
  bornMs: number;
  width: number;
  isPrimary: boolean;
  heatDurationMs: number;
}

interface ImpactCrater {
  x: number;
  y: number;
  bornMs: number;
  radius: number;
  rings: number;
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

interface DebrisSplinter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  w: number;
  h: number;
  life: number;
  maxLife: number;
  shade: string;
  glint: boolean;
}

interface SmokePuff {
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

function createBombSchedule(): BombEvent[] {
  return [
    { triggerMs: 140, xRatio: 0.5, yRatio: 0.48, power: 1.05, fired: false },
    { triggerMs: 960, xRatio: 0.34, yRatio: 0.38, power: 0.9, fired: false },
    { triggerMs: 1820, xRatio: 0.67, yRatio: 0.42, power: 0.95, fired: false },
    { triggerMs: 2620, xRatio: 0.44, yRatio: 0.64, power: 1.0, fired: false },
    { triggerMs: 3380, xRatio: 0.58, yRatio: 0.28, power: 0.95, fired: false },
    { triggerMs: 4120, xRatio: 0.24, yRatio: 0.56, power: 1.0, fired: false },
    { triggerMs: 4820, xRatio: 0.77, yRatio: 0.58, power: 1.05, fired: false },
    { triggerMs: 5480, xRatio: 0.5, yRatio: 0.36, power: 1.1, fired: false },
    { triggerMs: 6080, xRatio: 0.36, yRatio: 0.72, power: 1.05, fired: false },
    { triggerMs: 6620, xRatio: 0.65, yRatio: 0.7, power: 1.1, fired: false },
    { triggerMs: 7120, xRatio: 0.22, yRatio: 0.28, power: 1.05, fired: false },
    { triggerMs: 7580, xRatio: 0.79, yRatio: 0.3, power: 1.15, fired: false },
    { triggerMs: 8000, xRatio: 0.46, yRatio: 0.52, power: 1.25, fired: false },
    { triggerMs: 8340, xRatio: 0.55, yRatio: 0.45, power: 1.3, fired: false },
    { triggerMs: 8620, xRatio: 0.5, yRatio: 0.48, power: 1.9, fired: false, isFinal: true },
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
  vig.addColorStop(0, 'rgba(5,6,9,0.58)');
  vig.addColorStop(0.28, 'rgba(5,6,9,0.1)');
  vig.addColorStop(0.68, 'rgba(5,6,9,0.16)');
  vig.addColorStop(1, 'rgba(5,6,9,0.72)');
  octx.fillStyle = vig;
  octx.fillRect(0, 0, width, height);
  return off;
}

/**
 * Generates realistic irregular radial fracture shards (dense smaller splinters near center impact,
 * jagged polygonal plates toward outer frame) with pre-baked beveled fracture highlight edges.
 */
function generateRealisticShards(
  width: number,
  height: number,
  sourceBackdrop: HTMLCanvasElement,
): MaskShard[] {
  const centerX = width * 0.5;
  const centerY = height * 0.48;
  const maxR = Math.hypot(width, height) * 0.72;
  const ringRadii = [0.11, 0.25, 0.43, 0.68, 1.08];
  const spokes = 11;

  // Build concentric jagged fracture rings radiating from impact center
  const baseAngles: number[] = [];
  for (let s = 0; s < spokes; s++) {
    baseAngles.push((s / spokes) * Math.PI * 2 + (Math.random() - 0.5) * 0.16);
  }

  const rings: Point2D[][] = ringRadii.map((rFrac, ringIdx) => {
    const ringPts: Point2D[] = [];
    for (let s = 0; s < spokes; s++) {
      const angJitter = (Math.random() - 0.5) * (ringIdx === 0 ? 0.14 : 0.2);
      const radJitter = 0.84 + Math.random() * 0.34;
      const angle = baseAngles[s] + angJitter;
      const radius = maxR * rFrac * radJitter;
      ringPts.push({
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius,
      });
    }
    return ringPts;
  });

  const shards: MaskShard[] = [];
  const maxDist = Math.hypot(centerX, centerY);

  const pushPolygonShard = (rawPts: Point2D[], ringIndex: number) => {
    // Skip shards completely outside viewport bounds
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let sumX = 0;
    let sumY = 0;

    for (const p of rawPts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
    }

    if (maxX < 0 || minX > width || maxY < 0 || minY > height) return;

    const clampedMinX = Math.max(0, Math.floor(minX));
    const clampedMinY = Math.max(0, Math.floor(minY));
    const clampedMaxX = Math.min(width, Math.ceil(maxX));
    const clampedMaxY = Math.min(height, Math.ceil(maxY));
    const tileW = clampedMaxX - clampedMinX;
    const tileH = clampedMaxY - clampedMinY;
    if (tileW < 3 || tileH < 3) return;

    const cx = sumX / rawPts.length;
    const cy = sumY / rawPts.length;

    // Pre-slice this polygonal shard into an offscreen canvas with subtle beveled glass/obsidian rim
    const tile = document.createElement('canvas');
    tile.width = tileW;
    tile.height = tileH;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.beginPath();
      tctx.moveTo(rawPts[0].x - clampedMinX, rawPts[0].y - clampedMinY);
      for (let i = 1; i < rawPts.length; i++) {
        tctx.lineTo(rawPts[i].x - clampedMinX, rawPts[i].y - clampedMinY);
      }
      tctx.closePath();
      tctx.clip();
      tctx.drawImage(sourceBackdrop, -clampedMinX, -clampedMinY);

      // Subtle crystalline bevel lighting across shard face for 3D realism
      const bevelGrad = tctx.createLinearGradient(0, 0, tileW, tileH);
      bevelGrad.addColorStop(0, 'rgba(255, 248, 235, 0.1)');
      bevelGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
      bevelGrad.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
      tctx.fillStyle = bevelGrad;
      tctx.fillRect(0, 0, tileW, tileH);
    }

    const dx = cx - centerX;
    const dy = cy - centerY;
    const dist = Math.hypot(dx, dy) || 1;
    const normDist = Math.min(1.2, dist / maxDist);
    // Smaller center splinters blast out faster; heavier outer slabs tumble with more weight
    const mass = 0.65 + ringIndex * 0.28 + Math.random() * 0.25;
    const speed = (15 + (1.15 - normDist * 0.45) * 20 + Math.random() * 11) / Math.sqrt(mass);

    shards.push({
      pts: rawPts,
      cx,
      cy,
      minX: clampedMinX,
      minY: clampedMinY,
      tileCanvas: tile,
      vx: (dx / dist) * speed + (Math.random() - 0.5) * 5.5,
      vy: (dy / dist) * speed - 4.2 + (Math.random() - 0.5) * 4.5,
      vRot: (Math.random() - 0.5) * (0.12 / Math.sqrt(mass)),
      tiltXSpeed: (Math.random() - 0.5) * 0.13,
      tiltYSpeed: (Math.random() - 0.5) * 0.13,
      tiltPhase: Math.random() * Math.PI * 2,
      zSpeed: 0.004 + Math.random() * 0.011 * (ringIndex < 2 ? 1.5 : 0.8),
      crackAtMs: 260 + normDist * 5600 + Math.random() * 900,
      breakEarly: ringIndex === 0 && Math.random() < 0.45,
      jitterSeed: Math.random() * Math.PI * 2,
      mass,
    });
  };

  // Core central splinters around impact origin
  const hub: Point2D = { x: centerX, y: centerY };
  for (let s = 0; s < spokes; s++) {
    const next = (s + 1) % spokes;
    pushPolygonShard([hub, rings[0][s], rings[0][next]], 0);
  }

  // Concentric fractured bands split asymmetrically into realistic jagged shards
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < spokes; s++) {
      const next = (s + 1) % spokes;
      const p0 = rings[r][s];
      const p1 = rings[r][next];
      const p2 = rings[r + 1][next];
      const p3 = rings[r + 1][s];

      // Randomly keep some jagged quads and split others into sharp diagonal triangles
      const roll = Math.random();
      if (roll < 0.32 && r >= 2) {
        pushPolygonShard([p0, p1, p2, p3], r + 1);
      } else if (roll < 0.66) {
        pushPolygonShard([p0, p1, p2], r + 1);
        pushPolygonShard([p0, p2, p3], r + 1);
      } else {
        pushPolygonShard([p0, p1, p3], r + 1);
        pushPolygonShard([p1, p2, p3], r + 1);
      }
    }
  }

  return shards;
}

/**
 * Generates realistic spiderweb-like branching glass/stone fracture cracks (primary veins + micro-forks).
 */
function generateRealisticCracks(
  bx: number,
  by: number,
  bornMs: number,
  count: number,
  reach: number,
): CrackBranch[] {
  const branches: CrackBranch[] = [];
  for (let i = 0; i < count; i++) {
    const baseAngle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
    const segments = 5 + Math.floor(Math.random() * 3);
    const pts: Point2D[] = [{ x: bx, y: by }];
    let currX = bx;
    let currY = by;
    let angle = baseAngle;
    const stepLen = reach / segments;

    for (let s = 0; s < segments; s++) {
      angle += (Math.random() - 0.5) * 0.55;
      const len = stepLen * (0.68 + Math.random() * 0.62);
      currX += Math.cos(angle) * len;
      currY += Math.sin(angle) * len;
      pts.push({ x: currX, y: currY });

      // Spawn realistic secondary hairline fracture forks off primary cracks
      if (s >= 1 && s < segments - 1 && Math.random() < 0.68) {
        const forkAngle = angle + (Math.random() < 0.5 ? -1 : 1) * (0.38 + Math.random() * 0.52);
        const forkSegs = 2 + Math.floor(Math.random() * 2);
        const forkPts: Point2D[] = [{ x: currX, y: currY }];
        let fx = currX;
        let fy = currY;
        let fa = forkAngle;
        const forkStep = (reach * (0.28 + Math.random() * 0.24)) / forkSegs;
        for (let fs = 0; fs < forkSegs; fs++) {
          fa += (Math.random() - 0.5) * 0.48;
          fx += Math.cos(fa) * forkStep;
          fy += Math.sin(fa) * forkStep;
          forkPts.push({ x: fx, y: fy });
        }
        branches.push({
          points: forkPts,
          bornMs: bornMs + 45 + s * 22,
          width: 0.75 + Math.random() * 0.9,
          isPrimary: false,
          heatDurationMs: 620,
        });
      }
    }

    branches.push({
      points: pts,
      bornMs,
      width: 1.4 + Math.random() * 1.9,
      isPrimary: true,
      heatDurationMs: 920,
    });
  }
  return branches;
}

export function DoomIntroMask({ onRevealComplete, autoStart = false }: DoomIntroMaskProps) {
  const [phase, setPhase] = useState<'masked' | 'cracking' | 'shattering'>('masked');
  const [countdownNum, setCountdownNum] = useState<number>(10);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onRevealCompleteRef = useRef(onRevealComplete);
  onRevealCompleteRef.current = onRevealComplete;

  const isRevealing = phase !== 'masked';

  const triggerReveal = useCallback(() => {
    setPhase((prev) => {
      if (prev !== 'masked') return prev;
      unlockAudioContext();
      startIntroCountdownRiser(INTRO_MASK_CRACK_DURATION_MS / 1000);
      setCountdownNum(10);
      return 'cracking';
    });
  }, []);

  // A remote ESP32 start automatically runs the same 10-second intro sequence.
  useEffect(() => {
    if (autoStart) {
      triggerReveal();
    }
  }, [autoStart, triggerReveal]);

  // Invisible keyboard shortcut (Space or Enter) when mask is visible (no visible Start button)
  useEffect(() => {
    if (phase !== 'masked') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        triggerReveal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, triggerReveal]);

  // Preload Dr. Doom mask image cleanly so Canvas shard slicing is instantaneous
  useEffect(() => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = DOOM_MASK_BG_SRC;
    imgRef.current = img;
  }, []);

  useEffect(() => {
    if (!isRevealing) return;

    let completedNormally = false;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      playCrackBombBlast(1.0, false);
      let sec = 10;
      const interval = window.setInterval(() => {
        sec -= 1;
        if (sec > 0) {
          setCountdownNum(sec);
          playIntroCountdownTick(sec);
          if (sec % 2 === 0 || sec <= 3) {
            playCrackBombBlast(sec <= 3 ? 1.25 : 0.95, false);
          }
        }
        if (sec <= 0) {
          window.clearInterval(interval);
          completedNormally = true;
          playIntroRevealImpact();
          onRevealCompleteRef.current();
        }
      }, 1000);
      return () => {
        window.clearInterval(interval);
        if (!completedNormally) {
          stopIntroCountdownAudio();
        }
      };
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
    const shards = generateRealisticShards(width, height, sourceBackdrop);
    const bombs = createBombSchedule();
    const activeBlasts: ActiveBlast[] = [];
    const craters: ImpactCrater[] = [];
    const cracks: CrackBranch[] = [];
    const sparks: Spark[] = [];
    const splinters: DebrisSplinter[] = [];
    const smokePuffs: SmokePuff[] = [];

    const startTime = performance.now();
    let prevNow = startTime;
    let shakeEnergy = 0;
    let flashAlpha = 0;
    let lastCountdownShown = 10;
    let enteredShatter = false;
    let revealImpactPlayed = false;
    let rafId = 0;

    const spawnSparks = (bx: number, by: number, count: number, power: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const speed = (5 + Math.random() * 17) * power;
        const roll = Math.random();
        const hue: Spark['hue'] =
          roll < 0.26 ? 'white' : roll < 0.58 ? 'gold' : roll < 0.84 ? 'amber' : 'ember';
        sparks.push({
          x: bx,
          y: by,
          prevX: bx,
          prevY: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: (1.4 + Math.random() * 2.8) * Math.min(1.4, power),
          life: 0,
          maxLife: 0.5 + Math.random() * 0.78,
          drag: 0.94 + Math.random() * 0.03,
          gravity: 0.14 + Math.random() * 0.12,
          hue,
        });
      }
    };

    const spawnDebrisSplinters = (bx: number, by: number, count: number, power: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (3 + Math.random() * 14) * power;
        const shades = ['#0C0F16', '#181D27', '#2B313F', '#4A4338', '#C8BEB0'];
        splinters.push({
          x: bx + (Math.random() - 0.5) * 18,
          y: by + (Math.random() - 0.5) * 18,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.5 * power,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.38,
          w: 3 + Math.random() * 10,
          h: 2 + Math.random() * 6,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.85,
          shade: shades[Math.floor(Math.random() * shades.length)],
          glint: Math.random() < 0.35,
        });
      }
    };

    const spawnSmoke = (bx: number, by: number, count: number, power: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.8 + Math.random() * 3.2) * power;
        smokePuffs.push({
          x: bx + (Math.random() - 0.5) * 24,
          y: by + (Math.random() - 0.5) * 24,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.5,
          radius: (18 + Math.random() * 24) * power,
          growRate: (1.2 + Math.random() * 1.4) * power,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.85,
          opacity: 0.24 + Math.random() * 0.18,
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
        completedNormally = true;
        ctx.clearRect(0, 0, width, height);
        if (!revealImpactPlayed) {
          revealImpactPlayed = true;
          playIntroRevealImpact();
        }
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

      // Fire scheduled cracking bombs across the 10 seconds — BOOM audio fires right on the blast itself!
      for (const bomb of bombs) {
        if (!bomb.fired && elapsed >= bomb.triggerMs) {
          bomb.fired = true;
          const bx = bomb.xRatio * width;
          const by = bomb.yRatio * height;
          shakeEnergy = Math.min(26, shakeEnergy + (bomb.isFinal ? 26 : 11 * bomb.power));
          flashAlpha = Math.max(flashAlpha, bomb.isFinal ? 0.85 : 0.26 * bomb.power);

          if (bomb.isFinal) {
            revealImpactPlayed = true;
            playIntroRevealImpact();
          } else {
            playCrackBombBlast(bomb.power, false);
          }

          activeBlasts.push({
            x: bx,
            y: by,
            startMs: elapsed,
            durationMs: bomb.isFinal ? 1320 : 680,
            maxRadius: bomb.isFinal
              ? Math.hypot(width, height) * 0.88
              : Math.min(width, height) * (0.24 + bomb.power * 0.13),
            power: bomb.power,
            isFinal: bomb.isFinal,
          });

          if (!bomb.isFinal) {
            craters.push({
              x: bx,
              y: by,
              bornMs: elapsed,
              radius: 14 + bomb.power * 18,
              rings: 2 + Math.floor(Math.random() * 2),
            });

            cracks.push(
              ...generateRealisticCracks(
                bx,
                by,
                elapsed,
                6 + Math.floor(bomb.power * 2),
                Math.min(width, height) * (0.22 + bomb.power * 0.14),
              ),
            );
          }

          spawnSparks(bx, by, bomb.isFinal ? 120 : 28, bomb.isFinal ? 1.55 : bomb.power);
          spawnDebrisSplinters(bx, by, bomb.isFinal ? 72 : 16, bomb.isFinal ? 1.6 : bomb.power);
          spawnSmoke(bx, by, bomb.isFinal ? 16 : 5, bomb.isFinal ? 1.8 : bomb.power);
        }
      }

      shakeEnergy *= Math.pow(0.84, stepFactor);
      flashAlpha *= Math.pow(0.76, stepFactor);
      const shakeX = shakeEnergy > 0.2 ? (Math.random() - 0.5) * shakeEnergy : 0;
      const shakeY = shakeEnergy > 0.2 ? (Math.random() - 0.5) * shakeEnergy : 0;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(shakeX, shakeY);

      const shatterStartMs = 8620;
      const shatterElapsed = Math.max(0, elapsed - shatterStartMs);
      const shatterT = Math.min(1, shatterElapsed / (INTRO_MASK_CRACK_DURATION_MS - shatterStartMs));
      const preCrackProgress = Math.min(1, elapsed / shatterStartMs);

      // 1. Blit realistic polygonal Dr. Doom shards with 3D perspective tumble, physical shadows & beveled edges
      for (const shard of shards) {
        if (!shard.tileCanvas) continue;
        const isCracked = elapsed >= shard.crackAtMs;
        let offsetX = 0;
        let offsetY = 0;
        let rot = 0;
        let scaleX = 1;
        let scaleY = 1;
        let shardAlpha = 1;
        let shadowOffset = 0;
        let specularFlash = 0;

        if (shatterElapsed > 0) {
          const flyStep = shatterElapsed / 16.67;
          const depthGrowth = 1 + shard.zSpeed * flyStep;
          offsetX = shard.vx * flyStep;
          // Realistic gravity arc
          offsetY = shard.vy * flyStep + (0.22 * shard.mass) * flyStep * flyStep;
          rot = shard.vRot * flyStep;

          // 3D tumbling foreshortening along X & Y axes
          const tiltX = shard.tiltPhase + shard.tiltXSpeed * flyStep;
          const tiltY = shard.tiltPhase * 0.7 + shard.tiltYSpeed * flyStep;
          scaleX = Math.max(0.28, Math.abs(Math.cos(tiltX))) * Math.min(1.38, depthGrowth);
          scaleY = Math.max(0.28, Math.abs(Math.cos(tiltY))) * Math.min(1.38, depthGrowth);
          specularFlash = Math.pow(Math.abs(Math.sin(tiltX * 1.5)), 6) * 0.45;
          shadowOffset = Math.min(34, flyStep * 0.85);
          shardAlpha = Math.max(0, 1 - Math.pow(shatterT, 1.45));
        } else if (isCracked) {
          const localCrack = Math.min(1, (elapsed - shard.crackAtMs) / 2000);
          const dirX = shard.cx - width * 0.5;
          const dirY = shard.cy - height * 0.48;
          const dist = Math.hypot(dirX, dirY) || 1;
          // Early central splinters visibly dislodge slightly before the main blast
          const earlyBoost = shard.breakEarly && preCrackProgress > 0.65 ? (preCrackProgress - 0.65) * 42 : 0;
          const spread = (1.1 + preCrackProgress * 9.5) * localCrack + earlyBoost;
          const tremble = Math.sin(elapsed * 0.055 + shard.jitterSeed) * (0.35 + shakeEnergy * 0.22);
          offsetX = (dirX / dist) * spread + tremble;
          offsetY = (dirY / dist) * spread + earlyBoost * 0.45 + tremble;
          rot = Math.sin(shard.jitterSeed) * (0.014 + earlyBoost * 0.002) * localCrack;
          scaleX = 1 - 0.008 * localCrack;
          scaleY = 1 - 0.008 * localCrack;
          shadowOffset = 2 + preCrackProgress * 8 * localCrack;
        }

        if (shardAlpha <= 0.01) continue;

        // Cast physical depth shadow behind loosened/flying shards
        if (shadowOffset > 1.5) {
          ctx.save();
          ctx.globalAlpha = shardAlpha * 0.42;
          ctx.translate(shard.cx + offsetX + shadowOffset * 0.6, shard.cy + offsetY + shadowOffset);
          ctx.rotate(rot);
          ctx.scale(scaleX, scaleY);
          ctx.beginPath();
          ctx.moveTo(shard.pts[0].x - shard.cx, shard.pts[0].y - shard.cy);
          for (let i = 1; i < shard.pts.length; i++) {
            ctx.lineTo(shard.pts[i].x - shard.cx, shard.pts[i].y - shard.cy);
          }
          ctx.closePath();
          ctx.fillStyle = '#020306';
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = shardAlpha;
        ctx.translate(shard.cx + offsetX, shard.cy + offsetY);
        ctx.rotate(rot);
        ctx.scale(scaleX, scaleY);
        ctx.drawImage(shard.tileCanvas, shard.minX - shard.cx, shard.minY - shard.cy);

        // Realistic physical fracture seam (dark fissure edge + crisp crystalline specular rim)
        if (isCracked || shatterElapsed > 0) {
          const edgeReveal =
            shatterElapsed > 0 ? shardAlpha : Math.min(1, (elapsed - shard.crackAtMs) / 380);
          ctx.beginPath();
          ctx.moveTo(shard.pts[0].x - shard.cx, shard.pts[0].y - shard.cy);
          for (let i = 1; i < shard.pts.length; i++) {
            ctx.lineTo(shard.pts[i].x - shard.cx, shard.pts[i].y - shard.cy);
          }
          ctx.closePath();

          // Specular light catch across tumbling shard face
          if (specularFlash > 0.03) {
            ctx.fillStyle = `rgba(255, 246, 228, ${(specularFlash * shardAlpha).toFixed(3)})`;
            ctx.fill();
          }

          // Deep dark fractured glass/stone thickness edge
          ctx.strokeStyle = `rgba(4, 6, 10, ${(edgeReveal * 0.92).toFixed(3)})`;
          ctx.lineWidth = shatterElapsed > 0 ? 3.2 : 2.6 + preCrackProgress * 1.4;
          ctx.stroke();

          // Sharp white-silver crystalline edge catching light (realistic glass/obsidian fracture)
          ctx.strokeStyle = `rgba(245, 238, 224, ${(edgeReveal * 0.62).toFixed(3)})`;
          ctx.lineWidth = shatterElapsed > 0 ? 1.3 : 1.0;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Realistic Spiderweb Impact Craters & Branching Fracture Cracks (dark fissures + cooling heat)
      if (shatterT < 0.3 && (cracks.length > 0 || craters.length > 0)) {
        const crackFade = shatterElapsed > 0 ? Math.max(0, 1 - shatterT / 0.3) : 1;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'miter';

        // Stress-ring spiderweb concentric circles around blast points
        for (const crater of craters) {
          const age = Math.max(0, elapsed - crater.bornMs);
          const grow = Math.min(1, age / 140);
          const heat = Math.max(0, 1 - age / 700);

          for (let r = 1; r <= crater.rings; r++) {
            const rad = crater.radius * (r / crater.rings) * grow;
            ctx.beginPath();
            ctx.arc(crater.x, crater.y, rad, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(5, 6, 10, ${(0.84 * crackFade).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.strokeStyle = `rgba(236, 232, 224, ${(0.48 * crackFade).toFixed(3)})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }

          // Crushed dark impact pit
          const pitGrad = ctx.createRadialGradient(
            crater.x,
            crater.y,
            0,
            crater.x,
            crater.y,
            crater.radius * 0.58 * grow,
          );
          pitGrad.addColorStop(0, `rgba(2, 3, 5, ${(0.92 * crackFade).toFixed(3)})`);
          pitGrad.addColorStop(0.65, `rgba(12, 14, 20, ${(0.45 * crackFade).toFixed(3)})`);
          pitGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = pitGrad;
          ctx.beginPath();
          ctx.arc(crater.x, crater.y, crater.radius * 0.58 * grow, 0, Math.PI * 2);
          ctx.fill();

          // Cooling scorch ember glow right inside fresh crater
          if (heat > 0.02) {
            const heatGrad = ctx.createRadialGradient(
              crater.x,
              crater.y,
              0,
              crater.x,
              crater.y,
              crater.radius * 1.15,
            );
            heatGrad.addColorStop(0, `rgba(255, 214, 130, ${(heat * 0.65 * crackFade).toFixed(3)})`);
            heatGrad.addColorStop(0.5, `rgba(235, 118, 32, ${(heat * 0.3 * crackFade).toFixed(3)})`);
            heatGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = heatGrad;
            ctx.beginPath();
            ctx.arc(crater.x, crater.y, crater.radius * 1.15, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Branching primary & hairline fracture cracks
        for (const c of cracks) {
          const age = Math.max(0, elapsed - c.bornMs);
          if (age < 0) continue;
          const grow = Math.min(1, age / (c.isPrimary ? 150 : 110));
          const heat = Math.max(0, 1 - age / c.heatDurationMs);
          const totalSegs = c.points.length - 1;
          const drawSegs = Math.max(1, Math.ceil(totalSegs * grow));

          ctx.beginPath();
          ctx.moveTo(c.points[0].x, c.points[0].y);
          for (let i = 1; i <= drawSegs; i++) {
            ctx.lineTo(c.points[i].x, c.points[i].y);
          }

          // 1) Deep dark physical crack void (looks genuinely split through solid surface)
          ctx.strokeStyle = `rgba(3, 4, 8, ${(0.92 * crackFade).toFixed(3)})`;
          ctx.lineWidth = c.width * 2.1;
          ctx.stroke();

          // 2) Crisp refractive glass highlight offset by 1px
          ctx.save();
          ctx.translate(1.1, -0.8);
          ctx.strokeStyle = `rgba(248, 244, 236, ${((c.isPrimary ? 0.62 : 0.42) * crackFade).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.65, c.width * 0.65);
          ctx.stroke();
          ctx.restore();

          // 3) Brief fiery impact stress glow that cools rapidly after blast
          if (heat > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(255, 178, 72, ${(heat * 0.68 * crackFade).toFixed(3)})`;
            ctx.lineWidth = c.width * 2.4;
            ctx.stroke();
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 3. Expanding Blast Smoke & Dust Clouds (grounded dark ash behind bright blast flash)
      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const s = smokePuffs[i];
        s.life += dtSec;
        if (s.life >= s.maxLife) {
          smokePuffs.splice(i, 1);
          continue;
        }
        s.x += s.vx * stepFactor;
        s.y += s.vy * stepFactor;
        s.vx *= Math.pow(0.95, stepFactor);
        s.vy *= Math.pow(0.95, stepFactor);
        s.radius += s.growRate * stepFactor;

        const ratio = 1 - s.life / s.maxLife;
        const alpha = s.opacity * ratio * ratio;
        const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radius);
        grad.addColorStop(0, `rgba(28, 26, 25, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(18, 17, 19, ${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Flying Solid Rock & Glass Micro-Splinters with Gravity & Specular Glint
      for (let i = splinters.length - 1; i >= 0; i--) {
        const d = splinters[i];
        d.life += dtSec;
        if (d.life >= d.maxLife) {
          splinters.splice(i, 1);
          continue;
        }
        d.vy += 0.34 * stepFactor;
        d.x += d.vx * stepFactor;
        d.y += d.vy * stepFactor;
        d.rot += d.vRot * stepFactor;

        const alpha = Math.max(0, 1 - Math.pow(d.life / d.maxLife, 1.8));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.fillStyle = d.shade;
        ctx.beginPath();
        ctx.moveTo(-d.w * 0.5, -d.h * 0.4);
        ctx.lineTo(d.w * 0.6, -d.h * 0.15);
        ctx.lineTo(d.w * 0.2, d.h * 0.55);
        ctx.lineTo(-d.w * 0.45, d.h * 0.3);
        ctx.closePath();
        ctx.fill();

        if (d.glint && Math.sin(d.rot * 2) > 0.4) {
          ctx.strokeStyle = 'rgba(255, 248, 232, 0.85)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Active Cracking Bomb Fireballs, Concussion Waves & Incandescent Sparks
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
        const rad = 14 + easeOutExpo(bt) * b.maxRadius;
        const alpha = Math.pow(1 - bt, 1.85);

        // Concussion fireball core
        const coreGrad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad * 0.58);
        coreGrad.addColorStop(0, `rgba(255, 254, 246, ${(alpha * 0.98).toFixed(3)})`);
        coreGrad.addColorStop(0.24, `rgba(255, 212, 118, ${(alpha * 0.82).toFixed(3)})`);
        coreGrad.addColorStop(0.55, `rgba(235, 114, 26, ${(alpha * 0.38).toFixed(3)})`);
        coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad * 0.58, 0, Math.PI * 2);
        ctx.fill();

        // Sharp atmospheric pressure shockwave ring
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 232, 192, ${(alpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, (b.isFinal ? 14 : 6.5) * (1 - bt * 0.76));
        ctx.stroke();
      }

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
        const alpha = Math.pow(lifeRatio, 1.15);
        const rgb =
          p.hue === 'white'
            ? '255, 252, 240'
            : p.hue === 'gold'
              ? '253, 218, 134'
              : p.hue === 'amber'
                ? '245, 148, 38'
                : '234, 88, 32';

        const tailX = p.prevX - p.vx * 1.4;
        const tailY = p.prevY - p.vy * 1.4;
        ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.9, p.size * lifeRatio);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 252, 244, ${(alpha * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.7, p.size * 0.5 * lifeRatio), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 6. Brief crisp white-amber concussion screen flash on heavy impacts
      if (flashAlpha > 0.015) {
        ctx.fillStyle = `rgba(255, 244, 218, ${(flashAlpha * 0.42).toFixed(3)})`;
        ctx.fillRect(-30, -30, width + 60, height + 60);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      if (!completedNormally) {
        stopIntroCountdownAudio();
      }
    };
  }, [isRevealing]);

  return (
    <div
      data-testid="doom-intro-mask"
      data-mask-stage={phase}
      data-intro-audio-active={isRevealing ? 'true' : 'false'}
      onPointerDown={() => unlockAudioContext()}
      className="fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* Initial Full-Screen Dr. Doom Mask Curtain (no Start button — triggered via ESP32 or Space/Enter) */}
      {phase === 'masked' && (
        <div className="relative flex h-full w-full flex-col justify-between bg-[#050609]">
          {/* Reference Dr. Doom Full-Bleed Mask Image */}
          <img
            src={DOOM_MASK_BG_SRC}
            alt="IGNITE 2.0 Dr. Doom Stage Mask"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />

          {/* Cinematic Formal Edge Vignette */}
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

          {/* Bottom-Center Event Title (no Start button) */}
          <div
            className="relative z-10 flex flex-col items-center text-center px-6"
            style={{ paddingBottom: 'clamp(36px, 7vh, 68px)' }}
          >
            <h1
              className="font-display font-bold tracking-[0.18em] text-white leading-none drop-shadow-[0_6px_26px_rgba(0,0,0,0.95)]"
              style={{ fontSize: 'clamp(2.6rem, 5.2vw, 4.8rem)' }}
            >
              {IGNITE_EVENT_INFO.name}
            </h1>
            <p className="mt-2.5 text-xs sm:text-sm tracking-[0.22em] uppercase text-[#E5C69F] drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
              8-Hour Innovation Challenge · {IGNITE_EVENT_INFO.date}
            </p>
          </div>
        </div>
      )}

      {/* 10-Second Realistic Cracking-Bomb Fracture & 3D Shatter Canvas */}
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
