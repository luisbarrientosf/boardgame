// Creates backend/.env from .env.example with a fresh random JWT secret, or fixes an outdated DATABASE_URL port.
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
  const fixed = current.replace('boardgame:boardgame@localhost:5432/', 'boardgame:boardgame@localhost:5433/');
  if (fixed !== current) {
    writeFileSync(target, fixed);
    console.log('Updated DATABASE_URL in backend/.env to port 5433');
  } else {
    console.log('backend/.env already exists — leaving it untouched');
  }
}
