# Mots — French ⇄ Spanish vocabulary, remembered beautifully

A self-hostable study app that turns vocabulary lists into review cards with
meanings, IPA, articles and audio — powered by the FSRS algorithm. Built with
**Astro** (SSR) and **Turso / libSQL**, designed to deploy to **Vercel** in
minutes. MIT licensed; credits in [CREDITS.md](CREDITS.md).

## Features

- **Custom lists (decks)** — es→fr / fr→es, per-deck article mode, daily caps.
- **Wiktionary meanings** — one click → numbered meanings with part of speech,
  glosses, gender and IPA (via kaikki.org).
- **Articles** — gender-aware `le/la/l'` and `el/la`, shown on both sides.
- **Anki-style study** — front → flip → Again/Hard/Good/Easy, keyboard
  shortcuts, FSRS-7 scheduling (P2).
- **Audio** — browser neural voices; no audio files, no third-party service.
- **Invite-only accounts** — emails you allow create their own password on
  first login (Argon2id). No open signup.

## Status

**P0 scaffold** (this commit): auth (access list, registration, login, logout),
sessions, login rate limiting, security headers, Vercel build configuration and
the libSQL schema.

Next: P1 (decks + Wiktionary-assisted card creation + TSV import), P2 (FSRS
study engine), P3 (phrase translation providers, polish), P4 (`.apkg`
import/export, per-user FSRS tuning).

## Local development

Prerequisites: **Node ≥ 24**. No database account is needed locally — the app
uses a plain SQLite file (`./local.db`, git-ignored) through libSQL.

```sh
npm ci
cp .env.example .env        # optional: the defaults work as-is

# Allow yourself, then run the app:
node scripts/admin.mjs allow you@example.com
npm run dev
```

Open http://localhost:4321 → sign in with the allowed email → create your password.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Astro dev server (SSR) |
| `npm run build` | Production build for Vercel (`@astrojs/vercel` adapter) |
| `npm test` | Vitest — passwords, sessions, rate limiting, auth flow, libSQL store |
| `npm run check` | `astro check` (type checking) |
| `npm run admin` | Access-list / account admin (see below) |

### Admin

```sh
node scripts/admin.mjs list-allowlist
node scripts/admin.mjs allow you@example.com
node scripts/admin.mjs disallow you@example.com
node scripts/admin.mjs users
node scripts/admin.mjs reset-password you@example.com   # next login sets a new password
```

The script connects to `TURSO_DATABASE_URL` when set, otherwise to `./local.db`.
The web app has no admin endpoint.

## Deploying to Vercel

1. **Create the database (Turso, free, no credit card)** — sign in at
   https://app.turso.tech with GitHub, create a database (e.g. `mots`), then get:
   - URL: `turso db show mots --url` (or the dashboard button)
   - token: `turso db tokens create mots`
   (or simply read both from the database's *Connect* panel).
2. **Import the repo on Vercel** — sign in at https://vercel.com with GitHub,
   *Add New → Project*, pick `lucian-sins/mots` (Astro is auto-detected, build
   command and output are handled by the `@astrojs/vercel` adapter).
   Or from the terminal: `npx vercel login && npx vercel link && npx vercel --prod`.
3. **Project settings**
   - **Node.js version**: 24.x
   - **Function region**: e.g. Stockholm (`arn1`) or Paris (`cdg1`) — nearest to you
   - **Environment variables** (Production, and Preview if you want preview DB):
     - `APP_URL` — the production URL, e.g. `https://mots.vercel.app` or your domain
     - `TURSO_DATABASE_URL` — `libsql://…`
     - `TURSO_AUTH_TOKEN` — mark as *Sensitive*
4. **Deploy**, then allow yourself against the production database:

   ```powershell
   $env:TURSO_DATABASE_URL = "libsql://…"; $env:TURSO_AUTH_TOKEN = "…"
   node scripts/admin.mjs allow you@example.com
   ```

5. Open the app URL → sign in → create your password.

The GitHub repository is fully independent of the production build: it contains
no environment values, no keys and no account data. Note: **Vercel Hobby** is
for personal, non-commercial projects; commercial use needs the Pro plan.

## How auth works

- **Access list** in the database (`allowed_emails`), managed only by the admin script.
- **First login** with an allowed email that has no account shows the
  "create your password" step.
- **Passwords** are hashed with **Argon2id** (64 MiB memory, 3 iterations, 1
  lane, 32-byte output) via `@node-rs/argon2`; only the PHC string is stored.
- **Sessions** are 256-bit random tokens in `HttpOnly; Secure; SameSite=Lax`
  cookies; the server stores only the SHA-256 hash in `sessions` with a 30-day
  expiry (expired rows are removed on access).
- **Rate limiting**: 5 failed logins per email per 15 minutes (`login_attempts`).
- **CSRF**: same-origin check on all state-changing requests + SameSite=Lax.
- **No user enumeration**: non-listed emails, unknown accounts and wrong
  passwords answer identically (timing-equalized).

## Project structure

```
src/
  middleware.ts        security headers + /app session guard
  layouts/Base.astro   shell, fonts, global styles
  pages/               index, login, logout, app/, api/health
  lib/
    config.ts          env-driven configuration (no secrets)
    db.ts              libSQL client + schema (Turso / local SQLite)
    schema.ts          record types and rate-limit key
    store.ts           AuthStore (SqlAuthStore + MemoryAuthStore for tests)
    password.ts        Argon2id hashing + policy
    session.ts         opaque tokens, SHA-256, cookie parsing
    auth-flows.ts      invite-only flow (framework-free, unit tested)
    rate-limit.ts      15-minute login windows
    validate.ts        email validation
    csrf.ts            origin checks
scripts/
  admin.mjs            access list + accounts (local file or Turso)
tests/                 vitest suite (no network, no accounts)
```

## Roadmap

- **P1** — decks CRUD, Wiktionary-assisted card creation (meanings, gender,
  IPA, feminine forms), articles, TSV import, kaikki.org cache (SQL tables).
- **P2** — FSRS study engine (`ts-fsrs`), animated flip-card review UI, keyboard
  shortcuts, type-in mode, stats dashboard.
- **P3** — phrase translation providers (Apertium APy / LibreTranslate /
  opt-in DeepL), design polish, accessibility audit, Playwright smoke tests.
- **P4** — `.apkg` import/export, per-user FSRS parameter tuning, password
  reset via email.

## License

MIT. Data sources, algorithms, fonts and libraries are credited in
[CREDITS.md](CREDITS.md).
