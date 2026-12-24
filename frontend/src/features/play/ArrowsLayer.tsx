import { useEffect, useLayoutEffect, useState } from 'react';

export interface ArrowSpec {
  id?: string;
  /** CSS selector of the source element (e.g. [data-iid="abc"]) */
  from: string;
  /** CSS selector of the target element, or 'pointer' to follow the mouse */
  to: string;
  color: string;
}

interface Drawn {
  key: string;
  body: string;
  head: string;
  spine: string;
  color: string;
}

/** Last known pointer position, tracked globally so a new "follow the pointer" arrow starts in the right place. */
const lastPointer = { x: 0, y: 0 };
if (typeof window !== 'undefined')
  window.addEventListener(
    'pointermove',
    (e) => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
    },
    { passive: true },
  );

const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

type Point = { x: number; y: number };

/** Curved, tapered arrow (thin at the source, wide at the head), like a thrown arc. Returns its body, head and spine. */
function arrowShape(a: Point, b: Point): { body: string; head: string; spine: string } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = 0.22;
  const c = { x: (a.x + b.x) / 2 - dy * bend, y: (a.y + b.y) / 2 + dx * bend };
  const at = (t: number): Point => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });
  const normal = (t: number): Point => {
    const tx = 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x);
    const ty = 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y);
    const l = Math.hypot(tx, ty) || 1;
    return { x: -ty / l, y: tx / l };
  };
  const headLen = Math.min(26, len * 0.4);
  const end = Math.max(0.2, 1 - headLen / (len * 1.05));
  const STEPS = 18;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = (i / STEPS) * end;
    const p = at(t);
    const n = normal(t);
    const w = 2 + (i / STEPS) * 5;
    left.push(`${(p.x + n.x * w).toFixed(1)} ${(p.y + n.y * w).toFixed(1)}`);
    right.unshift(`${(p.x - n.x * w).toFixed(1)} ${(p.y - n.y * w).toFixed(1)}`);
  }
  const base = at(end);
  const n = normal(end);
  const back = at(Math.max(0, end - 7 / len));
  const w = Math.min(16, 6 + headLen * 0.4);
  return {
    body: `M ${left.join(' L ')} L ${right.join(' L ')} Z`,
    head: `M ${b.x} ${b.y} L ${back.x + n.x * w} ${back.y + n.y * w} L ${base.x} ${base.y} L ${back.x - n.x * w} ${back.y - n.y * w} Z`,
    spine: `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`,
  };
}

/**
 * Full-screen SVG overlay drawing curved arrows between DOM elements.
 * Positions are re-measured with requestAnimationFrame for a short window after every change
 * (cards animate with springs), then the loop stops — no permanent per-frame work.
 */
export function ArrowsLayer({ arrows, revision }: { arrows: ArrowSpec[]; revision: string }) {
  const [drawn, setDrawn] = useState<Drawn[]>([]);
  const followsPointer = arrows.some((a) => a.to === 'pointer');

  const measure = () => {
    const next: Drawn[] = [];
    for (const a of arrows) {
      const from = document.querySelector(a.from)?.getBoundingClientRect();
      const toRect = a.to === 'pointer' ? null : document.querySelector(a.to)?.getBoundingClientRect();
      if (!from || (a.to !== 'pointer' && !toRect)) continue;
      const to = toRect ? center(toRect) : lastPointer;
      next.push({ key: a.id ?? `${a.from}>${a.to}`, ...arrowShape(center(from), to), color: a.color });
    }
    setDrawn(next);
  };

  useLayoutEffect(() => {
    let frame = 0;
    const until = performance.now() + 700;
    const loop = () => {
      measure();
      if (performance.now() < until) frame = requestAnimationFrame(loop);
    };
    loop();
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
    };
  }, [revision]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!followsPointer) return;
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('pointermove', onMove);
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [followsPointer, revision]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!drawn.length) return null;
  return (
    <svg className="pointer-events-none fixed inset-0 z-30 h-full w-full" aria-hidden>
      {drawn.map((a) => (
        <g key={a.key} strokeLinejoin="round">
          <path d={`${a.body} ${a.head}`} fill={a.color} stroke={a.color} strokeWidth={9} opacity={0.28} />
          <path d={`${a.body} ${a.head}`} fill={a.color} stroke="#0a0d18" strokeWidth={3} paintOrder="stroke" />
          {/* Light running along the arrow */}
          <path d={a.spine} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={2.5} strokeLinecap="round" className="arrow-dash" />
        </g>
      ))}
    </svg>
  );
}
