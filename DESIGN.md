---
name: Mots
description: French ⇄ Spanish vocabulary for one class. Warm paper, ink, terracotta and sage, editorial type.
colors:
  paper: "#faf7f1"
  cream: "#f3eee3"
  ink: "#1e1b16"
  ink-soft: "#5c564c"
  line: "#e6dfd0"
  terracotta: "#c4553d"
  terracotta-deep: "#a5442f"
  sage: "#5f7a61"
  sage-deep: "#49604c"
  gold: "#d9a441"
  masculine-blue: "#3d6e8f"
  feminine-plum: "#a8487a"
typography:
  display:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "2.25rem"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.33
    letterSpacing: "0em"
  title:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.4
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0.05em"
  ipa:
    fontFamily: "Charis SIL, Times New Roman, serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "0.7rem"
  md: "0.9rem"
  card: "1.25rem"
  pill: "999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2.5rem"
components:
  button-primary:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "0.8rem 1.5rem"
  button-primary-sm:
    backgroundColor: "{colors.terracotta}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.9rem"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0.8rem 1.5rem"
  button-delete:
    textColor: "{colors.terracotta-deep}"
    rounded: "{rounded.md}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "0.8rem"
    padding: "0.75rem 1rem"
  panel:
    backgroundColor: "#ffffffb3"
    rounded: "{rounded.card}"
    padding: "1.5rem"
  deck-card:
    backgroundColor: "#ffffffb3"
    rounded: "{rounded.card}"
    padding: "1.5rem"
  chip:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.pill}"
    padding: "0.1rem 0.55rem"
  lang-switch:
    backgroundColor: "#ffffff99"
    rounded: "{rounded.pill}"
    padding: "2px"
  lang-switch-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
---

# Design System: Mots

## Overview

**Creative North Star: "The Well-Thumbed Notebook"**

Mots looks like a good student's vocabulary notebook: cream paper, black ink, a terracotta pen for emphasis and a sage highlighter for the answer. Surfaces are soft white sheets lying on that paper, with generous round corners and a quiet, warm shadow. Headlines are set in a serif with a little personality (Fraunces, often with one italic word in terracotta, as in "Bonjour, *Lucía*"); everything you operate is set in a clean sans (Inter). It is an Operate surface with a human voice, not a game console and not a SaaS dashboard.

The system is restrained: one accent (terracotta), one supporting colour (sage), and two grammatical-gender hues (blue and plum) that carry meaning rather than decoration. Motion is short and springy: cards rise in, flip cards turn, confetti rewards a finished round. Everything respects `prefers-reduced-motion`.

It rejects: dark "gamer" chrome, neon gradients, glassmorphism stacks, dashboards of identical metric tiles, and anything that makes a study session feel like admin.

**Key Characteristics:**
- Warm cream paper background with two faint radial washes (gold top right, terracotta bottom left).
- Serif headlines, sans interface, a dedicated IPA font.
- One accent colour; gender has its own two hues.
- White translucent panels with 1.25rem corners and a soft two-layer shadow.
- Hand-drawn avatars and emoji icons as the personality layer.

## Colors

A cream-and-ink base with a terracotta accent and a sage counterpart; blue and plum are reserved for masculine and feminine.

