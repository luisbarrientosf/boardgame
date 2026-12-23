import { AnimatePresence, motion } from 'motion/react';
import { memo, type CSSProperties } from 'react';

/** Embers rising through the scene. Few, CSS-animated and transform-only. */
export const Embers = memo(function Embers({ count = 18, color = '#ffcf7a' }: { count?: number; color?: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const size = 2 + ((i * 7) % 4);
        return (
          <span
            key={i}
            className="ember absolute -bottom-3 rounded-full"
            style={
              {
                left: `${(i * 61.8) % 100}%`,
                width: size,
                height: size,
                background: color,
                boxShadow: `0 0 ${size * 3}px ${color}`,
                opacity: 0.75,
                '--dx': `${((i * 37) % 120) - 60}px`,
                animation: `drift ${11 + ((i * 5) % 11)}s linear ${-((i * 3.7) % 20)}s infinite`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
});

/** Full-screen painted backdrop: crossfades when `src` changes, drifts slowly, darkened so content stays readable. */
export function Scene({ src, dim = 0.55, embers = true, emberColor, position = '50% 30%' }: { src: string; dim?: number; embers?: boolean; emberColor?: string; position?: string }) {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-night" aria-hidden>
      <AnimatePresence initial={false}>
        <motion.img
          key={src}
          src={src}
          alt=""
          initial={{ opacity: 0, scale: 1.1 }}
          animate={{ opacity: 1, scale: 1.02 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 0.9 }, scale: { duration: 14, ease: 'easeOut' } }}
          onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: position }}
        />
      </AnimatePresence>
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 35%, rgb(7 9 18 / ${dim * 0.75}), rgb(7 9 18 / ${Math.min(1, dim + 0.35)}) 85%)` }} />
      {embers && <Embers color={emberColor} />}
    </div>
  );
}

/** The game's wordmark. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`text-metal inline-flex items-center gap-[0.3em] whitespace-nowrap font-display font-extrabold leading-none tracking-[0.06em] ${className}`}>
      Arcane
      <svg viewBox="0 0 24 34" className="h-[0.95em] w-[0.66em]" aria-hidden>
        <defs>
          <linearGradient id="logo-gem" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#d9f3ff" />
            <stop offset="0.5" stopColor="#59c7ff" />
            <stop offset="1" stopColor="#7a4be0" />
          </linearGradient>
        </defs>
        <path d="M12 1l9 12-9 20L3 13z" fill="url(#logo-gem)" stroke="#f3d99a" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M3 13h18M12 1L8.5 13 12 33l3.5-20z" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".9" />
      </svg>
      Clash
    </span>
  );
}
