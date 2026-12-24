# Decision log

| # | Decision | Why |
| --- | --- | --- |
| 1 | Monorepo with `frontend/` and `backend/` folders, no workspaces | Simple to run on Windows; each app keeps its own lockfile |
| 2 | Prisma for PostgreSQL (requested by luis) | Typed client, migrations in `backend/prisma/migrations` |
| 3 | Mongoose for MongoDB | Prisma 7 targets SQL first; Mongo holds document-shaped data (catalog, match snapshots, event log) |
| 4 | Live game state in memory + Socket.IO; every action appended to Mongo and the snapshot upserted asynchronously | Lowest latency, free, survives restarts. Add Redis only when scaling to several instances |
| 5 | Game engine as a pure domain aggregate (`GameEngine`) | Rules testable without I/O; state is plain JSON (easy to persist/replay) |
| 6 | Auto-pay mana when casting (floating mana first, then untapped lands; colored pips before generic) plus manual land tapping | Correct cost payment with a fast UX |
| 7 | Basic lands are free and unlimited | Standard for this genre; packs only contain creatures |
| 8 | JWT bearer (1 day) in localStorage for the MVP | Simplicity; httpOnly refresh-cookie flow is in the hardening backlog |
| 9 | Emoji placeholder art | No asset cost; swap for real art later via `art` field |
| 10 | Tailwind v4 + Motion | Requested Tailwind; Motion gives layout/spring animations with GPU-friendly transforms |
| 11 | No automated tests in MVP iterations (luis's request) | Smoke-tested manually/with scripts; tests planned once features settle |
| 12 | Docker Postgres exposed on host port 5433 (configurable via `POSTGRES_HOST_PORT`) | Avoids clashing with a locally installed PostgreSQL on 5432 (hit on luis's Windows PC) |
| 13 | Bot opponent runs server-side inside `RoomService` (pure `decideBotAction` + timer), bot ids `bot:<uuid>` with no account | Reuses the authoritative engine and realtime flow; no fake users in Postgres; lower rewards vs bot to avoid coin farming |
| 14 | Tactics board (spec 007) replaces attack/block combat on branch `feature/tactics-board`; board geometry is a pure module duplicated in the frontend (`shared/game/board.ts`) | Server stays authoritative; the client uses the same math only to highlight reachable squares and targets. Dice are rolled server-side and exposed as `lastRoll` for animation |
| 15 | API on Cloud Run with at most one instance, migrations at container start (`docs/deploy-cloud-run.md`) | Live games are in memory; scales to zero, so it costs nothing while nobody plays |
