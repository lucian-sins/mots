import { useState } from "preact/hooks";
import { fmt, translateMessage, type Dict, type Locale } from "../../i18n";
import { go } from "../../lib/go";
import { Sheet } from "../ui/Sheet";
import { postTeacher } from "./post";

interface Props {
  id: string;
  name: string;
  labels: Dict["teach"]["tools"];
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Next year's class: the same settings and decks, nobody in it yet. */
export default function ReuseClass({ id, name: from, labels, ui, locale, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(from);
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: Event) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    setError("");
    const result = await postTeacher<{ id: string }>("/api/teach/tools", { op: "reuse", id, name, term }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    go(`/app/groups/${result.data.id}`, { replace: true });
  }

  return (
    <>
      <button type="button" class="btn-ghost btn-sm" onClick={() => setOpen(true)}>{labels.reuse}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={fmt(labels.reuseTitle, { name: from })} closeLabel={ui.close}>
        <form class="teacher-class-form" onSubmit={submit}>
          <p class="admin-hint">{labels.reuseIntro}</p>
          <label class="admin-label">
            {labels.reuseName}
            <input class="input mt-1.5" maxLength={60} value={name} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <label class="admin-label">
            {labels.reuseTerm}
            <input class="input mt-1.5" maxLength={40} value={term} placeholder="2027-28" onInput={(e) => setTerm((e.currentTarget as HTMLInputElement).value)} />
          </label>
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="submit" class="btn-primary w-full" disabled={busy || !name.trim()}>{labels.reuseSend}</button>
        </form>
      </Sheet>
    </>
  );
}
