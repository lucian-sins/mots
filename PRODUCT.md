# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Students of a language class and their teacher: people who speak Spanish or English and learn French or Brazilian Portuguese, and people who speak Spanish and learn English. Most of them speak Spanish. Access is invite-only: the teacher or an admin allows an email, the student sets a password on first sign-in.

Main situation: a phone with Mots installed as a PWA (standalone, so no browser back button or URL bar), in short sessions: study a deck, add a few words, play a game, read or write in the class group chat. Desktop is secondary (teacher preparing decks, bulk import, stats).

The teacher is the main creator of shared decks and class groups; students mostly study, add words and chat.

## Product Purpose

The words of real lessons, to practise on the go: the class saves what it learns, the teacher passes it on, and everybody reviews it on their phone. Vocabulary lists become review cards with meanings, IPA, articles and audio, scheduled by FSRS, and learning together feels social: shared decks, class groups with chat, weekly XP ranking, challenges and shared streaks. Who has no class yet, or wants more, takes a ready-made deck from the kiosk. Success is a student opening it daily, finishing a short session, and the class actually using the same decks.

## Positioning

A vocabulary app built for real classes and for the pair of languages of each learner. It knows the false friends between the two, genders and articles, and it ties solo study (own FSRS progress) to a group (shared decks, chat with tappable words, challenges). Generic flashcard apps do not do the pair-specific gender/article/false-friend teaching or the class-group layer.

## Operating Context

- Used between classes and at home in sessions of a few minutes, mostly one-handed on a phone.
- Installed PWA with a service worker: last study queue and visited pages work offline, answers given offline are queued.
- Groups are classes. A teacher owns a group, invites by email, shares decks as "study only" or "study and add words".
- UI language is Spanish by default with English available; the account remembers the choice. `src/i18n/es.ts` is the source of truth and `src/i18n/en.ts` mirrors it.

## Capabilities and Constraints

- Features: decks (from and into French, English or Brazilian Portuguese; article mode, daily limits, typing mode), a kiosk of ready-made decks in three levels, card creation (Wiktionary lookup, manual, TSV import, text harvest), 13 study modes including a smart mix and classic FSRS flip cards, stats (streak, XP, level, mastery, heatmap), groups (chat, challenges, ranking, shared decks), profile with a drawn avatar, mini readings (AI key needed).
- Stack: Astro 7 SSR on Vercel, Preact islands, Tailwind 4, libSQL (Turso in production, `./local.db` locally), Vitest.
- Strict CSP: no external scripts, fonts or images; inline SVG is allowed. Audio only from `upload.wikimedia.org`.
- Database changes are additive only (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN`). No new heavy dependencies.
- Emoji flags render as two letters on Windows, so flags must be inline SVG.
- Undecided: whether groups should get a colour as well as an emoji (the `groups.color` column exists but is unused).

## Brand Commitments

Name "Mots". Terracotta `#C4553D`, sage, cream paper background, Fraunces (display) and Inter (body), Charis SIL for IPA, and the drawn avatars. Spanish copy first, informal "tú" voice. This is a refinement of the existing identity, not a new visual world.

## Evidence on Hand

- Running app with `./local.db`; screenshots of every main screen at 390×844 and 1280×800 are kept by the UX review outside the repo.
- No analytics or usage data, and no user research beyond the product owner's own observations. Do not invent usage figures.

## Product Principles

1. Short sessions first: the next useful action (study what is due) is always one tap away.
2. One job per screen. Creating, configuring and sharing are secondary and appear on demand.
3. The installed app must stand alone: every screen has an obvious way back and an obvious way home, with no reliance on the browser.
4. Destructive actions are deliberate and recoverable, never a lone button next to content.
5. Warmth over gamification noise: delight lives in the cards, avatars and small celebrations, not in extra chrome.

## Accessibility & Inclusion

- Touch targets at least 44×44 px on phones; text contrast at least WCAG AA on the cream paper background.
- Respect `prefers-reduced-motion` (already honoured by the existing animations).
- Language choices must not rely on colour or on emoji flags alone: a flag always carries a text label.
- Inferred, not confirmed by users: no specific accessibility audience was named.

## Notes on how this file was produced

`init` was run non-interactively inside an Orca task. The answers on users, main use, languages, mode and constraints come from the task brief written by the product owner; everything else is inferred from the repository (README, routes, schema) and marked as such above.
