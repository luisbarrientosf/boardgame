import * as THREE from 'three';
import type { Card } from '../../../shared/api/types';
import { cardThumb } from '../../../shared/ui/art';
import { COLOR_META } from '../../../shared/ui/theme';
import { loadImage } from '../terrainPainter';

export const TEAM = {
  ally: { rim: '#4aa9e0', glow: '#59c7ff', dark: '#123a5c' },
  foe: { rim: '#d8402f', glow: '#ff5d55', dark: '#571110' },
};

const canvasTexture = (size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

const artCache = new Map<string, THREE.CanvasTexture>();
/** Round painting for a token's face: the card's illustration with an inner vignette (its glyph until it loads). */
export function artTexture(card: Card): THREE.CanvasTexture {
  const cached = artCache.get(card.code);
  if (cached) return cached;
  const realm = COLOR_META[card.colors[0] ?? 'W'];
  const vignette = (ctx: CanvasRenderingContext2D, s: number) => {
    const v = ctx.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.52);
    v.addColorStop(0, 'rgb(4 6 14 / 0)');
    v.addColorStop(1, 'rgb(4 6 14 / 0.75)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, s, s);
  };
  const tex = canvasTexture(320, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s * 0.4, 10, s / 2, s / 2, s / 2);
    g.addColorStop(0, realm.glow);
    g.addColorStop(1, '#0a0d18');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.font = `${s * 0.5}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.art, s / 2, s * 0.54);
    vignette(ctx, s);
  });
  tex.anisotropy = 8;
  void loadImage(cardThumb(card.code)).then((img) => {
    if (!img) return;
    const s = 320;
    const ctx = (tex.image as HTMLCanvasElement).getContext('2d')!;
    // Same framing as the 2D token: cover, looking at the upper part of the painting
    const side = Math.min(img.width, img.height) * 0.9;
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) * 0.2, side, side, 0, 0, s, s);
    vignette(ctx, s);
    tex.needsUpdate = true;
  });
  artCache.set(card.code, tex);
  return tex;
}

/** Soft round glow for additive sprites and light pools */
export const glowTexture = canvasTexture(128, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgb(255 255 255 / 1)');
  g.addColorStop(0.25, 'rgb(255 255 255 / 0.5)');
  g.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
});

/** Square highlight: bright rim that fades to the centre */
export const squareTexture = canvasTexture(128, (ctx, s) => {
  ctx.fillStyle = 'rgb(255 255 255 / 0.34)';
  ctx.beginPath();
  ctx.roundRect(5, 5, s - 10, s - 10, 14);
  ctx.fill();
  ctx.filter = 'blur(5px)';
  ctx.strokeStyle = 'rgb(255 255 255 / 0.85)';
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.filter = 'none';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
});
