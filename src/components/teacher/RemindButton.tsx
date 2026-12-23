import { useState } from "preact/hooks";
import { fmt, plural, translateMessage, type Dict, type Locale } from "../../i18n";
import { Sheet } from "../ui/Sheet";
import { Toggle } from "./fields";
import { postTeacher } from "./post";

interface Props {
  classId: string;
  kind: "deck" | "test";
  refId: string;
  name: string;
  mailOn: boolean;
  labels: Dict["teach"]["tools"];
  ui: Dict["ui"];
  locale: Locale;
  networkError: string;
}

/** Nudge everybody who has not started a deck or done a test. */
export default function RemindButton({ classId, kind, refId, name, mailOn, labels, ui, locale, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await postTeacher<{ reminded: number; emailed: number; pushed: number }>("/api/teach/tools", { op: "remind", classId, kind, refId, email }, networkError);
    setBusy(false);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    setDone([plural(labels.reminded, result.data.reminded), result.data.pushed > 0 ? plural(labels.sentPush, result.data.pushed) : "", result.data.emailed > 0 ? plural(labels.sentMail, result.data.emailed) : ""].filter(Boolean).join(" ").trim());
    setOpen(false);
  }

  if (done) return <p class="text-sm font-medium text-sage-deep" role="status">{done}</p>;
  return (
    <>
      <button type="button" class="btn-ghost btn-sm" aria-label={fmt(labels.remindTitle, { name })} onClick={() => setOpen(true)}>{labels.remind}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={fmt(labels.remindTitle, { name })} closeLabel={ui.close}>
        <div class="teacher-class-form">
          <p>{kind === "deck" ? labels.remindDeck : labels.remindTest}</p>
          {mailOn && <Toggle label={labels.alsoEmail} checked={email} onChange={setEmail} />}
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="button" class="btn-primary w-full" disabled={busy} onClick={() => void send()}>{busy ? labels.sending : labels.remind}</button>
        </div>
      </Sheet>
    </>
  );
}
