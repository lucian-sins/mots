import type { ComponentChildren, JSX } from "preact";
import { COVER_FOCUS, COVER_HEIGHT, COVER_WIDTH, coverSrcSet, coverSrcSmall, isCoverKey } from "../lib/deck-covers";
import { MODE_LABELS, MODE_LANGS, type Mode } from "../lib/lang";
import { DeckTile, type DeckTileDeck } from "./DeckTile";
import { Flag } from "./Flag";

/** "FR → ES" with the two flags; the label is the direction's name. */
export function Langs({ mode }: { mode: Mode }) {
  const { source, target } = MODE_LANGS[mode];
  return (
    <span class="deck-row-langs" title={MODE_LABELS[mode]} role="img" aria-label={MODE_LABELS[mode]}>
      <Flag lang={source} size={16} /> <span aria-hidden="true">→</span> <Flag lang={target} size={16} />
    </span>
  );
}

interface Props {
  deck: DeckTileDeck;
  mode: Mode;
  /** Already pluralised ("48 tarjetas"). */
  count: string;
  /** Already pluralised ("2 pendientes" / "8 nuevas"); null = not shown. */
  due?: string | null;
  fresh?: string | null;
  /** A second muted line, e.g. who shared the deck. */
  byline?: string;
  pinned?: boolean;
  /** Where the card leads. Without it the card is a static header (the name becomes the page's <h1>). */
  href?: string;
  /** -1 while the list is in selection mode (the row itself is the target then). */
  linkTabIndex?: number;
  /** Marks the count so the deck page can refresh it in place (data-deck-live). */
  liveCount?: boolean;
  /** Selection circle, drawn before the link (phone) or in the corner. */
  before?: ComponentChildren;
  /** Chevron or an action button, drawn after the link. */
  after?: ComponentChildren;
  /** Props for the outer element (selection handlers, aria, class). */
  rootProps?: JSX.IntrinsicElements["div"];
}

/**
 * One deck as a card, everywhere the deck list shows decks. A deck with a cover is
 * drawn as in the design: a solid cream panel with a curved right edge holding the
 * badge, the name, the language pair + card count and the status, over the cover's
 * scene (decorative; the text never sits on the picture). A deck without a cover
 * keeps the compact row with its emoji / icon tile. The whole card is the link.
 */
export function DeckCard({ deck, mode, count, due, fresh, byline, pinned = false, href, linkTabIndex, liveCount = false, before, after, rootProps = {} }: Props) {
  const live = liveCount ? { "data-deck-live": "count" } : {};
  const cover = isCoverKey(deck.cover) ? deck.cover : null;
  const extra = typeof rootProps.class === "string" ? rootProps.class : "";
  const Name = href ? "span" : "h1";
  const LinkTag = href ? "a" : "div";
  const linkProps = href ? { href, tabIndex: linkTabIndex, draggable: false } : {};

  if (!cover) {
    return (
      <div {...rootProps} class={extra ? `deck-row ${extra}` : "deck-row"}>
        {before}
        <LinkTag {...linkProps} class="deck-row-link">
          <DeckTile deck={deck} size={48} pinned={pinned} />
          <span class="deck-row-text">
            <Name class="deck-row-name">{deck.name}</Name>
            <span class="deck-row-meta">
              <Langs mode={mode} />
              <span {...live}>{count}</span>
              {due ? <span class="deck-row-due deck-row-status">{due}</span> : fresh ? <span class="deck-row-status">{fresh}</span> : null}
            </span>
            {byline ? <span class="deck-row-meta">{byline}</span> : null}
          </span>
        </LinkTag>
        {after}
      </div>
    );
  }

  return (
    <div {...rootProps} class={extra ? `cover-card ${extra}` : "cover-card"} data-cover={cover} data-static={href ? undefined : ""}>
      <img
        class="cover-card-scene"
        src={coverSrcSmall(cover)}
        srcSet={coverSrcSet(cover)}
        sizes={href ? "(min-width: 768px) 440px, 92vw" : "(min-width: 768px) 660px, 92vw"}
        style={{ objectPosition: `${COVER_FOCUS[cover]}% center` }}
        alt=""
        width={COVER_WIDTH}
        height={COVER_HEIGHT}
        loading="lazy"
        decoding="async"
      />
      {before}
      <LinkTag {...linkProps} class="cover-card-panel">
        <DeckTile deck={deck} size={44} pinned={pinned} class="cover-card-badge" />
        <span class="cover-card-text">
          <Name class="cover-card-name">{deck.name}</Name>
          <span class="deck-row-meta">
            <Langs mode={mode} />
            <span {...live}>{count}</span>
          </span>
          {byline ? <span class="deck-row-meta">{byline}</span> : null}
          {due || fresh ? (
            <span class="cover-card-status">
              {fresh ? <span>{fresh}</span> : null}
              {due && fresh ? <span aria-hidden="true"> • </span> : null}
              {due ? <span class="cover-card-due">{due}</span> : null}
            </span>
          ) : null}
        </span>
      </LinkTag>
      {after}
    </div>
  );
}
