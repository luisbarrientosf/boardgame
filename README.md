# Arcane Clash

Online 1v1 fantasy card game (MVP). Collect cards, open packs, build decks and battle another player in real time.

| Layer | Tech |
| --- | --- |
| Frontend | Vite + React 19 + TypeScript + Tailwind CSS v4 + Motion (animations) + Socket.IO client |
| Backend | NestJS + TypeScript, clean architecture + DDD modules |
| Data | PostgreSQL via Prisma (accounts, wallets, cards, packs, decks) · MongoDB via Mongoose (card catalog, match snapshots + action log) |
| Realtime | Socket.IO namespace `/game` |
| Docs | `/docs` (specs, progress, architecture) · OpenAPI at `docs/api/openapi.json` and `http://localhost:3000/api/docs` |

## Run it locally

Requirements: Node 22+, Docker Desktop.

```bash
git clone https://github.com/luisbarrientosf/boardgame && cd boardgame
git checkout dev
docker compose up -d                 # Postgres, MongoDB, Mailpit
cp backend/.env.example backend/.env # then set JWT_SECRET to a long random string
npm run setup                        # installs backend + frontend, applies DB migrations
npm run dev                          # backend :3000 + frontend :5173
```

Open http://localhost:5173. Password-recovery emails land in Mailpit: http://localhost:8025.

To play online against yourself, open a second browser profile (or an incognito window), create another account, and join the room code.

## Repository layout

```
backend/    NestJS API + game server (src/modules/<bounded-context>/{domain,application,infrastructure,presentation})
frontend/   React SPA (src/features/<feature>, src/shared)
docs/       Specs, architecture, progress checkpoints, OpenAPI
.claude/    Claude Code agents and commands for AI-assisted development
```

Start with [docs/PROGRESS.md](docs/PROGRESS.md) to see what is done and what comes next.
