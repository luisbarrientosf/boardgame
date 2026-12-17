// Creates backend/.env from .env.example with a fresh random JWT secret (only if .env does not exist).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../backend/.env', import.meta.url);
if (existsSync(target)) {
  console.log('backend/.env already exists — leaving it untouched');
} else {
  const example = readFileSync(new URL('../backend/.env.example', import.meta.url), 'utf8');
  writeFileSync(target, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('hex')}`));
  console.log('Created backend/.env with a random JWT_SECRET');
}
