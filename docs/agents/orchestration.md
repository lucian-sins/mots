# Mots — agent orchestration

How work on Mots is split between agents in Orca. The coordinator reads this
file at the start of every session and follows it. Shared project rules for
every agent are in [`AGENTS.md`](../../AGENTS.md).

## Roles

| Role | Agent / model | Orca flags | Relative cost |
| --- | --- | --- | --- |
| **Coordinator** | Claude Opus 5.5 | `--agent claude --model claude-opus-5-5 --effort high` | Highest per token ($4 / $20 per M in/out). Spend it on thinking, not typing; one session per request. |
| **Builder** | Claude Sonnet 5.5 | `--agent claude --model claude-sonnet-5-5 --effort medium` (`high` only per cost rule 7) | Half of Opus ($2 / $10 per M). |
| **Runner** | DeepSeek V4.1 Flash via OpenCode Go | `--agent opencode --model opencode-go/deepseek-v4.1-flash` | Covered by the OpenCode Go plan. Cheapest; the **default** for any task with a clear spec. |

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
- research and comparisons (web), written up as a short report
- code review and app review (read-only), written up as ranked findings
- running the gate and summarising failures
- the UI half of every feature: copy, icons, layout/CSS, screenshots and the
  comparison with mockups
- every polish or design-feedback round, including applying a written
  impeccable findings list

**Builder (Sonnet 5.5)** — needs judgment, or a mistake is costly:

- the core of a feature: the part where a subtle mistake breaks data,
  permissions or game state (not the whole feature — see "Split every feature")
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

**Split every feature** (measured lesson, December 2026: after the cost rules
the coordinator still sent 12 whole features to Sonnet and 3 tasks to DeepSeek,
although every DeepSeek task passed review first time). Before dispatching a
feature, the coordinator writes it as two tasks:

1. **Builder core:** data, schema, API, permissions, security, stateful logic,
   external data sources — with tests. No copy polish, no styling beyond what
   is needed to work, no screenshots.
2. **Runner surface** (after the core, or in parallel when files don't
   overlap): i18n strings, copy, icons, CSS/layout, docs, tests for existing
   behaviour, screenshots and the written comparison with mockups.

A feature goes to the Builder in one piece only when it is genuinely all core
(e.g. a security fix list); the spec says why. Follow-up rounds on a finished
task (copy, spacing, icon sizes, "make it look like X") go to a Runner, never
back to the Builder because it is warm.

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
  Runner (OpenCode) tasks always use an existing worktree: OpenCode cannot
  pick its model in a brand-new one.
- Parallel **Runner** tasks: OpenCode cannot choose its model in a brand-new
  worktree, so create the worktree first, then start the Runner in it:
  `orca worktree create --name <short> --base-branch main --setup run`, then
  `worker-start ... --worktree name:<short> --agent opencode --model ...`.
  Running in parallel is never a reason to pick the Builder.
- Independent Builder tasks on different files: `--worktree new-child --name
  <short> --setup run --base-branch main`, at most 3 workers at once
  (without `--base-branch` Orca starts from the last fetched `origin/main`,
  which misses unpushed local commits). The spec still says: "if
  `node_modules` is missing run `npm ci`; copy `local.db` from the main
  checkout". Merge each branch after review, one at a time.
- Tasks that must wait for another: create them with `task-create --deps`, so
  Orca records the order instead of the coordinator tracking it in chat.
- A question only the user can answer blocks its task with `gate-create`, so
  the block is visible in Orca and not lost in chat.
- Workers never push, never deploy, never touch `.env*`, never run
  `scripts/admin.mjs` (it loads the production database from `.env`).

## Cost rules

Measured lesson (December 2026): coordinator plus workers cost **more** than
one Opus chat when workers started cold on long specs at high effort and the
coordinator conversation grew all day. These rules are mandatory.

**Coordinator**

1. **One coordinator session per user request.** When a request is finished
   (committed and reported), the next request starts in a fresh session.
   Carry over only what is in this file, memory and `git log`.
2. Short turns. No narrating, no re-reading files a worker already
   summarised, no reading the codebase "to get oriented": send an exploration
   task to the Runner and work from its file list.
3. After starting workers, end the turn and wait; never poll.
4. Review by diffstat plus the risky files (see Review). Read a full diff only
   for Runner work and for security, database or scheduling code.
