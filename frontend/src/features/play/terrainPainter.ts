import type { Terrain } from '../../shared/api/types';
import { terrainAt, type TerrainMap } from '../../shared/game/board';
import { uiArt } from '../../shared/ui/art';

/**
 * Paints the whole battlefield as one continuous map (shared by the 2D board and the 3D ground texture):
 * a meadow with forest, sand, rock and water poured over it through soft irregular masks, so neighbouring
 * squares of the same terrain join up and there is no "tile" look. Drawn once per match.
 */
const CELL = 128;
/** Side of the painted map in pixels */
export const mapPx = (size: number) => CELL * size;

const BASE: Record<Terrain, string> = { plains: '#4c5a2c', forest: '#1f4a2a', sand: '#b58a4a', river: '#2b6c96', mountain: '#6d6a68' };
/** Paint order: ground level first, tall things last so their shadow falls on the rest. */
const LAYERS: { type: Terrain; scale: number; grow: number; shadow: number; edge?: string; tone?: string }[] = [
  { type: 'sand', scale: 0.8, grow: 0.09, shadow: 0, tone: 'brightness(0.88) saturate(0.78)' },
  { type: 'river', scale: 0.8, grow: 0.04, shadow: 0, edge: '#2a2113' },
  { type: 'mountain', scale: 0.4, grow: 0.05, shadow: 20 },
  { type: 'forest', scale: 0.5, grow: 0.07, shadow: 16, tone: 'brightness(1.65) saturate(1.1)' },
];

const images = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

const layer = (px: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  return c;
};

/** Deterministic noise, so the map looks the same on every redraw. */
const rnd = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function fillTexture(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, type: Terrain, scale: number, px: number) {
  if (!img) {
    ctx.fillStyle = BASE[type];
    ctx.fillRect(0, 0, px, px);
    return;
  }
  // Mirrored repeats hide the seam of textures that do not tile perfectly
  const s = CELL * 9 * scale; // the scales were tuned on a 9x9 map; the grain stays the same on any size
  for (let i = 0; i * s < px; i++)
    for (let j = 0; j * s < px; j++) {
      ctx.save();
      ctx.translate(i * s + (i % 2 ? s : 0), j * s + (j % 2 ? s : 0));
      ctx.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1);
      ctx.drawImage(img, 0, 0, s, s);
      ctx.restore();
    }
}

/** Mask of every square of one terrain, with wobbly borders that spill a little over the neighbours. */
function mask(cells: { col: number; row: number }[], grow: number, px: number): HTMLCanvasElement {
  const has = new Set(cells.map((c) => `${c.col},${c.row}`));
  const c = layer(px);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.filter = 'blur(5px)';
  ctx.beginPath();
  for (const { col, row } of cells) {
    const inset = CELL * 0.07;
    const l = has.has(`${col - 1},${row}`) ? 0 : inset;
    const r = has.has(`${col + 1},${row}`) ? 0 : inset;
    const t = has.has(`${col},${row - 1}`) ? 0 : inset;
    const b = has.has(`${col},${row + 1}`) ? 0 : inset;
    ctx.rect(col * CELL + l - 0.5, row * CELL + t - 0.5, CELL - l - r + 1, CELL - t - b + 1);
    for (let i = 0; i < 20; i++) {
      const seed = col * 97 + row * 57 + i * 13;
      const along = (i % 5) / 4;
      const side = Math.floor(i / 5);
      if ([l, r, t, b][side] === 0) continue;
      const u = inset + along * (CELL - inset * 2);
      const x = side === 0 ? inset : side === 1 ? CELL - inset : u;
      const y = side === 2 ? inset : side === 3 ? CELL - inset : u;
      const rad = CELL * (grow + rnd(seed) * 0.07);
      const cx = col * CELL + x;
      const cy = row * CELL + y;
      ctx.moveTo(cx + rad, cy);
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  return c;
}

export interface PaintedMap {
  canvas: HTMLCanvasElement;
  /** Mask of the water, for animated ripples */
  water: HTMLCanvasElement | null;
}

export async function paintTerrain(map: TerrainMap, flip: boolean, size: number): Promise<PaintedMap> {
  const px = mapPx(size);
  const types: Terrain[] = ['plains', 'forest', 'sand', 'river', 'mountain'];
  const imgs = Object.fromEntries(await Promise.all(types.map(async (t) => [t, await loadImage(uiArt(`ter-${t}`))]))) as Record<Terrain, HTMLImageElement | null>;
  const canvas = layer(px);
  const ctx = canvas.getContext('2d')!;
  fillTexture(ctx, imgs.plains, 'plains', 0.7, px);
  let water: HTMLCanvasElement | null = null;
  for (const { type, scale, grow, shadow, edge, tone } of LAYERS) {
    const cells: { col: number; row: number }[] = [];
    for (let row = 0; row < size; row++)
      for (let col = 0; col < size; col++) if (terrainAt(map, flip ? { x: size - 1 - col, y: size - 1 - row } : { x: col, y: row }) === type) cells.push({ col, row });
    if (!cells.length) continue;
    const m = mask(cells, grow, px);
    if (type === 'river') water = m;
    const tex = layer(px);
    const t = tex.getContext('2d')!;
    if (tone) t.filter = tone;
    fillTexture(t, imgs[type], type, scale, px);
    t.filter = 'none';
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(m, 0, 0);
    ctx.save();
    if (edge) {
      // Wet, dark bank around the water
      ctx.shadowColor = edge;
      ctx.shadowBlur = 14;
      ctx.drawImage(tex, 0, 0);
      ctx.drawImage(tex, 0, 0);
    }
    if (shadow) {
      ctx.shadowColor = 'rgb(4 6 14 / 0.85)';
      ctx.shadowBlur = shadow;
      ctx.shadowOffsetY = shadow * 0.45;
    }
    ctx.drawImage(tex, 0, 0);
    ctx.restore();
  }
  return { canvas, water };
}

/** Darkens the painted map so pieces stand out, and engraves the grid. Only for the flat (2D) board. */
export function engraveGrid(ctx: CanvasRenderingContext2D, size: number) {
  const px = mapPx(size);
  ctx.save();
  ctx.fillStyle = 'rgb(9 12 30 / 0.4)';
  ctx.fillRect(0, 0, px, px);
  const v = ctx.createRadialGradient(px / 2, px / 2, px * 0.3, px / 2, px / 2, px * 0.74);
  v.addColorStop(0, 'rgb(5 7 18 / 0)');
  v.addColorStop(1, 'rgb(5 7 18 / 0.6)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, px, px);
  for (let i = 1; i < size; i++) {
    for (const [offset, color, w] of [
      [0, 'rgb(3 5 12 / 0.55)', 3],
      [2, 'rgb(255 236 190 / 0.13)', 1.5],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(i * CELL + offset, 0);
      ctx.lineTo(i * CELL + offset, px);
      ctx.moveTo(0, i * CELL + offset);
      ctx.lineTo(px, i * CELL + offset);
      ctx.stroke();
    }
  }
  ctx.restore();
}
