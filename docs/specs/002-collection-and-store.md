# Spec 002 — Collection, coins, store and pack opening

## Economy
- Start: 1000 coins. Match reward: +100 win, +25 loss.
- Packs (lands never appear in packs):

| Pack | Price | Contents |
| --- | --- | --- |
| Genesis Booster | 100 | 6 common, 3 uncommon, 1 rare (1/8 upgrades to mythic) |
| Genesis Vault | 300 | 2 uncommon, 3 rare (each 1/4 upgrades to mythic) |

## Card set "Genesis"
65 cards: 12 creatures per color (6–7 common, 3–4 uncommon, 2 rare, 1 mythic) + 5 basic lands.
Colors: W Dawn, U Tide, B Dusk, R Ember, G Wild. Stat budget ≈ `power + toughness = 2 × mana value + 1`, +1/+2 for higher rarity.
Source of truth: `backend/src/modules/catalog/domain/card-set.seed.ts` (seeded into Mongo on boot).

## Endpoints
`GET /api/cards` · `GET /api/collection` · `GET /api/store/pack-types` · `POST /api/store/pack-types/:id/buy` ·
`GET /api/store/packs` · `POST /api/store/packs/:packId/open`

## UI
- `/cards` grid of all creatures, owned count, filters (color, rarity, search), missing cards dimmed.
- `/store` buy packs, list of unopened packs.
- `/store/open/:packId` sealed pack → shake/tear animation → face-down cards → click to flip (3D) or "Reveal all"; rare/mythic glow.
- Opening returns `newCards: boolean[]` aligned with `cards`: true for the first copy of a card the player did not own before opening. Flipped new cards show a **NEW** tag. Face-down and face-up cards tilt and catch a pointer glare.
