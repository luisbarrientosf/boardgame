# Spec 004 — Game rules (MVP, no abilities)

> Combat (attack/block phases) is superseded by [007-tactics-board](007-tactics-board.md) on branch `feature/tactics-board`. Mana payment rules still apply.

## Setup
- 2 players, 20 life, decks shuffled server-side, 7-card opening hand. A random player starts and skips the first draw.

## Turn structure
1. **Start of turn (automatic)**: untap your permanents, creatures lose summoning sickness, draw a card.
   Drawing from an empty library loses the game.
2. **Main 1**: play up to **one land per turn**; tap lands for mana; cast creatures.
3. **Attack**: choose any untapped creatures without summoning sickness; they tap. No attackers → go to Main 2.
   If no creature can attack, Main 1 skips straight to Main 2.
4. **Block** (defender acts): each untapped creature may block one attacker; several blockers may block the same attacker.
   If the defender has no untapped creatures, combat resolves immediately.
5. **Combat damage (automatic, simultaneous)**:
   - Unblocked attacker → damage equal to its power to the defending player.
   - Blocked attacker → assigns lethal damage to its blockers in block order, leftover to the last blocker; each blocker deals its power to the attacker.
   - Creatures with damage ≥ toughness die (graveyard). Player at ≤ 0 life loses.
6. **Main 2**: same as Main 1. "End turn" passes the turn; damage on creatures wears off.

## Mana and cost payment
- Costs use compact notation: `2RR` = 2 generic + 2 red. Lands tap for one mana of their color.
- The **mana pool empties** whenever the phase changes.
- Casting pays from the pool first; anything missing is paid by auto-tapping untapped lands:
  colored pips first with exact colors, then generic with remaining pool mana, then lands whose color the cost does not need.
- If the cost cannot be paid the action is rejected with a message (e.g. "Not enough mana to cast X (2RR)").

## Win / lose
Life ≤ 0, empty-library draw, or concede. Rewards: +100 coins winner, +25 loser.

## Out of scope (next iterations)
Abilities and keywords, instants/sorceries, priority/stack, mulligan, hand-size limit, timers.

Implementation: `backend/src/modules/game/domain/game-engine.ts`, `mana.ts`.
