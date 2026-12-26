import { LEARNT_LANGS, type LearntLang } from "../lib/lang";
import { Flag } from "./Flag";

interface Props {
  /** Of the radio buttons: what a form sends. */
  name: string;
  /** "": none chosen yet. */
  value: LearntLang | "";
  /** What each language is called here. */
  names: Record<LearntLang, string>;
  /** The id of the question above. */
  labelledBy: string;
  required?: boolean;
  onChange?: (lang: LearntLang) => void;
}

/** The languages that can be learnt, one tile each. Radio buttons, so that a page without scripts can ask it too. */
export function LearntTiles({ name, value, names, labelledBy, required, onChange }: Props) {
  return (
    <div class="lang-tiles" role="radiogroup" aria-labelledby={labelledBy}>
      {LEARNT_LANGS.map((lang) => (
        <label key={lang} class="lang-tile">
          <input class="sr-only" type="radio" name={name} value={lang} checked={value === lang} required={required} onChange={() => onChange?.(lang)} />
          <Flag lang={lang} size={32} />
          <span class="lang-tile-name">{names[lang]}</span>
        </label>
      ))}
    </div>
  );
}
