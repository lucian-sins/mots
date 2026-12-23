import { useState } from "preact/hooks";
import { fmt, plural, type Dict, type Locale } from "../../i18n";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { toast } from "../ui/toast";
import { postAdmin } from "./post";

export type LinkStatus = "active" | "expired" | "revoked" | "used-up";

export interface LinkItem {
  id: string;
  label: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
  revokedAt: string | null;
  status: LinkStatus;
}

interface Props {
  links: LinkItem[];
  locale: Locale;
  /** The admin's time zone: a typed date and time is read in it, and times are shown in it. */
  timeZone: string;
  labels: Dict["admin"]["signups"];
  ui: Dict["ui"];
  networkError: string;
}

type ExpiryKind = "hours" | "date" | "none";

const shortName = (who: string) => (who.includes("@") ? who.slice(0, who.indexOf("@")) : who);
const STATUS_KEY = { active: "active", expired: "expired", revoked: "revoked", "used-up": "usedUp" } as const;

/** "Enlaces de registro": the create form, the one-time URL, and the list with "Expirar ahora". */
export default function AdminSignupLinks({ links: initial, locale, timeZone, labels, ui, networkError }: Props) {
  const [links, setLinks] = useState<LinkItem[]>(initial);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<ExpiryKind>("hours");
  const [hours, setHours] = useState("48");
  const [local, setLocal] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<LinkItem | null>(null);

  const when = new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone });
  const fmtWhen = (iso: string) => when.format(new Date(iso));

  const hoursValid = /^\d+$/.test(hours) && Number(hours) >= 1;
  const usesValid = maxUses.trim() === "" || (/^\d+$/.test(maxUses.trim()) && Number(maxUses) >= 1);
  const expiryValid = kind === "none" || (kind === "hours" ? hoursValid : local !== "");
  const canCreate = !busy && expiryValid && usesValid;

  async function create(event: Event) {
    event.preventDefault();
    if (!canCreate) return;
    setBusy(true);
    setError("");
    const expiry = kind === "none" ? { kind } : kind === "hours" ? { kind, hours: Number(hours) } : { kind, local };
    const result = await postAdmin<{ link: LinkItem; url: string }>(
      "/api/admin/signup-links",
      { op: "create", label, expiry, maxUses: maxUses.trim() === "" ? null : Number(maxUses) },
      networkError,
    );
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setLinks((current) => [result.data.link, ...current]);
    setFresh(result.data.url);
    setLabel("");
    setMaxUses("");
    toast(labels.createdToast);
  }

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(fresh ?? "");
      toast(labels.copied);
    } catch {
      toast(labels.copyFailed);
    }
  }

  async function revoke() {
    if (!revoking) return;
    const target = revoking;
    setError("");
    const result = await postAdmin<{ link: LinkItem }>("/api/admin/signup-links", { op: "revoke", id: target.id }, networkError);
    if (!result.ok) return setError(result.error);
    setLinks((current) => current.map((item) => (item.id === target.id ? result.data.link : item)));
    toast(labels.revoked);
  }

  const detail = (item: LinkItem) => {
    const parts: string[] = [];
    parts.push(item.maxUses === null ? plural(labels.uses, item.uses) : fmt(labels.usesOf, { uses: item.uses, max: item.maxUses }));
    if (item.revokedAt) parts.push(fmt(labels.expiredOn, { when: fmtWhen(item.revokedAt) }));
    else if (item.expiresAt) parts.push(fmt(item.status === "expired" ? labels.expiredOn : labels.expiresOn, { when: fmtWhen(item.expiresAt) }));
    else parts.push(labels.noExpiry);
    parts.push(fmt(labels.createdBy, { name: shortName(item.createdBy) }));
    return parts;
  };

  return (
    <section class="admin-pane" aria-labelledby="signup-links-title">
      <h2 id="signup-links-title" class="admin-section-title">
        {labels.linksTitle}
      </h2>
      <p class="admin-hint">{labels.linksIntro}</p>

      <form class="panel admin-paste admin-form" onSubmit={create}>
        <div class="admin-field">
          <label for="link-label" class="admin-label">
            {labels.labelLabel}
          </label>
          <input
            id="link-label"
            class="input"
            maxLength={80}
            value={label}
            placeholder={labels.labelPlaceholder}
            autocomplete="off"
            onInput={(event) => setLabel((event.target as HTMLInputElement).value)}
          />
        </div>

        <fieldset class="admin-field">
          <legend class="admin-label">{labels.expiryLegend}</legend>
          <div class="segmented admin-choice" role="radiogroup">
            {(
              [
                ["hours", labels.expiryHours],
                ["date", labels.expiryDate],
                ["none", labels.expiryNone],
              ] as const
            ).map(([value, text]) => (
              <label key={value} class="segmented-item">
                <input type="radio" class="sr-only" name="link-expiry" value={value} checked={kind === value} onChange={() => setKind(value)} />
                {text}
              </label>
            ))}
          </div>
          {kind === "hours" ? (
            <div class="admin-field">
              <label for="link-hours" class="admin-label">
                {labels.hoursLabel}
              </label>
              <input
                id="link-hours"
                class="input admin-number"
                type="number"
                inputMode="numeric"
                min={1}
                max={8760}
                step={1}
                value={hours}
                onInput={(event) => setHours((event.target as HTMLInputElement).value)}
              />
            </div>
          ) : null}
          {kind === "date" ? (
            <div class="admin-field">
              <label for="link-date" class="admin-label">
                {labels.dateLabel}
              </label>
              <input
                id="link-date"
                class="input admin-number"
                type="datetime-local"
                value={local}
                onInput={(event) => setLocal((event.target as HTMLInputElement).value)}
              />
              <p class="admin-hint">{fmt(labels.dateHint, { zone: timeZone })}</p>
            </div>
          ) : null}
        </fieldset>

        <div class="admin-field">
          <label for="link-max" class="admin-label">
            {labels.maxUsesLabel}
          </label>
          <input
            id="link-max"
            class="input admin-number"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={maxUses}
            placeholder={labels.maxUsesPlaceholder}
            onInput={(event) => setMaxUses((event.target as HTMLInputElement).value)}
          />
        </div>

        <button type="submit" class="btn-primary admin-add" disabled={!canCreate}>
          {labels.create}
        </button>
        {error ? (
          <p class="admin-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>

      {fresh ? (
        <div class="panel admin-fresh" role="status" data-signup-link-url>
          <p class="admin-label">{labels.newTitle}</p>
          <p class="admin-hint">{labels.newBody}</p>
          <input class="input admin-url" readOnly value={fresh} aria-label={labels.linkField} onFocus={(event) => (event.target as HTMLInputElement).select()} />
          <div class="admin-fresh-actions">
            <button type="button" class="btn-primary" onClick={copy}>
              {labels.copy}
            </button>
            <button type="button" class="btn-ghost" onClick={() => setFresh(null)}>
              {labels.done}
            </button>
          </div>
        </div>
      ) : null}

      {links.length > 0 && <p class="admin-count">{plural(labels.count, links.length)}</p>}
      {links.length === 0 ? (
        <p class="empty-card">{labels.empty}</p>
      ) : (
        <ul class="admin-list">
          {links.map((item) => (
            <li key={item.id} class="admin-row" data-link-status={item.status}>
              <span class="admin-row-main">
                <span class="admin-row-title">
                  {item.label || labels.untitled}
                  <span class={item.status === "active" ? "admin-badge is-ok" : "admin-badge"}>
                    {labels.status[STATUS_KEY[item.status]]}
                  </span>
                </span>
                <span class="facts admin-row-meta">{detail(item).map((part) => <span key={part}>{part}</span>)}</span>
              </span>
              {item.status === "active" ? (
                <button type="button" class="btn-ghost btn-sm" onClick={() => setRevoking(item)}>
                  {labels.revoke}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <ConfirmSheet
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        onConfirm={revoke}
        title={labels.revokeTitle}
        consequence={<p>{labels.revokeBody}</p>}
        confirmLabel={labels.revokeConfirm}
        labels={ui}
      />
    </section>
  );
}
