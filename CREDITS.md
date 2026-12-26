# Credits and licenses

Mots is free software (MIT). It builds on the following works — thank you to
their authors. This list is also mirrored on the in-app About page.

## Data

- **Wiktionary** — dictionary content © Wiktionary contributors, licensed
  CC BY-SA 3.0/4.0, extracted by the [wiktextract](https://github.com/tatuylonen/wiktextract)
  project and published at [kaikki.org](https://kaikki.org). Word meanings, IPA
  and gender data come from here. If you share exported decks, keep the
  CC BY-SA attribution.

- **Dicollecte / Grammalecte French dictionary** — © Olivier R. and contributors
  ([grammalecte.net](https://grammalecte.net)), the Hunspell dictionary "fr" v7.7
  (as packaged in [LibreOffice dictionaries](https://github.com/LibreOffice/dictionaries/tree/master/fr_FR)),
  licensed MPL 2.0 (<https://www.mozilla.org/MPL/2.0/>). The chat spelling check uses a flat list of its
  word forms (`src/data/fr-words.ts`, about 560,000 lowercase forms, 1.4 MB gzipped), expanded from
  `fr.dic` + `fr.aff` by `scripts/build-fr-words.mjs`; the original source files are at the links above.
  The list is bundled with the app: chat text is checked on our own server and never sent to a third party.

- **Tatoeba** — example sentences © Tatoeba contributors, CC BY 2.0 FR,
  from [tatoeba.org](https://tatoeba.org), with the punctuation adapted. A selection
  comes with the app (`src/data/examples-es.ts`, `src/data/examples-en.ts`,
  `src/data/examples-english.ts`, `src/data/examples-pt-es.ts`,
  `src/data/examples-pt-en.ts`): each line has the number of its sentence (one without a
  number was written for Mots), and `https://tatoeba.org/sentences/show/<number>`
  says who wrote it. For other words the app asks the Tatoeba API and caches the answer.
- **FrequencyWords** — how often a word is used, by Hermit Dave
  ([FrequencyWords](https://github.com/hermitdave/FrequencyWords), from the subtitles of
  OpenSubtitles 2018), CC BY-SA 4.0. It tells the usual translation from the rare ones
  (`src/data/word-ranks.ts`, made by `scripts/build-word-ranks.mjs`).
- **Lingua Libre / Wikimedia Commons** — native pronunciations linked from
  Wiktionary entries, and those of the kiosk's decks (`src/data/kiosk-sounds.ts` names
  them). Each file keeps its own free license on Commons, where its page says who
  recorded it.

## Algorithms

- **FSRS** (Free Spaced Repetition Scheduler) — scheduling algorithm by the
  [open-spaced-repetition](https://github.com/open-spaced-repetition) community;
  the TypeScript implementation [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)
  (MIT) is used for the study engine.
- **Argon2** — password-hashing function by A. Biryukov, D. Dinu and D. Khovratovich
  (public domain reference implementation / CC0), via `@node-rs/argon2`.

## Software

| Package | License |
|---|---|
| [Astro](https://astro.build) | MIT |
| [@astrojs/vercel](https://github.com/withastro/astro) | MIT |
| [Preact](https://preactjs.com) | MIT |
| [Motion](https://motion.dev) | MIT |
| [Tailwind CSS](https://tailwindcss.com) | MIT |
| [@node-rs/argon2](https://github.com/napi-rs/node-rs) | MIT |
| [@libsql/client](https://github.com/tursodatabase/libsql-client-ts) (libSQL / Turso) | MIT |
| [Vitest](https://vitest.dev) | MIT |
| [TypeScript](https://www.typescriptlang.org) | Apache-2.0 |

## Hosting (optional, free tier)

- **Vercel** — Hobby plan, proprietary hosting service (free for personal,
  non-commercial projects).
- **Turso** — hosted libSQL database (free tier, no credit card) — now part of
  Supabase.

## Fonts (SIL Open Font License 1.1)

- **Fraunces** — Undercase Type (variable, self-hosted)
- **Inter** — Rasmus Andersson (variable, self-hosted)
- **Charis SIL** — SIL International (used for IPA)

## Optional services

- **Google Gemini API** (free tier) or **Groq** — only if `GEMINI_API_KEY` /
  `GROQ_API_KEY` is set: fills missing gender/plural/feminine and example
  sentences, and writes mini readings. Only single words are sent.

- **Apertium** (GPL-2.0 code/data) — optional phrase translation via its public
  API (French ⇄ Spanish pair, `apertium-fr-es`).
- **DeepL** (proprietary) — only if you configure your own API key; disabled by
  default.
- **Microsoft Edge online voices** — only if the optional server-side TTS is
  added later; the default audio uses each user's browser voices instead.
