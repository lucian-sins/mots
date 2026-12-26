# Mots — rules for every agent

Mots is a vocabulary app (French and Brazilian Portuguese for speakers of Spanish or
English, English for speakers of Spanish): Astro 7 SSR on Vercel, Preact islands,
Tailwind 4, libSQL (Turso in production, `./local.db` locally), Vitest.
Read `README.md` for features and project structure.

If your prompt is an Orca task (it has Task and Dispatch IDs), follow it and
the spec; the team setup is in `docs/agents/orchestration.md`.

## Commands

```powershell
npm run dev            # http://localhost:4321
npx astro check        # types (must be 0 errors)
npx vitest run         # tests
npm run build          # production build
```

**Gate:** before reporting done, run all three of `npx astro check`,
`npx vitest run` and `npm run build`, and report their results.

## Rules

- Change only what the task asks for. No drive-by refactors or renames.
- Add or update tests for behaviour you change (`tests/*.test.ts`, no network).
- UI text goes through `src/i18n/en.ts` and `src/i18n/es.ts` — add both.
- Database changes are additive only (`CREATE TABLE IF NOT EXISTS`,
  `ALTER TABLE ... ADD COLUMN`) in `src/lib/db.ts`. Never drop or rename.
- Security code (`middleware.ts`, `session.ts`, `auth-flows.ts`, `password.ts`,
  `csrf.ts`, `rate-limit.ts`): keep every existing check; explain any change.
- Audio must not be read from untrusted origins: recordings only from
  `upload.wikimedia.org` (the CSP allows only that).
- Never read, print or edit `.env`, `.env.local` or any secret.
- Never `git push`, deploy, or run `scripts/admin.mjs` against production.
  Pushing `main` deploys to production.

## Report format (when you finish a task)

```text
Outcome: done | partly done | blocked — one sentence
Files: <changed files>
Gate: check <ok/errors>, tests <n passed / failures>, build <ok/fail>
Notes: risks, things not tested, questions
```
