# Art direction

**World**: five realms fight over the Nexus. Every screen is a painted place, the UI is aged gold metal over ink-blue lacquer,
and each realm brings one glow color. Nothing in the UI uses emoji: use `shared/ui/icons.tsx` (own sigils + lucide icons).

| Realm | Mana | Sigil | Metal | Glow |
|---|---|---|---|---|
| Dawn | W | sun | pale gold | `#ffdf8a` |
| Tide | U | drop | steel blue | `#5cc4ff` |
| Dusk | B | crescent and star | amethyst | `#b087ff` |
| Ember | R | flame | copper | `#ff7a3d` |
| Wild | G | leaf | verdigris | `#7ee06d` |
| Colorless | C | cut gem | steel | `#c9dcf2` |

- **Ally = blue (`--color-ally`), enemy = red (`--color-foe`), usable now = pale blue glow, gold = the UI itself.**
- **Type**: Cinzel (titles, names, numbers), Alegreya Sans (interface), Alegreya (rules and flavor text). Self-hosted.
- **Cards** (`CardView`): black border, realm metal, name plate, painting, type line with rarity gem, rules, stats. All sizes
  share one layout measured in `cqw`. Rares, mythics and lands are full art; mythics have no border or plates at all. Rares have
  gold foil and mythics rainbow foil (`shared/ui/Foil.tsx`): color bands, glitter flakes and twinkling stars. Foil reads
  `--px / --py / --holo`, set by `TiltGlare`.
- **Dice** (`shared/dice`): rounded solids with engraved numbers. A new set needs body, edge and number that contrast at a glance;
  the face that shows the result must never mirror a light.
- **Building blocks**: `Button` (`primary`, `ghost`, `danger`, `success`; `size="lg"` once per screen), `Panel`,
  `SectionTitle`, `Scene` (painted backdrop + embers), `Logo`, `DeckBox`, `PackArt`.
- Animate only `transform` and `opacity`; respect `prefers-reduced-motion`.

## Illustrations
- `frontend/public/art/cards/<code>.webp` (full), `art/thumbs/<code>.webp` (300 px: tokens, hand, lists), `art/ui/*.webp`.
- Made with **FLUX.2 [klein] 4B** (Apache 2.0, runs on CPU), 4 steps, seed 7. Prompts and sizes: `scripts/art/prompts.py`;
  generator: `scripts/art/generate.py`.
- **Genesis** is painted fantasy; **Sakura Chronicles** (`SKR-*`) is anime cel shading: bold ink lines, speed lines, cherry
  petals, one strong realm color. Keep mechas and heroes away from known franchises (the first Mecha Titan was redone for that).
- Card backs (`back-*`) are mirrored from their left half, so they are symmetrical; `card-back` keeps its five colors and is not.
- A new card needs a prompt there and its files (full painting, thumbnail and, for creatures, the token portrait framed in
  `scripts/art/focus.py`). Until then the card shows its emoji (`card.art`) as a fallback.
