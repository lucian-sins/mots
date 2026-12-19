# Mots — French ⇄ Spanish vocabulary, remembered beautifully

A self-hostable study app that turns vocabulary lists into review cards with
meanings, IPA, articles and audio — powered by the FSRS algorithm. Built with
**Astro** (SSR) and **Turso / libSQL**, designed to deploy to **Vercel** in
minutes. MIT licensed; credits in [CREDITS.md](CREDITS.md).

## Features

- **Custom lists (decks)** — es→fr / fr→es, per-deck article mode, rename/delete.
- **Add cards three ways** — Wiktionary lookup with selectable meanings (gender
  and IPA for the answer filled in automatically), manual entry, or TSV import
  (simple `text → answer` format or the legacy CLI `text/type/mode/translation`
  format).
- **Wiktionary meanings** — numbered meanings with part of speech, glosses,
  gender and IPA (via kaikki.org, cached in SQL for 30 days).
- **Articles** — gender-aware `le/la/l'` and `el/la` (definite or indefinite),
  shown on the card list; editable per card and per deck.
- **Anki-style study** — FSRS-7 scheduling (`ts-fsrs`): 3D flip cards,
  Again/Hard/Good/Easy with next-interval previews, keyboard shortcuts
  (Space/Enter to reveal, 1–4 to grade), optional per-deck type-in answer mode
  and browser speech audio. Daily new/review limits per deck, session summary
  with confetti, and a stats page (streak, retention, 14-day activity, ratings).
- **Export** — download any deck as TSV (re-importable).
- **Invite-only accounts** — emails you allow create their own password on
  first login (Argon2id). No open signup.

## Status

**P0 + P1 + P2** (current): invite-only auth; custom decks; Wiktionary-assisted
card creation (meanings, gender, IPA, feminine forms); articles; manual cards;
TSV import/export; card editing/deletion; kaikki.org cache; FSRS-7 study engine
with animated flip cards, type-in mode, audio, daily limits, review logs and
stats; about/credits page.

Not implemented (future/optional): phrase translation providers (Apertium /
LibreTranslate / DeepL), `.apkg` Anki import/export, per-user FSRS parameter
tuning, email password reset (admin script can reset an account).

### Import TSV formats

On a deck page, *Import TSV* accepts one card per line (tab-separated):

```
text    answer    source gender    target gender    IPA
gato    chat      m                m                [ɡato]
hola    salut
```

Only the first two columns are required; gender may be `m`/`f` (or
`masculine`/`feminine`). A header row is skipped. The original Python CLI
format is also recognized — rows are imported when their `mode` matches the
deck and the `translation` column is filled:

```
text    type    mode    translation
hasta luego    w    esfr    à plus tard
```

Bad lines are listed with their line number and the rest of the file is still
imported.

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
  middleware.ts        security headers, session guard (/app and /api), CSRF
  layouts/Base.astro   shell, fonts, global styles
  components/          AppHeader.astro, LookupPanel.tsx, ImportPanel.tsx
  pages/               index, login, logout, about, app/ (decks, study, stats),
                       api/ (lookup, decks, cards, import, export, study, health)
  lib/
    config.ts          env-driven configuration (no secrets)
    lang.ts            languages, directions, genders, article modes
    articles.ts        le/la/l', el/la article logic
    db.ts              libSQL client + schema + migrations (Turso / SQLite)
    schema.ts          auth record types and rate-limit key
    store.ts           AuthStore (SqlAuthStore + MemoryAuthStore for tests)
    decks.ts           DeckRepo — decks and cards persistence
    study.ts           StudyService — FSRS queue, reviews, daily limits, stats
    kaikki.ts          Wiktionary meanings, gender and IPA (kaikki.org)
    tsv.ts             TSV import/export parser
    api.ts             JSON/form request helpers for API routes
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

## Roadmap (optional, not implemented)

- Phrase translation providers (Apertium APy / LibreTranslate / opt-in DeepL).
- `.apkg` Anki import/export, per-user FSRS parameter tuning, email password
  reset (use `node scripts/admin.mjs reset-password <email>` meanwhile).

## License

MIT. Data sources, algorithms, fonts and libraries are credited in
[CREDITS.md](CREDITS.md).
