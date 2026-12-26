import type { Dict } from "../i18n";
import type { VerbForms } from "../lib/grammar";

interface Props {
  /** The plural of a noun. */
  plural?: string;
  /** The other forms of a verb, which has no plural. */
  verb?: VerbForms;
  labels: Dict["forms"];
}

/** What belongs to an English word: children to child, went and gone to go. */
export function WordForms({ plural, verb, labels }: Props) {
  const rows: Array<[string, string[]]> = verb
    ? [
        [labels.past, verb.past],
        [labels.participle, verb.participle],
      ]
    : [[labels.plural, plural ? [plural] : []]];
  const known = rows.filter(([, forms]) => forms.length > 0);
  if (known.length === 0) return null;
  return (
    <dl class="word-forms">
      {known.map(([label, forms]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd lang="en">{forms.join(" · ")}</dd>
        </div>
      ))}
    </dl>
  );
}
