# Spec 005 — Online rooms and realtime protocol

## Room lifecycle
`waiting` (host created it with a valid deck) → `playing` (second player joined with a valid deck) → `finished`.
- Room code: 6 characters (no ambiguous chars). A user has at most one waiting room and one game in progress.
- Live games are kept in memory and restored from Mongo `game_snapshots` after a restart.

## REST
| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/rooms` | open (waiting) rooms |
| GET | `/api/rooms/mine` | my waiting / in-progress rooms (resume) |
| POST | `/api/rooms` `{deckId}` | create |
| POST | `/api/rooms/:code/join` `{deckId}` | join → game starts |
| POST | `/api/rooms/bot` `{deckId}` | start a match vs the bot (spec 006) |
| DELETE | `/api/rooms/:code` | host closes a waiting room |
| GET | `/api/matches` | my last 20 finished matches |

## Socket.IO (namespace `/game`)
Connect with `io('/game', { auth: { token: '<JWT>' } })`. Invalid token → `error:auth` then disconnect.

| Direction | Event | Payload | Notes |
| --- | --- | --- | --- |
| client → server | `room:watch` | `{ code }` | ack `{ ok, error? }`; server replies with `room:state` |
| client → server | `game:action` | `{ code, action }` | ack `{ ok, error? }` |
| server → client | `room:state` | `{ room, game }` | `game` is the player's redacted `GameView` (null while waiting) |
| client → server | `game:grab` | `{ code, iid \| null, x?, y? }` | live hint: the active player holds one of their board units (aiming at x,y); `iid: null` = released. No ack, throttled (≥60 ms per socket), only the active player's own units, never persisted |
| server → client | `game:grab` | `{ iid \| null, over: {x,y} \| null }` | sent to the opponent only (never to bots) |
| server → client | `lobby:rooms` | `Room[]` | open rooms changed |

### Actions
```ts
{ type: 'play_land', iid } | { type: 'tap_land', iid } | { type: 'cast', iid }
{ type: 'declare_attackers', attackers: iid[] }            // [] = no attack
{ type: 'declare_blockers', blocks: { blocker, attacker }[] } // [] = no blocks
{ type: 'next_phase' } | { type: 'concede' }
```

### GameView (per player)
`turn, phase, status, winnerId, endReason, activePlayerId, awaitingPlayerId, version, you{…hand}, opponent{handCount, libraryCount, battlefield, graveyard, manaPool, life}, log[]`.
`version` increases on every accepted action; clients drop older snapshots.

## Persistence
- `game_events`: append-only `{gameId, version, playerId, action, at}` (audit / replay).
- `game_snapshots`: latest full state per game (resume after restart, match history).
