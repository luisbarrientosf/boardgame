# 011 — Profile, dice and card backs, table polish

Branch `claude/project-thread-1msypb` (built on spec 010). Extends 009 and 010. Nothing here changes the rules of the game.

## Profile
- Page `/profile`: account, coins, discovered cards, recent wins, a link to `/admin` for administrators, and the player's choice of
  **dice** and **card back**. Every choice is saved at once.
- Everything is free and available to everybody. Selling or unlocking cosmetics would need its own spec.
- `GET /profile` → `{ diceSkin, cardBack }`. `PATCH /profile` changes one or both; unknown ids are a 400.
- Table `profiles` (one optional row per user). Ids live in `modules/profile/domain/cosmetics.ts`; a stored id that no longer
  exists falls back to the default.
- A room copies the choice of each player when they enter (`RoomPlayer.cosmetics`), so both players see each other's dice and
  backs, and a change in the profile applies from the next match. The bot picks both at random.

| Dice | Card backs |
|---|---|
| `nexus` (blue for you, red for the rival), `obsidian`, `ivory`, `jade`, `lava`, `frost`, `sakura`, `cosmos` | `classic`, `dragon`, `moon`, `tide`, `forest`, `sun`, `sakura`, `clockwork` |

Adding one: id in the backend list and in `shared/api/types.ts`, its painter in `shared/dice/skins.ts` or its `back-<id>` prompt in
`scripts/art/prompts.py`, and its name in `ProfilePage.tsx` + `es.ts`.

## Dice
- Real geometry with rounded edges (d4, d6, d8 and the d2 coin), painted faces with relief and physical materials (`shared/dice`).
- Thrown from their owner's side, three bounces, and they stop on the server's result. A maximum roll gets a golden burst.
- One canvas stays mounted and asleep during the match, so a roll never waits for WebGL. It must keep `pointer-events: none`.

## Table
- 3D frame: walnut skirt, gold mouldings, enamel band and corner brackets with the color of each side. The camera always fits the
  whole table on the screen.
- The Nexus is smaller in both views.
- **Hand**: cards show their ability. Cards that cannot be played right now are slightly faded; touching one shows it in full.
- **Phones and tablets**: `narrow` (upright) and `short` (lying down) layouts in `index.css`. The whole board and the whole hand are
  always on the screen; the response window takes the place of the top bar; the large card fits the screen with its buttons under the name.
- **Touch**: the board and the hand own their gestures (`touch-action: none`). A press becomes a drag after 12 px (6 with a mouse); if
  the system cancels the gesture, the unit goes back to its square.

## Cards
- **Mythics are borderless full art**: the painting reaches the edge, with a thin rainbow line and no plates over it.
- **Foil** (rares gold, mythics rainbow): the color bands stay, plus two layers of glitter flakes and stars that twinkle. Only
  `transform` and `opacity` are animated, and `prefers-reduced-motion` stops them.

## Admin
Unchanged from spec 010: `/admin` has the table of every card and the form that adds coins to the administrator's own account. The
server checks `ADMIN_EMAILS` on every call.
