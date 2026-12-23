import { useState } from "preact/hooks";
import { plural, translateMessage, type Dict, type Locale } from "../../i18n";
import { Sheet } from "../ui/Sheet";
import { CheckList, type ClassOption } from "./fields";
import { postTeacher } from "./post";

interface Props {
  words: { cardId: string; fr: string; other: string }[];
  classes: ClassOption[];
  /** The name offered for the deck. */
  name: string;
  labels: Dict["teach"]["tools"];
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Turns the most missed words into a deck and assigns it. */
export default function PracticeWords({ words, classes, name: offered, labels, ui, locale, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(offered);
  const [noWords, setNoWords] = useState<string[]>([]);
  const [noClasses, setNoClasses] = useState<string[]>([]);
  const [dueAt, setDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const cardIds = words.filter((w) => !noWords.includes(w.cardId)).map((w) => w.cardId);
  const classIds = classes.filter((c) => !noClasses.includes(c.id)).map((c) => c.id);
  const ready = !busy && !!name.trim() && cardIds.length > 0 && classIds.length > 0;

  async function submit(event: Event) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    const result = await postTeacher<{ words: number }>("/api/teach/tools", { op: "practice", cardIds, name, classIds, dueAt }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    setDone(plural(labels.practiceDone, result.data.words));
    setOpen(false);
  }

  if (done) return <p class="notice notice-ok" role="status">{done}</p>;
  return (
    <>
      <button type="button" class="btn-ghost btn-sm mt-4" onClick={() => setOpen(true)}>{labels.practice}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={labels.practice} closeLabel={ui.close}>
        <form class="teacher-class-form" onSubmit={submit}>
          <p class="admin-hint">{labels.practiceIntro}</p>
          <label class="admin-label">
            {labels.practiceName}
            <input class="input mt-1.5" maxLength={80} value={name} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <CheckList label={labels.practiceWords} options={words.map((w) => ({ id: w.cardId, name: <><strong lang="fr">{w.fr}</strong> {w.other}</> }))} off={noWords} onChange={setNoWords} />
          <CheckList label={labels.classes} options={classes} off={noClasses} onChange={setNoClasses} />
          <label class="admin-label">
            {labels.due}
            <input class="input mt-1.5" type="date" value={dueAt} onInput={(e) => setDueAt((e.currentTarget as HTMLInputElement).value)} />
          </label>
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="submit" class="btn-primary w-full" disabled={!ready}>{labels.practiceSend}</button>
        </form>
      </Sheet>
    </>
  );
}
