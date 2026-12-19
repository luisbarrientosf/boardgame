# Spec 006 — Play against a bot

## Stories
- As a player I can start a match against a computer opponent from the lobby with one click, using one of my valid decks.
- The bot plays at a human-readable pace (~0.8 s per action) so I can follow what it does.

## Rules
- The bot uses a random starter deck (Ember Wilds or Tidal Bastion).
- Bot players have ids `bot:<uuid>`; they have no account, wallet or collection.
- Rewards vs bot: **+50 coins win, +10 loss** (lower than PvP to avoid farming).
- A bot room starts immediately (status `playing`) and never appears in the open-rooms list. It counts as "my game in progress" (resume works).
- Bot games are persisted and resumed after a restart like any other game; the bot picks up its turn again.

## Bot strategy (v1, `game/domain/bot-player.ts`, pure function `decideBotAction(engine, botId)`)
- **Main phases**: play a land (prefer a color that unlocks a card in hand), then cast the most expensive affordable creature, repeat; then advance.
- **Attack**: if total power of available attackers ≥ opponent life → attack with everything. Otherwise attack with each creature that no untapped enemy creature can block profitably (blocker kills it and survives).
- **Block**: for each attacker (strongest first) use a blocker that kills it and survives; otherwise one that trades evenly or better; chump-block with the smallest creature only when the unblocked damage would be lethal.
- If an action is rejected, the bot falls back to `next_phase`; after repeated failures it concedes (safety net).

## API
`POST /api/rooms/bot` `{ deckId }` → `Room` (`vsBot: true`, status `playing`). Realtime flow is unchanged (spec 005).

## UI
Lobby: "Play vs Bot" button in the room panel. Game over screen shows the vs-bot reward.

## Out of scope
Difficulty levels, bot deck selection, bot chat/emotes.

> Strategy v2 for the tactics board is described in [007-tactics-board](007-tactics-board.md#bot).

## Pacing (2026-12-19)
The bot waits before each action depending on the previous one (attack 3 s, ability 2.6 s, cast 1.6 s, move 1.5 s,
land 1.1 s, turn start 1.4 s) so a human can follow the dice and animations (`BOT_DELAY_MS` in `room.service.ts`).
