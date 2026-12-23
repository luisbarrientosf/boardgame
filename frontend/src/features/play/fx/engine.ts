/** Small additive particle engine on one 2D canvas. The loop only runs while something is alive. */
export interface Point {
  x: number;
  y: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** px/s² */
  gravity?: number;
  /** Velocity kept after one second, 0..1 */
  drag?: number;
  size: number;
  /** Size at the end of its life */
  end?: number;
  life: number;
  color: string;
  shape?: 'glow' | 'spark' | 'leaf' | 'smoke' | 'shard';
  spin?: number;
  /** Seconds before it appears */
  delay?: number;
  alpha?: number;
}

/** Anything drawn by hand over time: `t` goes from 0 to 1 */
export interface Sprite {
  dur: number;
  delay?: number;
  draw: (ctx: CanvasRenderingContext2D, t: number) => void;
  onEnd?: () => void;
}

const glowCache = new Map<string, HTMLCanvasElement>();
function glow(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.18, color);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
  }
  return c;
}
export function drawGlow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number, alpha = 1) {
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

const MAX_PARTICLES = 900;

export class FxEngine {
  private parts: (Particle & { age: number; rot: number })[] = [];
  private sprites: (Sprite & { age: number })[] = [];
  private frame = 0;
  private last = 0;
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  emit(p: Particle) {
    if (this.parts.length < MAX_PARTICLES) this.parts.push({ ...p, age: -(p.delay ?? 0), rot: Math.random() * 6 });
    this.wake();
  }
  add(s: Sprite) {
    this.sprites.push({ ...s, age: -(s.delay ?? 0) });
    this.wake();
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.parts = [];
    this.sprites = [];
  }

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const { ctx, canvas } = this;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(window.innerWidth * ratio);
    const h = Math.round(window.innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    const done: Sprite[] = [];
    this.sprites = this.sprites.filter((s) => {
      s.age += dt;
      if (s.age < 0) return true;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      s.draw(ctx, Math.min(1, s.age / s.dur));
      ctx.restore();
      if (s.age < s.dur) return true;
      done.push(s);
      return false;
    });

    this.parts = this.parts.filter((p) => {
      p.age += dt;
      if (p.age < 0) return true;
      const t = p.age / p.life;
      if (t >= 1) return false;
      const keep = (p.drag ?? 0.35) ** dt;
      p.vx *= keep;
      p.vy = p.vy * keep + (p.gravity ?? 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += (p.spin ?? 0) * dt;
      const size = p.size + ((p.end ?? 0) - p.size) * t;
      const alpha = (p.alpha ?? 1) * Math.min(1, (1 - t) * 2.2);
      this.drawParticle(p, size, alpha);
      return true;
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const s of done) s.onEnd?.();
    if (this.parts.length || this.sprites.length) this.frame = requestAnimationFrame(this.tick);
    else this.frame = 0;
  };

  private drawParticle(p: Particle & { rot: number }, size: number, alpha: number) {
    const { ctx } = this;
    const shape = p.shape ?? 'glow';
    if (shape === 'glow') {
      ctx.globalCompositeOperation = 'lighter';
      return drawGlow(ctx, p.color, p.x, p.y, size * 2.1, alpha);
    }
    ctx.globalAlpha = alpha;
    if (shape === 'spark') {
      // A streak along its velocity
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(0.6, size);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();
      return;
    }
    ctx.globalCompositeOperation = shape === 'shard' ? 'lighter' : 'source-over';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (shape === 'leaf') {
      ctx.moveTo(-size, 0);
      ctx.quadraticCurveTo(0, -size * 0.8, size, 0);
      ctx.quadraticCurveTo(0, size * 0.8, -size, 0);
    } else if (shape === 'shard') {
      ctx.moveTo(0, -size * 1.5);
      ctx.lineTo(size * 0.55, 0);
      ctx.lineTo(0, size * 1.5);
      ctx.lineTo(-size * 0.55, 0);
    } else {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      g.addColorStop(0, p.color);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.arc(0, 0, size, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }
}
