# Progress & checkpoints

> Resume protocol: read this file, then the spec of the next item. Update this file at the end of every
> checkpoint (or run `/checkpoint` in Claude Code). Each checkpoint = one commit on `dev`.

## Current status: profile, dice, card backs and table polish (spec 011) on branch `claude/project-thread-1msypb`, built on `claude/project-thread-cw8aem` (spec 010)

**Resume point**: spec 011 is complete. Next: luis's feedback on specs 009 to 011, then merge the branches in order. New interface
texts go through `t('English text')` and need their Spanish line in `frontend/src/shared/i18n/es.ts`; new cards also need
`cards.es.ts`, a prompt in `scripts/art/prompts.py` and a run of `scripts/art/generate.py` (see `docs/art-direction.md`); until then it shows its
old emoji icon. After pulling: `npm run setup` (there is a new migration).

## Checkpoints

| # | Date | Checkpoint | State |
| --- | --- | --- | --- |
| 1 | 2026-12-17 | Repo, branch `dev`, docker-compose (Postgres, Mongo, Mailpit) | done |
| 2 | 2026-12-17 | Backend: identity (register/login/forgot/reset), catalog (65 invented cards), collection + wallet, store + pack opening, decks, game engine, rooms over Socket.IO, match persistence in Mongo | done — verified with a bot-vs-bot match played to the end |
| 3 | 2026-12-17 | Frontend: auth screens, lobby, my decks + deck editor, my cards, store, pack opening (3D flip), game table with animations | done — verified in headless Chrome with two players |
| 4 | 2026-12-17 | Docs, specs, OpenAPI, `.claude` agents and commands | done |
| 5 | 2026-12-18 | Docker Postgres moved to host port 5433 (clash with a local PostgreSQL on Windows) | done |
| 6 | 2026-12-18 | Game table UI v2: fits the viewport, status bar on top, black cards, playable glow, rare/mythic shine, large card preview, drag & drop from hand, curved combat arrows, 2D/3D table toggle | done — checked in headless Chrome (1366×768, 1440×900); committed (65ee64b) |
| 7 | 2026-12-18 | Play vs bot (spec 006) + show/hide password toggle | done — full match vs bot verified; committed (65ee64b) |
| 8 | 2026-12-18 | Table UI v3: press-and-drag combat arrows, compact player box left of each hand, damage juice (life counter ticks through every number, shake, impact burst, red vignette, creature hit flash, juicier deaths) | done — verified with a scripted vs-bot match in headless Chrome; committed (65ee64b) |
| 9 | 2026-12-18 | **Tactics board** (spec 007, branch `feature/tactics-board`): 9×9 board, Nexus (25 HP) per player, creatures deployed as tokens, D&D-style speed (5 ft squares, diagonals cost 1), melee/ranged reach, attack = base + dice, HP bars, hover tooltips, drag to move/attack, abilities (heal / empower attack / empower move) paid with mana, dice tray, bot v2 | done — 50 bot-vs-bot games without rejected actions (~12.5 turns); deploy/move/attack/ability verified by dragging in headless Chrome |
| 10 | 2026-12-18 | Drag previews snap: a hand creature turns into its token over the nearest free deploy square; dragged units snap onto the nearest reachable square or target | done — verified in headless Chrome with off-center drops |
| 11 | 2026-12-18 | Table UI v4: real 3D board with three.js (react-three-fiber + drei; drag, deploy, tooltips, effects), 3D dice in the center with an animated total (board waits for the roll), tilting large card preview with glare, black borders (bright only when playable), hand cards lift on hover, click any token for its card, "Play" only when playable (otherwise a discreet note) and click-to-place with arrow (invalid square returns the card), damage numbers scaled by damage, DESTROYED animation, Nexus explosion, Nexus-only life UI, lands grouped by color | done — full vs-bot games in 2D and 3D (land, Play/return, deploy, move, attack, ability) in headless Chrome |
| 12 | 2026-12-19 | Move/Attack buttons on a unit's large card (pick the square with an arrow), lands dropped on the board fly to the lands zone, opponent attack arrows, releasing a unit on its own square does nothing, live "grab" hint so the opponent sees which unit you hold and where you aim (`game:grab`) | done — vs-bot games in 2D and 3D plus a two-player browser check of the grab hint |
| 13 | 2026-12-19 | Natural glare on the large card, hand cards stay in the hand with an arrow while played (others fade), no enemy card popping up after an attack, upright token art in 3D, slower bot pacing per action | done — vs-bot games in 2D and 3D in headless Chrome |
| 14 | 2026-12-19 | Tokens show attack and HP numbers; speed rebalanced to 1–3 squares per turn (luis: 1–2 normal, up to 3), empower movement is a d2 coin (3D coin in the dice overlay) | done — 50 bot-vs-bot games, all end by Nexus, ~27.6 turns on average (was ~12.5) |
| 15 | 2026-12-19 | Spent units look dull / units with actions keep the bright border; pack cards tilt + glare face down; NEW tag on cards you did not own | done — checked in headless Chrome |
| 16 | 2026-12-19 | **Spells, diamond movement and terrain** (spec 008): 4-direction movement (diamond reach), random point-symmetric terrain (plains / forest / sand / river / mountain) with movement costs and a first-step rule, terrain affinity on 22 creatures (5 new), 21 spells (damage, destroy, heal, empower, haste, shield), starter decks with 5 spells, bot v3 casts spells, 2D/3D terrain tiles and props, cast by dragging a spell onto its target or with Cast | done — 50 bot-vs-bot games without rejected actions (~39 turns, 45/50 end by Nexus); spell drag-and-cast and diamond reach checked in 2D and 3D |
| 17 | 2026-12-19 | Flat damage by default, dice only on 20 wild/magical attackers; tokens, tooltip and the large card opened from a token show the real attack now (empower dice, terrain perk, HP, range perk) | done — 50 bot-vs-bot games without rejected actions (~43 turns, 40/50 end by Nexus); preview checked in headless Chrome |
| 18 | 2026-12-19 | "Your turn" banner, match + turn clock, attack range preview after attacking (red frames over pieces, range from the move destination while dragging), 5 more gift decks (W/B, U/B, G/W, U/R, B/G) | done — vs-bot game in headless Chrome (banner, clock, hover/drag range after a UI attack); existing and new users get 10 valid decks |
| 19 | 2026-12-22 | **Visual overhaul: base** (spec 009): local art pipeline (FLUX.2 klein, Apache 2.0), realm-metal card frame, full-art rares, foil, mana sigils, Cinzel + Alegreya, buttons, panels, title screen and lobby | done — checked in headless Chrome |
| 20 | 2026-12-22 | Store, foil packs that tear open, collection and deck boxes | done — pack bought and opened in headless Chrome (desktop and 390×844) |
| 21 | 2026-12-22 | 2D table: one painted battlefield, framed tokens, Nexus medals, turn/clock HUD, lacquer dice, tapered arrows | done — vs-bot games in headless Chrome |
| 22 | 2026-12-22 | 3D table: sculpted terrain and Nexus, metal tokens with card art, light and intro camera | done — vs-bot turns in headless Chrome with software WebGL (real GPU smoothness not measured) |
| 23 | 2026-12-23 | Battle effects per realm shared by both tables, spell reveal, synthesized sound with volume and mute | done — effect sheet and sound levels measured; nobody has listened to the mix yet |
| 24 | 2026-12-23 | Polish: phone layouts, no tooltips over dice, dimming ends when the blow lands, held cards use the live turn state | done — full 2D match, 3D actions and 3D end of match, victory/defeat with two players in headless Chrome |
| 25 | 2026-12-23 | All 107 paintings (91 cards, 5 terrains, 2 Nexus, card back, 2 packs, 6 backgrounds) generated and reviewed on contact sheets | done |
| 26 | 2026-12-24 | **Rules of spec 010**: board of 5/7/9/11 squares (7 by default), main 1 → combat with priority → main 2, turn and response clocks (90 s / 20 s), artifacts, weapons, colorless cards, rush/ambush, draw triggers, synergies, root/disarm/seal, 45-card Sakura Chronicles set, 2 packs, 3 gift decks, admin API | done — 700 bot-vs-bot games on 5 to 11 squares without rejected actions (median 17 turns on 5×5, 40 on 11×11); two-player match over sockets; turn clock measured (passes to the rival at 90 s) |
| 27 | 2026-12-24 | **Interface of spec 010**: phase track, response bar, graveyards, target abilities, equip by dragging, blows played before anyone disappears, single wording for cards and tooltips (`shared/game/cardText.ts`), English/Spanish, settings panel, admin page, preview arrows everywhere | done — vs-bot matches in 2D and 3D and every page in headless Chrome (desktop and 390×844) |
| 28 | 2026-12-24 | Sakura paintings (45 cards + booster) | done — reviewed on a contact sheet |
| 29 | 2026-12-24 | **Profile** (spec 011): page with 8 sets of dice and 8 card backs, saved per account and seen by both players; link to the admin panel | done — API checked (bad ids 400, admin coins 403 for others), two-player match shows each one's backs |
| 30 | 2026-12-24 | New 3D dice, new 3D table frame, smaller Nexus, abilities on hand cards, faded unplayable cards, borderless mythics, foil with glitter and stars | done — vs-bot matches in 2D and 3D in headless Chrome (software WebGL) |
| 31 | 2026-12-24 | Phones and tablets: whole board, hand and large card on the screen at 360×640, 390×844, 667×375, 844×390, 820×1180 and 1024×768 | done — headless Chrome with touch emulation; not tried on a real phone |
| 32 | 2026-12-24 | **API ready for Cloud Run** (branch `claude/project-thread-ooq932`, from `dev`): Dockerfile, example env YAML, `npm run deploy:api`, SMTP login, `VITE_API_URL` in the frontend; steps in `docs/deploy-cloud-run.md` | done — production container checked locally (migrations over TLS, vs-bot match over sockets, resume after restart, recovery mail); not deployed yet |
| 32 | 2026-12-24 | Dragging units with a finger: the browser no longer takes the gesture as a scroll (it cut the drag and left the unit stuck), a trembling tap still opens the card, the whole square of a 3D unit can be grabbed, bigger unit under the finger | done — reproduced and checked with touch events in headless Chrome, 2D and 3D, upright and lying down; not tried on a real phone |

