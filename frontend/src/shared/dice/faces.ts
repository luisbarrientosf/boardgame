import { DICE_SKINS, seeded, type DiceLook } from './skins';

/** Outline of a face inside its square cell, in 0..1 (y down). It matches the geometry of `die.ts`. */
export type FaceShape = 'triangle' | 'square' | 'round';
export const shapeOf = (sides: number): FaceShape => (sides === 2 ? 'round' : sides === 6 ? 'square' : 'triangle');

/** Corners at the edge of the cell's inscribed circle: triangles point up, squares stand on a side */
export const cornersOf = (shape: Exclude<FaceShape, 'round'>): [number, number][] =>
  (shape === 'triangle' ? [-90, 30, 150] : [-135, -45, 45, 135]).map((deg) => [0.5 + Math.cos((deg * Math.PI) / 180) / 2, 0.5 + Math.sin((deg * Math.PI) / 180) / 2]);

const NUMBER_SIZE: Record<FaceShape, number> = { triangle: 0.36, square: 0.44, round: 0.52 };

function outline(ctx: CanvasRenderingContext2D, shape: FaceShape, s: number, inset: number) {
  ctx.beginPath();
  if (shape === 'round') return ctx.arc(s / 2, s / 2, (s / 2) * inset, 0, 7);
  cornersOf(shape).forEach(([x, y], i) => {
    const px = (0.5 + (x - 0.5) * inset) * s;
    const py = (0.5 + (y - 0.5) * inset) * s;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.closePath();
}

/** Frame, corner studs and number of a face, in one flat color or with the metal of the skin. */
function engrave(ctx: CanvasRenderingContext2D, value: number, shape: FaceShape, s: number, fill: string | CanvasGradient, edge?: string) {
  ctx.strokeStyle = fill;
  ctx.fillStyle = fill;
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.016;
  outline(ctx, shape, s, 0.86);
  ctx.stroke();
  ctx.lineWidth = s * 0.006;
  outline(ctx, shape, s, 0.77);
  ctx.stroke();
  if (shape !== 'round')
    for (const [x, y] of cornersOf(shape)) {
      const [px, py] = [(0.5 + (x - 0.5) * 0.7) * s, (0.5 + (y - 0.5) * 0.7) * s];
      ctx.beginPath();
      ctx.moveTo(px, py - s * 0.024);
      ctx.lineTo(px + s * 0.024, py);
      ctx.lineTo(px, py + s * 0.024);
      ctx.lineTo(px - s * 0.024, py);
      ctx.fill();
    }
  const size = NUMBER_SIZE[shape] * s;
  const y = s * (shape === 'triangle' ? 0.545 : 0.525);
  ctx.font = `900 ${size}px "Cinzel Variable", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = s * 0.06;
    ctx.strokeText(String(value), s / 2, y);
  }
  ctx.fillText(String(value), s / 2, y);
  // Tells a 6 from a 9
  if (value === 6) ctx.fillRect(s * 0.42, y + size * 0.36, s * 0.16, s * 0.02);
}

/** Paints a whole face (material, engraved frame and number) at the canvas origin. */
export function paintFace(ctx: CanvasRenderingContext2D, look: DiceLook, value: number, shape: FaceShape, s: number) {
  const skin = DICE_SKINS[look];
  ctx.save();
  skin.paint(ctx, s, seeded(value));
  // Darker towards the edges: the face looks slightly domed
  const shade = ctx.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s * 0.55);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(1, 'rgb(0 0 0 / 0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, s, s);
  const metal = ctx.createLinearGradient(0, s * 0.2, s * 0.25, s * 0.85);
  skin.ink.forEach((c, i) => metal.addColorStop([0.1, 0.55, 1][i], c));
  engrave(ctx, value, shape, s, metal, skin.outline);
  ctx.restore();
}

/** Height (dark = carved) and surface (green = roughness, blue = metal) of the same face, for the 3D material. */
export function paintFaceMaps(height: CanvasRenderingContext2D, surface: CanvasRenderingContext2D, light: CanvasRenderingContext2D, look: DiceLook, value: number, shape: FaceShape, s: number) {
  const skin = DICE_SKINS[look];
  const channel = (n: number) => Math.round(n * 255);
  height.fillStyle = '#fff';
  height.fillRect(0, 0, s, s);
  engrave(height, value, shape, s, '#444');
  surface.fillStyle = `rgb(0 ${channel(skin.body.roughness)} ${channel(skin.body.metalness)})`;
  surface.fillRect(0, 0, s, s);
  engrave(surface, value, shape, s, skin.matteInk ? 'rgb(0 130 0)' : 'rgb(0 80 150)');
  light.fillStyle = '#000';
  light.fillRect(0, 0, s, s);
  light.save();
  skin.glowPaint?.(light, s, seeded(value));
  light.restore();
  // The numbers keep a little light of their own, so they read in the shade
  light.globalAlpha = skin.matteInk ? 0.15 : 0.5;
  engrave(light, value, shape, s, skin.ink[1], '#000');
  light.globalAlpha = 1;
}

const images = new Map<string, string>();
/** The face as an image with its outline cut out, for flat dice (tray of the side panel). */
export function faceImage(look: DiceLook, sides: number, value: number): string {
  const id = `${look}|${sides}|${value}`;
  const cached = images.get(id);
  if (cached) return cached;
  const s = 144;
  const shape = shapeOf(sides);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  // Rounded corners: the outline is filled and stroked, then the face is painted only over it
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.1;
  outline(ctx, shape, s, 0.88);
  ctx.fill();
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-atop';
  const face = document.createElement('canvas');
  face.width = face.height = s;
  paintFace(face.getContext('2d')!, look, value, shape, s);
  ctx.drawImage(face, 0, 0);
  ctx.strokeStyle = DICE_SKINS[look].edge.color;
  ctx.lineWidth = s * 0.05;
  outline(ctx, shape, s, 0.95);
  ctx.stroke();
  const url = canvas.toDataURL();
  images.set(id, url);
  return url;
}
