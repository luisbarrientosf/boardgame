# 007 — Tactics board (9×9)

Status: implemented on branch `feature/tactics-board` (replaces the attack/block combat of spec 004).

## Goal
Creatures are deployed as **tokens on a 9×9 chess-like board** and fight by moving and attacking.
Lands stay off the board and still pay mana costs. Each player defends a **Nexus**; destroy the enemy Nexus to win.

## Board
- Coordinates `x` (column 0–8) and `y` (row 0–8). Player who goes first owns row 0, the other row 8.
- Each player's **Nexus** sits on their first row, 5th column (`x = 4`). It blocks movement and has **25 HP** (`player.life`).
- **Deploy zone**: your first two rows (rows 0–1 or 7–8). A cast creature is placed on an empty square there.
- The client always draws its own side at the bottom.

## Unit stats (per creature card, `card.unit`)
| Field | Meaning |
|---|---|
| `hp` | Max hit points (`toughness × 2 + 2`). Shown as an HP bar on the token. Damage persists between turns. |
| `speed` | D&D-style feet; **1 square = 5 ft**. 5–15 ft → **1–3 squares per turn** (most units 2, green and very tough units 1, fast units 3). |
| `range` | Max attack distance. Spec 008 replaced the shapes: a diamond by default (melee = 4 orthogonal neighbours), with per-card `attackShape` (line / diagonal) and `minRange`. |
| `attack` | `base` (0–8) + `count` dice of `sides` (d4/d6/d8), e.g. `2+1d6`. |
| `ability` | Optional: `heal`, `empower_attack` or `empower_move`, with a dice formula and a mana cost. |

`power`/`toughness` stay on the card (deck building, budget) and derive the unit stats in the seed.

## Turn
Single main phase. Turn start: untap lands, reset every unit's movement/attack/ability, draw a card.
During your turn, in any order:
- **Play a land** (one per turn), **tap a land** for mana (auto-paid otherwise).
- **Cast** a creature onto an empty deploy square (`cast {iid, x, y}`). It cannot act this turn (deploy sickness).
- **Move** (`move {iid, x, y}`): any number of times while it has movement left. (Spec 008: now 4 directions + terrain costs.) Path cost = shortest 8-direction path
  (D&D: diagonals cost 1). You may pass through allies, never through enemies or a Nexus; you must end on an empty square.
- **Attack** (`attack {iid, x, y}`): once per turn per unit, target an enemy unit or the enemy Nexus in range.
  Damage = base + dice (+ empower dice). No retaliation. A unit at 0 HP goes to the graveyard.
  A unit may still move after attacking.
- **Ability** (`ability {iid}`): once per turn, pay its mana cost (auto-pay). Targets the unit itself:
  - `heal` — restore NdX HP (not above max).
  - `empower_attack` — the next attack this turn adds NdX damage.
  - `empower_move` — gain 1d2 extra squares of movement this turn (a coin: +1 or +2).
- **End turn** (`end_turn`). The mana pool empties at end of turn.

Every roll is logged and exposed as `lastRoll` so the client can animate dice.

## Win conditions
Enemy Nexus reaches 0 HP, opponent cannot draw, or opponent concedes.

## Client UX
- Board in the center, lands in side strips, compact player box + hand at the top (opponent) and bottom (you).
- Tokens show their numbers on top (attack `⚔2+d6`, amber when empowered, and current HP `♥7`) and the HP bar at the bottom; hover shows a tooltip with attack (`2+1d6`, range of results), range, speed and HP.
- Press and drag your token: reachable squares glow green, attackable targets glow red; drop to move or attack.
  Repeat while movement remains.
- Click a token: large card preview with its ability button (paid with mana).
- Drag a creature from your hand: the card stays lifted in the hand (the others fade) and an arrow points from it to the
  pointer; over the board a translucent token snaps to the free deploy square nearest to the cursor; release to cast it
  there. Same look when "Play" is pressed in the preview.
- Dragged units snap the same way onto the nearest reachable square or attackable target.
- Clicking a hand card opens the large preview. "Play" appears only when the card can be played now; otherwise a
  discreet note says why. "Play" on a creature leaves the card floating with an arrow: click a free deploy square to
  cast it there; clicking anywhere else sends it back to the hand (Esc cancels).
- Cards have black borders; a bright border marks cards (and tokens) that can be used this turn. Hand cards lift on hover.
- On your turn, each of your units shows whether it still has something to do: a bright border while it can still move, attack or use an affordable, unused ability; once nothing is left (or it is summoning sick) the token turns dull (faded and desaturated in 2D, darkened art in 3D).
- Large view of a hand card: the rest of your hand is shown as thumbnails below; ← / → (or the side buttons, or a click on a thumbnail) switch cards, each with its own Play/Cast button or note.
- Game log: follows new entries while you are at the bottom; scrolling up to read stops it and a "↓ N new" button jumps back down.
- Hovering any unit (yours or the enemy's) shows its attack range in red and its movement range as a dashed grey outline (during its owner's turn: what it has left; otherwise its full speed).
- The large preview tilts toward the pointer with a glare that follows it.
- Only Nexus life exists for players; the player box shows the Nexus HP.
- Dice: every attack/ability roll is shown as 3D dice in the center of the screen with the total animated; the board
  applies the result once the dice land. Damage numbers scale with the damage. A destroyed unit shows "DESTROYED"
  and shatters; a destroyed Nexus explodes before the game-over dialog.
- Ending a drag or an order never opens the card of the token under the pointer.
- The browser context menu is disabled in the game; right click cancels "Play" placement and Move/Attack orders (like Esc).
- Every drag/aim (hand cards, unit moves/attacks, Play, Move/Attack orders) targets only the square under the pointer:
  if that square is not legal (or is the unit's own square) the arrow stays yellow/grey and releasing does nothing.
- The large card of one of your units shows "Move" and "Attack" when they are possible. Picking one leaves an arrow
  from the unit to the pointer: click a highlighted square to move / a target to attack; any other click (or Esc) cancels.
- Lands can also be dropped anywhere on the board: they fly into your lands zone (they never take a square).
- The opponent's attacks show an arched red arrow from the attacker to its target while the dice roll.
- While a player holds one of their units, the opponent sees it lifted with an orange arrow to the square it is
  aimed at (`game:grab` hint, see spec 005).
- 2D / 3D toggle: the 3D board is a real three.js scene (`features/play/Board3D.tsx`, react-three-fiber + drei),
  with the same interactions as the 2D board (drag to move/attack, deploy snap, tooltips, effects).
- **Your turn banner**: a large "Your turn · TURN N" appears in the middle of the screen for ~2 s whenever your turn
  starts (after the opponent's last dice settle). Pointer-transparent.
- **Match clock** next to the turn pill: total match time and time in the current turn (`⏱ 12:34 turn 0:42`). The
  server sends `clock {startedAt, turnStartedAt, finishedAt, serverNow}` in the game view; the client corrects for clock
  skew and the clock stops when the game ends. Informational only: there is no turn time limit yet.
- **Attack range is always previewable**: hovering any unit shows its attack range even if it already attacked; pieces
  inside that range get a red frame drawn above the tokens. While dragging a unit to move, its attack range from the
  square under the pointer shows in faint red (plan the next turn even after attacking).

## Bot
Plays a land, casts the most expensive affordable creature on the most forward deploy square, heals when hurt,
empowers before attacking when mana allows, attacks (Nexus first, then the weakest unit in range),
otherwise moves toward the enemy Nexus, then ends the turn.
