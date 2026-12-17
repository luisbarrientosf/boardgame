# Agent room (pixel art status board)

Artifact: https://claude.ai/artifact/UFvEnGrwJtFXqyFKHZAMrr
Slug: `dcbbf726-afb2-4015-a512-32a2460d2d03`
Source: `/mnt/project-files/agent-room/index.html`

Every Claude thread or agent in this project reports its status here so luis can watch the work.
Write with the artifact `db_write` tool (slug above). Read the doc first with `db_get`/`db_list`
to get its `version` and pass it as `ifVersion` when the doc already exists.

## When to write

- When you start a task: set your agent doc to `working` with the task.
- When you hand work to another agent/thread: add a `handoffs/` doc, and update both agents.
- When you are blocked (waiting on luis, money, security): set `blocked`.
- When you finish: set `done`, or `idle` if you wait for more work.

Keep it cheap: one write per change, never polling loops.

## agents/<key>

```json
{ "name": "Backend", "role": "NestJS + PostgreSQL", "status": "working",
  "task": "Auth API: sign up, login, password reset", "thread": "Build online card game MVP",
  "order": 3, "updatedAt": 1797542820000 }
```

- `status`: `working` | `blocked` | `done` | `idle`
- `order`: desk position (0–11). The room has 12 desks; extra agents appear only in the list.
- `updatedAt`: epoch milliseconds.
- Keys in use: `coordinator`, `game-mvp`, `agent-room`. Suggested keys for sub-agents:
  `architect`, `backend`, `frontend`, `game-rules`, `realtime`, `qa`, `security`, `devops`, `docs`.

## handoffs/<yyyymmdd-hhmm-from-to>

```json
{ "from": "backend", "to": "qa", "task": "Review auth endpoints", "at": 1797542820000 }
```

A new handoff makes the `from` worker walk to the `to` desk carrying a paper.
