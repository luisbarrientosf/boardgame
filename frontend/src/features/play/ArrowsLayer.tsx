import { useEffect, useLayoutEffect, useState } from 'react';

export interface ArrowSpec {
  /** CSS selector of the source element (e.g. [data-iid="abc"]) */
  from: string;
  /** CSS selector of the target element, or 'pointer' to follow the mouse */
  to: string;
  color: string;
}

interface Drawn {
  key: string;
  d: string;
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

/** Quadratic curve bending to the side, like a thrown arc. */
function curve(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bend = 0.28;
  return `M ${a.x} ${a.y} Q ${mx - dy * bend} ${my + dx * bend} ${b.x} ${b.y}`;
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
      next.push({ key: `${a.from}>${a.to}`, d: curve(center(from), to), color: a.color });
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
      <defs>
        {[...new Set(drawn.map((d) => d.color))].map((c) => (
          <marker key={c} id={`head-${c.replace('#', '')}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {drawn.map((a) => (
        <g key={a.key}>
          <path d={a.d} fill="none" stroke="black" strokeOpacity={0.55} strokeWidth={9} strokeLinecap="round" />
          <path d={a.d} fill="none" stroke={a.color} strokeWidth={4.5} strokeLinecap="round" className="arrow-dash" markerEnd={`url(#head-${a.color.replace('#', '')})`} />
        </g>
      ))}
    </svg>
  );
}
