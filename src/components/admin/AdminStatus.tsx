import { useState } from "preact/hooks";
import { fmt, plural, type Dict, type Locale } from "../../i18n";
import type { CopyStatus } from "../../lib/backup";
import type { ProblemRow } from "../../lib/problems";
import { toast } from "../ui/toast";
import { postAdmin } from "./post";

interface Props {
  copy: CopyStatus;
  problems: ProblemRow[];
  /** Who gets the emails, "" when nobody does. */
  alertsTo: string;
  locale: Locale;
  timeZone: string;
  labels: Dict["admin"]["status"];
  what: Dict["problems"]["what"];
  networkError: string;
}

/** "Estado": the nightly copy of the database, and what has gone wrong in the app. */
export default function AdminStatus({ copy: firstCopy, problems: firstProblems, alertsTo, locale, timeZone, labels, what, networkError }: Props) {
  const [copy, setCopy] = useState(firstCopy);
  const [problems, setProblems] = useState(firstProblems);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState({ at: "", text: "" });
  const tag = locale === "es" ? "es-ES" : "en-GB";
  const date = new Intl.DateTimeFormat(tag, { dateStyle: "short", timeStyle: "short", timeZone });
  const when = (iso: string) => date.format(new Date(iso));
  const size = (bytes: number) =>
    new Intl.NumberFormat(tag, { style: "unit", unit: bytes < 1e6 ? "kilobyte" : "megabyte", maximumFractionDigits: 1 }).format(bytes / (bytes < 1e6 ? 1e3 : 1e6));

  async function run<T>(op: string, at: string, body: Record<string, unknown>): Promise<T | null> {
    if (busy) return null;
    setBusy(op);
    setError({ at: "", text: "" });
    const result = await postAdmin<T>("/api/admin/status", body, networkError);
    setBusy("");
    if (result.ok) return result.data;
    setError({ at, text: result.error });
    return null;
  }

  async function makeCopy() {
    const data = await run<{ copy: CopyStatus }>("copy", "copies", { op: "copy" });
    if (!data) return;
    setCopy(data.copy);
    toast(labels.copied);
  }

  async function solve(id: string) {
    const data = await run<{ problems: ProblemRow[] }>(id, "problems", { op: "solve", id });
    if (!data) return;
    setProblems(data.problems);
    toast(labels.solved);
  }

  async function sendTest() {
    if (await run("test", "problems", { op: "test" })) toast(fmt(labels.testSent, { email: alertsTo }));
  }

  /** What whoever fixes the app needs, as text to paste. */
  async function copyDetails(p: ProblemRow) {
    const text = [
      `Mots problem ${p.id} (${p.kind})`,
      `Place: ${p.place}`,
      `Message: ${p.message}`,
      `Times: ${p.count} · People: ${p.people} · First: ${p.firstAt} · Last: ${p.lastAt}`,
      p.detail,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast(labels.detailsCopied);
    } catch {
      toast(labels.copyFailed);
    }
  }

  const alert = (at: string) =>
    error.at === at ? (
      <p class="admin-error" role="alert">
        {error.text}
      </p>
    ) : null;

  return (
    <>
      <section class="admin-pane" aria-labelledby="copies-title">
        <h2 id="copies-title" class="admin-section-title">
          {labels.copiesTitle}
        </h2>
        {copy.on && <p class="admin-hint">{labels.copiesIntro}</p>}
        {alert("copies")}
        {copy.on ? (
          <ul class="admin-list">
            <li class="admin-row admin-attempt">
              <span class="admin-row-main" data-copy={copy.late ? "late" : copy.last ? "ok" : "none"}>
                {copy.last ? (
                  <>
                    <span class="admin-row-title">
                      {fmt(labels.lastCopy, { when: when(copy.last.at) })}
                      <span class={copy.late ? "admin-badge is-bad" : "admin-badge is-ok"}>{copy.late ? labels.late : labels.checked}</span>
                    </span>
                    <span class="facts admin-row-meta">
                      <span>{plural(labels.people, copy.last.counts.users ?? 0)}</span>
                      <span>{plural(labels.cards, copy.last.counts.cards ?? 0)}</span>
                      <span>{size(copy.last.bytes)}</span>
                      <span>{plural(labels.kept, copy.kept)}</span>
                    </span>
                  </>
                ) : (
                  <span class="admin-row-title">{labels.noCopy}</span>
                )}
              </span>
              <button type="button" class="btn-ghost btn-sm" disabled={busy !== ""} onClick={makeCopy}>
                {busy === "copy" ? labels.copying : labels.copyNow}
              </button>
            </li>
          </ul>
        ) : (
          <p class="empty-card">{labels.copiesOff}</p>
        )}
      </section>

      <section class="admin-pane admin-problems" aria-labelledby="problems-title">
        <h2 id="problems-title" class="admin-section-title">
          {labels.problemsTitle}
        </h2>
        <p class="admin-hint">{alertsTo ? fmt(labels.problemsIntro, { email: alertsTo }) : labels.alertsOff}</p>
        {alert("problems")}
        {problems.length === 0 ? (
          <p class="empty-card">{labels.problemsEmpty}</p>
        ) : (
          <ul class="admin-list">
            {problems.map((p) => (
              <li key={p.id} class="admin-row admin-attempt">
                <span class="admin-row-main">
                  <span class="admin-row-title">{what[p.kind]}</span>
                  <span class="admin-problem-text">{p.message}</span>
                  <span class="facts admin-row-meta">
                    {!p.kind.startsWith("copy") && <span>{p.place}</span>}
                    <span>{plural(labels.times, p.count)}</span>
                    {p.people > 0 && <span>{plural(labels.people, p.people)}</span>}
                    <span>{fmt(labels.lastTime, { when: when(p.lastAt) })}</span>
                  </span>
                </span>
                <span class="admin-fresh-actions">
                  <button type="button" class="btn-ghost btn-sm" onClick={() => copyDetails(p)}>
                    {labels.copyDetails}
                  </button>
                  <button type="button" class="btn-ghost btn-sm" disabled={busy !== ""} onClick={() => solve(p.id)}>
                    {labels.solve}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {alertsTo && (
          <button type="button" class="btn-ghost btn-sm admin-add" disabled={busy !== ""} onClick={sendTest}>
            {labels.sendTest}
          </button>
        )}
      </section>
    </>
  );
}
