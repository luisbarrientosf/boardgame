import { Pencil, Plus, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../shared/api/http';
import type { Deck } from '../../shared/api/types';
import { Button, PageTitle, Spinner } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';
import { DeckBox, deckTitle } from './DeckBox';
import { t } from '../../shared/i18n';
import { translateError } from '../../shared/i18n/errors';

export function DecksPage() {
  const [decks, setDecks] = useState<Deck[] | null>(null);
  useEffect(() => {
    api.decks().then(setDecks);
  }, []);

  async function remove(deck: Deck) {
    if (!confirm(t('Delete "{name}"?', { name: deckTitle(deck) }))) return;
    await api.deleteDeck(deck.id);
    setDecks((d) => d?.filter((x) => x.id !== deck.id) ?? null);
    toast(t('{name} deleted', { name: deckTitle(deck) }));
  }

  return (
    <>
      <PageTitle title={t('Decks')} subtitle={t('At least 40 cards and up to 4 copies of each one. Around 17 lands works well.')} />
      {!decks ? (
        <Spinner label={t('Fetching your decks')} />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(12rem,40vw),1fr))] gap-x-5 sm:gap-x-9 gap-y-11">
          <Link to="/decks/new" className="group relative grid aspect-[3/4] place-items-center rounded-md border-2 border-dashed border-gold/40 bg-night/50 text-center text-gold transition hover:border-gold hover:bg-gold/10">
            <span>
              <Plus className="mx-auto mb-2 h-10 w-10 transition group-hover:scale-125" strokeWidth={1.6} aria-hidden />
              <span className="font-display text-lg font-bold">{t('New deck')}</span>
            </span>
          </Link>
          {decks.map((deck, i) => (
            <motion.div key={deck.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 240, damping: 24, delay: Math.min(i, 12) * 0.03 }}>
              <Link to={`/decks/${deck.id}`} className="group block rounded-md transition-transform duration-300 hover:-translate-y-2" aria-label={t('Edit {name}', { name: deckTitle(deck) })}>
                <DeckBox deck={deck} />
              </Link>
              <div className="mt-4 flex items-center gap-1.5">
                <p className={`min-w-0 flex-1 leading-tight ${deck.valid ? 'text-mist' : 'text-foe'}`} title={deck.issues.map(translateError).join('\n')}>
                  {deck.valid ? t('{n} cards, {lands} lands', { n: deck.cardCount, lands: deck.landCount }) : translateError(deck.issues[0])}
                </p>
                <Link to={`/decks/${deck.id}`} title={t('Edit')} aria-label={t('Edit {name}', { name: deckTitle(deck) })} className="grid h-9 w-9 place-items-center rounded-md text-mist hover:bg-white/10 hover:text-gold">
                  <Pencil className="h-4 w-4" />
                </Link>
                <button title={t('Delete')} aria-label={t('Delete {name}', { name: deckTitle(deck) })} onClick={() => remove(deck)} className="grid h-9 w-9 place-items-center rounded-md text-mist hover:bg-foe/15 hover:text-foe">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          ))}
          {!decks.length && (
            <p className="self-center text-mist">
              {t('You have no decks yet.')} <Button variant="ghost" size="sm" onClick={() => location.assign('/decks/new')}>{t('Build the first one')}</Button>
            </p>
          )}
        </div>
      )}
    </>
  );
}
