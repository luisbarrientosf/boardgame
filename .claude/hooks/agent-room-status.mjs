#!/usr/bin/env node
// PostToolUse hook: mirrors this session's progress checklist into the project's
// shared folder so the Agent Room artifact can show it live. Never blocks Claude.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SHARED = '/mnt/project-files';
const DIR = process.env.AGENT_ROOM_DIR || join(SHARED, 'agent-room', 'status');

let raw = '';
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  try {
    report(JSON.parse(raw));
  } catch {
    // Reporting is best effort; ignore malformed input or missing folders.
  }
  process.exit(0);
});

function report(event) {
  if (!process.env.AGENT_ROOM_DIR && !existsSync(SHARED)) return; // not a cloud project session
  const text = String(event?.tool_input?.text ?? '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return;

  const steps = lines.filter((l) => /^[✓✱○]/u.test(l));
  const current = steps.find((l) => l.startsWith('✱'));
  const done = steps.filter((l) => l.startsWith('✓'));
  const status = current ? 'working' : steps.length && done.length === steps.length ? 'done' : 'idle';
  const task = (current ?? done.at(-1) ?? '').slice(1).trim();
  const session = String(event.session_id || 'unknown').replace(/[^\w-]/g, '').slice(0, 64);

  mkdirSync(DIR, { recursive: true });
  writeFileSync(
    join(DIR, `${session}.json`),
    JSON.stringify({
      session,
      name: lines[0].replace(/^[✓✱○]\s*/u, '').slice(0, 60),
      task: task.slice(0, 160),
      status,
      progress: `${done.length}/${steps.length}`,
      updatedAt: Date.now(),
    }),
  );
}
