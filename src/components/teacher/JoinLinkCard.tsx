import { useEffect, useId, useRef, useState } from "preact/hooks";
import { fmt, formatDate, plural, translateMessage, type Dict, type Locale } from "../../i18n";
import type { JoinExpiry, JoinLink } from "../../lib/class-access";
import { Icon } from "../ui/icons";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { postTeacher } from "./post";
import { MAX_JOIN_USES, joinStatusKey, parseMaxUses, shortJoinUrl } from "./class-access-ui";

interface Props {
  classId: string;
  className: string;
  labels: Dict["teach"]["classes"];
  ui: Dict["ui"];
  locale: Locale;
  timeZone: string;
  networkError: string;
}

function expiryFromDays(days: number): JoinExpiry {
  if (days === 7) return "7d";
  if (days === 30) return "30d";
  return "never";
}

interface ProjectorProps {
  open: boolean;
  onClose: () => void;
  code: string;
  url: string;
  title: string;
  hint: string;
  closeLabel: string;
}

/** Full-screen join code for a projector: native modal dialog (focus trap, Esc, returns focus). */
function JoinProjector({ open, onClose, code, url, title, hint, closeLabel }: ProjectorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
    return () => {
      if (el.open) el.close();
    };
  }, [open]);

  return (
    <dialog
      ref={dialog}
      class="join-projector"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div class="join-projector-inner">
        <header class="join-projector-head">
          <h2 id={titleId} class="join-projector-title">
            {title}
          </h2>
          <button type="button" class="sheet-close" aria-label={closeLabel} onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <p class="join-projector-code">{code}</p>
        <p class="join-projector-url">{shortJoinUrl(url)}</p>
        <p class="join-projector-hint">{hint}</p>
      </div>
    </dialog>
  );
}

