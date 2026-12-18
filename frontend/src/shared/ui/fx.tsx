import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

/**
 * Animated counter: walks through every integer between the previous and the new value.
 * Step time shrinks for big jumps so the whole count stays under ~1.1 s.
 */
export function useCountTo(value: number): number {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    if (shownRef.current === value) return;
    const distance = Math.abs(value - shownRef.current);
    const stepMs = Math.max(40, Math.min(140, 1100 / distance));
    const id = setInterval(() => {
      const next = shownRef.current + (value > shownRef.current ? 1 : -1);
      shownRef.current = next;
      setShown(next);
      if (next === value) clearInterval(id);
    }, stepMs);
    return () => clearInterval(id);
  }, [value]);
  return shown;
}

/** Emits an increasing "hit" id every time `value` drops (damage), plus the amount lost. */
export function useHit(value: number): { id: number; amount: number } {
  const previous = useRef(value);
  const [hit, setHit] = useState({ id: 0, amount: 0 });
  useEffect(() => {
    const diff = previous.current - value;
    previous.current = value;
    if (diff > 0) setHit((h) => ({ id: h.id + 1, amount: diff }));
  }, [value]);
  return hit;
}

/** Horizontal shake keyframes; bigger hits shake harder. */
export function shake(amount: number, base = 3) {
  const a = Math.min(base + amount * 1.5, base * 4);
  return { x: [0, -a, a, -a * 0.7, a * 0.7, -a * 0.35, 0] };
}

const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 + (i % 2) * 0.3;
  const dist = 26 + (i % 3) * 10;
  return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, size: 3 + (i % 3) };
});

/** Impact burst: shockwave ring + sparks flying outward. Mount with a new key per hit. */
export function ImpactBurst({ color = 'rgb(248 113 113)', scale = 1 }: { color?: string; scale?: number }) {
  return (
    <span className="pointer-events-none absolute inset-0 z-30 grid place-items-center" aria-hidden>
      <motion.span
        className="absolute h-full w-full rounded-full border-2"
        style={{ borderColor: color }}
        initial={{ scale: 0.6, opacity: 0.9 }}
        animate={{ scale: 2.4 * scale, opacity: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
      />
      <motion.span
        className="absolute h-full w-full rounded-full"
        style={{ background: `radial-gradient(circle, ${color} 0%, transparent 65%)` }}
        initial={{ scale: 0.8, opacity: 0.85 }}
        animate={{ scale: 1.8 * scale, opacity: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      />
      {SPARKS.map((s, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ width: s.size, height: s.size, background: color, boxShadow: `0 0 6px ${color}` }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
          animate={{ x: s.x * scale, y: s.y * scale, opacity: 0, scale: 0.3 }}
          transition={{ duration: 0.6 + (i % 3) * 0.08, ease: [0.2, 0.8, 0.4, 1] }}
        />
      ))}
    </span>
  );
}
