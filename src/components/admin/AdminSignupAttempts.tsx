import { useState } from "preact/hooks";
import { fmt, plural, type Dict, type Locale } from "../../i18n";
import { toast } from "../ui/toast";
import { postAdmin } from "./post";

export interface AttemptItem {
  email: string;
  reasons: ("not-allowed" | "signups-closed" | "link-invalid")[];
  count: number;
  firstAt: string;
  lastAt: string;
  allowed: boolean;
  registered: boolean;
}

interface Props {
  groups: AttemptItem[];
  last24h: number;
  last7d: number;
  locale: Locale;
  timeZone: string;
  labels: Dict["admin"]["signups"];
  networkError: string;
}

/** "Intentos de registro bloqueados": who was turned away, with a one-click add to the access list. */
export default function AdminSignupAttempts({ groups: initial, last24h, last7d, locale, timeZone, labels, networkError }: Props) {
  const [groups, setGroups] = useState<AttemptItem[]>(initial);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const when = new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone });
  const fmtWhen = (iso: string) => when.format(new Date(iso));

  async function add(email: string) {
    if (busy) return;
    setBusy(email);
    setError("");
    const result = await postAdmin<{ added: string[]; existing: string[] }>("/api/admin/allowlist", { op: "add", emails: [email] }, networkError);
    setBusy("");
    if (!result.ok) return setError(result.error);
    setGroups((current) => current.map((item) => (item.email === email ? { ...item, allowed: true } : item)));
    toast(fmt(labels.addedToList, { email }));
  }

  return (
    <section class="admin-pane" aria-labelledby="signup-attempts-title">
      <h2 id="signup-attempts-title" class="admin-section-title">
        {labels.attemptsTitle}
      </h2>
      <p class="admin-hint">{labels.attemptsIntro}</p>
      {groups.length > 0 && (
        <p class="admin-count" data-attempt-totals>
          {fmt(labels.totals, { day: last24h, week: last7d })}
        </p>
      )}
      {error ? (
        <p class="admin-error" role="alert">
          {error}
        </p>
      ) : null}
      {groups.length === 0 ? (
        <p class="empty-card">{labels.attemptsEmpty}</p>
      ) : (
        <ul class="admin-list">
          {groups.map((item) => (
            <li key={item.email} class="admin-row admin-attempt">
              <span class="admin-row-main">
                <span class="admin-row-title">
                  {item.email}
                  {item.reasons.map((reason) => (
                    <span key={reason} class="admin-badge is-bad">
                      {labels.reasons[reason]}
                    </span>
                  ))}
                </span>
                <span class="facts admin-row-meta">
                  <span>{plural(labels.times, item.count)}</span>
                  {item.count > 1 && <span>{fmt(labels.firstTime, { when: fmtWhen(item.firstAt) })}</span>}
                  <span>{fmt(labels.lastTime, { when: fmtWhen(item.lastAt) })}</span>
                </span>
              </span>
              {item.registered ? (
                <span class="admin-badge is-ok">{labels.hasAccount}</span>
              ) : item.allowed ? (
                <span class="admin-badge is-ok">{labels.onList}</span>
              ) : (
                <button type="button" class="btn-ghost btn-sm" disabled={busy !== ""} onClick={() => add(item.email)}>
                  {labels.addToList}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
