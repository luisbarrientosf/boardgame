# Progress & checkpoints

> Resume protocol: read this file, then the spec of the next item. Update this file at the end of every
> checkpoint (or run `/checkpoint` in Claude Code). Each checkpoint = one commit on `dev`.

## Current status: MVP 1 ready to try ✅

## Checkpoints

| # | Date | Checkpoint | State |
| --- | --- | --- | --- |
| 1 | 2026-12-17 | Repo, branch `dev`, docker-compose (Postgres, Mongo, Mailpit) | done |
| 2 | 2026-12-17 | Backend: identity (register/login/forgot/reset), catalog (65 invented cards), collection + wallet, store + pack opening, decks, game engine, rooms over Socket.IO, match persistence in Mongo | done — verified with a bot-vs-bot match played to the end |
| 3 | 2026-12-17 | Frontend: auth screens, lobby, my decks + deck editor, my cards, store, pack opening (3D flip), game table with animations | done — verified in headless Chrome with two players |
| 4 | 2026-12-17 | Docs, specs, OpenAPI, `.claude` agents and commands | done |

## Next steps (suggested order)

1. **Feedback round with luis** on MVP 1 (gameplay feel, design).
2. **Abilities v1** (spec first: `specs/006-abilities.md`): keywords such as flying, trample, haste, vigilance; then simple spells (instants/sorceries).
3. **Priority & instant-speed responses** (needs abilities).
4. **Hardening** (see `security.md` backlog): refresh tokens in httpOnly cookies, rate limits on sockets, email verification.
5. **Tests**: domain unit tests for `game-engine.ts` and `mana.ts` first (pure functions, highest value), then API e2e.
6. **Scale-out**: Redis adapter for Socket.IO + Redis for live game state when running more than one backend instance.
7. Mulligan, hand size limit (discard to 7), turn timer, reconnect indicator, spectators.

## Known limitations (MVP by design)

- No card abilities; creatures only (plus basic lands).
- Simplified priority: only the active player acts, except the defender who declares blockers.
- No hand-size limit or mulligan.
- One backend instance (live games are in memory, snapshotted to Mongo after every action and restored on restart).
- JWT kept in localStorage (see `security.md`).
