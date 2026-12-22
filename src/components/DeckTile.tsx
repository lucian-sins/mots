import { deckColorFor, deckInitial } from "../lib/deck-colors";
import { badgeSrc, isCoverKey } from "../lib/deck-covers";
import { resolveIcon } from "../lib/deck-icons";
import { DeckGlyph } from "./DeckGlyph";

export interface DeckTileDeck {
  id: string;
  name: string;
  emoji?: string;
  color?: string;
  /** A cover key (deck-covers.ts): the tile is then the cover's badge instead of the emoji / icon. */
  cover?: string;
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
 * The deck's identity tile: its cover's badge, else its drawn icon or emoji, or the
 * first letter of its name, on the deck's colour (stored, or derived from the id). Decorative: the
 * name always sits next to it. Works in .astro pages (no `client:` directive) and islands.
 */
export function DeckTile({ deck, size = 48, pinned = false, class: extra }: Props) {
  if (isCoverKey(deck.cover)) {
    return (
      <span class={extra ? `deck-tile deck-tile-badge ${extra}` : "deck-tile deck-tile-badge"} style={{ "--tile": `${size}px` }} aria-hidden="true">
        <img class="deck-badge" src={badgeSrc(deck.cover)} alt="" width={size} height={size} loading="lazy" decoding="async" />
        {pinned ? <span class="deck-tile-pin">📌</span> : null}
      </span>
    );
  }
  const color = deckColorFor({ id: deck.id, color: deck.color });
  const glyph = (deck.emoji ?? "").trim();
  const resolved = glyph !== "" && resolveIcon(glyph) !== null;
  return (
    <span
      class={extra ? `deck-tile deck-tint ${extra}` : "deck-tile deck-tint"}
      data-color={color}
      style={{ "--tile": `${size}px` }}
      aria-hidden="true"
    >
      {resolved ? (
        <DeckGlyph value={glyph} size={Math.round(size * 0.58)} />
      ) : (
        <span class="deck-tile-initial">{deckInitial(deck.name)}</span>
      )}
      {pinned ? <span class="deck-tile-pin">📌</span> : null}
    </span>
  );
}
