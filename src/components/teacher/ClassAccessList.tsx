import { useEffect, useRef, useState } from "preact/hooks";
import { fmt, formatDate, translateMessage, type Dict, type Locale } from "../../i18n";
import type { AccessAddResult, AccessEntry } from "../../lib/class-access";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { postTeacher } from "./post";
import { MAX_ADD_EMAILS, accessStatusKey, parseEmailList } from "./class-access-ui";

interface Props {
  classId: string;
  labels: Dict["teach"]["classes"];
  ui: Dict["ui"];
  locale: Locale;
  timeZone: string;
  networkError: string;
  /** Bump to refetch after membership changes made elsewhere (move, roster add/remove). */
  version: number;
  onEntriesChange?: (entries: AccessEntry[]) => void;
}

function listOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/** Teacher panel: the class access list (joined, pending and blocked) with bulk add and removal. */
export default function ClassAccessList({
  classId,
  labels,
  ui,
  locale,
  timeZone,
  networkError,
  version,
  onEntriesChange,
}: Props) {
  const [loaded, setLoaded] = useState(false);
  const [entries, setEntries] = useState<AccessEntry[]>([]);
  const [capacity, setCapacity] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [rawText, setRawText] = useState("");
  const [busy, setBusy] = useState<"" | "add" | "remove">("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<AccessAddResult | null>(null);
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<AccessEntry | null>(null);
  const onEntriesRef = useRef(onEntriesChange);
  onEntriesRef.current = onEntriesChange;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await postTeacher<{ entries?: AccessEntry[]; capacity?: number }>(
        "/api/teach/classes",
        { op: "access-list", id: classId },
        networkError,
      );
      if (cancelled) return;
      setLoaded(true);
      if (!result.ok) {
        setLoadError(translateMessage(result.error, locale));
        return;
      }
      setLoadError("");
      const list = Array.isArray(result.data.entries) ? result.data.entries : [];
      setEntries(list);
      setCapacity(typeof result.data.capacity === "number" ? result.data.capacity : 0);
      onEntriesRef.current?.(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [classId, version, networkError, locale]);

  async function fetchList(): Promise<void> {
    const result = await postTeacher<{ entries?: AccessEntry[]; capacity?: number }>(
      "/api/teach/classes",
      { op: "access-list", id: classId },
      networkError,
    );
    if (!result.ok) {
      setLoadError(translateMessage(result.error, locale));
      return;
    }
    setLoadError("");
    const list = Array.isArray(result.data.entries) ? result.data.entries : [];
    setEntries(list);
    setCapacity(typeof result.data.capacity === "number" ? result.data.capacity : 0);
    onEntriesRef.current?.(list);
  }

  async function addEmails() {
    if (busy) return;
    setError("");
    setNotice("");
    setLoadError("");
    const emails = parseEmailList(rawText);
    if (emails.length === 0) return;
    if (emails.length > MAX_ADD_EMAILS) {
      setError(fmt(labels.accessTooMany, { max: MAX_ADD_EMAILS }));
      return;
    }
    setBusy("add");
    setSummary(null);
    const result = await postTeacher<AccessAddResult>(
      "/api/teach/classes",
      { op: "access-add", id: classId, emails },
      networkError,
    );
    if (!result.ok) {
      setBusy("");
      setError(translateMessage(result.error, locale));
      return;
    }
    const next: AccessAddResult = {
      added: listOf(result.data.added),
      pending: listOf(result.data.pending),
      already: listOf(result.data.already),
      blocked: listOf(result.data.blocked),
      invalid: listOf(result.data.invalid),
      full: listOf(result.data.full),
    };
    setSummary(next);
    setRawText("");
    await fetchList();
    setBusy("");
  }

  async function removeEntry(entry: AccessEntry) {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy("remove");
    const result = await postTeacher<Record<string, unknown>>(
      "/api/teach/classes",
      { op: "access-remove", id: classId, email: entry.email },
      networkError,
    );
    if (!result.ok) {
      setBusy("");
      setError(translateMessage(result.error, locale));
      return;
    }
    setNotice(
      entry.status === "pending"
        ? labels.accessRemovedPending
        : fmt(labels.accessRemovedJoined, { name: entry.displayName.trim() || entry.email }),
    );
    await fetchList();
    setBusy("");
  }

  const summaryRows = summary
    ? ([
        ["accessSummaryAdded", summary.added],
        ["accessSummaryPending", summary.pending],
        ["accessSummaryAlready", summary.already],
        ["accessSummaryBlocked", summary.blocked],
        ["accessSummaryInvalid", summary.invalid],
        ["accessSummaryFull", summary.full],
      ] as const)
    : [];
  const pendingCount = parseEmailList(rawText).length;

  return (
    <section class="teacher-section access-list-section">
      <div class="teacher-section-head">
        <h3 class="teacher-subhead">{labels.accessTitle}</h3>
        {loaded && !loadError && (
          <span class="text-sm tabular-nums text-ink-soft">
            {fmt(labels.accessCapacity, { used: entries.length, capacity })}
          </span>
        )}
      </div>

      {!loaded ? (
        <p class="admin-hint">{labels.accessLoading}</p>
      ) : loadError ? (
        <p class="admin-error" role="alert">
          {loadError}
        </p>
      ) : (
        <>
          <form
            class="access-add-form"
            onSubmit={(event) => {
              event.preventDefault();
              void addEmails();
            }}
          >
            <label class="admin-label" for={`access-emails-${classId}`}>
              {labels.accessTextareaLabel}
            </label>
            <textarea
              id={`access-emails-${classId}`}
              class="input admin-textarea"
              rows={3}
              value={rawText}
              placeholder={labels.accessTextareaPlaceholder}
              onInput={(event) => setRawText((event.target as HTMLTextAreaElement).value)}
            />
            <p class="admin-hint">{labels.accessTextareaHint}</p>
            <div class="teacher-form-actions">
              <button
                type="submit"
                class="btn-primary btn-sm"
                disabled={busy !== "" || pendingCount === 0}
              >
                {busy === "add" ? labels.accessAdding : labels.accessAdd}
              </button>
            </div>
          </form>

          {error && (
            <p class="admin-error" role="alert">
              {error}
            </p>
          )}
          <p class="admin-hint" role="status" aria-live="polite">
            {notice}
          </p>

          <div role="status" aria-live="polite">
            {summary && (
              <div class="teacher-add-summary">
                <p class="text-sm font-semibold">{labels.accessSummaryTitle}</p>
                <ul>
                  {summaryRows.map(([key, list]) => (
                    <li key={key} class={list.length > 0 ? "is-on" : "is-off"}>
                      {fmt(labels[key], { n: list.length, list: list.length > 0 ? list.join(", ") : "—" })}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {entries.length === 0 ? (
            <p class="admin-hint">{labels.accessEmpty}</p>
          ) : (
            <ul class="access-list">
              {entries.map((entry) => {
                const name = entry.displayName.trim();
                const label = name || entry.email;
                const pending = entry.status === "pending";
                return (
                  <li class="access-row" key={`${entry.status}:${entry.email}`}>
                    <span class="access-who">
                      <span class="access-email">{entry.email}</span>
                      {name && <span class="access-name">{name}</span>}
                    </span>
                    <span class={`chip access-status is-${entry.status}`}>
                      {labels[accessStatusKey(entry.status)]}
                    </span>
                    <span class="access-since">
                      {entry.since
                        ? fmt(labels.accessSince, { date: formatDate(entry.since, locale, timeZone) })
                        : "—"}
                    </span>
                    <button
                      type="button"
                      class="btn-quiet btn-delete access-remove"
                      disabled={busy !== ""}
                      aria-label={fmt(labels.accessRemoveLabel, { name: label })}
                      onClick={() => {
                        setError("");
                        setNotice("");
                        setConfirm(entry);
                      }}
                    >
                      {pending ? labels.accessRemoveConfirmPending : labels.accessRemove}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const target = confirm;
          if (target) void removeEntry(target);
        }}
        title={
          confirm
            ? fmt(
                confirm.status === "pending"
                  ? labels.accessRemoveTitlePending
                  : labels.accessRemoveTitleJoined,
                {
                  email: confirm.email,
                  name: confirm.displayName.trim() || confirm.email,
                },
              )
            : ""
        }
        consequence={
          <p>{confirm?.status === "pending" ? labels.accessRemoveBodyPending : labels.accessRemoveBodyJoined}</p>
        }
        confirmLabel={
          confirm?.status === "pending" ? labels.accessRemoveConfirmPending : labels.accessRemoveConfirmJoined
        }
        labels={ui}
      />
    </section>
  );
}
