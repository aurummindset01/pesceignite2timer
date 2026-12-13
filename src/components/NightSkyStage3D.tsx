import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface NightSkyStage3DProps {
  starDriftEnabled: boolean;
  pulseSignal: number;
  asteroidSignal?: number;
}

const _color = new THREE.Color();

function createStarSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.22, 'rgba(255, 250, 244, 0.92)');
    grad.addColorStop(0.5, 'rgba(220, 212, 200, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMeteorTrailTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Horizontal gradient: bright glowing asteroid head at x=0 tapering smoothly to transparent tail at x=width
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, 'rgba(255, 252, 248, 0.98)');
    grad.addColorStop(0.08, 'rgba(232, 218, 204, 0.82)');
    grad.addColorStop(0.28, 'rgba(182, 174, 198, 0.42)');
    grad.addColorStop(0.65, 'rgba(135, 130, 155, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    const vMask = ctx.createLinearGradient(0, 0, 0, height);
    vMask.addColorStop(0, 'rgba(0,0,0,0)');
    vMask.addColorStop(0.32, 'rgba(255,255,255,0.65)');
    vMask.addColorStop(0.5, 'rgba(255,255,255,1)');
    vMask.addColorStop(0.68, 'rgba(255,255,255,0.65)');
    vMask.addColorStop(1, 'rgba(0,0,0,0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = vMask;
    ctx.fillRect(0, 0, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAsteroidBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(0, 0, size, size);
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 65; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 3 + rand() * 11;
      const shade = Math.floor(40 + rand() * 150);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.65)`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface AsteroidEntity {
  group: THREE.Group;
  core: THREE.Mesh;
  trailMat: THREE.MeshBasicMaterial;
  comaMat: THREE.SpriteMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  startX: number;
  startY: number;
  z: number;
  speed: number;
  angle: number;
  spinX: number;
  spinY: number;
}

function buildAsteroidPool(
  count: number,
  trailTex: THREE.Texture,
  starTex: THREE.Texture,
  bumpTex: THREE.Texture,
): {
  pool: AsteroidEntity[];
  container: THREE.Group;
  dispose: () => void;
} {
  const container = new THREE.Group();
  const pool: AsteroidEntity[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Shared irregular rocky asteroid core geometry (composite sculpted rock, not bare sphere)
  const rockGeo = new THREE.IcosahedronGeometry(0.065, 1);
  const posAttr = rockGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const jitter = 0.78 + ((Math.sin(vx * 37 + vy * 23 + vz * 41) + 1) * 0.5) * 0.44;
    posAttr.setXYZ(i, vx * jitter, vy * jitter * 0.86, vz * jitter);
  }
  rockGeo.computeVertexNormals();
  geometries.push(rockGeo);

  // Shared trail plane anchored with leading edge at x=0 extending backward along +X
  const trailGeo = new THREE.PlaneGeometry(3.4, 0.22);
  trailGeo.translate(1.7, 0, 0);
  geometries.push(trailGeo);

  // Inner bright core streak plane
  const innerStreakGeo = new THREE.PlaneGeometry(1.9, 0.075);
  innerStreakGeo.translate(0.95, 0, 0.01);
  geometries.push(innerStreakGeo);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xc2b6a6,
    emissive: 0xe2c7a4,
    emissiveIntensity: 0.55,
    roughness: 0.78,
    metalness: 0.25,
    bumpMap: bumpTex,
    bumpScale: 0.03,
  });
  materials.push(rockMat);

  for (let i = 0; i < count; i++) {
    const group = new THREE.Group();
    group.visible = false;

    // Part 1: Faceted rocky asteroid body
    const core = new THREE.Mesh(rockGeo, rockMat);
    group.add(core);

    // Part 2: Bright heated leading coma halo
    const comaMat = new THREE.SpriteMaterial({
      map: starTex,
      color: 0xfff8f0,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    materials.push(comaMat);
    const coma = new THREE.Sprite(comaMat);
    coma.scale.set(0.42, 0.42, 1);
    group.add(coma);

    // Part 3: Tapered outer atmospheric glowing streak trail
    const trailMat = new THREE.MeshBasicMaterial({
      map: trailTex,
      color: 0xe6e8ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materials.push(trailMat);
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    group.add(trailMesh);

    // Part 4: Bright hot inner trail filament
    const innerMesh = new THREE.Mesh(innerStreakGeo, trailMat);
    group.add(innerMesh);

    container.add(group);
    pool.push({
      group,
      core,
      trailMat,
      comaMat,
      active: false,
      age: 0,
      maxAge: 2.4,
      startX: 0,
      startY: 0,
      z: -6,
      speed: 7,
      angle: Math.PI * 0.23, // Diagonal from top-right to bottom-left (~41 deg)
      spinX: 2.5,
      spinY: 3.1,
    });
  }

  return {
    pool,
    container,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function buildStarLayer(
  count: number,
  spreadX: number,
  spreadY: number,
  minZ: number,
  maxZ: number,
  size: number,
  opacity: number,
  spriteTex: THREE.Texture,
): { points: THREE.Points; geometry: THREE.BufferGeometry; material: THREE.PointsMaterial } {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  let seed = count * 7919 + Math.floor(size * 1000);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    positions[idx] = (rand() - 0.5) * spreadX;
    positions[idx + 1] = (rand() - 0.5) * spreadY;
    positions[idx + 2] = minZ + rand() * (maxZ - minZ);

    const tone = rand();
    if (tone < 0.72) {
      _color.setRGB(0.98, 0.98, 1.0);
    } else if (tone < 0.9) {
      _color.setRGB(0.96, 0.9, 0.82);
    } else {
      _color.setRGB(0.84, 0.89, 0.98);
    }
    const brightness = 0.58 + rand() * 0.42;
    colors[idx] = _color.r * brightness;
    colors[idx + 1] = _color.g * brightness;
    colors[idx + 2] = _color.b * brightness;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  return { points, geometry, material };
}

export function NightSkyStage3D({
  starDriftEnabled,
  pulseSignal,
  asteroidSignal = 0,
}: NightSkyStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({
    starDriftEnabled,
    pulseImpulse: 0,
    pendingShowerCount: 0,
  });

  useEffect(() => {
    propsRef.current.starDriftEnabled = starDriftEnabled;
  }, [starDriftEnabled]);

  useEffect(() => {
    if (pulseSignal > 0) {
      propsRef.current.pulseImpulse = 1.0;
      propsRef.current.pendingShowerCount += 2;
    }
  }, [pulseSignal]);

  useEffect(() => {
    if (asteroidSignal > 0) {
      propsRef.current.pendingShowerCount += 3;
    }
  }, [asteroidSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x050609, 1);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050609);
    scene.fog = new THREE.FogExp2(0x050609, 0.011);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(0, 0, 10.5);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const keyLight = new THREE.DirectionalLight(0xffe7c9, 2.0);
    keyLight.position.set(8, 7, 8);
    scene.add(keyLight);

    const hemiFill = new THREE.HemisphereLight(0xb8c7e0, 0x16120e, 0.7);
    scene.add(hemiFill);

    // Pure deep night sky with ONLY crisp multi-depth stars
    const starTex = createStarSpriteTexture();
    const nearStars = buildStarLayer(560, 38, 22, -28, -4, 0.25, 0.98, starTex);
    const farStars = buildStarLayer(1150, 62, 36, -64, -22, 0.14, 0.78, starTex);
    scene.add(nearStars.points);
    scene.add(farStars.points);

    // Periodic Realistic Falling Asteroids / Meteors (Top-Right -> Bottom-Left)
    const trailTex = createMeteorTrailTexture();
    const bumpTex = createAsteroidBumpTexture();
    const asteroids = buildAsteroidPool(9, trailTex, starTex, bumpTex);
    scene.add(asteroids.container);

    let spawnSeed = 9187;
    const nextRand = () => {
      spawnSeed = (spawnSeed * 16807) % 2147483647;
      return (spawnSeed - 1) / 2147483646;
    };

    const spawnAsteroid = (heroMode = false) => {
      const slot = asteroids.pool.find((a) => !a.active);
      if (!slot) return;

      const z = heroMode ? -4.5 : -5 - nextRand() * 11;
      const dist = camera.position.z - z;
      const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
      const visW = visH * camera.aspect;

      // Spawn along top-right quadrant edge and streak down-left
      const fromTopEdge = nextRand() > 0.35;
      if (fromTopEdge) {
        slot.startX = visW * (0.05 + nextRand() * 0.52);
        slot.startY = visH * (0.52 + nextRand() * 0.14);
      } else {
        slot.startX = visW * (0.52 + nextRand() * 0.12);
        slot.startY = visH * (0.08 + nextRand() * 0.42);
      }

      slot.z = z;
      slot.angle = 0.64 + (nextRand() - 0.5) * 0.12; // ~36–43 deg diagonal down-left
      slot.speed = heroMode ? 7.8 : 5.4 + nextRand() * 4.2;
      slot.maxAge = heroMode ? 2.5 : 1.7 + nextRand() * 1.3;
      slot.age = 0;
      slot.active = true;
      slot.spinX = 2 + nextRand() * 4;
      slot.spinY = 2 + nextRand() * 4;

      const scale = heroMode ? 1.15 : 0.45 + nextRand() * 0.58;
      slot.group.scale.set(scale, scale, scale);
      slot.group.position.set(slot.startX, slot.startY, slot.z);
      // Orient trail backward (+X rotated by angle points up-right behind motion vector)
      slot.group.rotation.set(0, 0, slot.angle);

      // Subtle authentic atmospheric tint: crisp ivory-white, pale ice-silver, warm champagne
      const tintPick = nextRand();
      if (tintPick < 0.5) {
        slot.trailMat.color.setHex(0xeef2ff);
      } else if (tintPick < 0.8) {
        slot.trailMat.color.setHex(0xfff3e0);
      } else {
        slot.trailMat.color.setHex(0xd6deff);
      }

      slot.trailMat.opacity = 0;
      slot.comaMat.opacity = 0;
      slot.group.visible = true;
    };

    // Schedule periodic meteor waves instead of continuous falling asteroids:
    // Brief staggered wave of 3 asteroids every ~14 seconds, separated by calm pure-starry sky periods
    const WAVE_INTERVAL_SEC = 14.0;
    const WAVE_STAGGER_SEC = 0.48;
    let waveRemainingInBurst = 3;
    let burstStaggerTimer = 0.4; // First wave begins briefly after load so viewer sees the effect
    let nextWaveCooldown = WAVE_INTERVAL_SEC;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let contextLost = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
      lastTime = performance.now();
      tick();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 1);
        const h = Math.max(Math.floor(entry.contentRect.height), 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let currentPulse = 0;

    function tick() {
      if (disposed || contextLost) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const { starDriftEnabled: driftOn } = propsRef.current;

      propsRef.current.pulseImpulse = THREE.MathUtils.damp(propsRef.current.pulseImpulse, 0, 2.2, dt);
      currentPulse = THREE.MathUtils.damp(currentPulse, propsRef.current.pulseImpulse, 6.0, dt);

      if (!prefersReducedMotion) {
        elapsed += dt;

        // Subtle continuous deep-space star drift
        if (driftOn) {
          const driftFactor = 1 + currentPulse * 2.0;
          nearStars.points.rotation.z += dt * 0.0075 * driftFactor;
          nearStars.points.rotation.y += dt * 0.0032 * driftFactor;
          farStars.points.rotation.z -= dt * 0.0038 * driftFactor;
          farStars.points.rotation.x = Math.sin(elapsed * 0.07) * 0.02;
        }

        // Periodic asteroid wave scheduler (distinct time-period bursts, NOT continuous)
        if (propsRef.current.pendingShowerCount > 0) {
          waveRemainingInBurst += propsRef.current.pendingShowerCount;
          propsRef.current.pendingShowerCount = 0;
          burstStaggerTimer = 0.15;
        }

        if (waveRemainingInBurst > 0) {
          burstStaggerTimer -= dt;
          if (burstStaggerTimer <= 0) {
            spawnAsteroid(waveRemainingInBurst === 2);
            waveRemainingInBurst -= 1;
            burstStaggerTimer = WAVE_STAGGER_SEC + nextRand() * 0.25;
            if (waveRemainingInBurst === 0) {
              nextWaveCooldown = WAVE_INTERVAL_SEC + nextRand() * 4.0;
            }
          }
        } else {
          nextWaveCooldown -= dt;
          if (nextWaveCooldown <= 0) {
            waveRemainingInBurst = 2 + (nextRand() > 0.45 ? 1 : 0);
            burstStaggerTimer = 0.05;
          }
        }

        // Advance active falling asteroids
        for (let i = 0; i < asteroids.pool.length; i++) {
          const a = asteroids.pool[i];
          if (!a.active) continue;
          a.age += dt;
          const progress = a.age / a.maxAge;
          if (progress >= 1) {
            a.active = false;
            a.group.visible = false;
            continue;
          }

          const distTraveled = a.age * a.speed;
          const dx = -Math.cos(a.angle) * distTraveled;
          const dy = -Math.sin(a.angle) * distTraveled;
          a.group.position.set(a.startX + dx, a.startY + dy, a.z);
          a.core.rotation.x += dt * a.spinX;
          a.core.rotation.y += dt * a.spinY;

          // Smooth fade-in and atmospheric burn-out envelope
          const fadeIn = Math.min(progress / 0.14, 1);
          const fadeOut = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;
          const alpha = fadeIn * fadeOut;
          a.trailMat.opacity = alpha * 0.88;
          a.comaMat.opacity = alpha * 0.96;
        }
      }

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      asteroids.dispose();
      nearStars.geometry.dispose();
      nearStars.material.dispose();
      farStars.geometry.dispose();
      farStars.material.dispose();
      starTex.dispose();
      trailTex.dispose();
      bumpTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="threejs-night-sky"
      aria-hidden="true"
      className="fixed inset-0 h-full w-full pointer-events-none z-0"
    />
  );
}
