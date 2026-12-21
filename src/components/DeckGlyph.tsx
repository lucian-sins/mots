import { parseDeckIcon } from "../lib/deck-icons";

interface Props {
  /** Stored identity value: an emoji or `icon:<key>`. */
  value: string;
  /** Square size in px for the inline SVG. */
  size: number;
  class?: string;
}

/**
 * One renderer for deck glyphs: a known `icon:<key>` becomes inline SVG (stroke
 * follows `currentColor`, so the tile's deck ink colour applies), anything else
 * is shown as emoji text. Used by DeckTile and the identity picker.
 */
export function DeckGlyph({ value, size, class: extra }: Props) {
  const trimmed = value.trim();
  const icon = parseDeckIcon(trimmed);
  if (icon) {
    return (
      <svg
        class={extra ? `deck-icon ${extra}` : "deck-icon"}
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d={icon.path} />
      </svg>
    );
  }
  if (!trimmed) return null;
  return <span class={extra ? `deck-tile-emoji ${extra}` : "deck-tile-emoji"}>{trimmed}</span>;
}
