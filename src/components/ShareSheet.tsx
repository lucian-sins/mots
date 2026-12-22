import { useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { fmt, plural } from "../i18n";
import { Sheet } from "./ui/Sheet";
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

/** One row per group: a switch (share / stop sharing) and, when on, who may add words. Reversible, so no confirm. */
export function ShareSheet({ open, onClose, deckId, groups: initial, labels: t, sharing, closeLabel }: Props) {
  const [groups, setGroups] = useState(initial);
  const [busy, setBusy] = useState("");

  async function change(group: ShareGroup, next: { shared: boolean; permission: "view" | "edit" }) {
    setBusy(group.id);
    const before = groups;
    setGroups(groups.map((g) => (g.id === group.id ? { ...g, ...next } : g)));
    try {
      await postJson(
        `/api/decks/${deckId}/sharing`,
        next.shared
          ? { op: "share", groupId: group.id, permission: next.permission }
          : { op: "unshare", groupId: group.id },
        t.shareFailed,
      );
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

  return (
    <Sheet open={open} onClose={onClose} title={t.share} closeLabel={closeLabel}>
      <p class="text-sm text-ink-soft">{t.shareHint}</p>
      {groups.length === 0 ? (
        <p class="mt-4 text-sm text-ink-soft">
          {t.noGroups}{" "}
          <a class="text-terracotta-deep underline underline-offset-2" href="/app/groups">{t.createGroup} →</a>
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
                <div class="seg seg-full" role="group" aria-label={sharing.permission}>
                  {(["view", "edit"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      class={g.permission === p ? "seg-on" : ""}
                      aria-pressed={g.permission === p}
                      disabled={busy === g.id}
                      onClick={() => g.permission !== p && change(g, { shared: true, permission: p })}
                    >
                      {p === "view" ? sharing.view : sharing.edit}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
