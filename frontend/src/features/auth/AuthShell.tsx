import { motion } from 'motion/react';
import type { ReactNode } from 'react';

const FLOATING = ['🐉', '🔥', '🌊', '🌲', '☀️', '💀'];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-4">
      {FLOATING.map((icon, i) => (
        <motion.span
          key={icon}
          aria-hidden
          className="pointer-events-none absolute text-5xl opacity-10"
          style={{ left: `${10 + i * 15}%`, top: `${15 + ((i * 37) % 70)}%` }}
          animate={{ y: [0, -18, 0] }}
          transition={{ duration: 5 + i, repeat: Infinity, ease: 'easeInOut' }}
        >
          {icon}
        </motion.span>
      ))}
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="font-display text-4xl font-extrabold tracking-[0.2em] text-gold drop-shadow">
            ARCANE<span className="text-violet-400">CLASH</span>
          </h1>
          <p className="mt-2 text-sm text-slate-400">Summon. Attack. Prevail.</p>
        </div>
        <div className="rounded-2xl border border-edge bg-panel/90 p-8 shadow-2xl shadow-violet-950/40 backdrop-blur">
          <h2 className="font-display text-xl font-semibold text-slate-100">{title}</h2>
          <p className="mb-6 mt-1 text-sm text-slate-400">{subtitle}</p>
          {children}
        </div>
      </motion.div>
    </div>
  );
}
