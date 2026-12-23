import { Search } from 'lucide-react';
import type { Card, Color, Rarity } from '../../shared/api/types';
import { ManaPip } from '../../shared/ui/ManaCost';
import { inputClass } from '../../shared/ui/primitives';
import { COLOR_META, RARITY_META } from '../../shared/ui/theme';

export interface Filters {
  colors: Color[];
  rarity: Rarity | 'all';
  type: Card['type'] | 'all';
  search: string;
}
export const emptyFilters: Filters = { colors: [], rarity: 'all', type: 'all', search: '' };

const TYPES = [
  ['all', 'All'],
  ['creature', 'Creatures'],
  ['spell', 'Spells'],
] as const;

export function CardFilters({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const toggle = (c: Color) => onChange({ ...value, colors: value.colors.includes(c) ? value.colors.filter((x) => x !== c) : [...value.colors, c] });
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <label className="relative w-56">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden />
        <input placeholder="Search by name" aria-label="Search by name" value={value.search} onChange={(e) => onChange({ ...value, search: e.target.value })} className={`${inputClass} py-2 pl-9`} />
      </label>
      <div className="flex gap-2" role="group" aria-label="Realms">
        {(['W', 'U', 'B', 'R', 'G'] as Color[]).map((c) => {
          const on = value.colors.includes(c);
          const idle = !value.colors.length;
          return (
            <button
              key={c}
              onClick={() => toggle(c)}
              aria-pressed={on}
              title={COLOR_META[c].name}
              className={`rounded-full transition duration-200 ${on ? 'scale-115' : idle ? 'hover:scale-110' : 'opacity-40 saturate-50 hover:opacity-100'}`}
              style={on ? { boxShadow: `0 0 0 2px #fff0c0, 0 0 16px ${COLOR_META[c].glow}` } : undefined}
            >
              <ManaPip color={c} s="lg" />
            </button>
          );
        })}
      </div>
      <div className="panel-inset flex rounded-md p-1" role="group" aria-label="Card type">
        {TYPES.map(([id, label]) => (
          <button key={id} onClick={() => onChange({ ...value, type: id })} aria-pressed={value.type === id} className={`rounded px-3 py-1 font-bold transition ${value.type === id ? 'bg-gold text-[#2a1a05]' : 'text-mist hover:text-parchment'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Rarity">
        {(Object.keys(RARITY_META) as Rarity[]).map((r) => {
          const on = value.rarity === r;
          return (
            <button
              key={r}
              onClick={() => onChange({ ...value, rarity: on ? 'all' : r })}
              aria-pressed={on}
              className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 font-bold transition ${on ? 'bg-white/12' : value.rarity === 'all' ? 'hover:bg-white/8' : 'opacity-50 hover:opacity-100'}`}
              style={{ color: RARITY_META[r].color }}
            >
              <span className="h-2.5 w-2.5 rotate-45 ring-1 ring-black" style={{ background: RARITY_META[r].gem }} aria-hidden />
              {RARITY_META[r].label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function applyFilters<T extends { name: string; colors: Color[]; rarity: Rarity; type: Card['type'] }>(cards: T[], f: Filters): T[] {
  const q = f.search.trim().toLowerCase();
  return cards.filter(
    (c) =>
      (!f.colors.length || c.colors.some((x) => f.colors.includes(x))) && (f.rarity === 'all' || c.rarity === f.rarity) && (f.type === 'all' || c.type === f.type) && (!q || c.name.toLowerCase().includes(q)),
  );
}

/** How many copies: a small gold tag hanging from the card's lower edge. */
export function CopiesTag({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span className={`absolute -bottom-3 left-1/2 z-10 -translate-x-1/2 rounded px-2.5 py-1 font-display text-sm font-extrabold leading-none ${muted ? 'bg-[#1b2138] text-mist shadow-[0_0_0_1px_#05070e,0_0_0_2px_#3b4260]' : 'btn-gold'}`}>{children}</span>
  );
}
