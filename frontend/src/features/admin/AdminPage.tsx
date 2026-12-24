import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../../shared/api/http';
import type { Card } from '../../shared/api/types';
import { playSfx } from '../../shared/audio/sfx';
import { formatDice } from '../../shared/game/board';
import { cardRules, movementOf, ruleText, typeLine } from '../../shared/game/cardText';
import { lang, t } from '../../shared/i18n';
import { useCatalog } from '../../shared/store/catalog';
import { useWallet } from '../../shared/store/wallet';
import { cardThumb } from '../../shared/ui/art';
import { openPreview } from '../../shared/ui/CardPreview';
import { ManaCost } from '../../shared/ui/ManaCost';
import { Button, CoinIcon, inputClass, PageTitle, Panel, SectionTitle } from '../../shared/ui/primitives';
import { COLOR_META, RARITY_META, realmOf } from '../../shared/ui/theme';
import { toast } from '../../shared/ui/toast';
import { applyFilters, CardFilters, emptyFilters, setName } from '../collection/CardFilters';

const AMOUNTS = [500, 1000, 5000, 10000];
const MAX_COINS = 100_000;

/** Adds coins to the administrator's own account. */
function CoinsPanel() {
  const { coins, set } = useWallet();
  const [amount, setAmount] = useState('1000');
  const [busy, setBusy] = useState(false);
  const n = Number(amount);
  const valid = Number.isInteger(n) && n >= 1 && n <= MAX_COINS;

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      set((await api.addCoins(n)).coins);
      playSfx('coins');
      toast(t('{n} coins added', { n }), 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="mb-10 px-5 py-5">
      <form onSubmit={add} className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="mr-auto">
          <h2 className="font-display text-xl font-bold text-gold">{t('Add coins to my account')}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-mist">
            {t('You have {n}', { n: (coins ?? 0).toLocaleString(lang()) })} <CoinIcon className="h-4 w-4" />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {AMOUNTS.map((a) => (
            <Button key={a} type="button" size="sm" variant="ghost" aria-pressed={n === a} onClick={() => setAmount(String(a))}>
              {a.toLocaleString(lang())}
            </Button>
          ))}
        </div>
        <label className="w-36">
          <span className="mb-1.5 block text-sm font-bold text-mist">{t('Amount')}</span>
          <input type="number" min={1} max={MAX_COINS} required value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </label>
        <Button disabled={busy || !valid}>{t('Add coins')}</Button>
      </form>
    </Panel>
  );
}

const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, mythic: 3 };
const averageAttack = (c: Card) => (c.unit?.attack ? c.unit.attack.base + (c.unit.attack.count * (c.unit.attack.sides + 1)) / 2 : null);

interface Column {
  id: string;
  label: string;
  /** Numbers sort from high to low first */
  value: (c: Card) => string | number | null;
  cell: (c: Card) => ReactNode;
  className?: string;
}

const NONE = <span className="text-mist/50">·</span>;
const number = (n: number | null | undefined) => (n ? <b className="tabular-nums">{n}</b> : NONE);
const isPiece = (c: Card) => c.type === 'creature';

const COLUMNS: Column[] = [
  { id: 'code', label: 'Code', value: (c) => c.code, cell: (c) => <span className="text-sm tabular-nums text-mist">{c.code}</span> },
  {
    id: 'name',
    label: 'Name',
    value: (c) => c.name,
    cell: (c) => (
      <span className="flex min-w-52 items-center gap-3">
        <img src={cardThumb(c.code)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} className="h-9 w-12 shrink-0 rounded object-cover object-[50%_28%]" />
        <b>{c.name}</b>
      </span>
    ),
  },
  { id: 'type', label: 'Type', value: typeLine, cell: (c) => typeLine(c) },
  {
    id: 'realm',
    label: 'Realm',
    value: (c) => 'WUBRGC'.indexOf(realmOf(c)),
    cell: (c) => <span style={{ color: COLOR_META[realmOf(c)].glow }}>{c.colors.length > 1 ? c.colors.map((x) => COLOR_META[x].name).join(' / ') : COLOR_META[realmOf(c)].name}</span>,
  },
  { id: 'cost', label: 'Cost', value: (c) => c.manaValue, cell: (c) => (c.manaCost ? <ManaCost cost={c.manaCost} s="sm" /> : NONE) },
  { id: 'attack', label: 'Attack', value: averageAttack, cell: (c) => (averageAttack(c) ? <b className="whitespace-nowrap tabular-nums">{formatDice(c.unit!.attack)}</b> : NONE) },
  { id: 'hp', label: 'HP', value: (c) => c.unit?.hp ?? null, cell: (c) => number(c.unit?.hp) },
  { id: 'move', label: 'Movement', value: (c) => (isPiece(c) ? movementOf(c) : null), cell: (c) => number(isPiece(c) ? movementOf(c) : null) },
  { id: 'range', label: 'Range', value: (c) => (isPiece(c) ? c.unit!.range : null), cell: (c) => number(isPiece(c) ? c.unit!.range : null) },
  { id: 'rarity', label: 'Rarity', value: (c) => RARITY_RANK[c.rarity], cell: (c) => <span style={{ color: RARITY_META[c.rarity].color }}>{RARITY_META[c.rarity].label}</span> },
  { id: 'set', label: 'Expansion', value: (c) => setName(c.set), cell: (c) => <span className="whitespace-nowrap">{setName(c.set)}</span> },
  { id: 'rules', label: 'Rules', value: (c) => cardRules(c).length, cell: (c) => <span className="line-clamp-2 text-sm leading-snug text-mist">{cardRules(c).map(ruleText).join(' ')}</span>, className: 'min-w-72 max-w-md' },
];

