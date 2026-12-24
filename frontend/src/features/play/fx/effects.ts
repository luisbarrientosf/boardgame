import type { Realm } from '../../../shared/ui/theme';
import { drawGlow, type FxEngine, type Point } from './engine';
import type { Spot } from './spot';


const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Two or three tones per realm, from the hottest to the deepest */
export const REALM_FX: Record<Realm, [string, string, string]> = {
  W: ['#fff4c2', '#ffd766', '#e8a33a'],
  U: ['#d8f6ff', '#5cc8ff', '#2a6fe0'],
  B: ['#e9c9ff', '#a05cff', '#5a1fb0'],
  R: ['#ffe08a', '#ff7a2e', '#e02a1a'],
  G: ['#e6ffb0', '#74dc5a', '#2c9a4a'],
  C: ['#ffffff', '#b9cce6', '#5f7390'],
};

function ring(fx: FxEngine, at: Point, color: string, from: number, to: number, dur = 0.5, width = 6, delay = 0) {
  fx.add({
    dur,
    delay,
    draw: (ctx, t) => {
      // A soft wave front: bright edge, light trailing inwards
      const r = Math.max(1, from + (to - from) * easeOut(t));
      const band = Math.min(r, width * 5 * (1 - t * 0.6));
      const g = ctx.createRadialGradient(at.x, at.y, r - band, at.x, at.y, r + width * 0.6);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.75, color);
      g.addColorStop(0.86, '#fff');
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = (1 - t) ** 1.5 * 0.75;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(at.x, at.y, r + width, 0, TAU);
      ctx.fill();
    },
  });
}
function flash(fx: FxEngine, at: Point, color: string, r: number, dur = 0.3, delay = 0) {
  fx.add({ dur, delay, draw: (ctx, t) => drawGlow(ctx, color, at.x, at.y, r * (0.6 + easeOut(t) * 0.6), 1 - t) });
}
function sparks(fx: FxEngine, at: Point, color: string, n: number, speed: number, delay = 0) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU);
    const v = speed * rand(0.35, 1);
    fx.emit({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: speed * 1.1, size: rand(1.5, 3.2), life: rand(0.3, 0.65), color, shape: 'spark', delay });
  }
}

/** Something was struck: flash, ring, sparks and dust; stronger with more damage. */
export function impact(fx: FxEngine, at: Spot, colors: [string, string, string], power: number) {
  const k = 0.7 + Math.min(12, power) * 0.07;
  flash(fx, at, colors[0], at.size * k * 1.1);
  ring(fx, at, colors[1], at.size * 0.2, at.size * k * 1.25);
  sparks(fx, at, colors[0], Math.round(12 + power * 2.5), at.size * (3.6 + power * 0.3));
  for (let i = 0; i < 6; i++) fx.emit({ x: at.x + rand(-0.2, 0.2) * at.size, y: at.y + rand(0, 0.25) * at.size, vx: rand(-40, 40), vy: rand(-50, -10), size: at.size * 0.12, end: at.size * 0.4, life: rand(0.4, 0.8), color: 'rgb(60 50 46 / 0.5)', shape: 'smoke', alpha: 0.6 });
}

/** Melee: crescent cuts across the target. */
export function slash(fx: FxEngine, from: Point, at: Spot, colors: [string, string, string]) {
  const dir = Math.atan2(at.y - from.y, at.x - from.x);
  [-0.55, 0.5].forEach((tilt, i) =>
    fx.add({
      dur: 0.26,
      delay: i * 0.08,
      draw: (ctx, t) => {
        const r = at.size * 0.62;
        const sweep = easeOut(Math.min(1, t * 1.6));
        ctx.translate(at.x, at.y);
        ctx.rotate(dir + Math.PI / 2 + tilt);
        ctx.globalAlpha = t < 0.55 ? 1 : (1 - t) / 0.45;
        ctx.shadowColor = colors[1];
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#fff';
        const x = -r + sweep * r * 2;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.quadraticCurveTo((x - r) / 2, -r * 0.42, x, 0);
        ctx.quadraticCurveTo((x - r) / 2, -r * 0.2, -r, 0);
        ctx.fill();
      },
    }),
  );
}

