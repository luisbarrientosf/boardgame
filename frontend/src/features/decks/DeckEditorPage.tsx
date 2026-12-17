import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api/http';
import type { Card, Deck } from '../../shared/api/types';
import { useCatalog } from '../../shared/store/catalog';
import { CardView } from '../../shared/ui/CardView';
import { ManaCost } from '../../shared/ui/ManaCost';
import { Button, Panel, Spinner } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { applyFilters, CardFilters, emptyFilters } from '../collection/CardFilters';

const MAX_COPIES = 4;

export function DeckEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { list, cards } = useCatalog();
  const [owned, setOwned] = useState<Record<string, number> | null>(null);
  const [name, setName] = useState('New deck');
  const [entries, setEntries] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState<Deck | null>(null);
  const [filters, setFilters] = useState(emptyFilters);

  useEffect(() => {
    api.collection().then((c) => setOwned(Object.fromEntries(c.cards.map((x) => [x.cardCode, x.quantity]))));
    if (id)
      api.deck(id).then((d) => {
        setName(d.name);
        setEntries(Object.fromEntries(d.cards.map((e) => [e.cardCode, e.quantity])));
        setSaved(d);
      });
  }, [id]);

  const limit = (card: Card) => (card.type === 'land' ? 60 : Math.min(MAX_COPIES, owned?.[card.code] ?? 0));
  const add = (card: Card) => setEntries((e) => ({ ...e, [card.code]: Math.min(limit(card), (e[card.code] ?? 0) + 1) }));
  const sub = (code: string) =>
    setEntries((e) => {
      const next = { ...e, [code]: (e[code] ?? 0) - 1 };
      if (next[code] <= 0) delete next[code];
      return next;
    });

  const pool = useMemo(() => {
    const lands = list.filter((c) => c.type === 'land');
    const creatures = list.filter((c) => c.type === 'creature' && owned?.[c.code]).sort((a, b) => a.manaValue - b.manaValue || a.name.localeCompare(b.name));
    return [...lands, ...creatures];
  }, [list, owned]);

  const deckCards = Object.entries(entries)
    .map(([code, qty]) => ({ card: cards[code], qty }))
    .filter((x) => x.card)
    .sort((a, b) => Number(a.card.type === 'land') - Number(b.card.type === 'land') || a.card.manaValue - b.card.manaValue);
  const total = deckCards.reduce((s, x) => s + x.qty, 0);
  const lands = deckCards.filter((x) => x.card.type === 'land').reduce((s, x) => s + x.qty, 0);
  const curve = [1, 2, 3, 4, 5, 6].map((mv) => deckCards.filter((x) => x.card.type === 'creature' && Math.min(x.card.manaValue, 6) === mv).reduce((s, x) => s + x.qty, 0));
  const maxCurve = Math.max(1, ...curve);

  async function save() {
    const payload = Object.entries(entries).map(([cardCode, quantity]) => ({ cardCode, quantity }));
    try {
      const deck = id ? await api.updateDeck(id, name, payload) : await api.createDeck(name, payload);
      setSaved(deck);
      toast(deck.valid ? 'Deck saved and ready to play!' : 'Deck saved (not playable yet)', deck.valid ? 'success' : 'info');
      if (!id) navigate(`/decks/${deck.id}`, { replace: true });
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  if (!owned) return <Spinner />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl text-gold">Your pool</h2>
          <CardFilters value={filters} onChange={setFilters} />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] justify-items-center gap-4">
          {applyFilters(pool, filters).map((card) => {
            const inDeck = entries[card.code] ?? 0;
            const full = inDeck >= limit(card);
            return (
              <div key={card.code} className="relative">
                <CardView card={card} onClick={full ? undefined : () => add(card)} dimmed={full} title={`Add ${card.name}`} />
                <span className="absolute -right-2 -top-2 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold ring-1 ring-edge">
                  {inDeck}/{card.type === 'land' ? '∞' : limit(card)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <Panel className="space-y-4">
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-edge bg-night/70 px-3 py-2 font-display text-lg outline-none focus:border-amber-400/60" />
          <div className="flex justify-between text-sm">
            <span className={total >= 40 ? 'text-emerald-400' : 'text-amber-400'}>{total} / 40+ cards</span>
            <span className="text-slate-400">{lands} lands ({total ? Math.round((lands / total) * 100) : 0}%)</span>
          </div>
          <div className="flex h-16 items-end gap-1.5" title="Mana curve (creatures)">
            {curve.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className="w-full rounded-t bg-gradient-to-t from-violet-600 to-amber-400 transition-[height]" style={{ height: `${(n / maxCurve) * 48}px` }} />
                <span className="text-[10px] text-slate-500">{i === 5 ? '6+' : i + 1}</span>
              </div>
            ))}
          </div>
          <ul className="max-h-[45vh] space-y-1 overflow-y-auto pr-1">
            {deckCards.map(({ card, qty }) => (
              <li key={card.code} className="flex items-center gap-2 rounded-md bg-white/5 px-2 py-1 text-sm">
                <span className="w-6 font-bold text-amber-300">{qty}×</span>
                <span className="flex-1 truncate">{card.art} {card.name}</span>
                <ManaCost cost={card.manaCost} s="sm" />
                <button onClick={() => sub(card.code)} className="px-1 text-slate-500 hover:text-red-400" aria-label={`Remove ${card.name}`}>−</button>
                <button onClick={() => add(card)} className="px-1 text-slate-500 hover:text-emerald-400" aria-label={`Add ${card.name}`}>+</button>
              </li>
            ))}
            {!deckCards.length && <li className="text-sm text-slate-500">Click cards on the left to add them.</li>}
          </ul>
          {saved && !saved.valid && <ul className="space-y-1 text-xs text-amber-400">{saved.issues.map((i) => <li key={i}>⚠ {i}</li>)}</ul>}
          <div className="flex gap-2">
            <Button className="flex-1" onClick={save}>Save deck</Button>
            <Button variant="ghost" onClick={() => navigate('/decks')}>Back</Button>
          </div>
        </Panel>
      </aside>
    </div>
  );
}
