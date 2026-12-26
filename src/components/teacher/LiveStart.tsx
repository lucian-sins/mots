import { useState } from "preact/hooks";
import { translateMessage, type Dict, type Locale } from "../../i18n";
import { go } from "../../lib/go";
import { Sheet } from "../ui/Sheet";
import { Pick, SelectOne, decksWithClass, type ClassOption, type DeckOption } from "./fields";
import { postTeacher } from "./post";

interface Props {
  classes: ClassOption[];
  decks: DeckOption[];
  labels: { l: Dict["teach"]["live"]; m: Dict["teach"]["tools"] };
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Prepares a live game: which class, which words, how many questions and how fast. */
export default function LiveStart({ classes, decks: mine, labels: { l, m }, ui, locale, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [classId, setClassId] = useState(classes.length === 1 ? classes[0]!.id : "");
  const [deckId, setDeckId] = useState("");
  const [count, setCount] = useState(10);
  const [seconds, setSeconds] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const decksFor = (id: string) => decksWithClass(mine, id ? classes.filter((c) => c.id === id) : classes);
  const decks = decksFor(classId);

  function chooseClass(id: string) {
    setClassId(id);
    if (!decksFor(id).some((d) => d.id === deckId)) setDeckId("");
  }

  async function submit(event: Event) {
    event.preventDefault();
    if (busy || !classId || !deckId) return;
    setBusy(true);
    setError("");
    const result = await postTeacher<{ id: string }>("/api/teach/tools", { op: "live-create", classId, deckId, count, seconds }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    go(`/app/teach/live/${result.data.id}`, { replace: true });
  }

  return (
    <>
      <button type="button" class="btn-ghost" onClick={() => setOpen(true)}>{l.start}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={l.start} closeLabel={ui.close}>
        <form class="teacher-class-form" onSubmit={submit}>
          <p class="admin-hint">{l.intro}</p>
          <SelectOne label={m.class} value={classId} placeholder={classes.length === 1 ? undefined : m.chooseClass} options={classes} names={ui.flags} onChange={chooseClass} />
          <SelectOne label={m.deck} value={deckId} placeholder={m.chooseDeck} options={decks} names={ui.flags} onChange={setDeckId} />
          {decks.length === 0 && <p class="admin-hint">{m.noDecks}</p>}
          <Pick label={m.questions} value={count} options={[[5, "5"], [10, "10"], [15, "15"]]} onChange={setCount} />
          <Pick label={l.seconds} value={seconds} options={[[10, "10"], [20, "20"], [30, "30"]]} onChange={setSeconds} />
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="submit" class="btn-primary w-full" disabled={busy || !classId || !deckId}>{l.open}</button>
        </form>
      </Sheet>
    </>
  );
}
