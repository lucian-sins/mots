import { useMemo, useState } from "preact/hooks";
import { fmt, formatDate, plural, type Dict, type Locale } from "../../i18n";
import { filterAllowlist } from "../../lib/admin-filter";
import { MAX_ADMIN_ITEMS, parseEmailList } from "../../lib/email-list";
import { ActionBar } from "../ui/ActionBar";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { Icon } from "../ui/icons";
import { SelectCheck } from "../ui/SelectCheck";
import { SelectionBar } from "../ui/SelectionBar";
import { toast } from "../ui/toast";
import { useSelection } from "../ui/useSelection";
import { postAdmin } from "./post";

export interface AllowItem {
  email: string;
  createdAt: string;
  addedBy: string;
  registered: boolean;
}

interface Props {
  items: AllowItem[];
  /** The signed-in admin: recorded as "added by" for the rows this island adds. */
  me: string;
  locale: Locale;
  labels: Dict["admin"]["allow"];
  ui: Dict["ui"];
  networkError: string;
}

const byNewest = (a: AllowItem, b: AllowItem) => b.createdAt.localeCompare(a.createdAt) || a.email.localeCompare(b.email);
const shortName = (who: string) => (who.includes("@") ? who.slice(0, who.indexOf("@")) : who);

/** "Lista de acceso": the paste box with live chips, then the list with search and multi-select. */
export default function AdminAllowlist({ items: initial, me, locale, labels, ui, networkError }: Props) {
  const [items, setItems] = useState<AllowItem[]>([...initial].sort(byNewest));
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  const listed = useMemo(() => new Set(items.map((item) => item.email)), [items]);
  const parsed = useMemo(() => parseEmailList(text), [text]);
  const fresh = parsed.valid.filter((email) => !listed.has(email));
  const tooMany = parsed.valid.length + parsed.invalid.length > MAX_ADMIN_ITEMS;

  const visible = filterAllowlist(items, query);
  const ids = useMemo(() => visible.map((item) => item.email), [visible]);
  const sel = useSelection({ ids, label: labels.searchLabel });
  const withAccount = items.filter((item) => item.registered && sel.isSelected(item.email)).length;

  async function add() {
    if (busy || fresh.length === 0 || tooMany) return;
    setBusy(true);
    setError("");
    const result = await postAdmin<{ added: string[] }>("/api/admin/allowlist", { op: "add", emails: fresh }, networkError);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    const now = new Date().toISOString();
    const added = new Set(result.data.added);
    setItems((current) =>
      [...current.filter((item) => !added.has(item.email)), ...result.data.added.map((email) => ({ email, createdAt: now, addedBy: me, registered: false }))].sort(byNewest),
    );
    setText("");
    toast(plural(labels.added, result.data.added.length));
  }

  async function remove() {
    const emails = [...sel.selected];
    setError("");
    const result = await postAdmin<{ removed: AllowItem[]; skipped: { reason: string }[] }>(
      "/api/admin/allowlist",
      { op: "remove", emails },
      networkError,
    );
    if (!result.ok) return setError(result.error);
    const { removed, skipped } = result.data;
    const gone = new Set(removed.map((item) => item.email));
    setItems((current) => current.filter((item) => !gone.has(item.email)));
    sel.clear();
    if (skipped.some((entry) => entry.reason === "protected")) setError(labels.protectedSkipped);
    if (removed.length === 0) return;
    toast(plural(labels.removed, removed.length), {
      actionLabel: ui.undo,
      onAction: async () => {
        const undo = await postAdmin<{ restored: string[] }>("/api/admin/allowlist", { op: "restore", items: removed }, networkError);
        if (!undo.ok) return toast(undo.error);
        const back = new Set(undo.data.restored);
        setItems((current) => [...current, ...removed.filter((item) => back.has(item.email))].sort(byNewest));
      },
    });
  }

  const listedChip = (email: string) => listed.has(email);
  const dup = new Set(parsed.duplicates);

  return (
    <div class="admin-pane">
      <section class="panel admin-paste" aria-labelledby="allow-paste-label">
        <label id="allow-paste-label" for="allow-paste" class="admin-label">
          {labels.pasteLabel}
        </label>
        <textarea
          id="allow-paste"
          class="input admin-textarea"
          rows={3}
          value={text}
          placeholder={labels.pastePlaceholder}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          aria-describedby="allow-paste-hint"
          onInput={(event) => setText((event.target as HTMLTextAreaElement).value)}
        />
        <p id="allow-paste-hint" class="admin-hint">
          {labels.pasteHint}
        </p>
        {parsed.valid.length + parsed.invalid.length > 0 ? (
          <ul class="admin-chips" aria-label={labels.parsedLabel}>
            {parsed.valid.map((email) => (
              <li key={email} class={listedChip(email) ? "admin-chip is-dim" : "admin-chip"}>
                {email}
                {listedChip(email) ? <small>{labels.alreadyListed}</small> : null}
              </li>
            ))}
            {parsed.invalid.map((entry, index) => (
              <li key={`bad-${index}`} class="admin-chip is-bad">
                {entry.value}
                <small>{entry.reason === "long" ? labels.reasonLong : labels.reasonFormat}</small>
              </li>
            ))}
            {[...dup].map((email) => (
              <li key={`dup-${email}`} class="admin-chip is-dim">
                {email}
                <small>{labels.duplicate}</small>
              </li>
            ))}
          </ul>
        ) : null}
        {tooMany ? (
          <p class="admin-error" role="alert">
            {fmt(labels.tooMany, { n: MAX_ADMIN_ITEMS })}
          </p>
        ) : null}
        <button type="button" class="btn-primary admin-add" disabled={busy || fresh.length === 0 || tooMany} onClick={add}>
          {fresh.length === 0 ? labels.addNone : plural(labels.add, fresh.length)}
        </button>
        {error ? (
          <p class="admin-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {sel.active ? (
        <SelectionBar count={sel.count} onExit={sel.clear} onSelectAll={sel.selectAll} allSelected={sel.allSelected} labels={ui} />
      ) : items.length === 0 ? null : (
        <div class="admin-toolbar">
          <p class="admin-count">{plural(labels.count, items.length)}</p>
          <input
            type="search"
            class="input admin-search"
            value={query}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchLabel}
            onInput={(event) => setQuery((event.target as HTMLInputElement).value)}
          />
          <button type="button" class="btn-quiet" data-sel-trigger onClick={() => sel.enter()}>
            {ui.select}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <p class="empty-card">{labels.empty}</p>
      ) : visible.length === 0 ? (
        <p class="admin-hint">{labels.noMatches}</p>
      ) : (
        <ul {...sel.containerProps} class={`${sel.containerProps.class} admin-list`}>
          {visible.map((item) => {
            const row = sel.rowProps(item.email);
            return (
              <li key={item.email} {...row} class={`admin-row ${row.class}`}>
                <SelectCheck
                  selected={sel.isSelected(item.email)}
                  selecting={sel.active}
                  label={fmt(labels.selectRow, { email: item.email })}
                  onToggle={() => sel.enter(item.email)}
                />
                <span class="admin-row-main">
                  <span class="admin-row-title">
                    {item.email}
                    <span class={item.registered ? "admin-badge is-ok" : "admin-badge"}>
                      {item.registered ? labels.registered : labels.pending}
                    </span>
                  </span>
                  <span class="facts admin-row-meta">
                    <span>{fmt(labels.addedBy, { name: shortName(item.addedBy) })}</span>
                    <span>{formatDate(item.createdAt, locale)}</span>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {sel.active ? (
        <ActionBar
          labels={ui}
          actions={[
            {
              id: "remove",
              label: labels.remove,
              icon: <Icon name="trash" />,
              destructive: true,
              disabled: sel.count === 0,
              onSelect: () => setConfirming(true),
            },
          ]}
        />
      ) : null}

      <ConfirmSheet
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={remove}
        title={plural(labels.removeTitle, sel.count)}
        consequence={
          <>
            <p>{labels.removeBody}</p>
            {withAccount > 0 ? <p class="admin-warn">{plural(labels.removeWarn, withAccount)}</p> : null}
          </>
        }
        confirmLabel={plural(labels.removeConfirm, sel.count)}
        labels={ui}
      />
    </div>
  );
}
