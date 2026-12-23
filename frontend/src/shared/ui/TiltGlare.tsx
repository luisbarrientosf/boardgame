import { motion, type MotionStyle, useMotionTemplate, useSpring, useTransform } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Wraps a card so it tilts toward the pointer with a glare that follows it. Transform/opacity only.
 * The pointer is measured on the static wrapper (never on the rotating card, whose box changes while it tilts),
 * tilt and glare are driven by the same smoothed values so they move together, and on leave the glare fades out
 * where it is instead of sliding back to the center.
 * Works with any content, including a card that flips inside it (the glare sits just above both faces).
 */
export function TiltGlare({ children, tilt = 1, className = '' }: { children: ReactNode; tilt?: number; className?: string }) {
  // Smoothed pointer position in the card (0..1): tilt is bouncy, glare is critically damped
  const tx = useSpring(0.5, { stiffness: 170, damping: 20, mass: 0.6 });
  const ty = useSpring(0.5, { stiffness: 170, damping: 20, mass: 0.6 });
  const gx = useSpring(0.5, { stiffness: 260, damping: 32 });
  const gy = useSpring(0.5, { stiffness: 260, damping: 32 });
  const glareOpacity = useSpring(0, { stiffness: 200, damping: 30 });
  const rotateY = useTransform(tx, [0, 1], [-13 * tilt, 13 * tilt]);
  const rotateX = useTransform(ty, [0, 1], [11 * tilt, -11 * tilt]);
  // The hot spot overshoots the pointer a little, like a light source above the card
  const glareX = useTransform(gx, [0, 1], [-10, 110]);
  const glareY = useTransform(gy, [0, 1], [-10, 110]);
  const glare = useMotionTemplate`radial-gradient(ellipse 70% 55% at ${glareX}% ${glareY}%, rgb(255 255 255 / 0.4), rgb(255 255 255 / 0.12) 40%, transparent 70%)`;
  // A soft diagonal sheen that slides across as the card tilts
  const sheenPos = useTransform(gx, [0, 1], [0, 100]);
  const sheen = useMotionTemplate`linear-gradient(115deg, transparent 20%, rgb(255 255 255 / 0.07) ${sheenPos}%, transparent 80%)`;

  // The card's foil layers (.holo in index.css) read these variables, so they shift as the card tilts
  const foil = { '--px': gx, '--py': gy, '--holo': glareOpacity } as unknown as MotionStyle;

  const read = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  return (
    <div
      className={className}
      style={{ perspective: 900 }}
      onPointerEnter={(e) => {
        const p = read(e);
        // Light appears where the pointer enters, it does not sweep in from the center
        gx.jump(p.x);
        gy.jump(p.y);
        glareOpacity.set(1);
      }}
      onPointerMove={(e) => {
        const p = read(e);
        tx.set(p.x);
        ty.set(p.y);
        gx.set(p.x);
        gy.set(p.y);
        glareOpacity.set(1);
      }}
      onPointerLeave={() => {
        tx.set(0.5);
        ty.set(0.5);
        glareOpacity.set(0);
      }}
    >
      <motion.div className="relative" style={{ rotateX, rotateY, transformStyle: 'preserve-3d', ...foil }}>
        {children}
        <motion.div className="pointer-events-none absolute inset-0 rounded-[4.6%/3.3%] mix-blend-screen" style={{ background: glare, opacity: glareOpacity, z: 2 }} />
        <motion.div className="pointer-events-none absolute inset-0 rounded-[4.6%/3.3%] mix-blend-screen" style={{ background: sheen, opacity: glareOpacity, z: 2 }} />
      </motion.div>
    </div>
  );
}
