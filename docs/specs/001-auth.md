# Spec 001 — Authentication

## Stories
- As a visitor I can create an account (email, username, password) and I am logged in immediately.
- As a user I can log in with email + password.
- As a user who forgot the password I receive an email link to set a new one.

## Rules
- Email unique (case-insensitive, stored lower-case); username unique (case-insensitive), `^[A-Za-z0-9_]{3,24}$`.
- Password 8–72 chars, at least one letter and one number.
- New accounts receive: 1000 coins, the cards of both starter decks, and the two starter decks (event `user.registered`).
- Reset link: `${FRONTEND_URL}/reset-password?token=…`, valid 30 minutes, single use.

## Endpoints
`POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/forgot-password` · `POST /api/auth/reset-password` · `GET /api/auth/me`
(see `docs/api/openapi.json`).

## UI
`/register`, `/login`, `/forgot-password`, `/reset-password?token=`.
