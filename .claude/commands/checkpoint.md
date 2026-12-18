---
description: Save a checkpoint - update docs/PROGRESS.md, typecheck, commit to dev and push
---
1. Summarize what changed since the last checkpoint (`git log` / `git diff --stat`).
2. Update `docs/PROGRESS.md`: add a checkpoint row, refresh next steps and known limitations.
3. Run `npm run typecheck` at the repo root; fix errors before committing.
4. Commit on branch `dev` with a conventional message (`feat:`, `fix:`, `docs:`…) and push.
5. Update the Agent Room: db_write agents/<role> status+task on artifact dcbbf726-afb2-4015-a512-32a2460d2d03 (see docs/agent-room.md).
6. Report the checkpoint in Spanish to the owner in 3 lines.
