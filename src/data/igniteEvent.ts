import type { PeriodicEffectType } from '../utils/timerLogic';

export interface PartnerLogo {
  id: string;
  name: string;
  role: string;
  src: string;
  scaleClass?: string;
}

export interface EffectSpec {
  id: string;
  type: PeriodicEffectType | 'automated_motion';
  title: string;
  cadence: string;
  visualBehavior: string;
  howItWorks: string;
}

export const COLLEGE_HEADER_SRC = '/assets/logos/college-header.png';
export const PES_NEXT_LOGO_SRC = '/assets/logos/pesnext.png';
export const DR_DOOM_SRC = '/assets/logos/dr-doom-cute.png';
export const IGNITE_LOGO_SRC = '/assets/logos/ignite-2-logo.png';
export const DOOM_MASK_BG_SRC = '/assets/aistudio/image_220209fa.png';

export const IGNITE_EVENT_INFO = {
  name: 'IGNITE 2.0',
  date: '14 December 2026',
  venue: 'AICTE IDEA Lab, PESCE, Mandya',
  timeWindow: '8:00 AM – 6:30 PM',
  host: 'P.E.S. College of Engineering, Mandya',
};

export const PARTNER_LOGOS: PartnerLogo[] = [
  {
    id: 'pesce',
    name: 'P.E.S. College of Engineering',
    role: 'Host Institution · Mandya',
    src: '/assets/logos/pesce.png',
    scaleClass: 'h-9 sm:h-10 md:h-11',
  },
  {
    id: 'pesnext',
    name: 'PES NEXT',
    role: 'Innovation & Incubation Centre',
    src: '/assets/logos/pesnext.png',
    scaleClass: 'h-7 sm:h-8 md:h-9',
  },
  {
    id: 'inunity',
    name: 'inunity',
    role: 'Innovation for Community',
    src: '/assets/logos/inunity.png',
    scaleClass: 'h-7 sm:h-8 md:h-9',
  },
  {
    id: 'iic-pesce',
    name: 'IIC-PESCE',
    role: "Institution's Innovation Council",
    src: '/assets/logos/iic-pesce.png?v=2',
    scaleClass: 'h-9 sm:h-10 md:h-11',
  },
  {
    id: 'nain',
    name: 'NAIN',
    role: 'New Age Incubation Network',
    src: '/assets/logos/nain.png',
    scaleClass: 'h-8 sm:h-9 md:h-10',
  },
  {
    id: 'iiitb',
    name: 'IIIT Bangalore',
    role: 'International Institute of Information Technology',
    src: '/assets/logos/iiitb.png',
    scaleClass: 'h-8 sm:h-9 md:h-10',
  },
  {
    id: 'ennovate',
    name: '.ennovate',
    role: 'Innovation Partner',
    src: '/assets/logos/ennovate.png',
    scaleClass: 'h-6 sm:h-7 md:h-8',
  },
];

export const EFFECTS_CATALOG: EffectSpec[] = [
  {
    id: 'asteroids-starfield',
    type: 'automated_motion',
    title: '01. Deep-Space Starfield & Periodic Falling Asteroids',
    cadence: 'Continuous Stars · Asteroids every 2.5–4.5s',
    visualBehavior:
      'Full-screen obsidian night sky populated exclusively with crisp drifting stars while small realistic rocky asteroids with glowing atmospheric tails streak periodically from the top-right corner down to the bottom-left.',
    howItWorks:
      'Built in Three.js with dual parallax star buffers and a pool of composite 3D asteroids (faceted displaced rock cores, bright heated comas, and custom-textured tapered luminous trails) spawned at periodic intervals across depth planes.',
  },
  {
    id: 'tilted-reactor-moon',
    type: 'automated_motion',
    title: '02. Tilted Planetary Arc Reactor Analog Clock',
    cadence: 'Live Local Time · Continuous 3D Levitation',
    visualBehavior:
      'Positions the Arc Reactor toward the upper-left corner tilted in realistic 3D perspective like a celestial moon in space, with soft crescent shading and live Hour, Minute, and Sweep Second hands plus a bold digital Local Time readout.',
    howItWorks:
      'Applies 3D CSS perspective tilt, feathered radial blending into the starfield, directional crescent terminator shading, and real-time sub-second hand angle computation directly on the tilted plane.',
  },
  {
    id: 'flip-countdown',
    type: 'specular_shine',
    title: '03. Split-Flap Mechanical Flip Countdown & Shine Sweep',
    cadence: 'Per-Digit Instant Flip · Shine Sweep every 9s',
    visualBehavior:
      'Individual mechanical flip-clock tiles display Hours, Minutes, Seconds, and Milliseconds, flipping one digit at a time as each numeral changes, paired with an automated diagonal specular light sweep.',
    howItWorks:
      'Each digit slot tracks previous vs. current value independently and triggers a GPU-accelerated 3D top-fold / bottom-unfold CSS transform only when its own character changes, avoiding layout jitter.',
  },
  {
    id: 'doom-level-bar',
    type: 'hourly_resonance',
    title: '04. Dr. Doom Rope-Pull Completion Level Bar',
    cadence: 'Continuous Progress (0% → 100%)',
    visualBehavior:
      'A horizontal completion bar tracks the 8-hour sprint while Dr. Doom stands anchored at the right corner gripping a taut braided bronze rope, visibly dragging the completion level forward as the timer counts down.',
    howItWorks:
      'Maps elapsed sprint progress directly to bar fill width and dynamic rope span between the leading completion clasp and Dr. Doom’s armored gauntlet, adding rhythmic heave motion while the timer is active.',
  },
  {
    id: 'organisers-carousel',
    type: 'logo_slide',
    title: '05. Full-Color Organisers Logo Slide Carousel',
    cadence: 'Automated Slide Every 4.8 Seconds',
    visualBehavior:
      'All seven color-preserved, background-removed institutional and organiser marks from the IGNITE 2.0 PDF (including PESCE, PES NEXT, inunity, IIC-PESCE, NAIN, IIIT-B, and .ennovate) glide cleanly across the enlarged bottom organiser space.',
    howItWorks:
      'Each emblem was isolated at 300 DPI preserving saturated institutional colors while removing white paper backgrounds, cycled smoothly with cubic-bezier slide transitions.',
  },
];
