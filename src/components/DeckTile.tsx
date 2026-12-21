import { deckColorFor, deckInitial } from "../lib/deck-colors";
import { DECK_ICON_PREFIX, parseDeckIcon } from "../lib/deck-icons";
import { DeckGlyph } from "./DeckGlyph";

export interface DeckTileDeck {
  id: string;
  name: string;
  emoji?: string;
  color?: string;
}

interface Props {
  deck: DeckTileDeck;
  /** Side in px: 24 (session eyebrow), 32 (chips), 48 (rows), 72 (deck page). */
  size?: number;
  /** Draws the 📌 badge in the corner (pinned decks). */
  pinned?: boolean;
  class?: string;
}

/**
 * The deck's identity tile: its drawn icon or emoji, or the first letter of its
 * name, on the deck's colour (stored, or derived from the id). Decorative: the
 * name always sits next to it. Works in .astro pages (no `client:` directive) and islands.
 */
export function DeckTile({ deck, size = 48, pinned = false, class: extra }: Props) {
  const color = deckColorFor({ id: deck.id, color: deck.color });
  const emoji = (deck.emoji ?? "").trim();
  const glyph = emoji !== "" && (!emoji.startsWith(DECK_ICON_PREFIX) || parseDeckIcon(emoji) !== null) ? emoji : "";
  return (
    <span
      class={extra ? `deck-tile deck-tint ${extra}` : "deck-tile deck-tint"}
      data-color={color}
      style={{ "--tile": `${size}px` }}
      aria-hidden="true"
    >
      {glyph ? (
        <DeckGlyph value={glyph} size={Math.round(size * 0.58)} />
      ) : (
        <span class="deck-tile-initial">{deckInitial(deck.name)}</span>
      )}
      {pinned ? <span class="deck-tile-pin">📌</span> : null}
    </span>
  );
}
