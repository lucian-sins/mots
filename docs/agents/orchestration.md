# Mots — agent orchestration

How work on Mots is split between agents in Orca. The coordinator reads this
file at the start of every session and follows it. Shared project rules for
every agent are in [`AGENTS.md`](../../AGENTS.md).

## Roles

| Role | Agent / model | Orca flags | Relative cost |
| --- | --- | --- | --- |
| **Coordinator** | Claude Opus 5.5 | `--agent claude --model claude-opus-5-5 --effort high` | Highest per token ($4 / $20 per M in/out). Spend it on thinking, not typing. |
| **Builder** | Claude Sonnet 5.5 | `--agent claude --model claude-sonnet-5-5 --effort medium` (`high` for hard bugs) | Half of Opus ($2 / $10 per M). |
| **Runner** | DeepSeek V4.1 Flash via OpenCode Go | `--agent opencode --model opencode-go/deepseek-v4.1-flash` | Covered by the OpenCode Go plan. Cheapest; use it whenever the task is clear. |

The coordinator plans, routes, reviews and talks to the user. It writes code
itself only for trivial edits (a line or two) where writing a spec would cost
more than the edit.

## Routing: who gets a task

Decide by **risk** (what breaks if it is subtly wrong) and **ambiguity** (how
much judgment the task needs), not by size.

**Runner (DeepSeek Flash)** — clear spec, low risk, easy to check:

- tests for existing behaviour; snapshot/fixture updates
- i18n strings (`src/i18n/en.ts`, `es.ts`) and UI copy
- CSS / Tailwind tweaks in `src/styles/global.css` or one component
- README, CREDITS, comments, docs
- a small pure function in `src/lib/` with its unit test
- type, lint or test fixes when the error message says what is wrong
- exploration: "find where X happens and list the files and functions"
- running the gate and summarising failures

**Builder (Sonnet 5.5)** — needs judgment, or a mistake is costly:

- features that touch several files (API route + lib + component + i18n)
- Preact islands with state (`StudySession`, `play/Round`, `QuickAdd`, `GroupChat`)
- database schema and migrations (`src/lib/db.ts`) — additive only
- anything in auth, sessions, CSRF, CSP, rate limiting (`middleware.ts`,
  `session.ts`, `auth-flows.ts`, `password.ts`, `csrf.ts`)
- FSRS scheduling and XP logic (`study.ts`, `xp.ts`, `grading.ts`)
- external data sources (`kaikki.ts`, `tatoeba.ts`, `enrich.ts`, `ai.ts`)
- bugs whose cause is unknown; refactors

**Coordinator (Opus 5.5)** — keeps for itself:

- understanding the request and asking the user when it is ambiguous
- splitting work into tasks and writing their specs
- reviewing diffs and deciding whether a result is good enough
- product and architecture decisions; anything the user must approve

When unsure between Runner and Builder, give it to the Runner **only** if the
spec can say exactly which files change and how to prove it works.

## Escalation

1. A Runner task fails the gate twice, or the worker asks more than one
   question: stop it and give the same task to the Builder, with the Runner's
   report attached.
2. A Builder is blocked: it asks the coordinator (`orchestration ask`). The
   coordinator answers from the spec or this file, otherwise asks the user.
3. Never retry the same failing task on the same model a third time.

## Review

- **Runner results:** the coordinator reads the full diff (`git diff`) before
  accepting.
- **Builder results:** the coordinator reads the diff of risky files (auth,
  middleware, db, study) and the diffstat for the rest.
- Workers run the gate themselves and report it; the coordinator reruns it only
  when a report is missing evidence or contradicts the diff, and always once
  before a commit.

**Gate** (all three must pass):

```powershell
npx astro check; npx vitest run; npm run build
```

## Workspaces and parallelism

- One task at a time, or tasks that touch the same files: `--worktree current`.
- Independent tasks on different files: `--worktree new-child --name <short>`,
  at most 3 workers at once. Merge each branch after review, one at a time.
- Workers never push, never deploy, never touch `.env*`.

## Cost rules

1. The coordinator does not read the codebase to "get oriented": it sends an
   exploration task to the Runner and works from its file list.
2. Specs are self-contained (template below) so workers do not need to ask.
3. Reports are short: outcome, files changed, gate results, risks. Max ~15
   lines; no pasted file contents.
4. Batch small Runner work (e.g. all i18n strings for a feature) into one task.
5. Opus stays at `high` effort for planning and review; do not raise it to
   `xhigh`/`max` unless a decision is hard and the user agrees.

## Task spec template

```text
Goal: <one sentence: what is true when this is done>
Context: <what the worker needs to know; link files, not paste them>
Change: <files to edit and what to do in each>
Do not touch: <files or areas off-limits>
Done when: the gate passes and <specific check: a test, a URL, a behaviour>
Report: outcome, files changed, gate results, anything risky
```

## Commands (Orca CLI)

`ORCA` is `C:\Users\Lucian\AppData\Local\Programs\orca\resources\bin\orca.exe`.

```text
# one Run per user request
ORCA orchestration run-create --environment local --objective "<goal>"

# Runner task (DeepSeek Flash)
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree current --agent opencode --model opencode-go/deepseek-v4.1-flash

# Builder task (Sonnet 5.5)
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree current --agent claude --model claude-sonnet-5-5 --effort medium

# parallel, separate checkout
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree new-child --name <short> --agent claude --model claude-sonnet-5-5 --effort medium
```

After starting workers, end the turn: Orca wakes the coordinator with their
results. Follow the bundled `orchestration` skill for messaging, retries and
cleanup.

## Finishing a request

1. All tasks settled; the coordinator reviewed every diff.
2. Gate passes on the integrated result.
3. Commit on `main` with a clear message.
4. **Pushing `main` deploys to production** (Vercel). Push only when the user
   says so.
5. Tell the user: what changed, how it was checked, what was not tested.
