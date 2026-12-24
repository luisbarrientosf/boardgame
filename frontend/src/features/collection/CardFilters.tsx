import { Search } from 'lucide-react';
import type { Card, Rarity, Tribe } from '../../shared/api/types';
import { TRIBES, tribeName } from '../../shared/game/cardText';
import { t } from '../../shared/i18n';
import { ManaPip } from '../../shared/ui/ManaCost';
import { inputClass } from '../../shared/ui/primitives';
import { COLOR_META, RARITY_META, type Realm } from '../../shared/ui/theme';

export type CardSet = NonNullable<Card['set']>;

export interface Filters {
  colors: Realm[];
  rarity: Rarity | 'all';
  type: Card['type'] | 'all';
  set: CardSet | 'all';
  tribe: Tribe | 'all';
  search: string;
}
export const emptyFilters: Filters = { colors: [], rarity: 'all', type: 'all', set: 'all', tribe: 'all', search: '' };

const REALMS: Realm[] = ['W', 'U', 'B', 'R', 'G', 'C'];
const TYPES: [Filters['type'], string][] = [
  ['all', 'All'],
  ['creature', 'Creatures'],
  ['spell', 'Spells'],
  ['artifact', 'Artifacts'],
  ['weapon', 'Weapons'],
];
const SETS: [CardSet, string][] = [
  ['genesis', 'Genesis'],
  ['sakura', 'Sakura Chronicles'],
];
export const setName = (set: Card['set']) => (set === 'basic' ? t('Basic lands') : t(SETS.find(([id]) => id === set)?.[1] ?? 'Genesis'));

const selectClass = 'panel-inset cursor-pointer rounded-md bg-[#0b0f1d] px-3 py-2 font-bold text-parchment outline-none focus:shadow-[inset_0_0_0_1px_rgb(236_200_119/0.85)]';

/** `lands` adds basic lands to the type options (the admin table lists every card). */
export function CardFilters({ value, onChange, lands = false }: { value: Filters; onChange: (f: Filters) => void; lands?: boolean }) {
  const toggle = (c: Realm) => onChange({ ...value, colors: value.colors.includes(c) ? value.colors.filter((x) => x !== c) : [...value.colors, c] });
  const types: typeof TYPES = lands ? [...TYPES, ['land', 'Lands']] : TYPES;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <label className="relative w-56">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden />
        <input placeholder={t('Search by name')} aria-label={t('Search by name')} value={value.search} onChange={(e) => onChange({ ...value, search: e.target.value })} className={`${inputClass} py-2 pl-9`} />
      </label>
      <div className="flex gap-2" role="group" aria-label={t('Realms')}>
        {REALMS.map((c) => {
          const on = value.colors.includes(c);
          const idle = !value.colors.length;
          return (
            <button
              key={c}
              onClick={() => toggle(c)}
              aria-pressed={on}
              aria-label={COLOR_META[c].name}
              title={COLOR_META[c].name}
              className={`rounded-full transition duration-200 ${on ? 'scale-115' : idle ? 'hover:scale-110' : 'opacity-40 saturate-50 hover:opacity-100'}`}
              style={on ? { boxShadow: `0 0 0 2px #fff0c0, 0 0 16px ${COLOR_META[c].glow}` } : undefined}
            >
              <ManaPip color={c} s="lg" />
            </button>
          );
        })}
      </div>
      <div className="panel-inset flex flex-wrap rounded-md p-1" role="group" aria-label={t('Card type')}>
        {types.map(([id, label]) => (
          <button key={id} onClick={() => onChange({ ...value, type: id })} aria-pressed={value.type === id} className={`rounded px-3 py-1 font-bold transition ${value.type === id ? 'bg-gold text-[#2a1a05]' : 'text-mist hover:text-parchment'}`}>
            {t(label)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label={t('Rarity')}>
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
      <div className="flex flex-wrap gap-3">
        <select value={value.set} onChange={(e) => onChange({ ...value, set: e.target.value as Filters['set'] })} aria-label={t('Expansion')} className={selectClass}>
          <option value="all">{t('Every expansion')}</option>
          {SETS.map(([id, label]) => (
            <option key={id} value={id}>
              {t(label)}
            </option>
          ))}
        </select>
        <select value={value.tribe} onChange={(e) => onChange({ ...value, tribe: e.target.value as Filters['tribe'] })} aria-label={t('Creature kind')} className={selectClass}>
          <option value="all">{t('Every kind')}</option>
          {TRIBES.map((tribe) => (
            <option key={tribe} value={tribe}>
              {tribeName(tribe)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** "Árbol" and "arbol" are the same search */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const inRealm = (card: Card, realms: Realm[]) => {
  const own: Realm[] = card.colors.length ? card.colors : [card.produces ?? 'C'];
  return own.some((c) => realms.includes(c));
};

export function applyFilters(cards: Card[], f: Filters): Card[] {
  const q = plain(f.search.trim());
  return cards.filter(
    (c) =>
      (!f.colors.length || inRealm(c, f.colors)) &&
      (f.rarity === 'all' || c.rarity === f.rarity) &&
      (f.type === 'all' || c.type === f.type) &&
      (f.set === 'all' || c.set === f.set) &&
      (f.tribe === 'all' || c.tribe === f.tribe) &&
      (!q || plain(c.name).includes(q)),
  );
}

/** How many copies: a small gold tag hanging from the card's lower edge. */
export function CopiesTag({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span className={`absolute -bottom-3 left-1/2 z-10 -translate-x-1/2 rounded px-2.5 py-1 font-display text-sm font-extrabold leading-none ${muted ? 'bg-[#1b2138] text-mist shadow-[0_0_0_1px_#05070e,0_0_0_2px_#3b4260]' : 'btn-gold'}`}>{children}</span>
  );
}
