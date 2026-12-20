import { useState } from "preact/hooks";
import { DECK_COLOR_KEYS, DECK_COLORS, isSingleEmoji, type DeckColorKey } from "../lib/deck-colors";
import type { Dict } from "../i18n";
import { DeckTile } from "./DeckTile";

export const SUGGESTED_EMOJI = ["📚", "🍽️", "✈️", "🏠", "💼", "🎵", "🌿", "⚽", "🎓"];

interface Props {
  /** Seed for the tile's derived colour / initial while the name is empty. */
  deckId: string;
  name: string;
  emoji: string;
  color: DeckColorKey;
  onEmoji: (emoji: string) => void;
  onColor: (color: DeckColorKey) => void;
  labels: Dict["deckUi"];
  /** Tells the form that the typed emoji is not (yet) a single emoji. */
  onInvalid?: (invalid: boolean) => void;
}

/**
 * Live tile preview, an emoji strip (9 suggestions + "más…" that takes any one
 * emoji) and the 8 deck colours. Shared by the new-deck and edit-deck sheets.
 */
export function DeckIdentityPicker({ deckId, name, emoji, color, onEmoji, onColor, labels: t, onInvalid }: Props) {
  const custom = emoji !== "" && !SUGGESTED_EMOJI.includes(emoji);
  const [typing, setTyping] = useState(custom);
  const [draft, setDraft] = useState(custom ? emoji : "");
  const invalid = draft.trim() !== "" && !isSingleEmoji(draft.trim());

  return (
    <div class="identity-picker">
      <div class="identity-row">
        <div class="identity-preview">
          <DeckTile deck={{ id: deckId, name: name.trim() || "?", emoji, color }} size={56} />
        </div>
        <div class="emoji-strip" role="group" aria-label={t.emojiStrip}>
          {SUGGESTED_EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              class="emoji-btn"
              aria-pressed={emoji === e}
              onClick={() => {
                onEmoji(emoji === e ? "" : e);
                setTyping(false);
                setDraft("");
              }}
            >
              {e}
            </button>
          ))}
          <button
            type="button"
            class="emoji-btn emoji-more"
            aria-pressed={typing}
            aria-expanded={typing}
            onClick={() => setTyping(!typing)}
          >
            {t.emojiMore}
          </button>
        </div>
      </div>
      <div class="identity-controls">
        {typing && (
          <div class="emoji-custom">
            <input
              class="input"
              value={draft}
              maxLength={32}
              aria-label={t.emojiInput}
              aria-invalid={invalid}
              placeholder="🙂"
              data-autofocus
              onInput={(event) => {
                const value = (event.currentTarget as HTMLInputElement).value;
                setDraft(value);
                const trimmed = value.trim();
                onInvalid?.(trimmed !== "" && !isSingleEmoji(trimmed));
                if (trimmed === "") onEmoji("");
                else if (isSingleEmoji(trimmed)) onEmoji(trimmed);
              }}
            />
            {invalid && <p class="field-error" role="alert">{t.emojiInvalid}</p>}
          </div>
        )}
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
