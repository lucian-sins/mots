# Mots — French ⇄ Spanish vocabulary, remembered beautifully

A self-hostable study app that turns vocabulary lists into review cards with
meanings, IPA, articles and audio — powered by the FSRS algorithm. Built with
**Astro** (SSR) and **DynamoDB**, designed to deploy to **Amazon Amplify
Hosting** in minutes. MIT licensed; credits in [CREDITS.md](CREDITS.md).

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
sessions, login rate limiting, security headers, Amplify build configuration
and the DynamoDB table definition.

Next: P1 (decks + Wiktionary-assisted card creation + TSV import), P2 (FSRS
study engine), P3 (phrase translation providers, polish), P4 (`.apkg`
import/export, per-user FSRS tuning).

## Local development

Prerequisites: **Node ≥ 24**, Docker (optional, for DynamoDB Local), AWS CLI
(only for the admin script and deployment).

```sh
npm ci
cp .env.example .env

# Database — either DynamoDB Local:
docker run -p 8000:8000 amazon/dynamodb-local
npm run local-table
# (or a real AWS table: deploy infra/dynamodb.yaml with CloudFormation)

# Allow yourself, then run the app:
node scripts/admin.mjs allow you@example.com
npm run dev
```

Open http://localhost:4321 → sign in with the allowed email → create your password.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Astro dev server (SSR) |
| `npm run build` | Production build (`astro-aws-amplify` adapter output) |
| `npm test` | Vitest — passwords, sessions, rate limiting, the full auth flow |
| `npm run check` | `astro check` (type checking) |
| `npm run admin` | Access-list / account admin (see below) |
| `npm run local-table` | Create the table in DynamoDB Local (or AWS with real creds) |

### Admin

```sh
node scripts/admin.mjs list-allowlist
node scripts/admin.mjs allow you@example.com
node scripts/admin.mjs disallow you@example.com
node scripts/admin.mjs users
node scripts/admin.mjs reset-password you@example.com   # next login sets a new password
```

The admin script uses **your own** AWS credentials from the default provider
chain. The web app has no admin endpoint.

## Deploying to Amazon Amplify

### Option A — automated script (recommended)

Prerequisites: AWS CLI v2 installed and authenticated, and a GitHub classic
token with scopes `repo` + `admin:repo_hook`.

```powershell
# New AWS sign-up experience (Builder ID + projects, free plan):
aws login            # opens the browser; pick the project's session
# Classic AWS account:
# aws configure      # IAM user access keys

powershell -ExecutionPolicy Bypass -File scripts/setup-aws.ps1 -GitHubToken ghp_xxxxxxxx
```

The script picks the region from the CLI configuration (`aws configure get
region`); override with `-Region eu-north-1` if needed. New-experience projects
are provisioned in one assigned region (e.g. Spain → `eu-north-1`) — check it
in AWS Settings → Projects → Additional Info. You do **not** need to "activate
advanced features": AWS Amplify, DynamoDB, IAM and CloudFormation are all part
of the free-tier project account.

This creates the DynamoDB table (CloudFormation), the IAM policy and Amplify
service role, the Amplify app connected to this GitHub repo, the environment
variables (`APP_URL`, `DYNAMODB_TABLE`, `AWS_REGION`, `_CUSTOM_IMAGE`) and the
first build. Afterwards:

```powershell
node scripts/admin.mjs allow you@example.com
```

### Option B — Amplify console (manual)

1. **Create the table** — CloudFormation → create stack → upload
   `infra/dynamodb.yaml` (default name `MotsApp`).
2. **Create the IAM policy** from `infra/service-role-policy.json` (fill in your
   region and account id), attach it to a new role with a trust policy for
   Amplify (see Amplify docs for the service role trust policy).
3. **Amplify console** → New app → Host a web app → connect the GitHub repo →
   branch `main`.
4. **App settings → Service role**: attach the role from step 2. This is the
   production "authentication method": the build has no secrets; it reaches
   DynamoDB only through this role.
5. **Environment variables** (console, per app):
   - `APP_URL` — the production URL (e.g. your Amplify domain or custom domain)
   - `DYNAMODB_TABLE` — `MotsApp`
   - `AWS_REGION` — e.g. `eu-west-1`
   - `_CUSTOM_IMAGE` — `amplify:al2023`
6. Build settings come from `amplify.yml` (Astro SSR via the
   `astro-aws-amplify` adapter). Save and deploy.
7. **Allow the first user**: `node scripts/admin.mjs allow you@example.com`
   (your local machine).
8. Open the app → sign in → create your password.

The GitHub repository is fully independent of the production build: it contains
no environment values, no keys and no account data.

## How auth works

- **Access list** in DynamoDB (`ALLOW#<email>`), managed only by the admin script.
- **First login** with an allowed email that has no account shows the
  "create your password" step.
- **Passwords** are hashed with **Argon2id** (64 MiB memory, 3 iterations, 1
  lane, 32-byte output) via `@node-rs/argon2`; only the PHC string is stored.
- **Sessions** are 256-bit random tokens in `HttpOnly; Secure; SameSite=Lax`
  cookies; the server stores only the SHA-256 hash, with a 30-day DynamoDB TTL.
- **Rate limiting**: 5 failed logins per email per 15 minutes (DynamoDB
  counters, TTL-cleaned).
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
    schema.ts          single-table key builders and types
    store.ts           AuthStore (DynamoDB + in-memory for tests)
    db.ts              DynamoDB Document client
    password.ts        Argon2id hashing + policy
    session.ts         opaque tokens, SHA-256, cookie parsing
    auth-flows.ts      invite-only flow (framework-free, unit tested)
    rate-limit.ts      15-minute login windows
    validate.ts        email validation
    csrf.ts            origin checks
scripts/
  admin.mjs            access list + accounts
  local-table.mjs      table creation (local/AWS)
infra/
  dynamodb.yaml        CloudFormation table definition
  service-role-policy.json  IAM policy for the Amplify service role
tests/                 vitest suite (no network, no AWS)
```

## Roadmap

- **P1** — decks CRUD, Wiktionary-assisted card creation (meanings, gender,
  IPA, feminine forms), articles, TSV import, kaikki.org cache.
- **P2** — FSRS study engine (`ts-fsrs`), animated flip-card review UI, keyboard
  shortcuts, type-in mode, stats dashboard.
- **P3** — phrase translation providers (Apertium APy / LibreTranslate /
  opt-in DeepL), design polish, accessibility audit, Playwright smoke tests.
- **P4** — `.apkg` import/export, per-user FSRS parameter tuning, password
  reset via email.

## License

MIT. Data sources, algorithms, fonts and libraries are credited in
[CREDITS.md](CREDITS.md).
