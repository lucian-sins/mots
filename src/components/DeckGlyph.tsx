import { resolveIcon } from "../lib/deck-icons";

interface Props {
  /** Stored identity value: an emoji, `icon:<key>` (line art) or `img:<key>` (illustrated set). */
  value: string;
  /** Square size in px. */
  size: number;
  class?: string;
}

/**
 * One renderer for deck, group and class icons: `img:<key>` is the illustrated
 * set (an <img>), a known `icon:<key>` is the old line art (inline SVG, stroke
 * follows `currentColor`), anything else is shown as emoji text. Used by DeckTile
 * and the icon pickers.
 */
export function DeckGlyph({ value, size, class: extra }: Props) {
  const icon = resolveIcon(value);
  if (!icon) return null;
  if (icon.kind === "image") {
    return (
      <img
        class={extra ? `set-icon ${extra}` : "set-icon"}
        src={icon.src}
        alt=""
        width={size}
        height={size}
        decoding="async"
      />
    );
  }
  if (icon.kind === "line") {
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
  return <span class={extra ? `deck-tile-emoji ${extra}` : "deck-tile-emoji"}>{icon.text}</span>;
}
