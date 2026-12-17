# AI-assisted development workflow

## Loop (spec-driven, checkpointed)
1. **Spec**: write/extend `docs/specs/NNN-*.md` (architect agent).
2. **Build**: backend/frontend/game-rules agents implement against the spec.
3. **Review**: security-reviewer on every change touching auth, money (coins), sockets or persistence.
4. **Checkpoint**: update `docs/PROGRESS.md` and commit to `dev` (`/checkpoint`). If tokens run out, the next session runs `/resume`.

## Agents (`.claude/agents/`)

| Agent | Model | Use for | Budget hint |
| --- | --- | --- | --- |
| `architect` | opus | specs, module boundaries, ADRs | short, 1 run per feature |
| `backend-dev` | sonnet | NestJS modules, Prisma, Mongo | 1 module per run |
| `frontend-dev` | sonnet | React pages, Tailwind, animations | 1 feature folder per run |
| `game-rules` | opus | game engine, mana, combat, abilities | small diffs, reason carefully |
| `security-reviewer` | opus | read-only review of auth, coins, sockets | diff only, never whole repo |
| `qa` | sonnet | smoke scripts, later unit/e2e tests | run only what changed |
| `docs-writer` | haiku | PROGRESS, specs formatting, OpenAPI notes | cheapest, after each checkpoint |

### Token budget rules
- Give each agent one bounded task with the exact files/specs to read; never "explore the whole repo".
- Prefer `haiku` for docs and mechanical edits, `sonnet` for implementation, `opus` only for rules design and security review.
- One checkpoint ≈ one feature slice (backend + frontend + docs). Commit after each so work can resume.
- Report status to the agent room (`docs/agent-room.md`) with one write per change.
