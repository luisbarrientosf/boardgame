# 010 — Phases, responses, artifacts, weapons, Sakura Chronicles

Branch `claude/project-thread-cw8aem` (built on the visual overhaul, spec 009). Extends 004, 007 and 008.

## Board
- 7×7 by default. The size belongs to each game (`GameState.size`): 5, 7, 9 or 11. The host picks it in the settings
  panel ("board size"), it travels in `POST /rooms` and `POST /rooms/bot`. The Nexus stands in the middle of the home row.

## Turn
1. **Start**: untap, movement refreshed, artifacts heal, draw.
2. **Main 1** (`main1`): land, cards, movement, abilities and **attack declarations**. A declaration is an arrow, nothing is
   rolled yet. It can be cancelled. Moving a unit keeps its declaration only while the target stays in range.
3. **Combat** (`combat`), only if something was declared. Priority starts with the **defender** and alternates. Whoever has
   priority may cast one spell or use one ability on the table (then priority goes to the rival) or pass.
   Two passes in a row close the window. Spells and abilities resolve immediately, there is no stack.
4. **Resolution**: attacks resolve one by one, in the order they were declared, each as its own state update. An attack
   fizzles when its attacker or target is gone, its target is out of reach, or the attacker was disarmed.
5. **Main 2** (`main2`): remaining movement, cards and abilities; no attacks.

Empower and haste effects only work on your own turn (you cannot attack or move on the rival's).

The client passes by itself when you have nothing to respond with (setting "Pass automatically", on by default).

## Clocks
- Turn: 90 s. Response window: 20 s for each priority. The turn clock stops during combat and gives back at least 15 s.
- When the turn clock runs out the turn ends and undeclared/pending attacks are lost. When the response clock runs out it is a pass.
- The server owns the clocks (`GameView.timer`). They restart in full when the server restarts.

## Cards
- **Artifact**: deployed in your zone or next to one of your creatures. Has HP, can be attacked, never moves or attacks.
  Its aura works while it stands: `attack`, `guard`, `heal` (start of its owner's turn), `speed`, `weaken` (enemy creatures).
  Aura radius is counted in steps (Manhattan), like movement.
- **Weapon**: cast on your own creature. One per creature (a new one replaces it). Adds attack, HP, range, speed, guard or a
  keyword. It has no HP and goes to the graveyard with its bearer.
- **Colorless**: no colored pips, so any deck can play it.
- **Keywords**: `rush` may move the turn it enters, `ambush` may attack the turn it enters.
- **Draw**: spell effect, ability, and triggers on `deploy`, `kill`, `nexus_hit`, `death`. Effects never deck you out.
- **Denial**: `disarm` (its attacks are cancelled), `root` (cannot move), `stun` (both). They last until the end of the
  affected owner's turn: the current one if it is theirs, otherwise their next one.
- **Tribes and synergies**: every creature has a tribe. `lord`: your other creatures of that tribe get the bonus.
  `swarm`: +N for each other creature of that tribe you control, up to a maximum.
- Damage: dice + empower dice + flat bonuses (weapon, aura, synergy, weaken), never below 0; the victim subtracts its guard.

## Set: Sakura Chronicles (`SKR-*`)
45 anime-style cards: 27 creatures (4 colorless), 6 spells, 6 artifacts, 6 weapons. Own booster and vault. Three gift decks.
`CardDefinition.set` is `genesis`, `sakura` or `basic` (lands). Genesis packs only hold Genesis cards.

## Admin
`ADMIN_EMAILS` (comma separated; default: none) decides who is an administrator, checked on the server against the
account's email on every request. `POST /admin/coins` adds coins to the administrator's own wallet.
`/admin` shows every card in a table with filters and sorting. `PublicUser.isAdmin` only shows or hides the link.

## Languages
English and Spanish, chosen in the settings panel. Card texts are generated on the client from the stats, so both languages
come from the same data. The log travels as `key` + `params`. Server errors are translated on the client.

## Table fixes
Wounds and numbers closer to the token; movement range visible over water; attack range hidden once the unit has declared;
the same wording on tooltips and cards; tooltips above everything; no "4–4" ranges; terrain on the token tooltip; the arrow leaves
before the attack plays and the loser leaves after it; previous/next on every card preview; graveyard zones.
