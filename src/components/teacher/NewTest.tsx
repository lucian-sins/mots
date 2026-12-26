import { useState } from "preact/hooks";
import { plural, translateMessage, type Dict, type Locale } from "../../i18n";
import { refresh } from "../../lib/go";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";
import { CheckList, Pick, SelectOne, decksWithClass, type ClassOption, type DeckOption } from "./fields";
import { postTeacher } from "./post";

interface Props {
  classes: ClassOption[];
  decks: DeckOption[];
  labels: { t: Dict["teach"]["tests"]; m: Dict["teach"]["tools"] };
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Sets a test in one or more classes. */
export default function NewTest({ classes: all, decks: mine, labels: { t, m }, ui, locale, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [deckId, setDeckId] = useState("");
  const [title, setTitle] = useState("");
  const [count, setCount] = useState(10);
  const [kind, setKind] = useState<"choice" | "write">("choice");
  // With several classes none is chosen beforehand: a test in the wrong class is hard to take back.
  const [off, setOff] = useState<string[]>(all.length > 1 ? all.map((c) => c.id) : []);
  const [dueAt, setDueAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const decks = decksWithClass(mine, all);
  const lang = decks.find((d) => d.id === deckId)?.lang;
  const classes = all.filter((c) => !lang || c.lang === lang);
  const classIds = classes.filter((c) => !off.includes(c.id)).map((c) => c.id);
  const ready = !busy && !!deckId && classIds.length > 0;

  async function submit(event: Event) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    const result = await postTeacher("/api/teach/tools", { op: "test-create", classIds, deckId, title, count, kind, dueAt }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    toast(plural(t.created, classIds.length));
    setOpen(false);
    setTitle("");
    refresh();
  }

  return (
    <>
      <button type="button" class="btn-primary" onClick={() => setOpen(true)}>{t.new}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t.new} closeLabel={ui.close}>
        <form class="teacher-class-form" onSubmit={submit}>
          <SelectOne label={m.deck} value={deckId} placeholder={m.chooseDeck} options={decks} names={ui.flags} onChange={setDeckId} />
          {decks.length === 0 && <p class="admin-hint">{m.noDecks}</p>}
          <label class="admin-label">
            {t.title}
            <input class="input mt-1.5" maxLength={80} value={title} placeholder={t.titlePlaceholder} onInput={(e) => setTitle((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <Pick label={t.kind} value={kind} options={[["choice", t.choice], ["write", t.write]]} onChange={setKind} />
          <p class="admin-hint">{t.kindHint}</p>
          <Pick label={m.questions} value={count} options={[[5, "5"], [10, "10"], [15, "15"], [20, "20"], [30, "30"]]} onChange={setCount} />
          <CheckList label={m.classes} options={classes} off={off} onChange={setOff} />
          <label class="admin-label">
            {m.due}
            <input class="input mt-1.5" type="date" value={dueAt} onInput={(e) => setDueAt((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <p class="admin-hint">{t.rules}</p>
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="submit" class="btn-primary w-full" disabled={!ready}>{t.create}</button>
        </form>
      </Sheet>
    </>
  );
}
