import type { Dict } from "../i18n";
import { genderClass, sideArticle } from "../lib/articles";
import type { ArticleMode, Gender, Lang } from "../lib/lang";

interface Props {
  word: string;
  lang: Lang;
  gender: Gender;
  /** Part of speech of the card: only verified nouns get an article (see sideArticle). */
  pos: string;
  /** Article facts of the card (articleFacts): verified, h aspiré, plural-only, épicène. */
  af?: number;
  mode: ArticleMode;
  labels: Dict["gender"];
  class?: string;
}

/**
 * A word as a speaker would say it: verified nouns with their article (coloured by gender),
 * everything else bare. When the article hides the gender (l'eau, el agua) a small "m." / "f." tag
 * says it; a noun whose gender the dictionary could not confirm gets a small "?" instead of a guess.
 * The "to" of an English verb steps back behind the verb.
 */
export function ArticleWord({ word, lang, gender, pos, af, mode, labels, class: cls }: Props) {
  const shown = sideArticle({ word, lang, gender, pos, af }, mode);
  const joiner = shown.article && !shown.article.endsWith("'") ? " " : "";
  const hidden = shown.article === "l'" || (lang === "es" && gender === "f" && (shown.article === "el" || shown.article === "un"));
  const tag: Gender = hidden && shown.gender ? shown.gender : "";
  return (
    <span class={cls} lang={lang}>
      {shown.article ? <span class={shown.article === "to" ? "verb-to" : genderClass(shown.gender)}>{shown.article}</span> : null}
      {joiner}
      {shown.word}
      {tag ? (
        <span class={`gender-tag ${genderClass(tag)}`} role="img" aria-label={labels[tag]}>
          {tag === "m" ? labels.tagM : labels.tagF}
        </span>
      ) : null}
      {shown.unverified && mode !== "none" ? (
        <span class="unverified-mark" role="img" aria-label={labels.unverified} title={labels.unverified}>
          ?
        </span>
      ) : null}
    </span>
  );
}