/** Ranged attack or bolt: a comet flying in an arc. Lands after `dur` seconds. */
export function projectile(fx: FxEngine, from: Point, to: Spot, colors: [string, string, string], dur: number, big = false) {
  const lift = Math.min(90, Math.hypot(to.x - from.x, to.y - from.y) * 0.22);
  const at = (t: number): Point => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * lift });
  const r = to.size * (big ? 0.5 : 0.3);
  let prev = 0;
  flash(fx, from, colors[1], r * 1.6, 0.2);
  fx.add({
    dur,
    draw: (ctx, t0) => {
      const t = t0 ** 1.25;
      const p = at(t);
      for (let i = 9; i >= 0; i--) {
        const q = at(Math.max(0, t - i * 0.022));
        drawGlow(ctx, i > 4 ? colors[2] : colors[1], q.x, q.y, r * (1 - i * 0.085), 0.6 - i * 0.045);
      }
      drawGlow(ctx, colors[0], p.x, p.y, r * 0.8);
      if (t0 - prev > 0.05) {
        prev = t0;
        for (let i = 0; i < (big ? 4 : 2); i++) fx.emit({ x: p.x, y: p.y, vx: rand(-50, 50), vy: rand(-50, 50), gravity: 60, size: rand(2, big ? 7 : 5), life: rand(0.25, 0.5), color: colors[1] });
      }
    },
  });
}

/** Chains closing around a piece that was denied its move or its attack. */
export function bind(fx: FxEngine, at: Spot) {
  flash(fx, at, '#d9b8ff', at.size * 0.8, 0.4);
  [0, 0.09, 0.18].forEach((delay) => ring(fx, at, '#b98cff', at.size * 1.2, at.size * 0.45, 0.45, 5, delay));
}

/** What each realm's magic looks like when it lands. */
export const realmBurst: Record<Realm, (fx: FxEngine, at: Spot, power: number) => void> = {
  // Steel: a clean shock wave and sparks
  C(fx, at, power) {
    impact(fx, at, REALM_FX.C, power);
    ring(fx, at, '#ffffff', at.size * 0.1, at.size * 1.5, 0.45, 4);
  },
  // Light: a pillar from the sky and floating motes
  W(fx, at, power) {
    const c = REALM_FX.W;
    fx.add({
      dur: 0.75,
      draw: (ctx, t) => {
        const w = at.size * 0.42 * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) * 0.9);
        const g = ctx.createLinearGradient(at.x - w, 0, at.x + w, 0);
        g.addColorStop(0, 'transparent');
        g.addColorStop(0.5, '#fff3c4');
        g.addColorStop(1, 'transparent');
        ctx.globalAlpha = 1 - t ** 2;
        ctx.fillStyle = g;
        ctx.fillRect(at.x - w, 0, w * 2, at.y + at.size * 0.3);
      },
    });
    impact(fx, at, c, power);
    for (let i = 0; i < 16; i++) fx.emit({ x: at.x + rand(-0.5, 0.5) * at.size, y: at.y + rand(-0.2, 0.4) * at.size, vx: rand(-12, 12), vy: rand(-130, -40), size: rand(2, 6), life: rand(0.6, 1.2), color: c[1], drag: 0.6 });
  },
  // Water: splash crown, ripples and droplets
  U(fx, at, power) {
    const c = REALM_FX.U;
    flash(fx, at, c[0], at.size * 0.9);
    [0, 0.1, 0.2].forEach((d) => ring(fx, at, c[1], at.size * 0.15, at.size * (0.9 + power * 0.05), 0.6, 5, d));
    for (let i = 0; i < 26; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const v = at.size * rand(2, 5);
      fx.emit({ x: at.x, y: at.y, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v, gravity: at.size * 11, size: rand(2.5, 6), end: 1, life: rand(0.45, 0.85), color: i % 3 ? c[1] : c[0], drag: 0.8 });
    }
    for (let i = 0; i < 9; i++) {
      const a = rand(0, TAU);
      fx.emit({ x: at.x, y: at.y, vx: Math.cos(a) * at.size * 3, vy: Math.sin(a) * at.size * 3, size: rand(4, 8), life: 0.5, color: 'rgb(190 238 255 / 0.9)', shape: 'shard', spin: 9 });
    }
  },
  // Shadow: a vortex that swallows light, then lets it go
  B(fx, at, power) {
    const c = REALM_FX.B;
    fx.add({
      dur: 0.7,
      draw: (ctx, t) => {
        ctx.translate(at.x, at.y);
        ctx.rotate(t * 7);
        for (let arm = 0; arm < 4; arm++) {
          ctx.rotate(TAU / 4);
          for (let i = 0; i < 9; i++) {
            const r = at.size * (0.95 - t * 0.75) * (i / 9);
            drawGlow(ctx, i > 5 ? c[2] : c[1], Math.cos(i * 0.32) * r, Math.sin(i * 0.32) * r, at.size * 0.17, (1 - t) * 0.8);
          }
        }
      },
    });
    ring(fx, at, c[1], at.size * 0.1, at.size * (1 + power * 0.05), 0.5, 7, 0.38);
    flash(fx, at, c[1], at.size * 1.1, 0.35, 0.36);
    for (let i = 0; i < 14; i++) fx.emit({ x: at.x + rand(-0.3, 0.3) * at.size, y: at.y, vx: rand(-30, 30), vy: rand(-110, -30), size: at.size * 0.08, end: at.size * 0.28, life: rand(0.7, 1.2), color: 'rgb(74 28 130 / 0.6)', shape: 'smoke', delay: rand(0.2, 0.45) });
  },
  // Fire: explosion, embers and smoke
  R(fx, at, power) {
    const c = REALM_FX.R;
    impact(fx, at, c, power + 3);
    for (let i = 0; i < 26; i++) fx.emit({ x: at.x + rand(-0.25, 0.25) * at.size, y: at.y + rand(-0.1, 0.3) * at.size, vx: rand(-60, 60), vy: rand(-210, -50), size: at.size * rand(0.12, 0.3), end: 2, life: rand(0.35, 0.8), color: c[i % 3], drag: 0.3 });
    for (let i = 0; i < 14; i++) fx.emit({ x: at.x, y: at.y, vx: rand(-120, 120), vy: rand(-220, -60), gravity: 120, size: rand(1.5, 3.5), life: rand(0.7, 1.3), color: c[1], drag: 0.5 });
  },
  // Nature: spiralling leaves and spores
  G(fx, at, power) {
    const c = REALM_FX.G;
    flash(fx, at, c[1], at.size * 0.9);
    ring(fx, at, c[1], at.size * 0.2, at.size * (1 + power * 0.04), 0.6, 6);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const v = at.size * rand(1.4, 2.8);
      fx.emit({ x: at.x + Math.cos(a) * 8, y: at.y + Math.sin(a) * 8, vx: Math.cos(a + 0.9) * v, vy: Math.sin(a + 0.9) * v - 30, gravity: 30, size: rand(4, 8), end: 3, life: rand(0.6, 1.1), color: i % 2 ? '#5cbf4a' : '#a6dc5e', shape: 'leaf', spin: rand(-8, 8) });
    }
    sparks(fx, at, c[0], 10, at.size * 3);
  },
};