### Primary
- **Terracotta Pen** (#c4553d): the single call-to-action colour. Primary buttons (as a vertical gradient into Terracotta Deep), the logo tile, focus rings, the italic name in greetings, the answer arrow, selected-state borders.
- **Terracotta Deep** (#a5442f): gradient end for primary buttons, hover text, destructive text (`btn-delete`), error notices.

### Secondary
- **Sage Highlighter** (#5f7a61): positive states and the answer side of a card; success notices use it at 10% fill.
- **Sage Deep** (#49604c): sage text on light backgrounds (answer words, "ok" notices).

### Tertiary
- **Gold** (#d9a441): a warm wash in the page background, "word of the day" and group-vocabulary underline in chat, ranking medals.

### Deck tints
Eight fixed keys, stored as a key and never as a hex: terracotta #c4553d, amber #c98a2b, olive #7d8a3a, sage #5f7a61, teal #3f8079, slate #5b6b7a, mauve #8a5a7c, umber #7a5a43 (CSS `--deck-*`, applied with `.deck-tint[data-color]`). A tint is 16% of the colour on white with a 1px ring at 28%; a header wash is 14% fading to paper. Never a full-saturation fill, so the single terracotta button stays the loudest thing. Never the deck colour as text on paper (amber is 2.75:1, olive 3.53:1, terracotta 4.17:1): initials and glyphs use `color-mix(in srgb, var(--c) 60%, ink)` (5.0:1 or better on the tint). Slate and mauve are deliberately greyer than the gender hues.

### Neutral
- **Paper** (#faf7f1): page and input background.
- **Cream** (#f3eee3): chips, avatar badges, hover fills.
- **Ink** (#1e1b16): body text, the active language segment, headings.
- **Ink Soft** (#5c564c): secondary text, labels, inactive nav.
- **Line** (#e6dfd0): every 1px border.
- **Masculine Blue** (#3d6e8f) and **Feminine Plum** (#a8487a): articles, gender chips and gender buttons. Never used for anything else.

### Named Rules
**The One Pen Rule.** Terracotta is the only action colour. If two things on a screen are terracotta-filled, one of them is wrong.
**The Gender Hue Rule.** Blue means masculine and plum means feminine, everywhere an article or gender appears. They are never decoration.
**The Flag Exception.** Flags carry the real colours of their countries (France, Spain, the United Kingdom for English), the one deliberate break from "one accent". It is contained: a 3:2 chip of 64px or less (usually 16–24px), 1/7-width corners and a 1px inset ring so the white stripes read on cream. A flag never stands alone: it always sits next to a text label (`ES`, "Español"), so it is `aria-hidden` and the label does the talking. The artwork lives once, in the hidden SVG sprite in `Base.astro`; use `Flag.astro` / `Flag.tsx`. Never emoji flags (Windows draws them as letters).

## Typography

**Display Font:** Fraunces Variable (Georgia, Times New Roman). **Body Font:** Inter Variable (system sans). **IPA Font:** Charis SIL.

Fraunces gives headings and the French/Spanish words on cards an editorial, bookish voice. Inter keeps forms and lists legible at small sizes. Charis SIL is used only for phonetic transcriptions.

### Hierarchy
- **Display** (Fraunces 400, 2.25rem/1.25, -0.025em): page `h1` ("Bonjour, Lucía", deck and group names).
- **Headline** (Fraunces 400, 1.5rem/1.33): section `h2` inside pages and panels.
- **Title** (Fraunces 400, 1.25rem/1.4): card titles in grids, game mode names.
- **Body** (Inter 400, 1rem/1.6): descriptions, inputs, chat. Secondary lines use `ink-soft` at 0.875rem.
- **Label** (Inter 600, 0.75rem, +0.05em, uppercase): eyebrows ("ESPAÑOL → FRANÇAIS"), stat labels.
- **IPA** (Charis SIL 400, 0.875rem): phonetic transcriptions only.

## Layout

Content sits in a single centred column: `max-w-5xl` (64rem) for app pages, `max-w-3xl` for games and profile setup, `max-w-md` for sign-in, with 1.5rem (`px-6`) side padding and 2.5rem (`py-10`) top and bottom. Grids are 1 column on phones, 2 from 640px (`sm`) and 3 from 1024px (`lg`); the only custom breakpoints are 560px (quick-add) and 720px (avatar editor). Vertical rhythm uses 1rem/1.5rem gaps between cards and `mt-8`/`mt-10` between sections. The header is the same on every page: logo left, text links, a primary "Estudiar" button, language switch, avatar and sign-out on the right, wrapping onto two or three lines on phones. There is no bottom navigation today.

## Elevation & Depth

Depth comes from tonal layering plus one soft shadow: white translucent sheets over the paper, never hard borders alone.

**Shadow Vocabulary**
- **card** (`0 1px 2px rgb(30 27 22 / .05), 0 8px 24px -12px rgb(30 27 22 / .18)`): panels, deck cards, buttons.
- **card-hover** (`0 2px 4px rgb(30 27 22 / .06), 0 16px 40px -16px rgb(30 27 22 / .28)`): hover on deck cards and mode cards (with a 2px lift).
- **selection ring** (`0 0 0 3px rgb(196 85 61 / .18)` plus card-hover): the checked game mode.

### Named Rules
**The Paper On Paper Rule.** Surfaces are `rgb(255 255 255 / .7)` on cream; they separate by a 1px Line border and the soft shadow, not by darker fills.

## Shapes

Generously rounded and friendly: cards and panels 1.25rem (`--radius-card`), buttons 0.9rem (0.7rem small), inputs 0.8rem, chips, segmented controls and the language switch fully pill-shaped (999px), the logo tile 1rem, avatars and group badges round or 0.9rem squircle. Borders are always 1px `line`. Focus is a 2px terracotta outline with 3px offset.

## Components

### Buttons
- **Primary:** terracotta vertical gradient into terracotta deep, paper-coloured 600-weight text, 0.9rem corners, `0.8rem 1.5rem` padding, card shadow. Hover brightens and deepens the shadow; active scales to 0.985.
- **Small (`btn-sm`):** same colours, `0.5rem 0.9rem`, 0.875rem text, 0.7rem corners. Used for header and row actions; 36px tall on desktop; on phones and touch screens it grows to 44px (`min-height`).
- **Ghost:** transparent with a 1px `line` border; hover fills cream. Secondary actions.
- **Delete (`btn-delete`):** a ghost button with terracotta-deep text; hover tints terracotta 10%. Currently used inline on every destructive row.

### Inputs
0.8rem corners, `paper` fill, 1px line border, 1rem text. Focus swaps the border to terracotta and adds a soft terracotta halo. Selects use the same class.

### Panels and deck cards
White 70% sheets with a 1px line border, 1.25rem corners, 1.5rem padding and the card shadow. `deck-card` links lift 2px on hover and their title turns terracotta. A deck card today carries the direction as an uppercase eyebrow, the name in Fraunces 1.5rem, counts in `ink-soft`, and the article mode in 0.75rem text.

### Chips and badges
Cream pills with 0.72rem `ink-soft` text. Gender chips use the blue or plum hue on a tinted fill. The false-friend badge is gold.

### Language switch
A two-segment pill: 1px line border, 60% white fill, each segment a flag (24px, Spain for `ES`, the UK for `EN`) plus the code in 0.8125rem 600 uppercase text; the active segment is filled ink with paper text. Segments are 44px tall on phones and 32px in the desktop bar (`compact`). Still a `<form method="post" action="/api/locale">` with `aria-pressed`; each button's accessible name is the language in its own language ("Español", "English").

### Sheet
A native `<dialog>` opened with `showModal()`: a bottom sheet on phones (full width, 1.625rem top corners, a 40×4 grabber, `max-height: 92dvh`, safe-area padding) and a centred 30rem dialog from 768px. Paper surface, 45% ink scrim, a Fraunces 1.5rem title and a 44px ✕. It pushes one history entry, so system Back, Esc and the scrim all close it, and the focus trap and return-focus are the browser's. It is for tasks that need protected focus: forms, pickers, "Más", confirmations. Content scrolls inside; the footer stays put. Esc and Back close only the top layer (a sheet over selection mode closes first and leaves the selection), and focus returns to whatever opened it.

### Confirmation
A sheet whose body names the consequence with real numbers (cards, classmates) and whose focus starts on Cancelar. The destructive button is a ghost with terracotta-deep text and a terracotta border, never a filled button (One Pen Rule); a reversible alternative ("Archivar en su lugar") sits above it.

### Snackbar
One at a time, bottom of the screen above any fixed bar: an ink bar with paper text and an optional single action in warm gold (`#f3c26a`, 10:1 on ink), e.g. "3 tarjetas eliminadas · Deshacer". 8 seconds by default, paused while hovered or focused, click the text to dismiss. It is the feedback for every reversible action. `window.mots.toast(message, { actionLabel, onAction, timeoutMs })` from Astro scripts.

### Deck tile and rows
A deck is a 48px rounded tile (30% corners) in the deck's tint, showing its emoji or, when it has none, its initial in Fraunces, with a pin badge when pinned plus the name in Fraunces 1.25rem, flags with the direction, and a `ink-soft` meta line (cards, new) where "due" is terracotta-deep. `ListRow` is that row at 80px on phones; from 768px it becomes a card with the tile on top in a three-column grid. The whole row is the link (a `::after` overlay), an optional action button sits above it, and rows are `sel-row`s so long-press selects. The admin lists (`admin-row`) use the same density: 56px minimum, 0.75rem padding, circle or avatar at the start, email or name on one line, the badge and meta underneath.

### Selection bar and action bar
Selection replaces the top bar with a terracotta-9% bar: ✕, "3 seleccionadas" in Fraunces (announced politely), "Todas". Rows get a 26px check circle (44px target) and selected rows a terracotta border, 6% tint and a 3px halo. The tab bar gives way to a dark ink action bar, 72px, at most four actions with icon and label, the destructive one last in `#ffb4a3`, overflow in a fifth "Más" that opens a sheet; on desktop it is a sticky toolbar above the grid. Actions that do not apply are disabled with a reason under the bar. Entering selection pushes a history entry; ✕, Back, Esc, finishing an action or deselecting the last item leaves it. Focus moves to ✕ on entry and back to the Select button on exit. The list is a `listbox` (`aria-multiselectable`) with `aria-selected` rows, and the count is a polite live region. The check circle is always visible on touch and appears on hover or focus only for mouse users.

### Navigation
Text links (`nav-link`, 0.875rem `ink-soft`, active = ink 600 with underline on hover) plus one primary button. A today-strip of four stat tiles (goal ring, streak, level, readings) sits under the home greeting.

### Signature: the game card
A 22rem-tall centred white card with a Fraunces prompt, large audio button, feedback panel that shakes or glows, XP float and combo badge. Flip cards turn in 3D over 600ms. Mode cards are radio tiles with an emoji icon in a cream square; the checked one gets a terracotta border and halo.

### Signature: avatars
Layered inline-SVG characters (skin, hair, face, accessories) shown round, 16–128px, with a cream ring. They stand in for photos everywhere a person appears: header, chat, ranking, group stack, card "added by".

## Do's and Don'ts

### Do:
- **Do** use terracotta (#c4553d) for exactly one primary action per screen and everything else ghost.
- **Do** set page and section titles in Fraunces and everything interactive in Inter.
- **Do** colour articles and gender chips with `masculine-blue` / `feminine-plum`, and nothing else.
- **Do** keep surfaces to `rgb(255 255 255 / .7)` panels with a 1px `line` border, 1.25rem corners and the card shadow.
- **Do** animate with `--ease-out-soft` (`cubic-bezier(0.22, 1, 0.36, 1)`, 160–480ms) and the spring (`cubic-bezier(0.34, 1.56, 0.64, 1)`) only for card entrances; honour `prefers-reduced-motion` (a single block at the end of `global.css` shortens every animation and transition to nothing).
- **Do** write every string in both `es.ts` and `en.ts`, Spanish voice informal ("tú").

### Don't:
- **Don't** introduce a second accent colour, dark mode chrome, or gradients other than the terracotta button and the two page washes.
- **Don't** use emoji flags (🇫🇷 🇪🇸) to identify languages: Windows renders them as "FR" and "ES" letters. Use inline SVG flags with a text label.
- **Don't** pack a destructive button into every list row; use a deliberate, confirmable, undoable pattern.
- **Don't** load fonts, scripts or images from external origins (the CSP forbids it); fonts are bundled with `@fontsource`.
- **Don't** add side-stripe borders, glass cards or identical metric-tile rows as decoration.