/** Teacher panel: create, inspect, share, regenerate and disable one class's join link. */
export default function JoinLinkCard({ classId, className, labels, ui, locale, timeZone, networkError }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [link, setLink] = useState<JoinLink | null>(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<"" | "create" | "update" | "toggle" | "regenerate">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expiry, setExpiry] = useState<JoinExpiry>("never");
  const [maxUses, setMaxUses] = useState("0");
  const [restricted, setRestricted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFallback, setCopyFallback] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [projectorOpen, setProjectorOpen] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const urlInput = useRef<HTMLInputElement>(null);
  const copyTimer = useRef<number | null>(null);

  const idPrefix = `join-${classId}`;

  function applyOptions(next: JoinLink) {
    setExpiry(expiryFromDays(next.expiryDays));
    setMaxUses(String(next.maxUses));
    setRestricted(next.restricted);
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await postTeacher<{ link: JoinLink | null }>(
        "/api/teach/classes",
        { op: "link-get", id: classId },
        networkError,
      );
      if (cancelled) return;
      setLoaded(true);
      if (!result.ok) {
        setLoadError(translateMessage(result.error, locale));
        return;
      }
      const next = result.data.link ?? null;
      setLink(next);
      if (next) applyOptions(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [classId, networkError, locale]);

  useEffect(() => {
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  function clearNotices() {
    setError("");
    setNotice("");
    setCopied(false);
    setCopyFallback(false);
  }

  async function createLink() {
    if (busy) return;
    clearNotices();
    const max = parseMaxUses(maxUses);
    if (!Number.isInteger(max) || max < 0 || max > MAX_JOIN_USES) {
      setError(fmt(labels.joinMaxUsesError, { max: MAX_JOIN_USES }));
      return;
    }
    setBusy("create");
    const result = await postTeacher<{ link?: JoinLink }>(
      "/api/teach/classes",
      { op: "link-create", id: classId, expiry, maxUses: max, restricted },
      networkError,
    );
    setBusy("");
    if (!result.ok) {
      setError(translateMessage(result.error, locale));
      return;
    }
    if (result.data.link) {
      setLink(result.data.link);
      applyOptions(result.data.link);
    }
    setNotice(labels.joinCreated);
  }

  async function saveOptions() {
    if (busy || !link) return;
    clearNotices();
    const max = parseMaxUses(maxUses);
    if (!Number.isInteger(max) || max < 0 || max > MAX_JOIN_USES) {
      setError(fmt(labels.joinMaxUsesError, { max: MAX_JOIN_USES }));
      return;
    }
    setBusy("update");
    const result = await postTeacher<{ link?: JoinLink }>(
      "/api/teach/classes",
      { op: "link-update", id: classId, expiry, maxUses: max, restricted },
      networkError,
    );
    setBusy("");
    if (!result.ok) {
      setError(translateMessage(result.error, locale));
      return;
    }
    if (result.data.link) {
      setLink(result.data.link);
      applyOptions(result.data.link);
    }
    setNotice(labels.joinOptionsSaved);
  }

  async function toggleLink() {
    if (busy || !link) return;
    clearNotices();
    setBusy("toggle");
    const result = await postTeacher<{ link?: JoinLink }>(
      "/api/teach/classes",
      { op: "link-update", id: classId, enabled: !link.enabled },
      networkError,
    );
    setBusy("");
    if (!result.ok) {
      setError(translateMessage(result.error, locale));
      return;
    }
    if (result.data.link) setLink(result.data.link);
    setNotice(link.enabled ? labels.joinDisabledDone : labels.joinEnabledDone);
  }

  async function regenerateLink() {
    if (busy) return;
    clearNotices();
    setCopied(false);
    setCopyFallback(false);
    setBusy("regenerate");
    const result = await postTeacher<{ link?: JoinLink }>(
      "/api/teach/classes",
      { op: "link-regenerate", id: classId },
      networkError,
    );
    setBusy("");
    if (!result.ok) {
      setError(translateMessage(result.error, locale));
      return;
    }
    if (result.data.link) {
      setLink(result.data.link);
      applyOptions(result.data.link);
    }
    setNotice(labels.joinRegenerated);
  }

  function showOnProjector() {
    if (!link) return;
    setProjectorOpen(true);
  }

  async function copyLink() {
    if (!link) return;
    setCopyFallback(false);
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setNotice(labels.joinCopied);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = urlInput.current;
      if (input) {
        input.focus();
        input.select();
        setCopyFallback(true);
        setNotice(labels.joinCopyFallback);
      }
    }
  }

  async function shareLink() {
    if (!link || typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: fmt(labels.joinShareTitle, { name: className }),
        url: link.url,
      });
    } catch (shareError) {
      if ((shareError as { name?: string } | null)?.name !== "AbortError") void copyLink();
    }
  }

  const optionFields = (
      <div class="join-options-panel">
        <div class="join-options-grid">
          <label class="admin-label" for={`${idPrefix}-expiry`}>
            {labels.joinExpiry}
            <select
              id={`${idPrefix}-expiry`}
              class="input mt-1.5"
              value={expiry}
              onChange={(event) => setExpiry((event.target as HTMLSelectElement).value as JoinExpiry)}
            >
              <option value="7d">{labels.joinExpiry7}</option>
              <option value="30d">{labels.joinExpiry30}</option>
              <option value="never">{labels.joinExpiryNever}</option>
            </select>
          </label>
          <label class="admin-label" for={`${idPrefix}-max`}>
            {labels.joinMaxUses}
            <input
              id={`${idPrefix}-max`}
              class="input mt-1.5"
              type="number"
              inputmode="numeric"
              min="0"
              max={MAX_JOIN_USES}
              step="1"
              value={maxUses}
              onInput={(event) => setMaxUses((event.target as HTMLInputElement).value)}
            />
            <span class="admin-hint mt-1 block font-normal">{labels.joinMaxUsesHint}</span>
          </label>
        </div>
        <label class="join-toggle">
          <input
            type="checkbox"
            checked={restricted}
            onChange={(event) => setRestricted((event.target as HTMLInputElement).checked)}
          />
          <span>{labels.joinRestricted}</span>
        </label>
      </div>
  );

  return (
    <section class="teacher-section join-link-section">
      <h3 class="teacher-subhead">{labels.joinTitle}</h3>
      {!loaded ? (
        <p class="admin-hint">{labels.joinLoading}</p>
      ) : loadError ? (
        <p class="admin-error" role="alert">
          {loadError}
        </p>
      ) : !link ? (
        <form
          class="join-link-form"
          onSubmit={(event) => {
            event.preventDefault();
            void createLink();
          }}
        >
          <p class="admin-hint">{labels.joinIntro}</p>
          {error && (
            <p class="admin-error" role="alert">
              {error}
            </p>
          )}
          <div class="teacher-form-actions">
            <button type="submit" class="btn-primary btn-sm" disabled={busy !== ""}>
              {busy === "create" ? labels.joinCreating : labels.joinCreate}
            </button>
          </div>
          <details class="more-options">
            <summary>{labels.joinOptions}</summary>
            <div class="more-options-body">{optionFields}</div>
          </details>
        </form>
      ) : (
        <div class="join-link-display">
          <div class="join-code-row">
            <div class="join-code-block">
              <span class="admin-label">{labels.joinCodeLabel}</span>
              <span class="join-code-big">{link.display}</span>
            </div>
            <div class="join-link-meta">
              <span class={`chip join-status is-${link.status}`}>{labels[joinStatusKey(link.status)]}</span>
              <span class="facts text-sm">
                <span class="tabular-nums">
                  {link.maxUses > 0
                    ? fmt(labels.joinUsesOf, { n: link.uses, max: link.maxUses })
                    : plural(labels.joinUses, link.uses)}
                </span>
                {link.restricted && <span>{labels.joinRestrictedChip}</span>}
                {link.lastUsedAt && <span>{fmt(labels.joinLastUsed, { date: formatDate(link.lastUsedAt, locale, timeZone) })}</span>}
                {link.expiresAt && <span>{fmt(labels.joinExpires, { date: formatDate(link.expiresAt, locale, timeZone) })}</span>}
              </span>
            </div>
          </div>

          <label class="admin-label" for={`${idPrefix}-url`}>
            {labels.joinUrlLabel}
          </label>
          <input
            id={`${idPrefix}-url`}
            ref={urlInput}
            class="input join-url-input"
            type="text"
            readOnly
            value={link.url}
            onFocus={(event) => (event.target as HTMLInputElement).select()}
          />

          <div class="join-link-actions">
            <button
              type="button"
              class="btn-ghost btn-sm"
              disabled={busy !== ""}
              aria-live="polite"
              onClick={() => void copyLink()}
            >
              {copied ? labels.joinCopied : copyFallback ? labels.joinCopyFallback : labels.joinCopy}
            </button>
            {canShare && (
              <button type="button" class="btn-ghost btn-sm" disabled={busy !== ""} onClick={() => void shareLink()}>
                {labels.joinShare}
              </button>
            )}
            <button type="button" class="btn-ghost btn-sm" disabled={busy !== ""} onClick={showOnProjector}>
              {labels.joinShowCode}
            </button>
            {!link.enabled && (
              <button type="button" class="btn-ghost btn-sm" disabled={busy !== ""} onClick={() => void toggleLink()}>
                {labels.joinTurnOn}
              </button>
            )}
          </div>

          <details class="more-options">
            <summary>{labels.joinOptions}</summary>
            <div class="more-options-body">
              {optionFields}
              <button type="button" class="btn-ghost btn-sm justify-self-start" disabled={busy !== ""} onClick={() => void saveOptions()}>
                {busy === "update" ? labels.joinSaving : labels.joinSaveOptions}
              </button>
              {/* Seldom needed, and never by accident: a new link instead of this one, or none for now. */}
              <div class="join-link-actions join-link-rare">
                <button type="button" class="btn-quiet btn-quiet-start" disabled={busy !== ""} onClick={() => setConfirmRegenerate(true)}>
                  {labels.joinRegenerate}
                </button>
                {link.enabled && (
                  <button type="button" class="btn-quiet" disabled={busy !== ""} onClick={() => void toggleLink()}>
                    {labels.joinTurnOff}
                  </button>
                )}
              </div>
            </div>
          </details>

          {error && (
            <p class="admin-error" role="alert">
              {error}
            </p>
          )}
          <p class="admin-hint" role="status" aria-live="polite">
            {notice}
          </p>
        </div>
      )}

      <ConfirmSheet
        open={confirmRegenerate}
        onClose={() => setConfirmRegenerate(false)}
        onConfirm={() => void regenerateLink()}
        title={labels.joinRegenerateTitle}
        consequence={<p>{labels.joinRegenerateBody}</p>}
        confirmLabel={labels.joinRegenerateConfirm}
        labels={ui}
      />

      {link && (
        <JoinProjector
          open={projectorOpen}
          onClose={() => setProjectorOpen(false)}
          code={link.display}
          url={link.url}
          title={fmt(labels.joinProjectorTitle, { name: className })}
          hint={labels.joinProjectorHint}
          closeLabel={ui.close}
        />
      )}
    </section>
  );
}