## Next steps (suggested order)

1. **Feedback round with luis** on the new phases, clocks and cards, and on the visual overhaul (smoothness of the 3D table on a real GPU, sound mix). Then merge spec 011 into spec 010's branch, that one into spec 009's, that one into `feature/tactics-board`, and that one into `dev`.
2. **More abilities** (spec first): area attacks, line-of-sight for ranged units, terrain-shaping spells. Games got longer with terrain (~39 turns): consider faster units or a smaller Nexus if luis finds them slow.
3. **Retaliation**: units that strike back when attacked (the priority model already exists).
4. **Hardening** (see `security.md` backlog): refresh tokens in httpOnly cookies, email verification (today whoever registers an `ADMIN_EMAILS` address first gets the panel).
5. **Tests**: domain unit tests for `game-engine.ts` and `mana.ts` first (pure functions, highest value), then API e2e.
6. **Scale-out**: Redis adapter for Socket.IO + Redis for live game state when running more than one backend instance.
7. Mulligan, hand size limit (discard to 7), reconnect indicator, spectators.

## Known limitations (MVP by design)

- Abilities are simple self-targeted dice effects; spells are single-target with no range limit.
- The rival only acts during combat; spells and abilities resolve at once, there is no stack; one weapon per creature; ranged attacks ignore line of sight; no retaliation.
- No hand-size limit or mulligan.
- One backend instance (live games are in memory, snapshotted to Mongo after every action and restored on restart).
- JWT kept in localStorage (see `security.md`).
