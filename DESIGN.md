---
name: Mots
description: French vocabulary for a class. Warm paper, ink, one terracotta pen, flat drawings of everyday France.
colors:
  paper: "#faf7f1"
  cream: "#f3eee3"
  surface: "#fffefb"
  card-cream: "#fbf7ef"
  ink: "#1e1b16"
  ink-soft: "#5c564c"
  line: "#e6dfd0"
  edge: "#d8cebb"
  ring: "#8f8574"
  terracotta: "#c4553d"
  terracotta-fill: "#b94d36"
  terracotta-deep: "#a5442f"
  terracotta-tint: "#fcf1e6"
  sage: "#5f7a61"
  sage-deep: "#49604c"
  gold: "#d9a441"
  gold-deep: "#8a6418"
  flame: "#d9822b"
  masculine-blue: "#3d6e8f"
  feminine-plum: "#a8487a"
  live-blue: "#33607f"
  live-brown: "#7a5710"
typography:
  greeting:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "2.5rem"
    fontWeight: 400
    lineHeight: 1.15
  display:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "2.25rem"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  name:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.875rem"
    fontWeight: 400
    lineHeight: 1.2
  section:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1.25
  headline:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.33
  title-large:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.375rem"
    fontWeight: 400
    lineHeight: 1.25
  title:
    fontFamily: "Fraunces Variable, Georgia, Times New Roman, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.3
  lead:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.4
  row:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.35
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.4
  compact:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.4
  small:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  detail:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
  badge:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
  key-hint:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    lineHeight: 1.3
  ipa:
    fontFamily: "Charis SIL, Times New Roman, serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  mark: "0.375rem"
  sm: "0.625rem"
  inner: "0.75rem"
  control: "0.875rem"
  sheet: "1rem"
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
    backgroundColor: "{colors.terracotta-fill}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "0.8rem 1.5rem"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0.8rem 1.5rem"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.control}"
    padding: "0 0.75rem"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0.75rem 1rem"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "1.5rem"
  deck-card:
    backgroundColor: "{colors.card-cream}"
    rounded: "{rounded.card}"
  segmented:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.sheet}"
    padding: "4px"
  segmented-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "0.75rem"
  badge:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.pill}"
    padding: "0.1rem 0.6rem"
---

# Design System: Mots

## Overview

**Creative North Star: "The Well-Thumbed Notebook"**

Mots looks like a good student's vocabulary notebook: cream paper, black ink and one terracotta pen. The pictures are the postcards tucked into it: flat drawings of a café, a market, a train window. Titles and French words are set in a serif with a little personality (Fraunces); everything you operate is set in a clean sans (Inter).

It is an Operate surface with a human voice, not a game console and not a SaaS dashboard. Everything is flat: colour and a thin line separate things, and only what is really lifted (a card in play, a menu, a sheet) has a shadow. The richness is in the drawings and in the movement of the cards; the rest stays quiet so that those two are seen.

It rejects: dark "gamer" chrome, gradients and blurred glass, rows of identical metric tiles, small capitals above every heading, halos around what is chosen, emoji as icons, and anything that makes a study session feel like admin.

**Key Characteristics:**
- Plain cream paper, without washes or textures.
- Serif titles, sans interface, a dedicated IPA font.
- One accent colour; gender has its own two hues.
- Opaque white sheets with a 1px line, 1.25rem corners and next to no shadow.
- One set of drawings, made in code from one palette; line icons for controls; hand-drawn avatars.

## Colors

A cream-and-ink base with a terracotta accent and a sage counterpart; blue and plum are reserved for masculine and feminine. Tokens live in `@theme` at the top of `src/styles/global.css`.

