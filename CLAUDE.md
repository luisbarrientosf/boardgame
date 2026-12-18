# Arcane Clash — guide for Claude

Online 1v1 card game. Read `docs/PROGRESS.md` first: it says what is done and what is next.

## Ground rules
- All work happens on branch `dev`. Small commits, one per checkpoint; update `docs/PROGRESS.md` each time.
- Code, identifiers, comments and commit messages in **English**. Talk to the owner (luis) in **Spanish**.
- Spec first for new features: add/extend `docs/specs/NNN-*.md`, then implement.
- MVP phase: do not write tests for every iteration unless asked; smoke-test instead (see `qa` agent).
- Decide autonomously; ask luis only about real money or security trade-offs.
- Never read or print `.env` files or secrets. Never commit them.

## Architecture (see docs/architecture.md)
- `backend/src/modules/<context>/{domain,application,infrastructure,presentation}`; dependencies point inward.
- Domain code is framework-free. Ports are abstract classes bound in the module (`{ provide: Port, useClass: Adapter }`).
- PostgreSQL via Prisma (`backend/prisma/schema.prisma`; run `npm --prefix backend run db:migrate -- --name <name>` after schema changes).
- MongoDB via Mongoose for the card catalog and match snapshots/events.
- Game rules live only in `modules/game/domain/game-engine.ts` (server-authoritative). Clients send intents.
- Every REST endpoint needs DTOs with class-validator; Swagger docs are generated into `docs/api/openapi.json` on dev start.
- Frontend: `frontend/src/features/<feature>`, shared UI in `src/shared/ui`. Tailwind only. Animations with Motion using transform/opacity.

## Commands
```bash
docker compose up -d            # Postgres, Mongo, Mailpit
npm run dev                     # backend :3000 + frontend :5173
npm run typecheck               # both apps
```

## Agents and commands
Agents in `.claude/agents`, slash commands in `.claude/commands` (`/checkpoint`, `/resume`, `/new-feature`).
Token budget guidance per agent: `docs/ai-workflow.md`.
Update the Agent Room: db_write agents/<role> status+task on artifact dcbbf726-afb2-4015-a512-32a2460d2d03 (see docs/agent-room.md). A PostToolUse hook (`.claude/hooks/agent-room-status.mjs`) also reports checklist updates automatically.
