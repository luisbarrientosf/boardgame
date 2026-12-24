import type { Color } from '../api/types';
import { t } from '../i18n';
import { COLORS, parseCost } from '../game/mana';
import { Sigil } from './icons';
import { COLOR_META } from './theme';

const size = { em: 'h-[1em] w-[1em] text-[1em]', sm: 'h-4 w-4 text-[1rem]', md: 'h-6 w-6 text-[1.5rem]', lg: 'h-9 w-9 text-[2.25rem]' };
type PipSize = keyof typeof size;

/** A mana orb: polished stone in the realm's color with its sigil. `C` is generic mana when it has an amount, else the mark of colorless cards. */
export function ManaPip({ color, s = 'md', amount }: { color: Color | 'C'; s?: PipSize; amount?: number }) {
  const pip = color === 'C' ? { from: '#eef1f5', to: '#8b94a3', ink: '#1c222c' } : COLOR_META[color].pip;
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center rounded-full ${size[s]}`}
      style={{
        background: `radial-gradient(circle at 34% 26%, ${pip.from}, ${pip.to} 72%)`,
        color: pip.ink,
        boxShadow: `0 0 0 0.06em rgb(0 0 0 / 0.75), inset 0 -0.08em 0.14em rgb(0 0 0 / 0.45), inset 0 0.05em 0.08em rgb(255 255 255 / 0.65)`,
      }}
      title={color === 'C' ? undefined : t('{color} mana', { color: COLOR_META[color].name })}
    >
      {amount !== undefined ? <span className="font-display text-[0.62em] font-black leading-none">{amount}</span> : <Sigil color={color} className="h-[68%] w-[68%]" />}
    </span>
  );
}

export function ManaCost({ cost, s = 'md' }: { cost: string; s?: PipSize }) {
  if (!cost) return null;
  const { generic, colored } = parseCost(cost);
  return (
    <span className="inline-flex shrink-0 items-center gap-[0.12em]">
      {generic > 0 && <ManaPip color="C" amount={generic} s={s} />}
      {COLORS.flatMap((c) => Array.from({ length: colored[c] ?? 0 }, (_, i) => <ManaPip key={c + i} color={c} s={s} />))}
    </span>
  );
}
