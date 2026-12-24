import { Minus, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../../shared/api/http';
import type { Card, Deck } from '../../shared/api/types';
import { useCatalog } from '../../shared/store/catalog';
import { CardView } from '../../shared/ui/CardView';
import { cardThumb } from '../../shared/ui/art';
import { openPreview } from '../../shared/ui/CardPreview';
import { ManaCost, ManaPip } from '../../shared/ui/ManaCost';
import { Button, inputClass, PageTitle, Panel, Spinner } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { applyFilters, CardFilters, CopiesTag, emptyFilters } from '../collection/CardFilters';
import { t } from '../../shared/i18n';
import { translateError } from '../../shared/i18n/errors';

const MAX_COPIES = 4;

export function DeckEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { list, cards } = useCatalog();
  const [owned, setOwned] = useState<Record<string, number> | null>(null);
  const [name, setName] = useState(() => t('New deck'));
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
    const others = list.filter((c) => c.type !== 'land' && owned?.[c.code]).sort((a, b) => a.manaValue - b.manaValue || a.name.localeCompare(b.name));
    return [...lands, ...others];
  }, [list, owned]);

  const deckCards = Object.entries(entries)
    .map(([code, qty]) => ({ card: cards[code], qty }))
    .filter((x) => x.card)
    .sort((a, b) => Number(a.card.type === 'land') - Number(b.card.type === 'land') || a.card.manaValue - b.card.manaValue);
  const total = deckCards.reduce((s, x) => s + x.qty, 0);
  const lands = deckCards.filter((x) => x.card.type === 'land').reduce((s, x) => s + x.qty, 0);
  const curve = [1, 2, 3, 4, 5, 6].map((mv) => deckCards.filter((x) => x.card.type !== 'land' && Math.min(x.card.manaValue, 6) === mv).reduce((s, x) => s + x.qty, 0));
  const maxCurve = Math.max(1, ...curve);

  async function save() {
    const payload = Object.entries(entries).map(([cardCode, quantity]) => ({ cardCode, quantity }));
    try {
      const deck = id ? await api.updateDeck(id, name, payload) : await api.createDeck(name, payload);
      setSaved(deck);
      toast(deck.valid ? t('Deck saved and ready to play!') : t('Deck saved (not playable yet)'), deck.valid ? 'success' : 'info');
      if (!id) navigate(`/decks/${deck.id}`, { replace: true });
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  const visible = applyFilters(pool, filters);
  const listed = deckCards.map((x) => x.card);

  if (!owned) return <Spinner label={t('Laying out your cards')} />;

  return (
    <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section className="min-w-0">
        <PageTitle title={id ? t('Edit deck') : t('New deck')} subtitle={t('Click a card to add it. Right click shows it up close.')} />
        <div className="mb-8">
          <CardFilters value={filters} onChange={setFilters} />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(10.6rem,40vw),1fr))] justify-items-center gap-x-3 gap-y-9 sm:gap-x-5">
          {visible.map((card) => {
            const inDeck = entries[card.code] ?? 0;
            const full = inDeck >= limit(card);
            return (
              <div key={card.code} className="relative">
                <CardView card={card} onClick={full ? undefined : () => add(card)} preview={false} siblings={visible} dimmed={full} title={full ? t('No more copies of {name}', { name: card.name }) : t('Add {name}', { name: card.name })} />
                <CopiesTag muted={!inDeck}>{card.type === 'land' ? `${inDeck}` : `${inDeck} / ${limit(card)}`}</CopiesTag>
              </div>
            );
          })}
        </div>
      </section>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Panel className="px-4 py-4">
          <input value={name} maxLength={40} aria-label={t('Deck name')} onChange={(e) => setName(e.target.value)} className={`${inputClass} font-display text-lg font-bold`} />
          <div className="mt-4 flex items-baseline justify-between">
            <span>
              <b className={`font-display text-2xl tabular-nums ${total >= 40 ? 'text-gold' : 'text-foe'}`}>{total}</b> <span className="text-mist">{t('of 40 cards')}</span>
            </span>
            <span className="text-mist">
              {t('{n} lands ({pct}%)', { n: lands, pct: total ? Math.round((lands / total) * 100) : 0 })}
            </span>
          </div>
          {/* Mana curve: how many cards cost 1, 2, 3… */}
          <div className="mt-3 flex h-20 items-end gap-2" role="img" aria-label={`${t('Mana curve')}: ${curve.map((n, i) => t('{n} cards of cost {cost}', { n, cost: i === 5 ? '6+' : i + 1 })).join(', ')}`}>
            {curve.map((n, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-bold leading-none text-mist">{n || ''}</span>
                <motion.div className="w-full rounded-t-sm bg-[linear-gradient(180deg,#ffe9ad,#9c7433)]" animate={{ height: `${Math.max(2, (n / maxCurve) * 42)}px` }} transition={{ type: 'spring', stiffness: 260, damping: 24 }} />
                <ManaPip color="C" amount={i + 1} s="sm" />
              </div>
            ))}
          </div>
          <ul className="mt-4 max-h-[calc(100dvh-29rem)] min-h-40 space-y-1 overflow-y-auto pr-1">
            {deckCards.map(({ card, qty }) => (
              <li
                key={card.code}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openPreview(card, { siblings: listed });
                }}
                className="group relative flex h-9 items-center gap-2 overflow-hidden rounded bg-[#0b0e1a] pl-2 pr-1 shadow-[inset_0_0_0_1px_rgb(236_200_119/0.16)]"
              >
                {/* The painting shows on the right half of the row */}
                <img src={cardThumb(card.code)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} className="absolute inset-y-0 right-0 h-full w-3/5 object-cover object-[50%_28%] opacity-60 [mask:linear-gradient(90deg,transparent,#000_70%)]" />
                <span className="relative w-5 text-center font-display font-extrabold text-gold">{qty}</span>
                <button onClick={() => openPreview(card, { siblings: listed })} className="relative min-w-0 flex-1 truncate text-left font-bold [text-shadow:0_1px_4px_#000]">
                  {card.name}
                </button>
                <span className="relative">
                  <ManaCost cost={card.manaCost} s="sm" />
                </span>
                <button onClick={() => sub(card.code)} className="relative grid h-7 w-7 place-items-center rounded bg-black/55 hover:bg-foe/70" aria-label={t('Remove one {name}', { name: card.name })}>
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => add(card)} disabled={qty >= limit(card)} className="relative grid h-7 w-7 place-items-center rounded bg-black/55 hover:bg-[#2f9159] disabled:opacity-30" aria-label={t('Add one {name}', { name: card.name })}>
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {!deckCards.length && <li className="py-6 text-center text-mist">{t('The deck is empty. Click cards to add them.')}</li>}
          </ul>
          {saved && !saved.valid && (
            <ul className="mt-3 space-y-1 text-sm text-foe">
              {saved.issues.map((i) => (
                <li key={i}>{translateError(i)}</li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex gap-3">
            <Button className="flex-1" onClick={save}>
              {t('Save deck')}
            </Button>
            <Button variant="ghost" onClick={() => navigate('/decks')}>
              {t('Back')}
            </Button>
          </div>
        </Panel>
      </aside>
    </div>
  );
}
