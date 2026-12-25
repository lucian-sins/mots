import { useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { Sheet } from "./ui/Sheet";
import { DeckGlyph } from "./DeckGlyph";
import { DEFAULT_GROUP_ICON, iconSetValue } from "../lib/icon-set";

export interface ShareTarget {
  id: string;
  name: string;
  emoji: string;
  /** An active class of this teacher: the decks go into the practice of its students. */
  teaches: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  groups: ShareTarget[];
  busy: boolean;
  /** The user picked a group: share the whole selection with it. */
  onPick: (group: ShareTarget, permission: "view" | "edit") => void;
  title: string;
  hint: string;
  labels: Dict["deckUi"];
  sharing: Dict["sharing"];
  closeLabel: string;
}

/** "Compartir…" for a selection of decks: pick a group and what its members may do. Reversible per deck, so no confirm. */
export function DeckShareMany({ open, onClose, groups, busy, onPick, title, hint, labels, sharing, closeLabel }: Props) {
  // A teacher collects words with the class; elsewhere the others only look, unless told otherwise.
  const [permission, setPermission] = useState<"view" | "edit">(groups.some((group) => group.teaches) ? "edit" : "view");
  return (
    <Sheet open={open} onClose={onClose} title={title} closeLabel={closeLabel}>
      <p class="text-sm text-ink-soft">{hint}</p>
      {groups.length === 0 ? (
        <p class="mt-4 text-sm text-ink-soft">
          {labels.noGroups}{" "}
          <a class="text-terracotta-deep underline underline-offset-2" href="/app/groups">{labels.createGroup}</a>
        </p>
      ) : (
        <>
          <div class="segmented segmented-compact mt-4" role="group" aria-label={sharing.permission}>
            {(["view", "edit"] as const).map((p) => (
              <button key={p} type="button" class="segmented-item" aria-pressed={permission === p} onClick={() => setPermission(p)}>
                {p === "view" ? sharing.view : sharing.edit}
              </button>
            ))}
          </div>
          <ul class="sheet-list mt-3">
            {groups.map((group) => (
              <li key={group.id}>
                <button type="button" class="sheet-item" disabled={busy} onClick={() => onPick(group, permission)}>
                  <span class="share-icon" aria-hidden="true"><DeckGlyph value={group.emoji || iconSetValue(DEFAULT_GROUP_ICON)} size={28} /></span>
                  <span class="sheet-item-text">
                    <span class="sheet-item-name">{group.name}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
