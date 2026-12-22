import type { Dict } from "../i18n";
import { NATIVE_NAMES } from "../lib/flag";
import type { Mode } from "../lib/lang";
import { directionOf, flipMode } from "./deck-directions";
import { Flag } from "./Flag";

interface Props {
  mode: Mode;
  onChange: (mode: Mode) => void;
  labels: Pick<Dict["deckUi"], "learn" | "switchDirection" | "dirEsFrHint" | "dirFrEsHint" | "dirEnFrHint" | "dirFrEnHint">;
}

/**
 * The direction of a deck as one row, "[flag] Español → [flag] Français (⇄)", with what it means underneath.
 * The ⇄ button turns it around (the other language of the pair stays). The no-JS forms use DeckDirection.astro.
 */
export function DeckDirection({ mode, onChange, labels }: Props) {
  const d = directionOf(mode);
  const frenchFirst = d.from === "fr";
  return (
    <div class="dir-field">
      <p class="text-sm font-medium" id="dir-legend">{labels.learn}</p>
      <div class="dir-row" role="group" aria-labelledby="dir-legend">
        <span class="dir-row-pair">
          <span class="dir-lang"><Flag lang={d.from} size={28} /> {NATIVE_NAMES[d.from]}</span>
          <span aria-hidden="true">→</span>
          <span class="dir-lang"><Flag lang={d.to} size={28} /> {NATIVE_NAMES[d.to]}</span>
        </span>
        <button
          type="button"
          class="dir-flip"
          aria-label={labels.switchDirection}
          aria-pressed={frenchFirst}
          onClick={() => onChange(flipMode(mode))}
        >
          <FlipIcon />
        </button>
      </div>
      <p class="dir-hint" aria-live="polite">{labels[d.hint]}</p>
    </div>
  );
}

export function FlipIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 8h14M14.5 4.5 18 8l-3.5 3.5M20 16H6M9.5 12.5 6 16l3.5 3.5" />
    </svg>
  );
}
