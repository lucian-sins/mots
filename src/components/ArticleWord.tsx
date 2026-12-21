import type { Dict } from "../i18n";
import { articleParts, genderClass, genderTag, showsArticle } from "../lib/articles";
import type { ArticleMode, Gender, Lang } from "../lib/lang";

interface Props {
  word: string;
  lang: Lang;
  gender: Gender;
  /** Part of speech of the card: only nouns get an article (see showsArticle). */
  pos: string;
  mode: ArticleMode;
  labels: Dict["gender"];
  class?: string;
}

/**
 * A word as a speaker would say it: nouns with their article (coloured by gender),
 * everything else bare. When the article hides the gender (l'eau, el agua) a small
 * "m." / "f." tag says it.
 */
export function ArticleWord({ word, lang, gender, pos, mode, labels, class: cls }: Props) {
  const effective: ArticleMode = showsArticle({ pos, gender }) ? mode : "none";
  const parts = articleParts(word, lang, gender, effective);
  const tag = genderTag(word, lang, gender, effective);
  return (
    <span class={cls} lang={lang}>
      {parts.article ? <span class={genderClass(gender)}>{parts.article}</span> : null}
      {parts.joiner}
      {parts.word}
      {tag ? (
        <span class={`gender-tag ${genderClass(tag)}`} role="img" aria-label={labels[tag]}>
          {tag === "m" ? labels.tagM : labels.tagF}
        </span>
      ) : null}
    </span>
  );
}
