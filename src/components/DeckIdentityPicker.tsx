import {
  DECK_COLOR_KEYS,
  DECK_COLORS,
  type DeckColorKey,
} from "../lib/deck-colors";
import { DECK_ICON_KEYS, deckIconValue } from "../lib/deck-icons";
import type { Dict } from "../i18n";
import { DeckGlyph } from "./DeckGlyph";
import { DeckTile } from "./DeckTile";

interface Props {
  /** Seed for the tile's derived colour / initial while the name is empty. */
  deckId: string;
  name: string;
  emoji: string;
  color: DeckColorKey;
  onEmoji: (emoji: string) => void;
  onColor: (color: DeckColorKey) => void;
  labels: Dict["deckUi"];
  /** Kept for the sheets' API; the picker no longer takes typed emoji, so it is never called. */
  onInvalid?: (invalid: boolean) => void;
}

/**
 * Live tile preview, the drawn deck icons and the 8 deck colours. Emoji are no
 * longer offered; a deck that already has one keeps showing it until changed.
 * Shared by the new-deck and edit-deck sheets.
 */
export function DeckIdentityPicker({ deckId, name, emoji, color, onEmoji, onColor, labels: t }: Props) {
  function pick(value: string) {
    onEmoji(emoji === value ? "" : value);
  }

  return (
    <div class="identity-picker">
      <div class="identity-preview">
        <DeckTile deck={{ id: deckId, name: name.trim() || "?", emoji, color }} size={56} />
      </div>
      <div class="identity-controls">
        <div class="icon-grid" role="group" aria-label={t.iconGroup}>
          {DECK_ICON_KEYS.map((key) => {
            const value = deckIconValue(key);
            return (
              <button
                key={key}
                type="button"
                class="emoji-btn icon-btn"
                aria-label={t.iconNames[key]}
                title={t.iconNames[key]}
                aria-pressed={emoji === value}
                onClick={() => pick(value)}
              >
                <DeckGlyph value={value} size={24} />
              </button>
            );
          })}
        </div>
        <div class="swatches" role="radiogroup" aria-label={t.colorGroup}>
          {DECK_COLOR_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              class="swatch"
              aria-checked={color === key}
              aria-label={t.colors[key]}
              title={t.colors[key]}
              style={{ "--sw": DECK_COLORS[key] }}
              onClick={() => onColor(key)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
