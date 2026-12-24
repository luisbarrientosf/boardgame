// Creates backend/.env from .env.example with a fresh random JWT secret, or brings an older one up to date
// (DATABASE_URL port, settings added later).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../backend/.env', import.meta.url);
const example = readFileSync(new URL('../backend/.env.example', import.meta.url), 'utf8');

if (!existsSync(target)) {
  writeFileSync(target, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('hex')}`));
  console.log('Created backend/.env with a random JWT_SECRET');
} else {
  const current = readFileSync(target, 'utf8');
  // Docker Postgres moved to host port 5433 to avoid clashing with a local PostgreSQL install.
  let fixed = current.replace('boardgame:boardgame@localhost:5432/', 'boardgame:boardgame@localhost:5433/');
  // Admin panel (spec 010)
  const admins = example.match(/^ADMIN_EMAILS=.*$/m)?.[0];
  if (admins && !/^ADMIN_EMAILS=/m.test(fixed)) fixed = `${fixed.trimEnd()}\n\n${admins}\n`;
  if (fixed !== current) {
    writeFileSync(target, fixed);
    console.log('Updated backend/.env (database port, admin accounts)');
  } else {
    console.log('backend/.env already exists — leaving it untouched');
  }
}
