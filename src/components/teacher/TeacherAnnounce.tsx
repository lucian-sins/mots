import { useState } from "preact/hooks";
import { plural, translateMessage, type Dict, type Locale } from "../../i18n";
import { Sheet } from "../ui/Sheet";
import { postTeacher } from "./post";

interface Props {
  classes: { id: string; name: string }[];
  /** The longest text a class accepts (lib/teacher.ts). */
  maxLength: number;
  labels: Dict["teach"]["overview"];
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** One announcement for several classes at once; it appears at the top of each class, as if written there. */
export default function TeacherAnnounce({ classes, maxLength, labels, ui, locale, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const chosen = classes.filter((c) => !skipped.includes(c.id)).map((c) => c.id);

  async function submit(event: Event) {
    event.preventDefault();
    if (busy || !body.trim() || chosen.length === 0) return;
    setBusy(true);
    setError("");
    const result = await postTeacher("/api/teach/classes", { op: "announce", classIds: chosen, body, pinned }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    setSent(plural(labels.announceDone, chosen.length));
    setBody("");
    setPinned(false);
    setOpen(false);
  }

  return (
    <>
      <button type="button" class="btn-ghost" onClick={() => { setSent(""); setError(""); setOpen(true); }}>
        {labels.announce}
      </button>
      {sent && <p class="notice notice-ok basis-full" role="status">{sent}</p>}
      <Sheet open={open} onClose={() => setOpen(false)} title={labels.announce} closeLabel={ui.close}>
        <form class="teacher-class-form" onSubmit={submit}>
          <label class="admin-label">
            {labels.announceText}
            <textarea class="input mt-1.5" rows={4} maxLength={maxLength} value={body} data-autofocus onInput={(e) => setBody((e.currentTarget as HTMLTextAreaElement).value)} />
          </label>
          <div class="admin-field">
            <span class="admin-label">{labels.announceTo}</span>
            <ul class="assign-class-list">
              {classes.map((c) => (
                <li key={c.id}>
                  <label class="assign-class-option">
                    <input
                      type="checkbox"
                      checked={!skipped.includes(c.id)}
                      onChange={(e) => {
                        const on = (e.currentTarget as HTMLInputElement).checked;
                        setSkipped((now) => (on ? now.filter((id) => id !== c.id) : [...now, c.id]));
                      }}
                    />
                    <span class="assign-class-name">{c.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <label class="toggle">
            <input type="checkbox" role="switch" checked={pinned} onChange={(e) => setPinned((e.currentTarget as HTMLInputElement).checked)} />
            <span class="toggle-track" aria-hidden="true"></span>
            <span>{labels.announcePin}</span>
          </label>
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="submit" class="btn-primary w-full" disabled={busy || !body.trim() || chosen.length === 0}>{labels.announceSend}</button>
        </form>
      </Sheet>
    </>
  );
}
