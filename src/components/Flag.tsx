import { flagA11y, flagClass, flagSymbolId, type FlagLang } from "../lib/flag";

interface Props {
  lang: FlagLang;
  /** Width in px: 16, 20 (default), 24, 28, 36, 40 or 64. */
  size?: number;
  /** Accessible name, only for a flag with no text label next to it. */
  name?: string;
  class?: string;
}

/** Inline flag from the shared SVG sprite in Base.astro (same markup as Flag.astro). */
export function Flag({ lang, size, name, class: extra }: Props) {
  return (
    <span class={flagClass(size, extra)} {...flagA11y(name)}>
      <svg viewBox="0 0 30 20" focusable="false" aria-hidden="true">
        <use href={`#${flagSymbolId(lang)}`} />
      </svg>
    </span>
  );
}
