import type { DiceSkinId } from '../api/types';
import { t } from '../i18n';

/** Random source seeded per face, so a die always looks the same. */
export type Rnd = () => number;
export const seeded = (seed: number): Rnd => {
  let s = (seed * 7919 + 13) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

type Paint = (ctx: CanvasRenderingContext2D, size: number, rnd: Rnd) => void;

export interface DiceSkin {
  name: string;
  /** Painted material of the faces */
  paint: Paint;
  /** Light that comes out of the material (cracks, stars): drawn on black */
  glowPaint?: Paint;
  /** Color of the sparks, the halo and the light of the material */
  glow: string;
  /** Numbers and frame: light, middle and dark tone. Metal unless `matteInk` */
  ink: [string, string, string];
  matteInk?: boolean;
  /** Outline of the numbers, so they read on any material */
  outline: string;
  body: { roughness: number; metalness: number; clearcoat: number };
  /** Rounded edges of the die */
  edge: { color: string; metalness: number; roughness: number };
}

const GOLD: DiceSkin['ink'] = ['#fff3c9', '#ecbf62', '#94631c'];
const SILVER: DiceSkin['ink'] = ['#ffffff', '#c3d3e4', '#5f7388'];
const GOLD_EDGE = { color: '#e0ac4e', metalness: 1, roughness: 0.24 };

const radial = (ctx: CanvasRenderingContext2D, s: number, stops: string[]) => {
  const g = ctx.createRadialGradient(s * 0.4, s * 0.34, s * 0.04, s / 2, s / 2, s * 0.78);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
};

/** Wandering strokes, like the veins of marble or jade */
const veins = (ctx: CanvasRenderingContext2D, s: number, rnd: Rnd, color: string, count: number, width: number) => {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = rnd() * s;
    let y = rnd() * s;
    let a = rnd() * Math.PI * 2;
    for (let k = 0; k < 14; k++) {
      ctx.globalAlpha = 0.15 + rnd() * 0.6;
      ctx.lineWidth = s * width * (0.3 + rnd());
      ctx.beginPath();
      ctx.moveTo(x, y);
      a += (rnd() - 0.5) * 1.3;
      x += Math.cos(a) * s * 0.075;
      y += Math.sin(a) * s * 0.075;
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
};

const clouds = (ctx: CanvasRenderingContext2D, s: number, rnd: Rnd, colors: string[], count: number) => {
  for (let i = 0; i < count; i++) {
    const [x, y, r] = [rnd() * s, rnd() * s, s * (0.12 + rnd() * 0.3)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colors[i % colors.length]);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.35 + rnd() * 0.3;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  ctx.globalAlpha = 1;
};

/** Broken plates (Voronoi): `color` fills the cracks between them, softly or sharply */
const cracks = (ctx: CanvasRenderingContext2D, s: number, rnd: Rnd, [r, g, b]: [number, number, number], cells: number, width: number) => {
  const n = 96;
  const points = Array.from({ length: cells }, () => [rnd() * n, rnd() * n]);
  const small = document.createElement('canvas');
  small.width = small.height = n;
  const c = small.getContext('2d')!;
  const data = c.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let first = 1e9;
      let second = 1e9;
      for (const [px, py] of points) {
        const d = Math.hypot(px - x, py - y);
        if (d < first) [first, second] = [d, first];
        else if (d < second) second = d;
      }
      const k = Math.max(0, 1 - (second - first) / (n * width));
      data.data.set([r, g + (255 - g) * k ** 6 * 0.45, b, 255 * k * k], (y * n + x) * 4);
    }
  c.putImageData(data, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, s, s);
};

/** Cooled rock in the middle of the face, so the number is not lost among the cracks */
const crust = (ctx: CanvasRenderingContext2D, s: number) => {
  const g = ctx.createRadialGradient(s / 2, s * 0.54, s * 0.1, s / 2, s * 0.54, s * 0.3);
  g.addColorStop(0, 'rgb(14 8 7 / 0.92)');
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
};

const stars = (ctx: CanvasRenderingContext2D, s: number, rnd: Rnd) => {
  for (let i = 0; i < 46; i++) {
    const [x, y, r] = [rnd() * s, rnd() * s, s * (0.003 + rnd() ** 4 * 0.016)];
    ctx.fillStyle = ['#ffffff', '#bfe0ff', '#ffd9f4'][i % 3];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
};

const petals = (ctx: CanvasRenderingContext2D, s: number, rnd: Rnd) => {
  for (let i = 0; i < 11; i++) {
    ctx.save();
    ctx.translate(rnd() * s, rnd() * s);
    ctx.rotate(rnd() * 7);
    const k = s * (0.05 + rnd() * 0.05);
    ctx.globalAlpha = 0.45 + rnd() * 0.5;
    ctx.fillStyle = ['#fff0f6', '#ffc4dc', '#ff9cc4'][i % 3];
    ctx.beginPath();
    ctx.moveTo(0, -k);
    ctx.bezierCurveTo(k, -k * 0.7, k * 0.8, k * 0.7, 0, k);
    ctx.bezierCurveTo(-k * 0.8, k * 0.7, -k, -k * 0.7, 0, -k);
    ctx.fill();
    ctx.restore();
  }
};

/** Lacquer over a faint engraved star, in the color of each side */
const lacquer =
  (...tones: string[]): Paint =>
  (ctx, s) => {
    radial(ctx, s, tones);
    ctx.strokeStyle = 'rgb(255 255 255 / 0.1)';
    ctx.lineWidth = s * 0.008;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse(s / 2, s / 2, s * 0.46, s * 0.12, (i * Math.PI) / 12, 0, 7);
      ctx.stroke();
    }
  };

const nexus = (glow: string, ...tones: string[]): Omit<DiceSkin, 'name'> => ({
  paint: lacquer(...tones),
  glow,
  ink: GOLD,
  outline: 'rgb(5 6 12 / 0.85)',
  body: { roughness: 0.26, metalness: 0.1, clearcoat: 1 },
  edge: GOLD_EDGE,
});

/** Your lacquer is blue and the rival's is red; every other skin looks the same on both sides. */
export type DiceLook = DiceSkinId | 'nexus-foe';
export const lookOf = (skin: DiceSkinId | undefined, mine: boolean): DiceLook => (!skin || skin === 'nexus' ? (mine ? 'nexus' : 'nexus-foe') : skin);

export const DICE_SKINS: Record<DiceLook, DiceSkin> = {
  nexus: { get name() { return t('Nexus lacquer'); }, ...nexus('#59c7ff', '#4fb2ee', '#1c5f9c', '#0a2544') },
  'nexus-foe': { get name() { return t('Nexus lacquer'); }, ...nexus('#ff5d55', '#ee6650', '#a3271c', '#430c0b') },
  obsidian: {
    get name() { return t('Obsidian'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#3a3b47', '#17171f', '#07070b']);
      veins(ctx, s, rnd, '#e7b65a', 4, 0.012);
    },
    glow: '#ffcf70',
    ink: GOLD,
    outline: 'rgb(0 0 0 / 0.9)',
    body: { roughness: 0.14, metalness: 0.25, clearcoat: 1 },
    edge: { color: '#1b1b24', metalness: 0.5, roughness: 0.16 },
  },
  ivory: {
    get name() { return t('Old ivory'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#fffaf0', '#f0e2c4', '#cdb186']);
      veins(ctx, s, rnd, '#a98a5a', 5, 0.006);
    },
    glow: '#ffe9b8',
    ink: ['#7c3a1c', '#4f2110', '#2a0f06'],
    matteInk: true,
    outline: 'rgb(255 248 230 / 0.75)',
    body: { roughness: 0.42, metalness: 0, clearcoat: 0.5 },
    edge: { color: '#e9d7b2', metalness: 0, roughness: 0.4 },
  },
  jade: {
    get name() { return t('Imperial jade'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#7fe0ac', '#2a9468', '#0c4632']);
      clouds(ctx, s, rnd, ['#b9f5d2', '#0e5a3e'], 7);
      veins(ctx, s, rnd, '#d5ffe6', 4, 0.008);
    },
    glow: '#6ff0b0',
    ink: GOLD,
    outline: 'rgb(3 28 18 / 0.85)',
    body: { roughness: 0.22, metalness: 0, clearcoat: 1 },
    edge: { color: '#2fa374', metalness: 0, roughness: 0.2 },
  },
  lava: {
    get name() { return t('Living lava'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#4a3732', '#241815', '#100908']);
      cracks(ctx, s, rnd, [255, 84, 16], 12, 0.075);
      crust(ctx, s);
    },
    glowPaint: (ctx, s, rnd) => {
      cracks(ctx, s, rnd, [255, 66, 6], 12, 0.075);
      crust(ctx, s);
    },
    glow: '#ff7a2c',
    ink: ['#fffbe0', '#ffd23e', '#ff8a1f'],
    outline: 'rgb(24 6 2 / 0.95)',
    body: { roughness: 0.68, metalness: 0.1, clearcoat: 0.15 },
    edge: { color: '#2b1c18', metalness: 0.2, roughness: 0.6 },
  },
  frost: {
    get name() { return t('Eternal ice'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#f2fcff', '#9fd9f3', '#3f8fc4']);
      cracks(ctx, s, rnd, [255, 255, 255], 9, 0.05);
      clouds(ctx, s, rnd, ['#ffffff', '#5fb4e4'], 5);
    },
    glowPaint: (ctx, s, rnd) => {
      ctx.globalAlpha = 0.35;
      cracks(ctx, s, rnd, [120, 210, 255], 9, 0.05);
      ctx.globalAlpha = 1;
    },
    glow: '#a8ecff',
    ink: ['#1d5c94', '#0e3b68', '#061d3a'],
    outline: 'rgb(240 252 255 / 0.85)',
    body: { roughness: 0.08, metalness: 0, clearcoat: 1 },
    edge: { color: '#cdf1ff', metalness: 0.1, roughness: 0.06 },
  },
  sakura: {
    get name() { return t('Sakura'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#f58db8', '#c43f7e', '#64164a']);
      petals(ctx, s, rnd);
    },
    glow: '#ff9cc8',
    ink: ['#ffffff', '#fff0f6', '#ffd0e2'],
    matteInk: true,
    outline: 'rgb(70 8 44 / 0.9)',
    body: { roughness: 0.24, metalness: 0, clearcoat: 1 },
    edge: { color: '#ffc0d9', metalness: 0.55, roughness: 0.22 },
  },
  cosmos: {
    get name() { return t('Cosmos'); },
    paint: (ctx, s, rnd) => {
      radial(ctx, s, ['#2b2770', '#14113f', '#070618']);
      clouds(ctx, s, rnd, ['#a24be0', '#2f7bea', '#e0559c'], 6);
      stars(ctx, s, rnd);
    },
    glowPaint: (ctx, s, rnd) => {
      // Same sequence as `paint`, so the light falls on the same stars
      for (let i = 0; i < 6 * 4; i++) rnd();
      stars(ctx, s, rnd);
    },
    glow: '#b79bff',
    ink: SILVER,
    outline: 'rgb(6 4 24 / 0.9)',
    body: { roughness: 0.12, metalness: 0.15, clearcoat: 1 },
    edge: { color: '#b9c6e6', metalness: 1, roughness: 0.2 },
  },
};
