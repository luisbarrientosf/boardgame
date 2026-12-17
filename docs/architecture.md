# Architecture

## Overview

```
Browser (React SPA) ──REST /api──►  NestJS  ──Prisma──► PostgreSQL  (users, wallets, user_cards, packs, decks)
        │                              │
        └──Socket.IO /game ◄──────────►│──Mongoose──► MongoDB (cards catalog, game_snapshots, game_events)
                                       └──SMTP──► Mailpit (dev) / real SMTP (prod)
```

In development Vite proxies `/api` and `/socket.io` to the backend, so the browser only talks to one origin.

## Backend: clean architecture per bounded context

Each module in `backend/src/modules/<context>` has four layers. Dependencies point inward only.

| Layer | Contains | May depend on |
| --- | --- | --- |
| `domain/` | Entities, value objects, pure rules (e.g. `game-engine.ts`, `mana.ts`, `deck.ts`), **ports** (abstract classes such as `UserRepository`) | nothing framework-specific |
| `application/` | Use-case services (`AuthService`, `StoreService`, `RoomService`) orchestrating domain + ports | domain |
| `infrastructure/` | Adapters implementing ports: Prisma repositories, Mongo stores, bcrypt, SMTP | domain, external libs |
| `presentation/` | Controllers, DTOs (validated with class-validator, documented with Swagger), Socket.IO gateway | application |

Ports are abstract classes used directly as Nest DI tokens: `{ provide: UserRepository, useClass: PrismaUserRepository }`.
Swapping a database means writing a new adapter only.

### Bounded contexts

| Module | Responsibility | Store |
| --- | --- | --- |
| `identity` | accounts, JWT, password reset tokens | Postgres |
| `catalog` | card definitions (seeded from `card-set.seed.ts`), starter decks | Mongo (+ memory cache) |
| `collection` | wallet (coins) and owned cards | Postgres |
| `store` | pack types, purchase, pack generation & opening | Postgres |
| `decks` | deck CRUD + validation | Postgres |
| `game` | rooms, game engine, realtime gateway, match history | memory + Mongo |

Cross-context side effects use domain events (`@nestjs/event-emitter`): `user.registered` provisions the wallet,
starter cards and starter decks without `identity` knowing about those modules.

### Consistency rules

- Coin debits are a single conditional `UPDATE … WHERE coins >= price` (no overdraft under concurrency) plus a DB `CHECK (coins >= 0)`.
- Opening a pack is an atomic `UPDATE … WHERE opened_at IS NULL`, so a pack can never be opened twice.
- The game engine is the single source of truth for rules; clients only send intents (`cast`, `declare_attackers`, …).

## Realtime game flow

1. `POST /api/rooms` creates a waiting room; `POST /api/rooms/:code/join` starts the game (libraries shuffled with `crypto.randomInt`).
2. Clients connect to Socket.IO `/game` with the JWT and send `room:watch`.
3. `game:action` → `RoomService.act` → `GameEngine.apply` (validates every rule) → broadcast `room:state` to each player
   with a **redacted view** (opponent hand and libraries hidden) → persist asynchronously (append event + snapshot in Mongo).
4. On restart, unfinished games are restored from `game_snapshots`.

## Frontend

```
src/app/        router, layout, route guards
src/shared/     api client (REST + socket), zustand stores (auth, catalog, wallet), UI kit (CardView, ManaCost, primitives), game helpers
src/features/   auth, collection, decks, store, play (lobby + game table)
```

Animations use Motion with transform/opacity only (GPU composited), shared `layoutId`s for zone changes, and
`MotionConfig reducedMotion="user"` to respect the OS setting.
