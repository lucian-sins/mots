# Mots — French, English and Portuguese vocabulary, remembered beautifully

A self-hostable study app that turns vocabulary lists into review cards with
meanings, IPA, articles and audio — powered by the FSRS algorithm. Built with
**Astro** (SSR) and **Turso / libSQL**, designed to deploy to **Vercel** in
minutes. MIT licensed; credits in [CREDITS.md](CREDITS.md).

## Features

- **Three languages to learn** — French and Brazilian Portuguese for people who speak
  Spanish or English, English for people who speak Spanish, and a flag at the top to go
  from one to another (see [Languages to learn](#languages-to-learn)).
- **Kiosk** — ready-made decks for every language, in three levels: travel, the office,
  a mountain walk… One tap adds one (see [Kiosk](#kiosk)).
- **Custom lists (decks)** — es→fr / fr→es, per-deck article mode, and an identity
  of their own: an illustrated cover (a scene in which something moves, a badge and a
  printed paper; eleven for every language and five more of its own for each, picked by
  chance, drawn by `scripts/build-art.mjs`) or, for older decks, an emoji / icon and
  colour, a short description, pin to the top and archive.
- **Select many, undo mistakes** — long-press (or the Select button) on decks,
  cards, group members, chat messages or access-list emails: move, copy, pin,
  archive, share, export or delete in one go. Destructive actions show a
  snackbar with Undo; the consequences are counted, not guessed.
- **Phone-first shell** — four tabs (Decks, Groups, Classes, You; teachers have a fifth), `‹ Parent` bars,
  bottom sheets instead of inline forms, Spanish/English with flags, and Back/Esc
  that close the top layer first.
- **Admin panel** (`/app/admin`, admins only) — access list, users (block, sign
  out everywhere, temporary password, roles), settings (open/closed sign-ups,
  announcement banner, neural-voice switch and monthly cap), the last backup and
  what is broken, and an activity log.
- **Backups and alerts** — a checked copy of the database every night, kept 30 days
  at another company, and an email when something breaks
  (see [Backups and alerts](#backups-and-alerts)).
- **Neural voice** — optional server-side Azure voices for words and sentences,
  cached and capped per month; the browser voice is the fallback
  (see [Voz neural](#voz-neural-azure)).
- **Add cards three ways** — Wiktionary lookup with selectable meanings (genders
  and the IPA of the French word filled in automatically), manual entry, or TSV import
  (simple `text → answer` format or the legacy CLI `text/type/mode/translation`
  format).
- **Wiktionary meanings** — numbered meanings with part of speech, glosses,
  gender and IPA (via kaikki.org, cached in SQL for 30 days).
- **Better translation, one tap away** — when a card is edited, the arrow of
  the translation field lists the dictionary's other translations with their
  articles and meanings; choosing one also sets the genders that go with it
  (*la livre – la libra* → *le livre – el libro*).
- **Search in a deck** — anywhere in the card or only words that begin with the
  letters; the closest match is always first.
- **Articles** — gender-aware `le/la/l'` and `el/la` (definite or indefinite),
  shown on the card list; editable per card and per deck.
- **Anki-style study** — FSRS-7 scheduling (`ts-fsrs`): 3D flip cards,
  Again/Hard/Good/Easy with next-interval previews, keyboard shortcuts
  (Space/Enter to reveal, 1–4 to grade), optional per-deck type-in answer mode
  and browser speech audio. Daily new/review limits per deck, session summary
  with confetti, and a stats page (streak, retention, 14-day activity, ratings).
- **Profiles and shared streaks** — the people of a class or a group see each
  other's scores, and two of them can keep a streak together
  (see [Profiles and shared streaks](#profiles-and-shared-streaks)).
- **Export** — download any deck as TSV (re-importable).
- **Your data** — download everything as one JSON file, or delete the account
  (password asked again). Groups and decks other people use pass to someone else.
- **Invite-only accounts** — emails you allow create their own password on
  first login (Argon2id). No open signup.

## Languages to learn

Decks, words, the level, the points and the mini readings belong to a language. The streak,
the daily goal and the medals belong to the person.

- **French** from Spanish or English (deck modes `esfr`, `fres`, `enfr`, `fren`),
  **Brazilian Portuguese** from Spanish or English (`espt`, `ptes`, `enpt`, `pten`) and
  **English** from Spanish (`esen`, `enes`). `src/lib/lang.ts` says which language of a
  mode is the one being learnt (`learntOf(mode)`).
- New accounts are asked what they want to learn, unless a class link has decided it.
  `users.learning` holds the languages, the one on screen first; the flag at the top
  (`LearnSwitch.astro`) changes it. English is offered only with the interface in Spanish,
  or to whoever learns it already. A class or
  a group has one language (`groups.lang`): its decks, live games, tests and chat follow it,
  and joining one adds that language. The rules are in `src/lib/learning.ts`.
- Names in the code: `*_fr`, `frenchGender`, `exampleFr` and the like come from the time
  when there was only French. They mean **the word being learnt**; `*_es` is the learner's
  own language.
- The app only ever says the language being learnt aloud, never the learner's own
  (`tests/french-only-audio.test.ts`).

To add a language: a word list like `common-words-pt.ts` with its sentences
(`examples-pt-*.ts`) and false friends, its pairs in `lang.ts`, the games that make sense in it
(`games.ts`, `grammar.ts`), how it sounds (`voice-source.ts`, recordings by its own speakers),
the texts that name it and its flag. And what makes it feel at home: five backgrounds of its own
(`scripts/art/scenes*.mjs`, `SCENE_LANG` in `deck-covers.ts`), its column in the kiosk, a few
kiosk decks that only it has, and its stand (`scripts/art/kiosk.mjs`).

## Learning modes

`/app/study` offers a **smart mix** (default) and single games: type the
translation, pick the right one, pairs, *le ou la ?*, type the article,
dictation, fill the sentence, masculine ↔ feminine (both ways: *le père → la
mère*, *une actrice → un acteur*), singular → plural, conjugation (présent /
passé composé), classic flip cards, headphones mode (audio only, Media Session
keys), survival (3 lives). English has no *le ou la ?*, no articles to type and no
feminine; its conjugation asks for the past or the participle (*to buy → bought*). Portuguese asks
*um ou uma ?*, and its conjugation the presente and the pretérito perfeito with the persons Brazilians
use (eu, você, ele, nós, vocês, eles). A French or Portuguese noun typed without its article is only
"almost" right; the profile page has a setting for that. The smart mix follows
a mastery ladder per card (discover → recognise → recall → produce → use),
interleaves decks, and every answer feeds the same FSRS schedule. Practice on
cards that are not due is logged (XP, stats) but does not move the schedule.
A word in the language being learnt is asked for its meaning, one in the learner's own for
how it is said (`wordQuestion` in `feedback-copy.ts`), whichever way the deck goes.

The solved cards of a session can be looked at again (`play/look-back.tsx`): push the
card to the right, press the arrow beside "3 of 20", or use the ← → keys; to the left
they lead back, up to the card in play and no further. Nothing done there is an
answer, and the clock of the card in play stands still. The earlier card of a word
that is being asked again stays hidden, or it would give the answer away. In *le ou
la ?* pushing the card is the answer: there the arrow goes back.

Each round is saved (`rounds`) with XP, accuracy, combo and new words. The
stats page shows level, streak with freezes (one per 7 days, bridges a missed
day), daily goal, mastery (new / learning / memorised = stability ≥ 21 days), a
year heatmap, accuracy per game, kinds of mistakes, hardest words and the
7-day forecast. Mistakes on gender show the ending rule (-tion → feminine…).

## Word data

The most common French words, about 4,100 of them, come from our own list, written
and checked by hand (`src/data/common-words.ts`): their meanings in Spanish and
English with the usual one first, their gender, plural, partner of the other
gender and pronunciation. Lookups and new cards take them from there, without any
request, and only ask Wiktionary for rarer words. The games on grammar
(`grammar.ts`) ask only what this list knows. The list stays on the server
(`common-words.ts` in `src/lib`).

English has a list of its own (`src/data/common-words-en.ts`, about 6,100 entries): meanings
in Spanish, plural, past and participle, and the British pronunciation. British and American
spelling both count as right (`english.ts`). A British recording is taken first
(`english-sounds.ts`), and words that look like a Spanish one and mean something else bring
a warning (`src/data/false-friends.ts`).

Brazilian Portuguese too (`src/data/common-words-pt.ts`, about 8,300 entries): meanings in Spanish
and English, gender, plural, partner and a Brazilian pronunciation. Only recordings by Brazilians
are used (`portuguese-sounds.ts`); where there is none, the device says the word with its own
Brazilian voice. The spelling of Portugal counts as right.

New cards are completed in the background (`/api/decks/:id/enrich`):
Wiktionary first (gender, IPA, plural, feminine form, lemma/family, native
recording), then a short Tatoeba sentence that says the translation on the card
(everyday words have theirs in `src/data/examples-*.ts`, a line without a number was
written for Mots; the others are searched), then — only for gaps and only if a key is configured — the AI.
Wiktionary wins when sources disagree. Paste any French text on a deck page to
turn unknown words into cards.

The first translation of a word is meant to be the usual one: the French and the
Spanish or English Wiktionary are weighed against each other and against how
frequent each word is (`word-ranks.ts`), and what they get wrong is corrected by
hand in `src/data/first-translations.ts` and `src/data/names.ts`. When these
rules change (`VERIFY_VERSION`), the cards of a deck are checked again once it is
opened. A better translation is offered on the deck page and never replaces the
old one by itself (`/api/decks/:id/better`).

Another translation is another meaning: when an edit changes it, the pair is
checked against Wiktionary again before the page comes back (`verifyEdited`;
of several translations the first one counts),
and what belongs to the French word (recording, example, plural) stays.

## Kiosk

`/app/kiosk` holds 44 ready-made decks of 20 words for each language, in three levels: 40 topics
that every language has, three decks that only it has (*En la panadería*, *Phrasal verbs*,
*Fútbol y carnaval*) and one of false friends. A deck that is added is an ordinary deck of its new
owner, to edit, share and delete; `decks.kiosk` remembers which one it was, so that the kiosk can
show what somebody already has. The words are in `src/data/kiosk.ts`, a column for each language, and
the cards come complete from the app's own lists: nothing is asked of a dictionary
(`src/lib/kiosk.ts`). `tests/kiosk.test.ts` checks that every word has its gender, its
pronunciation and a sentence for this very meaning.

## Group chat, challenges and readings

Each group has a chat (polled every 4 s while open). The words of the language that the
group learns are clickable (words you do not have yet carry a very light tint); tap one to look
it up and add it to a deck with the message as its example. Possible
misspellings in French messages (checked on the server against a bundled
Dicollecte word list, no external service) get a soft red highlight; tap one
for "did you mean…?" suggestions. The list is rebuilt with
`node scripts/build-fr-words.mjs`. `/reto <name>` (owner/moderators) starts a class challenge with
10 shared words; results and a weekly XP ranking appear on the group page
(members can hide themselves in their preferences). A "word of the day" is
posted once a day. `/app/read` generates short graded readings from words you
already know (AI key required).

## Installable app

The app ships a web manifest and a service worker: it can be installed on a
phone, keeps the last study queue and pages for offline use, and queues
answers given offline until the connection is back. Signing out clears the
cached pages.

## Notifications

Web Push, with no outside account (`src/lib/web-push.ts`, `src/lib/notify.ts`). Each
person turns them on per device in their profile; on iPhone only the installed app
can. Teachers' messages, new decks, tests, reminders, live games and what comes from
a classmate (an invitation to a shared streak, a nudge) go out as notifications, and
`/cron/daily` (called every hour from `vercel.json`) sends the study reminder at the
hour each person chose. A device only gets them while the session that turned them on
lasts. The app makes its own signing keys the first time (table `app_keys`): do not
delete them, or everybody has to turn notifications on again. `CRON_SECRET` is optional: with it, only Vercel can call `/cron/daily`.

## Backups and alerts

What it does, how to go back to a copy and how to turn it on: [docs/backups.md](docs/backups.md).

- **Copies** (`src/lib/backup.ts`): `/cron/daily` makes one a night, an ordinary SQLite file,
  gzipped, in the private Blob store connected to the project. It counts once it has been
  fetched back, opened and found to hold every row. The store deletes each after 30 days.
  New tables are copied without anything to add. `scripts/restore-copy.mjs` puts a copy
  into a new database.
- **Alerts** (`src/lib/problems.ts`): the middleware writes down every error of a page or an
  API call, and `src/scripts/problems.ts` those of the browser, one row per problem
  (`app_problems`), without anything personal. The superuser gets one email per problem.
  A route that catches its own error says which in `locals.failure`.
- **From outside** (`.github/workflows/uptime.yml`): GitHub opens `/api/health` every half hour.

## Sound, movement and page changes

- **One clock for picture and sound.** The moves of the games (`src/lib/moves.ts`)
  and the sounds (`src/lib/sfx.ts`, drawn in code by `sound-synth.ts`, no audio
  files) read their times from `timeline.ts` and take the same start moment: the one
  when the first picture of the move can be there (`Table.begin()`).
  `audio-engine.ts` owns the only sound output: it never schedules a sound while
  the browser still blocks it, and takes off the measured delay of the speaker.
- **Recorded words** (`word-clip.ts`) are fetched ahead, trimmed to the voice and
  brought to one level. That is why the Content-Security-Policy has
  `connect-src https://upload.wikimedia.org`: the same single origin as `media-src`.
- **A word belongs to its card.** It is asked for a moment ahead, and a slow recording or a
  slow voice comes even later. So whoever takes a card away calls `stopSpeaking()`: the table
  (`components/play/table.tsx`) does it for every game, whatever the language.
- **Phones take the output away** for their own voice, a call, headphones taken off or another
  app, and Safari does not start it again. `audio-engine.ts` does, so that the next tap finds
  it awake; a chime or a button waits a moment for it (`PATIENCE` in `sfx.ts`). An iPhone also sets
  up its output anew whenever the kind of sound changes (`navigator.audioSession`), so a game with
  recorded words changes it once.
- **Settings of each device** (`FxPrefs.tsx`, `motion.ts`): volume, game sounds, app
  sounds, words said after each answer, vibration and animations, in *You →
  Sound and motion*. The system's "reduce motion" always wins.
- **Signed-in pages change inside one document** (`src/scripts/pages.ts`, on Astro's
  router), which keeps the sound allowed and the bars still. Page scripts start
  from `onPage()` (`src/scripts/on-page.ts`); islands move with `go()` and
  `refresh()` (`src/lib/go.ts`), not with `location`. A page of another build or
  another account, or outside `/app`, is loaded the normal way.

## Groups and shared decks

Decks are **personal by default**. To learn the same words as a class:

1. Create a **group** (`/app/groups`) and invite classmates by email. People
   without an account are added to the access list and join the group when
   they create their password, so the admin script is only needed for the
   first person.
2. On a deck you own, **Share** it with a group as *study only* or *study and
   add words*.
3. Members press **Study** to add a shared deck to their reviews. Everyone
   keeps **their own FSRS progress** (`card_progress`), daily limits
   (`user_decks`) and **memory tricks** (`user_card_extras`, visible to the
   group). Anyone can **copy** a shared deck into their own decks.

In a **class** nobody has to press anything: a deck that the teacher shares is
in every student's practice from then on, also for students who join later, and
on top of their home page. A student can drop it (`user_decks.stopped_at`).
With *study and add words*, students put in new words ("Añadir palabra" on the
home page) and change or delete only their own. The rule is SQL in
`src/lib/class-decks.ts`; every button that shares ends in
`GroupRepo.shareDeck()`, and the students are notified once.

Profiles have a display name, a French level and an avatar (cropped to
128×128 in the browser and stored as a small data URL). Roles in a group:
owner, moderator (can invite and remove members) and member.

## Profiles and shared streaks

Whoever shares a class or a group can open each other's profile
(`/app/people/<key>`) from the ranking, the list of people and the chat; for
everybody else it does not exist. It shows the nickname, the avatar, the French
level, the streak, the XP, the words learnt and this week next to one's own,
never the email, the real name or the mistakes. "Mostrar mi puntuación" in the
preferences hides the scores there and in the ranking. Everybody is told once
what others can see. The rule is in `src/lib/people.ts`.

A **shared streak** begins when one invites and the other accepts:

- A day counts when both have practised. One clock counts for the two, that of
  whoever invited, so they always see the same number.
- Every seven days together forgive one missed day.
- Five at most per person. An invitation, or a streak that has stopped, runs out
  after 14 days; a "no" is not told to the other.
- "Dar un toque" sends one notification a day at most, always the same words.
- It ends when either of them wants, or when they no longer share a class or group.

Nothing is counted in advance: the days come out of the answers already saved
(`review_logs`), so the table `shared_streaks` holds only who, since when and the
last nudges. The rules are in `src/lib/shared-streaks.ts`.

## Language and time zone

The interface is in **Spanish by default** with an **ES | EN** switch in every
header. The choice is stored in a `lang` cookie and on the account
(`users.ui_locale`), so it follows you to other devices after you sign in.
Strings live in `src/i18n/es.ts` (source of truth) and `src/i18n/en.ts`
(TypeScript enforces the same keys; a test checks placeholders match). Messages
produced by the libraries (validation, auth, TSV parser) stay in English in the
code and are translated at the edge by `translateMessage()`.

Streaks, “today” counters and the daily new-card limit follow the browser's
time zone (sent in a `tz` cookie, default `Europe/Madrid`).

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
gato    chat      m                m                [ʃa]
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
   - **Function region**: Frankfurt (`fra1`, pinned in `vercel.json`), next to the
     Turso database in `aws-eu-central-1`. Keep both in the same region.
   - **Environment variables** (Production, and Preview if you want preview DB):
     - `APP_URL` — the production URL, `https://mesmots.app`. Forms are only accepted from this
       address, so the old one (`mots-sigma.vercel.app`) redirects to it in `vercel.json`
     - `TURSO_DATABASE_URL` — `libsql://…`
     - `TURSO_AUTH_TOKEN` — mark as *Sensitive*
     - optional: `GEMINI_API_KEY` (free key from Google AI Studio, no card) or
       `GROQ_API_KEY`, marked *Sensitive*
     - optional: `AZURE_SPEECH_KEY` (*Sensitive*) and `AZURE_SPEECH_REGION`, see
       [Voz neural (Azure)](#voz-neural-azure)
   - **Storage** (optional): a private Blob store for the nightly copies, see
     [docs/backups.md](docs/backups.md#turning-the-backups-on). Vercel sets its variables itself.
4. **Deploy**, then allow yourself against the production database:

   ```powershell
   $env:TURSO_DATABASE_URL = "libsql://…"; $env:TURSO_AUTH_TOKEN = "…"
   node scripts/admin.mjs allow you@example.com
   ```

5. Open the app URL → sign in → create your password.

The GitHub repository is fully independent of the production build: it contains
no environment values, no keys and no account data. Note: **Vercel Hobby** is
for personal, non-commercial projects; commercial use needs the Pro plan.

## Voz neural (Azure)

The routing rule lives in one function, `voiceSource()` (`src/lib/voice-source.ts`), used for
every play (cards, games, study, chat, readings):

- **One bare French word with a Wikimedia / Lingua Libre recording** → the recording. Azure is never asked.
- **Everything else in French** (a word without recording, article + noun such as *l'homme* or
  *les amis* with liaison and elision, *ils ont*, feminine and plural forms, examples, cloze
  sentences, readings) → Azure when configured and within the monthly cap, otherwise the browser voice.
- **Spanish / English** (the learner's own language) → a recording of a single word if there is one,
  else the browser voice. Azure is never used for them, to save the free tier; the route refuses them.

The text sent to Azure is the displayed French, XML-escaped, in SSML with `xml:lang="fr-FR"`
and a neural voice at normal rate. Each text is synthesised
**once**, stored in the `audio_cache` table and served from the app's own origin
(`GET /api/audio`), so the Content-Security-Policy does not change and the service worker
keeps the clips for offline use. Order of sources: human recording → neural voice →
the browser's own French/Spanish voice → "no voice" message.

**Without a key nothing changes**: the route answers 404 and the app behaves as before.

| Variable | Required | Meaning |
|---|---|---|
| `AZURE_SPEECH_KEY` | yes | KEY 1 of the Speech resource. Mark it *Sensitive*. |
| `AZURE_SPEECH_REGION` | yes | Location/Region of the resource, e.g. `westeurope`. |
| `AZURE_TTS_VOICE_FR` | no | Default `fr-FR-DeniseNeural`. |
| `AZURE_TTS_VOICE_ES`, `AZURE_TTS_VOICE_EN` | no | Only for library use; the app does not send Spanish or English to Azure. |

The **Free F0 tier needs no paid plan**: 0.5 M neural characters per month at no cost. The
admin setting "Monthly voice limit" (default 450,000, under the 500,000 free tier) is a hard
cap: once reached, the browser voice takes over silently (one log line per month) and clips
already cached keep playing. Clips are generated on first play only (never in bulk), requests
for the same text at the same moment make a single Azure call, and the admin *Ajustes* tab
shows whether a key is set and how many characters were used this month.

How to turn it on (free tier, 0.5 M neural characters per month):

1. Azure portal → *Create a resource* → **Speech service** (Azure AI Speech).
2. Pricing tier: **Free F0**. Pick a region (e.g. West Europe) and create it.
3. Open the resource → *Keys and Endpoint* → copy **KEY 1** and **Location/Region**.
4. Vercel → your project → *Settings → Environment Variables* → add
   `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` for **Production** (and Preview if you want).
5. **Redeploy**: variables only apply to new deployments.

**The key must never be committed to the repository or pasted into a chat, an issue or a
log.** Keep it only in the Vercel settings (and in your own untracked `.env` if you want
to try it locally).

Limits: text over 300 characters (after clean-up) is not sent to Azure (the browser voice
takes over); each user gets at most 60 new syntheses per 10 minutes, and clips already in
the cache are free and unlimited. Azure errors answer 502 and the client falls back to the
browser voice. Wikimedia recordings are credited (CC BY-SA) on each card and on the About page.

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
    common-words.ts    our own word list: meanings and grammar of the most common words
    grammar.ts         the games on grammar: what is asked, and what an answer is worth
    kaikki.ts          Wiktionary meanings, gender and IPA (kaikki.org)
    translations.ts    the other translations offered in the card editor
    card-search.ts     search in a deck (contains / starts with)
    people.ts          who may see whom, and what they see
    shared-streaks.ts  streaks of two: invitations, how days count, nudges
    swipe.ts           when a card pushed with a finger counts as pushed
    look-back.ts       which solved cards can be seen again; the clock that waits meanwhile
    tsv.ts             TSV import/export parser
    api.ts             JSON/form request helpers for API routes
    password.ts        Argon2id hashing + policy
    session.ts         opaque tokens, SHA-256, cookie parsing
    auth-flows.ts      invite-only flow (framework-free, unit tested)
    rate-limit.ts      15-minute login windows
    validate.ts        email validation
    csrf.ts            origin checks
    backup.ts          the nightly copy of the database
    problems.ts        what breaks: written down, and emailed to the owner
  scripts/             browser scripts of the shell (page changes, taps, audio buttons, the
                       card sheet and its list of translations, room for the on-screen keyboard)
scripts/
  admin.mjs            access list + accounts (local file or Turso)
  restore-copy.mjs     looks into a nightly copy, or puts it into a new database
docs/backups.md        backups and alerts, and how to go back to a copy
tests/                 vitest suite (no network, no accounts)
```

## Roadmap (optional, not implemented)

- Neural voice (Azure Speech F0): the code is in place (`src/lib/tts.ts`,
  `/api/audio`); turning it on needs an Azure account (card for verification)
  and real `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` values in Vercel
  (placeholders are there now, so it stays off).
- Phrase translation providers (Apertium APy / LibreTranslate / opt-in DeepL).
- `.apkg` Anki import/export, per-user FSRS parameter tuning, email password
  reset (use `node scripts/admin.mjs reset-password <email>` meanwhile).

## License

MIT. Data sources, algorithms, fonts and libraries are credited in
[CREDITS.md](CREDITS.md).