/** A unit lands on the board: dust, a ring in its realm's colour; precious cards get a pillar of light. */
export function deploy(fx: FxEngine, at: Spot, color: Realm, precious: boolean) {
  const c = REALM_FX[color];
  const D = 0.2; // the token falls first
  ring(fx, at, c[1], at.size * 0.3, at.size * (precious ? 1.7 : 1.05), precious ? 0.8 : 0.5, precious ? 8 : 5, D);
  for (let i = 0; i < 10; i++) {
    const a = rand(0, TAU);
    fx.emit({ x: at.x + Math.cos(a) * at.size * 0.4, y: at.y + Math.sin(a) * at.size * 0.3 + at.size * 0.2, vx: Math.cos(a) * 70, vy: Math.sin(a) * 30 - 14, size: at.size * 0.1, end: at.size * 0.3, life: rand(0.4, 0.8), color: 'rgb(168 146 112 / 0.5)', shape: 'smoke', delay: D });
  }
  if (!precious) return;
  flash(fx, at, c[0], at.size * 1.5, 0.5, D);
  fx.add({
    dur: 0.9,
    delay: D,
    draw: (ctx, t) => {
      const w = at.size * 0.55 * (1 - t);
      const g = ctx.createLinearGradient(at.x - w, 0, at.x + w, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.5, c[1]);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.fillStyle = g;
      ctx.fillRect(at.x - w, 0, w * 2, at.y);
    },
  });
  for (let i = 0; i < 28; i++) fx.emit({ x: at.x + rand(-0.5, 0.5) * at.size, y: at.y + rand(-0.3, 0.4) * at.size, vx: rand(-30, 30), vy: rand(-240, -60), size: rand(2, 6), life: rand(0.6, 1.3), color: c[i % 2], delay: D });
}

/** A unit falls: a dark puff and a wisp of its realm's light rising. */
export function death(fx: FxEngine, at: Spot, color: Realm) {
  const c = REALM_FX[color];
  for (let i = 0; i < 12; i++) fx.emit({ x: at.x + rand(-0.3, 0.3) * at.size, y: at.y + rand(-0.2, 0.3) * at.size, vx: rand(-45, 45), vy: rand(-60, 0), size: at.size * 0.12, end: at.size * 0.5, life: rand(0.6, 1.1), color: 'rgb(26 22 30 / 0.7)', shape: 'smoke', delay: 0.2 });
  for (let i = 0; i < 18; i++) fx.emit({ x: at.x + rand(-0.15, 0.15) * at.size, y: at.y, vx: rand(-20, 20), vy: rand(-170, -50), size: rand(2, 7), life: rand(0.8, 1.5), color: c[i % 3], drag: 0.6, delay: rand(0.25, 0.6) });
}

