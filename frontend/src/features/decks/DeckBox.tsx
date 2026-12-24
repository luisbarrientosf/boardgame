import type { Card, Color, Deck } from '../../shared/api/types';
import { useCatalog } from '../../shared/store/catalog';
import { cardArt } from '../../shared/ui/art';
import { ManaPip } from '../../shared/ui/ManaCost';
import { COLOR_META } from '../../shared/ui/theme';
import { t } from '../../shared/i18n';

type Catalog = Record<string, Card>;
const RANK = { common: 0, uncommon: 1, rare: 2, mythic: 3 };

export function deckColors(deck: Deck, cards: Catalog): Color[] {
  const set = new Set<Color>();
  for (const e of deck.cards) cards[e.cardCode]?.colors.forEach((c) => set.add(c));
  return (['W', 'U', 'B', 'R', 'G'] as Color[]).filter((c) => set.has(c));
}

/** The creature on the deck's box: its rarest, most expensive one. */
export function deckChampion(deck: Deck, cards: Catalog): Card | undefined {
  return deck.cards
    .map((e) => cards[e.cardCode])
    .filter((c) => c?.type === 'creature')
    .sort((a, b) => RANK[b.rarity] - RANK[a.rarity] || b.manaValue - a.manaValue || a.code.localeCompare(b.code))[0];
}

/** "Ember Wilds (R/G)" → "Ember Wilds": the sigils already show the colors. The game's own decks are translated. */
export const deckTitle = ({ name }: Pick<Deck, 'name'>) => {
  const title = name.replace(/\s*\([WUBRG/]+\)$/, '');
  return title === name ? name : t(title);
};

/** A deck drawn as a printed box with its champion on the front. */
export function DeckBox({ deck, selected = false, className = '' }: { deck: Deck; selected?: boolean; className?: string }) {
  const cards = useCatalog((s) => s.cards);
  const colors = deckColors(deck, cards);
  const champion = deckChampion(deck, cards);
  const [a, b] = [COLOR_META[colors[0] ?? 'C'], COLOR_META[colors[1] ?? colors[0] ?? 'C']];
  return (
    <div className={`relative aspect-[3/4] w-full ${className}`}>
      {/* Side of the box */}
      <div className="absolute inset-y-[1.5%] -right-[4.5%] left-1/2 rounded-r-md brightness-50" style={{ background: `linear-gradient(180deg, ${b.metal[1]}, ${b.metal[2]})` }} />
      <div
        className="absolute inset-0 overflow-hidden rounded-md bg-night transition-shadow duration-300"
        style={{
          boxShadow: selected
            ? `0 0 0 2px #fff0c0, 0 0 0 4px #05070e, 0 0 34px 4px ${a.glow}aa, 0 22px 34px -14px #000`
            : `0 0 0 1.5px ${a.metal[1]}, 0 0 0 3px #05070e, 0 18px 28px -14px #000`,
        }}
      >
        {champion && <img src={cardArt(champion.code)} alt="" loading="lazy" draggable={false} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} className="h-full w-full object-cover object-[50%_20%] transition-transform duration-700 group-hover:scale-[1.07]" />}
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgb(5 7 14 / 0.35), transparent 30%, transparent 45%, rgb(5 7 14 / 0.95) 88%), linear-gradient(120deg, ${a.glow}2e, transparent 45%, ${b.glow}2e)` }} />
        <div className="absolute inset-x-0 top-[5%] flex justify-center gap-1">
          {colors.map((c) => (
            <ManaPip key={c} color={c} s="md" />
          ))}
        </div>
        <p className="absolute inset-x-1.5 bottom-[7%] text-balance text-center font-display text-[0.92rem] font-bold leading-[1.1] text-[#fff5dc] [text-shadow:0_2px_5px_#000,0_0_12px_#000]">{deckTitle(deck)}</p>
      </div>
    </div>
  );
}
