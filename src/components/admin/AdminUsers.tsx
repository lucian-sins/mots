import { useMemo, useState } from "preact/hooks";
import { fmt, formatDate, plural, type Dict, type Locale } from "../../i18n";
import { avatarFor } from "../../lib/avatar";
import { canSetRole, userActionProblem, type Actor, type UserAction } from "../../lib/roles";
import AvatarSvg from "../AvatarSvg";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";
import { postAdmin } from "./post";

export interface UserItem {
  email: string;
  displayName: string;
  /** Real name (first + last), "" when not set. */
  fullName: string;
  avatar: string;
  role: "member" | "admin";
  superuser: boolean;
  blocked: boolean;
  createdAt: string;
  lastActive: string;
  decks: number;
  teacher: boolean;
}

interface Props {
  users: UserItem[];
  /** The signed-in admin (the server decides again on every call; this only hides what would be refused). */
  actor: Actor;
  locale: Locale;
  labels: Dict["admin"]["users"];
  ui: Dict["ui"];
  networkError: string;
}

type Confirm = { op: "block" | "sign-out" | "reset-password" | "make-admin" | "remove-admin"; user: UserItem };

/** Nickname, or the part of the email before the @ (same rule as `shownName`, which is server-only). */
const nameOf = (user: UserItem) => user.displayName.trim() || user.email.split("@")[0];
/** Main line: the real name when the person has one, else the nickname. */
const mainNameOf = (user: UserItem) => user.fullName.trim() || nameOf(user);

