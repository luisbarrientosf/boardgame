import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api/http';
import type { Color, Deck } from '../../shared/api/types';
import { useCatalog } from '../../shared/store/catalog';
import { ManaPip } from '../../shared/ui/ManaCost';
import { Button, PageTitle, Spinner } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';

export function deckColors(deck: Deck, cards: ReturnType<typeof useCatalog.getState>['cards']): Color[] {
  const set = new Set<Color>();
  for (const e of deck.cards) cards[e.cardCode]?.colors.forEach((c) => set.add(c));
  return (['W', 'U', 'B', 'R', 'G'] as Color[]).filter((c) => set.has(c));
}

export function DecksPage() {
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const cards = useCatalog((s) => s.cards);
  useEffect(() => {
    api.decks().then(setDecks);
  }, []);

  async function remove(deck: Deck) {
    if (!confirm(`Delete "${deck.name}"?`)) return;
    await api.deleteDeck(deck.id);
    setDecks((d) => d?.filter((x) => x.id !== deck.id) ?? null);
    toast('Deck deleted');
  }

  return (
    <>
      <PageTitle title="My Decks" subtitle="40+ cards, up to 4 copies of each creature. Aim for ~17 lands." actions={<Link to="/decks/new"><Button>+ New deck</Button></Link>} />
      {!decks ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((deck, i) => {
            const top = deck.cards.map((e) => cards[e.cardCode]).filter((c) => c?.type === 'creature').sort((a, b) => b.manaValue - a.manaValue)[0];
            return (
              <motion.div key={deck.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="group relative overflow-hidden rounded-2xl border border-edge bg-panel/80 p-5">
                <span className="pointer-events-none absolute -right-4 -top-6 text-8xl opacity-15 transition group-hover:scale-110 group-hover:opacity-25">{top?.art ?? '🂠'}</span>
                <div className="flex gap-1">{deckColors(deck, cards).map((c) => <ManaPip key={c} color={c} />)}</div>
                <h3 className="mt-2 font-display text-lg font-semibold">{deck.name}</h3>
                <p className="text-sm text-slate-400">{deck.cardCount} cards · {deck.landCount} lands</p>
                <p className={`mt-2 text-xs font-medium ${deck.valid ? 'text-emerald-400' : 'text-amber-400'}`}>{deck.valid ? '✓ Ready to play' : `⚠ ${deck.issues[0]}`}</p>
                <div className="mt-4 flex gap-2">
                  <Link to={`/decks/${deck.id}`}><Button variant="ghost">Edit</Button></Link>
                  <Button variant="ghost" className="text-red-300" onClick={() => remove(deck)}>Delete</Button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </>
  );
}
