import { useEffect, useState } from "preact/hooks";
import type { GameMode } from "../lib/games";
import { STUDY_SIZES, playHref } from "../lib/nav";
import {
  DEFAULT_STUDY_PREFS,
  MODE_GROUPS,
  STUDY_PREFS_KEY,
  parseStudyPrefs,
  serializeStudyPrefs,
  type StudyPrefs,
} from "../lib/study-prefs";
import { DeckTile } from "./DeckTile";
import { Sheet } from "./ui/Sheet";

interface PickerDeck {
  id: string;
  name: string;
  emoji: string;
  color: string;
  due: number;
  fresh: number;
}

interface Props {
  decks: PickerDeck[];
  /** Deck from the URL (?deck=), already validated by the page. */
  initialDeck: string;
  icons: Record<string, string>;
  modeNames: Record<string, { name: string; hint: string }>;
  labels: {
    eyebrow: string; // "{fresh} nuevas · {due} pendientes" with placeholders
    title: string;
    deck: string;
    game: string;
    allShort: string;
    changeGame: string;
    chooseGame: string;
    size: string;
    start: string; // "Empezar · {cards}"
    close: string;
    groups: Record<string, string>;
    oneCard: string;
    manyCards: string; // "{n} tarjetas"
  };
}

const fill = (template: string, vars: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? String(vars[key]) : m));

/**
 * The study picker: deck chips, the game row (opens a sheet with the modes
 * grouped), the round size and a sticky Start. The last choices are kept in
 * localStorage. Server-rendered with the defaults, so the form also works
 * before (or without) hydration.
 */
export default function StudyPicker({ decks, initialDeck, icons, modeNames, labels }: Props) {
  const [prefs, setPrefs] = useState<StudyPrefs>({ ...DEFAULT_STUDY_PREFS, deck: initialDeck });
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STUDY_PREFS_KEY);
    } catch {
      // storage can be blocked
    }
    const saved = parseStudyPrefs(stored, decks.map((d) => d.id));
    // A deck in the URL wins over the remembered one.
    setPrefs({ ...saved, deck: initialDeck || saved.deck });
  }, []);

  function update(patch: Partial<StudyPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      window.localStorage.setItem(STUDY_PREFS_KEY, serializeStudyPrefs(next));
    } catch {
      // best effort
    }
  }

  const scope = prefs.deck ? decks.filter((d) => d.id === prefs.deck) : decks;
  const due = scope.reduce((sum, d) => sum + d.due, 0);
  const fresh = scope.reduce((sum, d) => sum + d.fresh, 0);
  const mode = prefs.mode as GameMode;
  const cardsLabel = prefs.size === 1 ? labels.oneCard : fill(labels.manyCards, { n: prefs.size });

  return (
    <form method="get" action="/app/study/play" class="picker">
      <p class="picker-eyebrow">{fill(labels.eyebrow, { fresh, due })}</p>
      <h1 class="picker-title">{labels.title}</h1>

      <p class="picker-label" id="picker-deck">{labels.deck}</p>
      <div class="deck-chips" role="radiogroup" aria-labelledby="picker-deck">
        <label class="deck-chip">
          <input type="radio" name="deck" value="" checked={prefs.deck === ""} class="sr-only" onChange={() => update({ deck: "" })} />
          <span class="deck-tile deck-tile-all" style={{ "--tile": "32px" }} aria-hidden="true">✨</span>
          <span class="deck-chip-name">{labels.allShort}</span>
        </label>
        {decks.map((deck) => (
          <label class="deck-chip" key={deck.id}>
            <input type="radio" name="deck" value={deck.id} checked={prefs.deck === deck.id} class="sr-only" onChange={() => update({ deck: deck.id })} />
            <DeckTile deck={deck} size={32} />
            <span class="deck-chip-name">{deck.name}</span>
          </label>
        ))}
      </div>

      <p class="picker-label">{labels.game}</p>
      <input type="hidden" name="mode" value={mode} />
      <button type="button" class="mode-row" onClick={() => setSheet(true)} aria-haspopup="dialog" aria-label={`${labels.changeGame}: ${modeNames[mode].name}`}>
        <span class="mode-icon" aria-hidden="true">{icons[mode]}</span>
        <span class="min-w-0 flex-1">
          <span class="mode-row-name">{modeNames[mode].name}</span>
          <span class="mode-row-hint">{modeNames[mode].hint}</span>
        </span>
        <span class="mode-row-go" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6" /></svg>
        </span>
      </button>

      <p class="picker-label" id="picker-size">{labels.size}</p>
      <div class="segmented" role="radiogroup" aria-labelledby="picker-size">
        {STUDY_SIZES.map((n) => (
          <label class="segmented-item" key={n}>
            <input type="radio" name="size" value={n} checked={prefs.size === n} class="sr-only" onChange={() => update({ size: n })} />
            {n}
          </label>
        ))}
      </div>

      <div class="picker-foot">
        <button type="submit" class="btn-primary picker-start" data-href={playHref({ deck: prefs.deck, mode, size: prefs.size })}>
          {fill(labels.start, { cards: cardsLabel })}
        </button>
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title={labels.chooseGame} closeLabel={labels.close}>
        {MODE_GROUPS.map((group) => (
          <section key={group.key}>
            <h3 class="mode-group-title">{labels.groups[group.key]}</h3>
            <div class="mode-grid" role="radiogroup" aria-label={labels.groups[group.key]}>
              {group.modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  class="mode-tile"
                  onClick={() => {
                    update({ mode: m });
                    setSheet(false);
                  }}
                >
                  <span class="mode-tile-icon" aria-hidden="true">{icons[m]}</span>
                  <span class="mode-tile-name">{modeNames[m].name}</span>
                  <span class="mode-tile-hint">{modeNames[m].hint}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </Sheet>
    </form>
  );
}
