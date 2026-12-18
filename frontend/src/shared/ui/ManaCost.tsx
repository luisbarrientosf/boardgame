import type { Color } from '../api/types';
import { COLORS, parseCost } from '../game/mana';
import { COLOR_META } from './theme';

const size = { xs: 'h-[1.15em] w-[1.15em] text-[0.8em]', sm: 'h-3.5 w-3.5 text-[8px]', md: 'h-5 w-5 text-[10px]' };

export function ManaPip({ color, s = 'md' }: { color: Color | 'C'; s?: keyof typeof size }) {
  const cls = color === 'C' ? 'bg-slate-300 text-slate-900' : COLOR_META[color].pip;
  return <span className={`inline-grid place-items-center rounded-full font-bold ring-1 ring-black/30 ${size[s]} ${cls}`}>{color === 'C' ? '' : color}</span>;
}

export function ManaCost({ cost, s = 'md' }: { cost: string; s?: keyof typeof size }) {
  if (!cost) return null;
  const { generic, colored } = parseCost(cost);
  return (
    <span className="inline-flex shrink-0 items-center gap-px">
      {generic > 0 && (
        <span className={`inline-grid place-items-center rounded-full bg-slate-300 font-bold text-slate-900 ring-1 ring-black/30 ${size[s]}`}>{generic}</span>
      )}
      {COLORS.flatMap((c) => Array.from({ length: colored[c] ?? 0 }, (_, i) => <ManaPip key={c + i} color={c} s={s} />))}
    </span>
  );
}
