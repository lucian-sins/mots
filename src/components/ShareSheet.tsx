import { useRef, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { fmt, plural } from "../i18n";
import { Sheet } from "./ui/Sheet";
import { Icon } from "./ui/icons";
import { DeckGlyph } from "./DeckGlyph";
import { DEFAULT_GROUP_ICON, iconSetValue } from "../lib/icon-set";
import { postJson } from "./ui/api";
import { toast } from "./ui/toast";

export interface ShareGroup {
  id: string;
  name: string;
  emoji: string;
  shared: boolean;
  permission: "view" | "edit";
  memberCount: number;
  kind: "group" | "class";
  /** An active class of this teacher: the deck goes into the practice of its students. */
  teaches: boolean;
  /** What the teacher asks of the class: a line about the deck and a date (YYYY-MM-DD), "" when nothing. */
  note: string;
  dueAt: string;
  level: string;
  schedule: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  deckId: string;
  groups: ShareGroup[];
  labels: Dict["deckUi"];
  sharing: Dict["sharing"];
  closeLabel: string;
}

/** How long after the last key a date or a note is kept, and how long the row says so. */
const KEEP_MS = 800;
const SAY_MS = 2500;

/**
 * One row per group: a switch (share / stop sharing) and, when on, who may add words; in a teacher's class also a note
 * and a date. Reversible, so no confirm.
 */
export function ShareSheet({ open, onClose, deckId, groups: initial, labels: t, sharing, closeLabel }: Props) {
  const [groups, setGroups] = useState(initial);
  const [busy, setBusy] = useState("");
  /** The note and the date as the server has them, and the ones about to be sent. */
  const kept = useRef(new Map(initial.map(({ id, note, dueAt }) => [id, { note, dueAt }])));
  const asked = useRef<{ group: ShareGroup; timer: number } | null>(null);
  /** What became of them, said in the row itself: a message at the foot of the screen would lie under this window. */
  const [said, setSaid] = useState<{ id: string; text: string } | null>(null);

  async function change(group: ShareGroup, next: { shared: boolean; permission: "view" | "edit" }) {
    setBusy(group.id);
    // What was still to be sent goes with the share.
    if (!next.shared && asked.current?.group.id === group.id) {
      window.clearTimeout(asked.current.timer);
      asked.current = null;
    }
    const before = groups;
    // Shared again later, it starts without them.
    const forgotten = next.shared ? {} : { note: "", dueAt: "" };
    setGroups(groups.map((g) => (g.id === group.id ? { ...g, ...next, ...forgotten } : g)));
    try {
      await postJson(
        `/api/decks/${deckId}/sharing`,
        next.shared
          ? { op: "share", groupId: group.id, permission: next.permission }
          : { op: "unshare", groupId: group.id },
        t.shareFailed,
      );
      if (!next.shared) kept.current.set(group.id, { note: "", dueAt: "" });
      if (next.shared !== group.shared) {
        toast(fmt(next.shared ? t.sharedOn : t.sharedOff, { group: group.name }));
      }
    } catch (err) {
      setGroups(before);
      toast(err instanceof Error ? err.message : t.shareFailed);
    } finally {
      setBusy("");
    }
  }

  function ask(group: ShareGroup) {
    if (asked.current && asked.current.group.id !== group.id) void keep();
    window.clearTimeout(asked.current?.timer);
    asked.current = { group, timer: window.setTimeout(() => void keep(), KEEP_MS) };
    setGroups((all) => all.map((g) => (g.id === group.id ? group : g)));
  }

  async function keep() {
    const waiting = asked.current;
    if (!waiting) return;
    window.clearTimeout(waiting.timer);
    asked.current = null;
    const { id, dueAt } = waiting.group;
    const note = waiting.group.note.trim();
    const had = kept.current.get(id);
    // A year that is still being typed (0202) is no date yet.
    if ((dueAt && dueAt < "2000") || (had?.note === note && had.dueAt === dueAt)) return;
    try {
      await postJson(`/api/groups/${id}/feature-deck`, { deckId, featured: true, note, dueAt }, t.shareFailed);
      kept.current.set(id, { note, dueAt });
      say(id, sharing.classSaved);
    } catch (err) {
      setGroups((all) => all.map((g) => (g.id === id ? { ...g, ...kept.current.get(id) } : g)));
      say(id, err instanceof Error ? err.message : t.shareFailed);
    }
  }

  function say(id: string, text: string) {
    const now = { id, text };
    setSaid(now);
    window.setTimeout(() => setSaid((current) => (current === now ? null : current)), SAY_MS);
  }

  function close() {
    void keep();
    onClose();
  }

  return (
    <Sheet open={open} onClose={close} title={t.share} closeLabel={closeLabel}>
      <p class="text-sm text-ink-soft">{groups.some((g) => g.teaches) ? sharing.classHint : t.shareHint}</p>
      {groups.length === 0 ? (
        <p class="mt-4 text-sm text-ink-soft">
          {t.noGroups}{" "}
          <a class="text-terracotta-deep underline underline-offset-2" href="/app/groups">{t.createGroup}</a>
        </p>
      ) : (
        <ul class="share-list">
          {groups.map((g) => (
            <li key={g.id} class="share-row">
              <div class="share-row-head">
                <span class="share-emoji" aria-hidden="true"><DeckGlyph value={g.emoji || iconSetValue(DEFAULT_GROUP_ICON)} size={32} /></span>
                <span class="share-name-wrap">
                  <span class="share-name" id={`share-${g.id}`}>{g.name}</span>
                  <span class="share-meta">
                    {g.kind === "class" ? sharing.groupClass : sharing.groupGroup} · {plural(sharing.members, g.memberCount)}
                    {g.kind === "class" && g.level ? ` · ${g.level}` : ""}
                    {g.kind === "class" && g.schedule ? ` · ${g.schedule}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  class="switch"
                  aria-checked={g.shared}
                  aria-labelledby={`share-${g.id}`}
                  disabled={busy === g.id}
                  onClick={() => change(g, { shared: !g.shared, permission: g.permission })}
                >
                  <span class="switch-knob" />
                </button>
              </div>
              {g.shared && (
                <div class="segmented segmented-compact mt-2" role="group" aria-label={sharing.permission}>
                  {(["view", "edit"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      class="segmented-item"
                      aria-pressed={g.permission === p}
                      disabled={busy === g.id}
                      onClick={() => g.permission !== p && change(g, { shared: true, permission: p })}
                    >
                      {p === "view" ? sharing.view : sharing.edit}
                    </button>
                  ))}
                </div>
              )}
              {g.shared && g.teaches && (
                <>
                  <div class="feature-fields mt-2">
                    <label class="feature-field">
                      <span>{sharing.classNote}</span>
                      <input class="input input-sm" maxLength={200} value={g.note} disabled={busy === g.id} onInput={(event) => ask({ ...g, note: event.currentTarget.value })} />
                    </label>
                    <label class="feature-field">
                      <span>{sharing.classDue}</span>
                      <input class="input input-sm" type="date" value={g.dueAt} disabled={busy === g.id} onInput={(event) => ask({ ...g, dueAt: event.currentTarget.value })} />
                    </label>
                  </div>
                  <p class="with-sign studying-sign mt-2 text-sm" role="status">
                    <Icon name="check" size={16} />
                    {said?.id === g.id ? said.text : sharing.classOn}
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
