import { useState } from "preact/hooks";
import { fmt, formatDate, translateMessage, type Dict, type Locale } from "../../i18n";
import { avatarFor } from "../../lib/avatar";
import type { TestResultRow } from "../../lib/class-tests";
import { go } from "../../lib/go";
import { gradeText } from "../../lib/grade-text";
import AvatarSvg from "../AvatarSvg";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { Icon } from "../ui/icons";
import { toast } from "../ui/toast";
import { postTeacher } from "./post";

interface Props {
  id: string;
  title: string;
  results: TestResultRow[];
  labels: Dict["teach"]["tests"];
  ui: Dict["ui"];
  locale: Locale;
  timeZone: string;
  networkError: string;
}

/** Who has done the test and with what mark; a new attempt for somebody, or the end of the test. */
export default function TestResults({ id, title, results: initial, labels, ui, locale, timeZone, networkError }: Props) {
  const [results, setResults] = useState(initial);
  const [again, setAgain] = useState<TestResultRow | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");

  async function reopen(row: TestResultRow) {
    setError("");
    const result = await postTeacher("/api/teach/tools", { op: "test-reopen", id, student: row.key }, networkError);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    setResults((rows) => rows.map((r) => (r.key === row.key ? { ...r, state: "none", grade: null, finishedAt: "" } : r)));
  }

  async function remove() {
    setError("");
    const result = await postTeacher("/api/teach/tools", { op: "test-delete", id }, networkError);
    if (!result.ok) return setError(translateMessage(result.error, locale));
    toast(labels.deleted);
    go("/app/teach?tab=tests", { replace: true });
  }

  return (
    <>
      <ul class="mt-3 divide-y divide-line">
        {results.map((row) => (
          <li key={row.key} class="flex items-center gap-3 py-2.5">
            <AvatarSvg config={avatarFor(row.avatar, row.seed)} size={36} decorative />
            <a class="min-w-0 flex-1 no-underline" href={`/app/teach/student/${row.key}`}>
              <span class="block break-words font-medium">{row.name}</span>
              <span class="block text-sm text-ink-soft">
                {row.state === "done" ? formatDate(row.finishedAt, locale, timeZone) : row.state === "started" ? labels.started : labels.none}
              </span>
            </a>
            {row.state === "done" && (
              <button type="button" class="btn-quiet test-again" title={labels.reopen} aria-label={fmt(labels.reopenTitle, { name: row.name })} onClick={() => setAgain(row)}>
                <Icon name="reset" size={20} />
                <span>{labels.reopen}</span>
              </button>
            )}
            <span class="test-grade">{row.grade === null ? "—" : gradeText(row.grade, locale)}</span>
          </li>
        ))}
      </ul>
      {error && <p class="admin-error mt-3" role="alert">{error}</p>}
      <button type="button" class="btn-quiet btn-quiet-start btn-delete mt-4" onClick={() => setRemoving(true)}>{labels.delete}</button>
      <ConfirmSheet
        open={!!again}
        onClose={() => setAgain(null)}
        onConfirm={() => again && void reopen(again)}
        title={fmt(labels.reopenTitle, { name: again?.name ?? "" })}
        consequence={fmt(labels.reopenBody, { grade: again?.grade == null ? "" : gradeText(again.grade, locale) })}
        confirmLabel={labels.reopen}
        labels={ui}
      />
      <ConfirmSheet
        open={removing}
        onClose={() => setRemoving(false)}
        onConfirm={() => void remove()}
        title={fmt(labels.deleteTitle, { name: title })}
        consequence={labels.deleteBody}
        confirmLabel={labels.delete}
        labels={ui}
      />
    </>
  );
}