/** "Usuarios": search, rows, and a sheet of actions per person. Destructive ones ask first. */
export default function AdminUsers({ users: initial, actor, locale, labels, ui, networkError }: Props) {
  const [users, setUsers] = useState<UserItem[]>(initial);
  const [query, setQuery] = useState("");
  const [openEmail, setOpenEmail] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [temp, setTemp] = useState<{ name: string; password: string } | null>(null);
  const [error, setError] = useState("");

  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      needle
        ? users.filter(
            (u) =>
              u.email.includes(needle) ||
              nameOf(u).toLowerCase().includes(needle) ||
              u.fullName.toLowerCase().includes(needle),
          )
        : users,
    [users, needle],
  );
  const open = users.find((u) => u.email === openEmail) ?? null;
  const patch = (email: string, change: Partial<UserItem>) =>
    setUsers((current) => current.map((u) => (u.email === email ? { ...u, ...change } : u)));

  const problem = (user: UserItem, action: UserAction) => userActionProblem(actor, user, action);

  async function run(op: UserAction, user: UserItem, extra: { role?: "admin" | "member"; teacher?: boolean } = {}) {
    setError("");
    const result = await postAdmin<{ temporaryPassword?: string }>("/api/admin/users", { op, email: user.email, ...extra }, networkError);
    if (!result.ok) return toast(result.error);
    const name = mainNameOf(user);
    if (op === "block") {
      patch(user.email, { blocked: true });
      toast(fmt(labels.blockedDone, { name }));
    } else if (op === "unblock") {
      patch(user.email, { blocked: false });
      toast(fmt(labels.unblockedDone, { name }));
    } else if (op === "sign-out") {
      toast(fmt(labels.signedOutDone, { name }));
    } else if (op === "reset-password") {
      setTemp({ name, password: result.data.temporaryPassword ?? "" });
    } else if (op === "set-teacher") {
      const teacher = !!extra.teacher;
      patch(user.email, { teacher });
      toast(fmt(teacher ? labels.teacherDone : labels.teacherRemovedDone, { name }));
      // The Teachers & groups section below loads its own list with the page: reload to refresh it.
      window.setTimeout(() => window.location.reload(), 700);
    } else if (extra.role) {
      patch(user.email, { role: extra.role });
      toast(fmt(extra.role === "admin" ? labels.adminDone : labels.memberDone, { name }));
    }
  }

  function ask(op: Confirm["op"]) {
    if (!open) return;
    setConfirm({ op, user: open });
    setOpenEmail(null);
  }

  function confirmed() {
    if (!confirm) return;
    const { op, user } = confirm;
    if (op === "block") void run("block", user);
    else if (op === "sign-out") void run("sign-out", user);
    else if (op === "reset-password") void run("reset-password", user);
    else void run("set-role", user, { role: op === "make-admin" ? "admin" : "member" });
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(temp?.password ?? "");
      toast(labels.copied);
    } catch {
      // the password stays visible to select by hand
    }
  };

  const text = confirm
    ? {
        block: [labels.blockTitle, labels.blockBody, labels.block],
        "sign-out": [labels.signOutTitle, labels.signOutBody, labels.signOut],
        "reset-password": [labels.resetTitle, labels.resetBody, labels.resetPassword],
        "make-admin": [labels.makeAdminTitle, labels.makeAdminBody, labels.makeAdmin],
        "remove-admin": [labels.removeAdminTitle, labels.removeAdminBody, labels.removeAdmin],
      }[confirm.op]
    : ["", "", ""];
  const confirmName = confirm ? mainNameOf(confirm.user) : "";
  const rowName = (user: UserItem) => {
    const full = user.fullName.trim();
    const nick = nameOf(user);
    return full ? (
      <span class="person-name">
        <span>{full}</span>
        {nick.toLowerCase() !== full.toLowerCase() ? <span class="person-nick">{nick}</span> : null}
      </span>
    ) : (
      nick
    );
  };

  const roleBadge = (user: UserItem) =>
    user.superuser ? labels.roleSuperuser : user.role === "admin" ? labels.roleAdmin : labels.roleMember;

  /** One action row in the sheet. */
  const item = (label: string, onClick: () => void, opts: { destructive?: boolean; disabled?: boolean } = {}) => (
    <li>
      <button
        type="button"
        class={opts.destructive ? "sheet-item is-destructive" : "sheet-item"}
        disabled={opts.disabled}
        onClick={onClick}
      >
        <span>{label}</span>
      </button>
    </li>
  );

  return (
    <div class="admin-pane">
      <div class="admin-toolbar">
        <p class="admin-count">{plural(labels.count, users.length)}</p>
        <input
          type="search"
          class="input admin-search"
          value={query}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchLabel}
          onInput={(event) => setQuery((event.target as HTMLInputElement).value)}
        />
      </div>
      {error ? (
        <p class="admin-error" role="alert">
          {error}
        </p>
      ) : null}

      {users.length === 0 ? (
        <p class="empty-card">{labels.empty}</p>
      ) : visible.length === 0 ? (
        <p class="admin-hint">{labels.noMatches}</p>
      ) : (
        <ul class="admin-list">
          {visible.map((user) => (
            <li key={user.email}>
              <button type="button" class={user.blocked ? "admin-row admin-row-btn is-blocked" : "admin-row admin-row-btn"} onClick={() => setOpenEmail(user.email)}>
                <AvatarSvg config={avatarFor(user.avatar, user.email)} size={40} decorative />
                <span class="admin-row-main">
                  <span class="admin-row-title">
                    {rowName(user)}
                    <span class={user.role === "admin" || user.superuser ? "admin-badge is-role" : "admin-badge"}>{roleBadge(user)}</span>
                    {user.teacher ? <span class="admin-badge is-ok">{labels.teacherBadge}</span> : null}
                    {user.blocked ? <span class="admin-badge is-bad">{labels.blocked}</span> : null}
                  </span>
                  <span class="admin-row-meta">{user.email}</span>
                  <span class="admin-row-meta">
                    {fmt(labels.joined, { date: formatDate(user.createdAt, locale) })} ·{" "}
                    {user.lastActive ? fmt(labels.lastActive, { date: formatDate(user.lastActive, locale) }) : labels.neverActive} ·{" "}
                    {plural(labels.decks, user.decks)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={!!open} onClose={() => setOpenEmail(null)} title={open ? mainNameOf(open) : ""} closeLabel={ui.close}>
        {open ? (
          <>
            <p class="admin-row-meta admin-sheet-who">
              {open.email} · {roleBadge(open)}
              {open.teacher ? ` · ${labels.teacherBadge}` : ""}
              {open.blocked ? ` · ${labels.blocked}` : ""}
            </p>
            <ul class="sheet-list">
              {open.blocked
                ? item(labels.unblock, () => {
                    const user = open;
                    setOpenEmail(null);
                    void run("unblock", user);
                  }, { disabled: !!problem(open, "unblock") })
                : item(labels.block, () => ask("block"), { destructive: true, disabled: !!problem(open, "block") })}
              {item(labels.signOut, () => ask("sign-out"), { disabled: !!problem(open, "sign-out") })}
              {item(labels.resetPassword, () => ask("reset-password"), { disabled: !!problem(open, "reset-password") })}
              {item(
                open.teacher ? labels.removeTeacher : labels.makeTeacher,
                () => {
                  const user = open;
                  setOpenEmail(null);
                  void run("set-teacher", user, { teacher: !user.teacher });
                },
                { disabled: !!problem(open, "set-teacher") },
              )}
              {canSetRole(actor) && !open.superuser
                ? open.role === "admin"
                  ? item(labels.removeAdmin, () => ask("remove-admin"))
                  : item(labels.makeAdmin, () => ask("make-admin"))
                : null}
            </ul>
            {problem(open, "block") === "protected" || problem(open, "reset-password") === "protected" ? (
              <p class="sheet-item-reason">{labels.protectedNote}</p>
            ) : null}
          </>
        ) : null}
      </Sheet>

      <ConfirmSheet
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={confirmed}
        title={fmt(text[0], { name: confirmName })}
        consequence={<p>{text[1]}</p>}
        confirmLabel={text[2]}
        labels={ui}
      />

      <Sheet open={!!temp} onClose={() => setTemp(null)} title={labels.tempTitle} closeLabel={ui.close}>
        {temp ? (
          <>
            <p>{fmt(labels.tempBody, { name: temp.name })}</p>
            <p class="admin-temp" data-autofocus tabIndex={-1}>
              <code>{temp.password}</code>
            </p>
            <button type="button" class="btn-ghost" onClick={copy}>
              {labels.copy}
            </button>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