### Primary
- **Terracotta Fill** (#b94d36): the fill of the primary button and the line under the open tab. A shade deeper than the pen, so that paper-coloured text on it is easy to read (4.9:1).
- **Terracotta Pen** (#c4553d): switches that are on, checked circles, focus outlines, progress, the bars of a chart.
- **Terracotta Deep** (#a5442f): terracotta as text (due dates, back links, destructive actions, errors).
- **Terracotta Tint** (#fcf1e6): what is chosen (a game, a language, a deck) and the live game waiting for you.

### Secondary
- **Sage** (#5f7a61): right answers, what is known, progress inside a game. **Sage Deep** (#49604c) is sage as text.
- **Gold** (#d9a441): what is being learned, the star of the word of the day, first place. **Gold Deep** (#8a6418) is gold as text: the "almost" answer, the XP you win.
- **Flame** (#d9822b): the flame of the streak, nothing else.

### Neutral
- **Paper** (#faf7f1): the page and the bars. **Surface** (#fffefb): what lies on it: panels, lists, fields, menus. **Card Cream** (#fbf7ef): the panel of a deck card and of the sign-in card.
- **Cream** (#f3eee3): badges, the tile behind a group's icon, example sentences, hover fills, the empty part of a bar.
- **Ink** (#1e1b16): text and the mark of a segmented control. **Ink Soft** (#5c564c): second lines, inactive tabs, line icons.
- **Line** (#e6dfd0): what separates. **Edge** (#d8cebb): the border of what can be pressed or written in. If it has an Edge, it does something. **Ring** (#8f8574): the empty circle of what can be ticked.
- **Masculine Blue** (#3d6e8f) and **Feminine Plum** (#a8487a): articles, gender signs and gender buttons. Never used for anything else.

### Deck tints
Decks without a cover keep one of eight fixed keys (terracotta, amber, olive, sage, teal, slate, mauve, umber: CSS `--deck-*`, applied with `.deck-tint[data-color]`), stored as a key and never as a hex. A tint is a light mix of the colour, never a full-saturation fill, and never the deck colour as text on paper: initials and glyphs mix it with ink.

### Named Rules
**The One Pen Rule.** One filled terracotta button per screen: the next thing to do. If two things are filled, one of them is wrong.
**The Gender Hue Rule.** Blue means masculine and plum means feminine, everywhere an article or gender appears. They are never decoration.
**The Flag Exception.** Flags carry the real colours of their countries (France, Spain, the United Kingdom for English, Brazil for Portuguese), the one deliberate break from "one accent". A flag is a 3:2 chip of 16–24px with a 1px inset ring and never stands alone in a control: it sits next to a text label (`ES`, "Español"), so it is `aria-hidden` and the label does the talking. The artwork lives once, in the hidden SVG sprite in `Base.astro`; use `Flag.astro` / `Flag.tsx`. Never emoji flags (Windows draws them as letters).

## Typography

**Display Font:** Fraunces Variable (Georgia, Times New Roman). **Body Font:** Inter Variable (system sans). **IPA Font:** Charis SIL.

### Hierarchy
- **Display** (Fraunces 400, 2.25rem/1.25, -0.025em): page `h1` ("Bonjour, Lucía", deck and group names). One colour, no italics.
- **Headline** (Fraunces 400, 1.5–1.75rem): section `h2` inside pages, panels and sheets.
- **Title** (Fraunces 400, 1.25rem/1.3): names in lists (a group, a test, a class); 600 only on deck cards, over the picture.
- **Numbers that matter** (Fraunces, tabular): grades, streak, level. The number is big, its label is small and beside or above it.
- **Body** (Inter 400, 1rem/1.6). **Label** (Inter 500–600, 1rem): fields and row names. **Small** (Inter 400, 0.875rem, `ink-soft`): second lines.
- **IPA** (Charis SIL 400, 1rem): phonetic transcriptions only.

The sizes in between are fixed too, and nothing else is used: 0.75 (badges), 0.8125 (details in dense rows), 0.9375 (quiet buttons, tabs on phones), 1.0625 (rows of a menu, segmented controls), 1.125, 1.375, 1.75 and 1.875rem (names of decks, groups and words). Only words made to be read from far away (the live game, a printed sheet) grow with the screen.

### Named Rules
**The Sentence Rule.** Everything is written in sentence case. No capitals with wide spacing, no small label above a heading: the heading says it.
**The Facts Rule.** Details of a thing go in one line of plain words separated by a dot ("4 personas · 1 mazo · Responsable"), class `.facts` with one `<span>` per fact; flags come first. A fact never breaks in the middle: it moves to the next line whole, without its dot. Only for text aligned to the left; a centred line is plain text.
**The Nothing-to-Say Rule.** What has not happened is not mentioned: no "Sin objetivo", no "Nunca usado", no sentence under a title that says the title again. A date leaves out its year when the day is less than half a year away. An explanation stands where it is needed, once, in one short sentence.

## Layout

Everything fits from 320px: names wrap or end in "…", buttons keep their words in one line. One centred column: 64rem for app pages, 48rem for profile, admin, readings and rounds, with 1.25rem side padding on phones and 1.5rem from 768px. Vertical rhythm is 0.75–1.25rem inside a group and 2–2.5rem between groups: related things sit close, sections breathe.

On phones a bottom bar (64px, the open tab in a terracotta-tinted pill) carries Mazos, Grupos, Clases, Tú and, for teachers, Profesor; inner screens have a 56px bar with a back link in words. From 768px a top bar holds the same places, the language switch and the avatar, and inner screens show the back link above the title.

Rows of a list share one sheet with a 1px line between them; they are not separate cards. Separate cards are for things you open and recognise by their picture (decks) or for sections of a page (panels). A panel never holds another panel.

A table of people becomes, on phones, a name and a line of facts per person. On a computer it shows every column; what is long goes to a second line.

**Out of the way, not gone.** What is done now and then does not take a button of its own: it sits behind "···" on the thing it belongs to, or in a closed line that says what is inside (`more-options`, `details.panel`). What is off and somebody will want on again stays in sight.

## Elevation & Depth

Flat. Three steps, all warm and faint:
- **card** (`0 1px 2px rgb(30 27 22 / .04)`): lying on the paper: panels, lists, deck cards.
- **raised** (`0 1px 2px …/.05, 0 12px 28px -16px …/.24`): lifted: the card in play, menus, the deck card on its printed paper.
- **card-hover** (`0 2px 4px …/.05, 0 14px 32px -16px …/.26`): a deck card under the pointer, with a 2px lift.

**Key edge** (`inset 0 -2px 0 rgb(74 24 14 / .26)`): the lower edge of a primary button. Pressed, the edge is gone and the button gives way (`scripts/press.ts`).

No blur, no translucent panels, no glow. What is chosen changes colour (Tint fill or a terracotta border), it does not get a halo; only the keyboard focus draws a ring around things.

## Shapes

Cards and panels 1.25rem, sheets of rows and segmented controls 1rem, buttons and fields 0.875rem, what lies inside a control 0.75rem, small buttons 0.625rem. Fully round: avatars, icon buttons, switches, badges and the language switch. Borders are always 1px. Focus is a 2px terracotta outline with a 2–3px offset.

## Pictures

All pictures are drawn in code (`scripts/art/`) and written to `public/` by `node scripts/build-art.mjs`: the scenes for the deck cards (eleven for every language, and five of its own for each language that can be learnt) with the parts that move in them, one badge and one printed paper per scene, the stands and the decks of the kiosk, the icons for groups and classes, and the logo. After changing one, raise `DRAWN` in `src/lib/drawn.ts` (its address) and `VERSION` in `public/sw.js` (what devices have stored).

- **One palette** (`C` in `scripts/art/kit.mjs`): the app's colours with the lights and shades a flat picture needs. No colour outside it.
- **Flat shapes, light from the top left.** Two or three tones per thing, a hard-edged shade on the side away from the light. No outlines, textures, noise, glow or soft gradients.
- **No lettering.** Books, signs and letters are shapes: text in a picture is always wrong in some language.
- **A real place with one subject**, standing in the middle of the right half (the left half is under the cream panel). Straight things are straight; what repeats is counted.
- **Something lives in it.** Each scene has one to three small movements that belong there: steam, a tail, boats, the land behind a train window (`src/lib/scene-life.ts`, drawn in `scripts/art/life.mjs`). They are slow, they never leave the picture, and at rest every part lies where it is drawn, so the still picture is whole without them. No movement that asks to be looked at: the words beside it are what is read.
- **The badge** is the subject again, alone, in cream and gold on terracotta. **The paper** is the same subject as a small repeat in two tones, behind the deck card on wide screens only.
- **The kiosk** has a stand for each language, the kind one meets where it is spoken, and one small picture per topic (64px): one thing, on paper, without a frame.
- **The logo** is three cards of a deck, sage, gold and terracotta, the front one with an *m* (`src/lib/logo.ts`).

Avatars are layered inline-SVG characters, round, 16–128px. They stand in for photos everywhere a person appears.

## Components

### Buttons
- **Primary** (`btn-primary`): terracotta fill, paper text 600, key edge. One per screen.
- **Ghost** (`btn-ghost`): surface with a 1px Edge border; hover fills cream. The second action.
- **Quiet** (`btn-quiet`): words only, 44px tall, `ink-soft`. The rest: "Seleccionar", "Editar clase". It fills cream under the pointer. A row has at most one or two bordered buttons; what is done less is quiet.
- **Round** (`btn-round`): a 44px icon button.
- **Small** (`btn-sm`): 0.875rem text; 44px on touch screens.
- **Delete** (`btn-delete`): a ghost or quiet button in terracotta-deep, never filled.

### Line icons
`components/ui/icons.tsx`: a 24px grid, 1.75 stroke, round caps. A sign that is missing is drawn there; no emoji, no Unicode signs. Icons stand beside words or on a round button, in `ink-soft`; they get no coloured tile behind them.

### Fields
Surface fill, Edge border, 1rem text, the label above in 500. Focus: terracotta border and a thin ring. Selects have the same shape and a chevron drawn by the app. Help goes under the field in Small, one sentence.
- **Something to write or to choose** (`combo`): a field with the chevron of a select. It drops a list with the look of a menu (Surface, Line border, 1rem radius): the word in 600 with its coloured article, under it in small Ink Soft which meaning it is, a terracotta check on the present one. The down key opens it, Esc and system Back close only the list, and on phones it does not bring up the keyboard. Side by side with another field it is wider than its own, to the side where there is room.
- **A form longer than its sheet** keeps its button in sight at the bottom (`card-save`), and says right above it why something was not saved.
- **The on-screen keyboard** never covers what is being written: the content of a sheet moves up above it, the paper goes on under it (`--keyboard`, `scripts/keyboard.ts`).

### Choosing
- **Between views of a page**: tabs in words with a 2px terracotta line under the open one (`segmented page-tabs`). On phones they fill the width.
- **Between two to four values**: `segmented`, an ink mark that slides behind the chosen one; `segmented-compact` inside a row.
- **Yes or no**: `toggle` (a form field) or `switch` (a button): a 44px-wide track, terracotta when on.
- **One of many with an explanation**: rows with a circle at the end (`mode-row`), Tint fill when chosen.

### Deck card
The scene fills the card; a cream panel with a curved right edge covers the left 44–50% and holds everything that is read: badge, name (two lines at most), flags with the direction and the number of cards, who shared it, what is new and due. Sizes follow the width of the card (`cqw`), so it is the same card on a phone and on a deck page. Words never touch the picture: when there is no room they go to the next line and the card grows. On wide screens the deck page lays the card in the middle of its printed paper.

### Panel (Sheet)
A native `<dialog>` opened with `showModal()`: from the bottom on phones (1.625rem top corners, a grabber, up to 92dvh), centred and 30rem wide from 768px. Paper, 45% ink behind it, a Fraunces title and a 44px close button. It pushes one history entry, so system Back, Esc and a tap outside all close it. Its main action is one full-width button at the end. What is rarely needed is folded in `more-options`.

### Menu of a thing
"···" (44px, at the right of its title) opens a small list with the look of a menu: icon and word, the action that takes something away last. It closes with a tap outside, Esc, or when something is chosen. The thing itself opens with a tap anywhere else on its card.

### Confirmation
A panel whose body names the consequence with real numbers (cards, classmates) and whose focus starts on Cancelar. The destructive button has terracotta-deep text and a terracotta border; a reversible alternative ("Archivar en su lugar") sits above it.

### Snackbar
One at a time, above any fixed bar: ink with paper text and at most one action in warm gold (#f3c26a, 10:1 on ink): "3 tarjetas eliminadas · Deshacer". 8 seconds, paused while hovered or focused. `window.mots.toast(message, { actionLabel, onAction, timeoutMs })` from Astro scripts.

### Badges
A cream pill, 0.75rem 600, for a state somebody has to act on or a role: "Bajo el objetivo" (terracotta), "Registrado" (sage), "Profe" (gold). It stands beside the name. Everything else is a fact in the line below, not a badge.

### Selection
Long press or "Seleccionar". The top bar turns terracotta-tinted: ✕, "3 seleccionadas" (announced politely), "Todas". Rows get a 26px check circle (44px target) and a tint. The tab bar gives way to an ink bar with at most four actions, icon and word, the destructive one last. Entering pushes a history entry; ✕, Back, Esc, finishing or deselecting the last item leaves it. The list is a `listbox` (`aria-multiselectable`) with `aria-selected` rows.

### A game
A bar with ✕, progress in sage and the XP; the deck's badge and "3 de 10"; the card, 22rem tall, with a Fraunces word; the controls at the bottom on phones and right under the card on wide screens. The card turns to the answer: its border takes the colour of the result (sage, gold, terracotta), and the sign and the words say it too. Only the language being learnt is spoken.

### Live game
The one place with four coloured fields (terracotta, blue, gold-brown, sage, all 5:1 or better with white), each with its own shape so that colour is never the only sign. The answers fill the room there is: for thumbs on a phone, for the last row of a classroom on the teacher's screen.

### Numbers and charts
A number stands with its label in a line or a cell of one shared sheet, never in a row of identical tiles. Bars are flat terracotta (done) or sage (right, coming), the empty part is cream, and each bar has its number or its axis. No rings.

## Motion

The cards are the show: dealt, dragged, turned, flown to the pile; confetti closes a round. Pages of the app change inside one document and the deck card travels to its page (`src/scripts/pages.ts`). The scenes go on quietly while they are on the screen (see Pictures); they are the only thing that moves by itself. Everything else is short: 160ms for colour, 300ms for a mark or a panel, `--ease-out-soft` (`cubic-bezier(.22,1,.36,1)`), `--ease-glide` for large things, `--ease-spring` only for small things that are let go. `prefers-reduced-motion` and "Animaciones: Reducidas" leave only soft fades.

## Do's and Don'ts

### Do:
- **Do** use one filled button per screen; the second action is ghost, the rest are quiet.
- **Do** set page and section titles in Fraunces and everything interactive in Inter.
- **Do** put details in one `.facts` line.
- **Do** put rows that belong together on one sheet with lines between them.
- **Do** colour articles and gender with `masculine-blue` / `feminine-plum`, and nothing else.
- **Do** draw new pictures in `scripts/art/` with the shared palette.
- **Do** write every string in both `es.ts` and `en.ts`, Spanish voice informal ("tú"), in words a student uses.

### Don't:
- **Don't** add gradients, blur, translucent panels, halos or a second accent colour.
- **Don't** put a small label above a heading, or a heading that repeats the tab or the button that opened it.
- **Don't** offer the same action twice on a screen.
- **Don't** put a card inside a card, or an icon in a coloured tile beside every line.
- **Don't** use emoji or Unicode signs as icons, nor emoji flags.
- **Don't** add pictures from an image generator or a stock library next to the drawn set.
- **Don't** pack a destructive button into every list row; use a deliberate, confirmable, undoable pattern.
- **Don't** load fonts, scripts or images from external origins (the CSP forbids it); fonts are bundled with `@fontsource`.