export function heal(fx: FxEngine, at: Spot) {
  flash(fx, at, '#8dffb4', at.size * 0.9, 0.6);
  for (let i = 0; i < 9; i++) {
    const x = at.x + rand(-0.45, 0.45) * at.size;
    const y = at.y + rand(-0.1, 0.45) * at.size;
    const s = rand(5, 10);
    fx.add({
      dur: rand(0.8, 1.2),
      delay: i * 0.06,
      draw: (ctx, t) => {
        // Small rising crosses
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.fillStyle = '#a8ffc6';
        ctx.shadowColor = '#3fe07a';
        ctx.shadowBlur = 10;
        const yy = y - t * at.size * 0.9;
        ctx.fillRect(x - s / 6, yy - s / 2, s / 3, s);
        ctx.fillRect(x - s / 2, yy - s / 6, s, s / 3);
      },
    });
  }
}

export function shield(fx: FxEngine, at: Spot) {
  fx.add({
    dur: 0.8,
    draw: (ctx, t) => {
      const r = at.size * (1.15 - easeOut(t) * 0.45);
      ctx.translate(at.x, at.y);
      ctx.rotate(t * 0.8);
      ctx.globalAlpha = 1 - t ** 3;
      ctx.strokeStyle = '#a8f0ff';
      ctx.shadowColor = '#4fd0ff';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) ctx.lineTo(Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r);
      ctx.stroke();
    },
  });
  flash(fx, at, '#8fe6ff', at.size, 0.6);
}

/** Power rising into a unit: chevrons of light. */
export function empower(fx: FxEngine, at: Spot, color = '#ffb347') {
  for (let i = 0; i < 4; i++)
    fx.add({
      dur: 0.6,
      delay: i * 0.11,
      draw: (ctx, t) => {
        const y = at.y + at.size * (0.45 - t * 1.05);
        const w = at.size * 0.3;
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(at.x - w, y + w * 0.5);
        ctx.lineTo(at.x, y);
        ctx.lineTo(at.x + w, y + w * 0.5);
        ctx.stroke();
      },
    });
  for (let i = 0; i < 14; i++) fx.emit({ x: at.x + rand(-0.45, 0.45) * at.size, y: at.y + at.size * 0.4, vx: 0, vy: rand(-240, -90), size: rand(2, 5), life: rand(0.4, 0.8), color });
}

/** Footsteps: a little dust where the unit left. */
export function dust(fx: FxEngine, at: Spot) {
  for (let i = 0; i < 5; i++) fx.emit({ x: at.x + rand(-0.25, 0.25) * at.size, y: at.y + at.size * 0.3, vx: rand(-24, 24), vy: rand(-26, -6), size: at.size * 0.08, end: at.size * 0.24, life: rand(0.35, 0.65), color: 'rgb(176 154 118 / 0.45)', shape: 'smoke' });
}

/** A land feeds your mana: motes of its colour bursting from the lands strip. */
export function manaBurst(fx: FxEngine, at: Point, color: Realm) {
  const c = REALM_FX[color];
  flash(fx, at, c[1], 90, 0.5);
  for (let i = 0; i < 18; i++) {
    const a = rand(0, TAU);
    fx.emit({ x: at.x, y: at.y, vx: Math.cos(a) * rand(40, 190), vy: Math.sin(a) * rand(20, 90), size: rand(2, 6), life: rand(0.4, 0.9), color: c[i % 2] });
  }
}

export function nexusBreak(fx: FxEngine, at: Spot, colors: [string, string, string]) {
  flash(fx, at, '#ffffff', at.size * 5, 0.9, 0.35);
  [0, 0.14, 0.3].forEach((d) => ring(fx, at, colors[1], at.size * 0.3, at.size * 6, 1.2, 14, 0.4 + d));
  for (let i = 0; i < 80; i++) {
    const a = rand(0, TAU);
    const v = at.size * rand(2, 9);
    fx.emit({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 160, size: rand(3, 9), life: rand(0.8, 1.9), color: colors[i % 3], shape: i % 3 ? 'glow' : 'shard', spin: rand(-10, 10), delay: 0.4 });
  }
}
