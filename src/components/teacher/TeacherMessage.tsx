import { useState } from "preact/hooks";
import { fmt, formatDate, plural, translateMessage, type Dict, type Locale } from "../../i18n";
import type { SentEmail } from "../../lib/teacher-mail";
import { Sheet } from "../ui/Sheet";
import { CheckList, Toggle, type ClassOption } from "./fields";
import { postTeacher } from "./post";

export interface MailDesk {
  on: boolean;
  left: number;
  recent: SentEmail[];
  /** The address the emails come from, and the teacher's own. */
  from: string;
  mine: string;
  maxSubject: number;
  maxBody: number;
  /** The longest text of a notification. */
  maxPush: number;
}

interface Props {
  /** Whole classes (an announcement, and an email if wanted)… */
  classes?: ClassOption[];
  /** …or one student (a notification, when they have them on, or an email). */
  student?: { key: string; name: string; push: boolean };
  desk: MailDesk;
  /** The longest announcement a class accepts (lib/teacher.ts). */
  maxLength: number;
  labels: { o: Dict["teach"]["overview"]; m: Dict["teach"]["tools"] };
  ui: Dict["ui"];
  locale: Locale;
  timeZone: string;
  networkError: string;
}

/** One place to write to the class or to one student: on the class page, as a notification, by email. */
export default function TeacherMessage({ classes = [], student, desk, maxLength, labels: { o, m }, ui, locale, timeZone, networkError }: Props) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [subject, setSubject] = useState("");
  const [email, setEmail] = useState(!!student && !student.push);
  const [push, setPush] = useState(student ? student.push : true);
  const [replies, setReplies] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [off, setOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const chosen = classes.filter((c) => !off.includes(c.id)).map((c) => c.id);
  const ready = !busy && !!body.trim() && (student ? push || email : chosen.length > 0) && (!email || (!!subject.trim() && desk.on));
  const title = student ? fmt(m.messageTo, { name: student.name }) : m.message;

  async function submit(event: Event) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    const done: string[] = [];
    // The email first: it is the one that can be refused, and then nothing has been posted yet.
    if (email) {
      const to = student ? { students: [student.key] } : { classIds: chosen };
      const result = await postTeacher<{ sent: number; skipped: number }>("/api/teach/tools", { op: "email", ...to, subject, body, replies }, networkError);
      if (!result.ok) {
        setBusy(false);
        return setError(translateMessage(result.error, locale));
      }
      done.push(plural(m.sentMail, result.data.sent));
      if (result.data.skipped > 0) done.push(plural(m.skipped, result.data.skipped));
    }
    if (student && push) {
      const result = await postTeacher("/api/teach/tools", { op: "push", student: student.key, body }, networkError);
      if (!result.ok) {
        setBusy(false);
        setEmail(false);
        return setError([...done, translateMessage(result.error, locale)].join(" "));
      }
      done.unshift(plural(m.sentPush, 1));
    }
    if (!student) {
      const result = await postTeacher<{ pushed: number }>("/api/teach/classes", { op: "announce", classIds: chosen, body, pinned, push }, networkError);
      if (!result.ok) {
        setBusy(false);
        setEmail(false);
        return setError([...done, translateMessage(result.error, locale)].join(" "));
      }
      done.unshift(plural(o.announceDone, chosen.length), ...(push ? [result.data.pushed > 0 ? plural(m.sentPush, result.data.pushed) : m.pushNone] : []));
    }
    setBusy(false);
    setSent(done.join(" "));
    setBody("");
    setSubject("");
    setPinned(false);
    setOpen(false);
  }

  return (
    <>
      <button type="button" class="btn-ghost" onClick={() => { setSent(""); setError(""); setOpen(true); }}>{title}</button>
      {sent && <p class="notice notice-ok basis-full" role="status">{sent}</p>}
      <Sheet open={open} onClose={() => setOpen(false)} title={title} closeLabel={ui.close}>
        <form class="teacher-class-form" onSubmit={submit}>
          {email && (
            <label class="admin-label">
              {m.subject}
              <input class="input mt-1.5" name="subject" maxLength={desk.maxSubject} value={subject} onInput={(e) => setSubject((e.currentTarget as HTMLInputElement).value)} />
            </label>
          )}
          <label class="admin-label">
            {o.announceText}
            <textarea class="input mt-1.5" rows={5} maxLength={!student ? maxLength : email ? desk.maxBody : desk.maxPush} value={body} data-autofocus onInput={(e) => setBody((e.currentTarget as HTMLTextAreaElement).value)} />
          </label>
          {!student && <CheckList label={o.announceTo} options={classes} off={off} onChange={setOff} />}
          {!student && <Toggle label={o.announcePin} checked={pinned} onChange={setPinned} />}
          {(!student || student.push) && <Toggle label={m.alsoPush} checked={push} onChange={setPush} />}
          {!student && push && <p class="admin-hint">{m.pushHint}</p>}
          {student && !student.push && <p class="admin-hint">{fmt(m.pushNo, { name: student.name })}</p>}
          {(!student || student.push) && desk.on && <Toggle label={m.alsoEmail} checked={email} onChange={setEmail} />}
          {!desk.on && <p class="admin-hint">{m.emailOff}</p>}
          {email && desk.on && (
            <>
              <Toggle label={fmt(m.replies, { email: desk.mine })} checked={replies} onChange={setReplies} />
              <p class="admin-hint">{m.repliesHint} {fmt(m.emailLeft, { from: desk.from, n: desk.left })}</p>
            </>
          )}
          {error && <p class="admin-error" role="alert">{error}</p>}
          <button type="submit" class="btn-primary w-full" disabled={!ready}>{busy ? m.sending : m.send}</button>
          {email && desk.recent.length > 0 && (
            <details>
              <summary class="cursor-pointer text-sm text-ink-soft">{m.recent}</summary>
              <ul class="mt-2 divide-y divide-line text-sm">
                {desk.recent.map((mail) => (
                  <li key={mail.createdAt} class="py-2">
                    <span class="block font-medium">{mail.subject}</span>
                    <span class="text-ink-soft">
                      {fmt(m.recentRow, { date: formatDate(mail.createdAt, locale, timeZone), to: [mail.audience, plural(m.recentPeople, mail.sent)].filter(Boolean).join(" · ") })}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </form>
      </Sheet>
    </>
  );
}
