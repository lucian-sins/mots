# Credits and licenses

Frenki is free software (MIT). It builds on the following works — thank you to
their authors. This list is also mirrored on the in-app About page.

## Data

- **Wiktionary** — dictionary content © Wiktionary contributors, licensed
  CC BY-SA 3.0/4.0, extracted by the [wiktextract](https://github.com/tatuylonen/wiktextract)
  project and published at [kaikki.org](https://kaikki.org). Word meanings, IPA
  and gender data come from here. If you share exported decks, keep the
  CC BY-SA attribution.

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
| [Preact](https://preactjs.com) | MIT |
| [Motion](https://motion.dev) | MIT |
| [Tailwind CSS](https://tailwindcss.com) | MIT |
| [@node-rs/argon2](https://github.com/napi-rs/node-rs) | MIT |
| [AWS SDK for JavaScript v3](https://github.com/aws/aws-sdk-js-v3) | Apache-2.0 |
| [Vitest](https://vitest.dev) | MIT |
| [TypeScript](https://www.typescriptlang.org) | Apache-2.0 |
| [astro-aws-amplify](https://github.com/alexnguyennz/astro-aws-amplify) | MIT (community adapter) |

## Fonts (SIL Open Font License 1.1)

- **Fraunces** — Undercase Type (variable, self-hosted)
- **Inter** — Rasmus Andersson (variable, self-hosted)
- **Charis SIL** — SIL International (used for IPA)

## Optional services

- **Apertium** (GPL-2.0 code/data) — optional phrase translation via its public
  API (French ⇄ Spanish pair, `apertium-fr-es`).
- **DeepL** (proprietary) — only if you configure your own API key; disabled by
  default.
- **Microsoft Edge online voices** — only if the optional server-side TTS is
  added later; the default audio uses each user's browser voices instead.
