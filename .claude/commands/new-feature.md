---
description: Start a new feature the spec-driven way. Usage /new-feature <short description>
---
Feature: $ARGUMENTS

1. Ask the `architect` agent to write `docs/specs/NNN-<slug>.md` for it.
2. Split the work: `game-rules` (engine), `backend-dev` (API/persistence), `frontend-dev` (UI). Give each the spec path and exact files.
3. Run `security-reviewer` on the diff if it touches auth, coins, sockets or persistence.
4. Smoke-test with `qa`, then `/checkpoint`.
