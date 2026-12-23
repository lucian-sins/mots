import { fmt, type Dict } from "../i18n";
import type { ArticleMode, Lang } from "../lib/lang";
import type { TranslationOption } from "../lib/translations";
import { ArticleWord } from "./ArticleWord";

export interface TranslationOptionsProps {
  /** id of the list; its rows are `<id>-0`, `<id>-1`… */
  id: string;
  /** The word they translate. */
  word: string;
  /** Language of the options. */
  lang: Lang;
  options: readonly TranslationOption[] | "loading" | "failed";
  /** The row the field already holds, and the one the arrow keys are on (-1: none). */
  chosen: number;
  active: number;
  articleMode: ArticleMode;
  labels: Dict["deck"]["translations"];
  gender: Dict["gender"];
}

/** What drops down from a translation field of the card editor (scripts/translation-list.ts). */
export function TranslationOptions({ id, word, lang, options, chosen, active, articleMode, labels, gender }: TranslationOptionsProps) {
  const title = fmt(labels.title, { word });
  if (options === "loading" || options === "failed") {
    return (
      <p class="combo-note" role="status">
        {options === "loading" ? <span class="combo-spinner" aria-hidden="true" /> : null}
        {labels[options === "loading" ? "searching" : "failed"]}
      </p>
    );
  }
  return (
    <>
      <p class="combo-title" aria-hidden="true">{title}</p>
      {options.length > 0 ? (
        <ul id={id} role="listbox" aria-label={title}>
          {options.map((option, i) => (
            <li key={option.term} id={`${id}-${i}`} role="option" aria-selected={i === chosen} class={`combo-option ${i === active ? "is-active" : ""}`} data-option={i}>
              <ArticleWord class="combo-word" word={option.term} lang={lang} gender={option.gender} pos={option.pos} af={option.af} mode={articleMode} labels={gender} />
              {option.context ? <span class="combo-context" lang={option.contextLang}>{option.context}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {options.every((_, i) => i === chosen) ? <p class="combo-note" role="status">{labels.none}</p> : null}
    </>
  );
}
