import type { Color, Rarity } from '../../shared/api/types';
import { ManaPip } from '../../shared/ui/ManaCost';

export interface Filters {
  colors: Color[];
  rarity: Rarity | 'all';
  search: string;
}
export const emptyFilters: Filters = { colors: [], rarity: 'all', search: '' };

export function CardFilters({ value, onChange }: { value: Filters; onChange: (f: Filters) => void }) {
  const toggle = (c: Color) => onChange({ ...value, colors: value.colors.includes(c) ? value.colors.filter((x) => x !== c) : [...value.colors, c] });
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input
        placeholder="Search cards…"
        value={value.search}
        onChange={(e) => onChange({ ...value, search: e.target.value })}
        className="w-48 rounded-lg border border-edge bg-night/70 px-3 py-1.5 text-sm outline-none focus:border-amber-400/60"
      />
      <div className="flex gap-1.5">
        {(['W', 'U', 'B', 'R', 'G'] as Color[]).map((c) => (
          <button key={c} onClick={() => toggle(c)} className={`rounded-full p-0.5 transition ${value.colors.includes(c) ? 'ring-2 ring-amber-300' : 'opacity-50 hover:opacity-100'}`}>
            <ManaPip color={c} />
          </button>
        ))}
      </div>
      <select
        value={value.rarity}
        onChange={(e) => onChange({ ...value, rarity: e.target.value as Filters['rarity'] })}
        className="rounded-lg border border-edge bg-night/70 px-2 py-1.5 text-sm"
      >
        <option value="all">All rarities</option>
        <option value="common">Common</option>
        <option value="uncommon">Uncommon</option>
        <option value="rare">Rare</option>
        <option value="mythic">Mythic</option>
      </select>
    </div>
  );
}

export function applyFilters<T extends { name: string; colors: Color[]; rarity: Rarity }>(cards: T[], f: Filters): T[] {
  const q = f.search.trim().toLowerCase();
  return cards.filter(
    (c) => (!f.colors.length || c.colors.some((x) => f.colors.includes(x))) && (f.rarity === 'all' || c.rarity === f.rarity) && (!q || c.name.toLowerCase().includes(q)),
  );
}
