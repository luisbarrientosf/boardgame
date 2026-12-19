# 008 — Spells, diamond movement and terrain

Status: implemented on branch `feature/tactics-board`. Extends spec 007.

## 1. Diamond movement
- Units move in **4 directions** (up, down, left, right). No diagonal steps, so the reach of a unit is a
  **diamond** (Manhattan distance), not a square.
- Passing through allies / blocked by enemies and Nexuses: unchanged.

### Attack reach (`card.unit`: `range`, `attackShape?`, `minRange?`)
- **Default: a diamond** too — any square at Manhattan distance `minRange..range` (melee = the 4 orthogonal neighbours).
- `attackShape: 'line'` — straight rows/columns only (Sunspear Captain, Admiral of Currents, Cindermaw Wyvern).
- `attackShape: 'diagonal'` — true diagonals only, distance counted along the diagonal (Nightfang Bat, Crypt Stalker,
  Lich of the Sunken Crypt).
- `minRange: 2` — cannot hit adjacent squares (Stormglass Djinn, Crag Slinger, Thicket Ranger).
- The `range` terrain perk adds 1 to the max of ranged units. Badges: `🏹3` diamond, `╋` lines, `✕` diagonals, `🏹2-3` min range.

### Attack damage: flat by default, dice only on some cards
- Most units deal **flat damage** (`attack = {base: N, count: 0}`), shown as a plain number ("⚔4"). By power 0–8:
  2, 3, 4, 5, 6, 7, 8, 10, 11 (ranged units −1, min 1). Flat attacks roll nothing: no dice overlay and no board delay.
- Only wild or magical attackers keep dice (`DICE_ATTACKERS`, 20 cards: W10, W12, U05, U09, U12, B05, B07, B09, B10,
  B12, R03, R05, R06, R08, R10, R11, R12, G04, G08, G11), with about the same average (e.g. `2+1d6`).
- Bonus dice still stack on any unit: empower (ability / Battle Rage) and the `attack` terrain perk (+1d4) → "4+d4".
- Token badge, unit tooltip and the large card opened from a token show the **live** attack: base + bonus dice +
  active terrain perk, with the damage range and why ("+1d6 empowered, +1d4 forest perk"), current HP and +1 range perk.

## 2. Terrain
Every match gets a random **terrain map** (`state.terrain[y][x]`), point-symmetric (square `(x, y)` mirrors
`(8-x, 8-y)`) so both sides get the same board. Home rows (0 and 8) are always plains.

| Terrain | Icon | Cost to enter | Notes |
|---|---|---|---|
| `plains` | 🌾 | 1 | Default. |
| `forest` | 🌲 | 2 | Clusters. |
| `sand` | 🏜️ | 2 | Small patches. |
| `river` | 🌊 | 2 | Flows across the middle row (80% of maps), with a pair of fords (plains gaps). |
| `mountain` | ⛰️ | 3 | Rare, never in the deploy zone. |

- Path cost is the cheapest 4-direction path where each step costs the terrain of the square entered
  (shortest-path, not BFS).
- **First step rule:** a unit with any movement left can always step into one adjacent square, even if
  its terrain costs more than what is left; that step spends all its remaining movement. This keeps 1-square
  units from being stuck behind a forest or a river.

### Terrain affinity (`card.unit.terrain`)
Some creatures are at home in one terrain: `{ type, perk }`.
- They always pay **1** to enter their terrain (stride).
- While **standing** on it they get their perk:
  - `attack` — +1d4 to their attacks.
  - `guard` — take 2 less damage from attacks and spells (min 0).
  - `range` — ranged units hit 1 square further.

## 3. Spells
New card type `spell` (`card.spell`). Cast from the hand during your main phase by paying its cost and choosing
a target square: `cast {iid, x, y}` (same action as deploying). The card goes to the graveyard.

| Effect | Target | What it does |
|---|---|---|
| `damage` | enemy unit (or enemy Nexus when `nexus: true`) | Deals the dice as direct damage. |
| `destroy` | enemy unit | Destroys it outright. |
| `heal` | your unit | Restores the dice in HP (not above max). |
| `empower` | your unit | Its next attack this turn adds the dice ("sumar daño"). |
| `haste` | your unit | Gains the dice in squares of movement this turn. |
| `shield` | your unit | **Immune** to all damage and enemy spells until the start of your next turn (🛡️ on the token). |

- Spells have no range limit: any valid target on the board.
- A shielded unit cannot be targeted by enemy spells; attacks against it deal 0.
- Spell rolls use `lastRoll` with `kind: 'spell'` (damage / heal / haste totals), `iid` = the target unit
  (or the spell card for a Nexus hit), plus `spell` = card code, so clients can show the dice and the effect.

## 4. Cards
- ~20 spells across the five colors (commons to rares), and terrain affinity on ~20 creatures (5 new ones
  built for it). Card UI: spells show their effect line instead of attack/HP; creatures with affinity show a
  terrain chip (e.g. `🌲 +1d4 atk`).
- Starter decks swap a few creatures for spells. Packs include spells automatically.

## 5. Bot
- Casts spells when useful: kill shots with `damage`/`destroy` (highest value first), `damage` to the Nexus
  when nothing else, `heal` a unit missing ≥ 3 HP, `empower` a unit that has a target, `shield` its most valuable
  unit that is in enemy reach, `haste` a unit that cannot reach a target otherwise.
- Pathing uses the terrain costs.

## 6. Client
- Squares are tinted and marked by terrain (2D: colored squares + small icon; 3D: tinted tiles with simple props:
  trees, rocks, water, dunes). Resting the pointer on a square (~0.5 s) shows a tooltip: terrain, what it costs to
  enter, which units are native there and their perk, and whose deploy zone it is.
- Card hover text (hand, collection) shows board stats: attack dice, HP, speed, reach, ability, terrain perk; spells show
  their effect. (The legacy power/toughness is no longer shown.)
- Spells in hand: drag onto a valid target (the arrow turns red/green) or press **Cast** in the large card and
  click a target. Valid targets glow; invalid squares do nothing.
- Shielded tokens show a bubble/🛡️; affinity perks active on a token show the terrain icon.

## 7. Gift decks
Three ready-made 40-card decks built around spells and terrain (`catalog/domain/gift-decks.ts`):
**Spellfire Peaks (R/W)**, **Deepwood Rivers (G/U)** and **Shadow Sands (B/R)** — 17 lands, 16 creatures, 7 spells each.
- Every player gets each gift **once** (table `deck_gifts`): existing players on backend boot (plus any copies of the
  cards they are missing), new players on registration (their starting collection already covers them).
- Deleting a gift deck does not bring it back. New gifts = a new entry with a new `id`.
- Second wave (luis asked for more decks): **Twilight Order (W/B)**, **Abyssal Tides (U/B)**, **Grove Wardens (G/W)**,
  **Storm Forge (U/R)**, **Rotwood Swarm (B/G)** — same 17/16/7 shape, ids `wave2-*`. Every player now has 10 decks.
- `npm run dev` now applies pending migrations and regenerates the Prisma client before starting the API.
