import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import { LEARNT_LANGS, type LearntLang } from "../../lib/lang";

/** Small form pieces shared by the sheets of the teacher tab. */

export interface ClassOption {
  id: string;
  name: string;
  lang: LearntLang;
}
export interface DeckOption {
  id: string;
  name: string;
  /** The language it teaches: it only goes to classes of that one. */
  lang: LearntLang;
}

/** The decks there is a class for. */
export const decksWithClass = <T extends { lang: LearntLang }>(decks: readonly T[], classes: readonly { lang: LearntLang }[]): T[] =>
  decks.filter((deck) => classes.some((cls) => cls.lang === deck.lang));

/** The options of a select, under the name of their language when there is more than one. */
export function Options({ options, names }: { options: readonly { id: string; name: string; lang: LearntLang }[]; names: Record<LearntLang, string> }) {
  const list = (some: typeof options) => some.map((option) => <option key={option.id} value={option.id}>{option.name}</option>);
  const langs = LEARNT_LANGS.filter((lang) => options.some((option) => option.lang === lang));
  if (langs.length < 2) return <>{list(options)}</>;
  return (
    <>
      {langs.map((lang) => (
        <optgroup key={lang} label={names[lang]}>{list(options.filter((option) => option.lang === lang))}</optgroup>
      ))}
    </>
  );
}

export function CheckList({ label, options, off, onChange }: { label: string; options: { id: string; name: ComponentChildren }[]; off: string[]; onChange: (off: string[]) => void }) {
  return (
    <div class="admin-field" role="group" aria-label={label}>
      <span class="admin-label">{label}</span>
      <ul class="assign-class-list">
        {options.map((option) => (
          <li key={option.id}>
            <label class="assign-class-option">
              <input
                type="checkbox"
                checked={!off.includes(option.id)}
                onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked ? off.filter((id) => id !== option.id) : [...off, option.id])}
              />
              <span class="assign-class-name">{option.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Pick<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <div class="admin-field" role="radiogroup" aria-label={label}>
      <span class="admin-label">{label}</span>
      <div class="segmented mt-1.5">
        {options.map(([option, text]) => (
          <label key={option} class="segmented-item">
            <input class="sr-only" type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
            {text}
          </label>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label class="toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)} />
      <span class="toggle-track" aria-hidden="true"></span>
      <span>{label}</span>
    </label>
  );
}

export function SelectOne({ label, value, placeholder, options, names, onChange }: { label: string; value: string; placeholder?: string; options: (ClassOption | DeckOption)[]; names: Record<LearntLang, string>; onChange: (id: string) => void }) {
  return (
    <label class="admin-label">
      {label}
      <select class="input mt-1.5" value={value} onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value)}>
        {placeholder && <option value="">{placeholder}</option>}
        <Options options={options} names={names} />
      </select>
    </label>
  );
}