5. Screenshots: at most **one phone-width (390 px) screenshot per changed
   screen**, viewed once. Desktop only when the task is about desktop layout.
   Otherwise ask the worker for a written check ("tab bar shows 3 tabs, the
   active one highlighted").

**Routing and effort**

6. **Runner first.** Every task whose spec can name the files and the proof
   goes to the Runner. The Builder is the exception, not the default. Target:
   at least half of all tasks in a request go to the Runner.
7. Builders run at `--effort medium`. `high` only for a bug whose cause is
   unknown or for security code, and the spec says why. Never `xhigh`/`max`.
8. Split every feature into a Builder core and a Runner surface (see
   "Split every feature" under Routing). Polish rounds go to a Runner.

**Specs and reports**

9. **Specs are short: ≤ 40 lines.** Name files and point to them (`see
   ux/proposal.md §4.2`); never paste long documents. Rules shared by several
   tasks live in one file that each spec links to.
10. Every coding spec ends with the **Lean code** block (template below).
11. Reports use the `AGENTS.md` format, max ~15 lines, no pasted code or logs.
12. Batch small Runner work (e.g. all i18n strings for a feature) into one task.

**Output and tools**

13. Gate output: workers keep only the summary lines and the failures, e.g.
    `npx vitest run 2>&1 | tail -n 25`, `npm run build 2>&1 | tail -n 15`.
14. The impeccable design hook is **off** (it added text after every edit, in
    every agent). UI tasks run it once at the end instead —
    `.claude/skills/impeccable/scripts/impeccable detect <changed files>` —
    and report only the findings.
15. Token tools (Headroom, context-mode, Ponytail plugins) are **not
    installed**. Headroom is never used with the Claude subscription (it
    proxies the login token). Revisit context-mode only if `/usage` shows tool
    output is a top cost.

**Measuring**

16. The final message of each request lists which workers ran (agent, model,
    effort) and the Runner/Builder task count (e.g. "Runner 4 · Builder 2") so the user can compare with `/usage`. A rule that does not save
    tokens gets changed here.

## Task spec template

```text
Goal: <one sentence: what is true when this is done>
Context: <what the worker needs to know; link files, not paste them>
Change: <files to edit and what to do in each>
Do not touch: <files or areas off-limits>
Done when: the gate passes and <specific check: a test, a URL, a behaviour>
Report: AGENTS.md format, max 15 lines, gate as summary lines only

Lean code:
- Before writing, check: is it needed? already in the codebase? in the
  platform or an installed package? Use that.
- Write the smallest change that meets "Done when". No new abstractions,
  options or files the task does not need.
- Never cut validation, security checks, error handling, accessibility or
  i18n. Add a test for any logic that could break.
- Read only the files you need; use line ranges for big files.
```

## Commands (Orca CLI)

`ORCA` is `C:\Users\Lucian\AppData\Local\Programs\orca\resources\bin\orca.exe`.

```text
# one Run per user request
ORCA orchestration run-create --environment local --objective "<goal>"

# Runner task (DeepSeek Flash) — the default
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree current --agent opencode --model opencode-go/deepseek-v4.1-flash

# Builder task (Sonnet 5.5)
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree current --agent claude --model claude-sonnet-5-5 --effort medium

# parallel Runner, separate checkout: create the worktree first
ORCA worktree create --name <short> --base-branch main --setup run
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree name:<short> --agent opencode --model opencode-go/deepseek-v4.1-flash

# parallel Builder, separate checkout
ORCA orchestration worker-start --environment local --spec-file <spec.md> --worktree new-child --name <short> --setup run --base-branch main --agent claude --model claude-sonnet-5-5 --effort medium

# ordered tasks: create with deps, then start each one by its task id
ORCA orchestration task-create --spec-file <spec.md> --task-title "<title>" --deps '["<task_id>"]'
ORCA orchestration worker-start --environment local --task <task_id> --worktree current --agent opencode --model opencode-go/deepseek-v4.1-flash

# a decision only the user can make
ORCA orchestration gate-create --task <task_id> --question "<question>" --options '["A","B"]'

# a finished worker
ORCA orchestration worker-release --dispatch <dispatch_id>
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
5. Tell the user: what changed, how it was checked, what was not tested, and
   which workers ran (cost rule 16).
6. Suggest a fresh coordinator session for the next request.