function CardTable() {
  const list = useCatalog((s) => s.list);
  const [filters, setFilters] = useState(emptyFilters);
  const [sort, setSort] = useState<{ id: string; down: boolean }>({ id: 'code', down: false });

  const rows = useMemo(() => {
    const { value } = COLUMNS.find((c) => c.id === sort.id)!;
    const sign = sort.down ? -1 : 1;
    return applyFilters(list, filters).sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      // Cards without the value always go last
      if (x === null || y === null) return Number(x === null) - Number(y === null) || a.code.localeCompare(b.code);
      return sign * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string, lang())) || a.code.localeCompare(b.code);
    });
  }, [list, filters, sort]);

  const sortBy = (col: Column) => setSort((s) => (s.id === col.id ? { id: col.id, down: !s.down } : { id: col.id, down: ['attack', 'hp', 'move', 'range', 'rarity', 'rules'].includes(col.id) }));

  return (
    <section>
      <SectionTitle className="mb-5">{t('All the cards')}</SectionTitle>
      <CardFilters value={filters} onChange={setFilters} lands />
      <p className="mb-3 mt-5 text-mist" role="status">
        {t('{n} of {total} cards', { n: rows.length, total: list.length })}
      </p>
      <div className="panel-inset max-h-[75vh] overflow-auto rounded-lg">
        <table className="w-full border-collapse text-left text-[0.92rem]">
          <thead className="sticky top-0 z-10 bg-[#141a2e] shadow-[0_1px_0_rgb(236_200_119/0.4)]">
            <tr>
              {COLUMNS.map((col) => {
                const on = sort.id === col.id;
                const Arrow = sort.down ? ArrowDown : ArrowUp;
                return (
                  <th key={col.id} aria-sort={on ? (sort.down ? 'descending' : 'ascending') : 'none'} className="p-0">
                    <button onClick={() => sortBy(col)} className={`flex w-full items-center gap-1 whitespace-nowrap px-3 py-2.5 font-display font-bold transition hover:text-gold ${on ? 'text-gold' : 'text-parchment'}`}>
                      {t(col.label)}
                      <Arrow className={`h-3.5 w-3.5 ${on ? '' : 'invisible'}`} aria-hidden />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((card) => (
              <tr
                key={card.code}
                tabIndex={0}
                onClick={() => openPreview(card, { siblings: rows })}
                onKeyDown={(e) => e.key === 'Enter' && openPreview(card, { siblings: rows })}
                className="cursor-pointer border-t border-white/6 transition-colors hover:bg-white/6 focus-visible:bg-white/10"
              >
                {COLUMNS.map((col) => (
                  <td key={col.id} className={`px-3 py-1.5 align-middle ${col.className ?? ''}`}>
                    {col.cell(card)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="py-14 text-center text-lg text-mist">{t('No card matches these filters.')}</p>}
      </div>
    </section>
  );
}

/** Only for administrators (ADMIN_EMAILS on the server, spec 010). */
export function AdminPage() {
  return (
    <>
      <PageTitle title={t('Administration')} subtitle={t('Coins for your tests and every card in the game.')} />
      <CoinsPanel />
      <CardTable />
    </>
  );
}
