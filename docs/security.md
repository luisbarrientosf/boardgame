# Security

## Controls in place (MVP)

- Passwords hashed with bcrypt (cost 12); policy 8–72 chars with a letter and a number.
- Login and forgot-password return generic messages (no account enumeration).
- Password reset: 32-byte random token, only its SHA-256 hash is stored, 30-minute expiry, single use (atomic), previous tokens invalidated.
- JWT signed with `JWT_SECRET` (required; ≥32 chars enforced in production).
- Global validation pipe with `whitelist` + `forbidNonWhitelisted`; socket payloads validated by `action.parser.ts`.
- Rate limiting: 120 req/min on the REST API, 5 req/min on auth endpoints (`@nestjs/throttler`); 20 requests/s per game socket.
- Admin rights come from `ADMIN_EMAILS` and are checked on the server on every request. Emails are not verified yet, so register
  the administrator's account before opening the server to others.
- Helmet security headers; CORS restricted to `CORS_ORIGIN`.
- Server-authoritative game: clients send intents only; hidden information (opponent hand, libraries) never leaves the server.
- Shuffles and pack rolls use `crypto.randomInt`.
- Wallet debits are atomic and guarded by a DB check constraint.
- Secrets only in `.env` and `backend/cloudrun.env.yaml` (git-ignored); `.claude/settings.json` denies agents from reading `.env` files.

## Hardening backlog

1. Move to short-lived access token + httpOnly, SameSite refresh cookie (remove token from localStorage).
2. Socket limits per user instead of per connection; cap concurrent sockets per user.
3. Email verification on sign-up; lockout/backoff after repeated failed logins.
4. CSP for the frontend in production; HTTPS only; secure cookies.
5. Audit log of coin movements (ledger table) for support and fraud analysis.
6. Dependency scanning in CI (`npm audit`, Dependabot) and the `security-reviewer` agent on every PR.
