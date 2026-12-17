# Spec 003 — Decks

## Rules
- Playable deck: **at least 40 cards**, at most 100.
- Max 4 copies of each creature, and never more copies than owned.
- Basic lands are unlimited and free.
- Decks can be saved while invalid; the API returns `valid`, `issues[]`, `cardCount`, `landCount`.
- Max 30 decks per user.

## Starter decks (40 cards, 17 lands ≈ 42%)
- **Ember Wilds (R/G)**: 9 Cinder Peak, 8 Verdant Grove, 23 creatures, curve peaking at 2–3.
- **Tidal Bastion (W/U)**: 9 Radiant Meadow, 8 Mistral Lagoon, 23 creatures, defensive curve.

## Endpoints
`GET/POST /api/decks` · `GET/PUT/DELETE /api/decks/:id`

## UI
`/decks` list with color identity and validity · `/decks/new`, `/decks/:id` editor with pool (filters), deck list (+/−),
mana curve, land ratio and validation issues.
