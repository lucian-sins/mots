import { deckColorFor, deckInitial } from "../lib/deck-colors";
import { badgeSrc, isCoverKey } from "../lib/deck-covers";
import { resolveIcon } from "../lib/deck-icons";
import { DeckGlyph } from "./DeckGlyph";
import { Icon } from "./ui/icons";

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
  /** Draws a pin in the corner (pinned decks). */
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
        {pinned ? <span class="deck-tile-pin"><Icon name="pin" size={14} /></span> : null}
      </span>
    );
  }
  const color = deckColorFor({ id: deck.id, color: deck.color });
  const glyph = (deck.emoji ?? "").trim();
  const icon = glyph === "" ? null : resolveIcon(glyph);
  // A drawn picture has its own colours and lies on plain cream; only letters, emoji and line icons take the deck's.
  const tint = icon?.kind === "image" ? "deck-tile-plain" : "deck-tint";
  return (
    <span
      class={extra ? `deck-tile ${tint} ${extra}` : `deck-tile ${tint}`}
      data-color={color}
      style={{ "--tile": `${size}px` }}
      aria-hidden="true"
    >
      {icon ? (
        <DeckGlyph value={glyph} size={Math.round(size * (icon.kind === "image" ? 0.68 : 0.58))} />
      ) : (
        <span class="deck-tile-initial">{deckInitial(deck.name)}</span>
      )}
      {pinned ? <span class="deck-tile-pin"><Icon name="pin" size={14} /></span> : null}
    </span>
  );
}
