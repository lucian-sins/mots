import type { ComponentProps } from "preact";
import { useEffect, useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import type { BulkResult } from "../lib/bulk";
import { deckActionBlock, pinMode, sortDecks, type DeckAction } from "../lib/deck-list";
import { MODE_LABELS, MODE_LANGS, type Mode } from "../lib/lang";
import { DeckShareMany, type ShareTarget } from "./DeckShareMany";
import { DeckTile } from "./DeckTile";
import { Flag } from "./Flag";
import NewDeckSheet from "./NewDeckSheet";
import { ActionBar, type BarAction } from "./ui/ActionBar";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { SelectCheck } from "./ui/SelectCheck";
import { SelectionBar } from "./ui/SelectionBar";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";
import { useSelection } from "./ui/useSelection";

export interface DeckListRow {
  id: string;
  name: string;
  emoji: string;
  color: string;
  mode: Mode;
  cardCount: number;
  createdAt: string;
  pinnedAt: string | null;
  due: number;
  fresh: number;
  /** Shared-with-me decks only. */
  studying?: boolean;
  ownerName?: string;
  groups?: string;
}

interface Props {
  decks: DeckListRow[];
  shared: DeckListRow[];
  archived: DeckListRow[];
  groups: ShareTarget[];
  /** Path to come back to after the no-JS "Estudiar" form. */
  here: string;
  newDeck: ComponentProps<typeof NewDeckSheet>;
  labels: {
    ui: Dict["ui"];
    b: Dict["bulk"]["decks"];
    deckUi: Dict["deckUi"];
    sharing: Dict["sharing"];
    plurals: Dict["plurals"];
    shell: Dict["shell"];
    yourDecks: string;
    study: string;
    createDeck: string;
    askTeacher: string;
    hasGroups: boolean;
  };
}

const BULK_URL = "/api/decks/bulk";

function Langs({ mode }: { mode: Mode }) {
  const { source, target } = MODE_LANGS[mode];
  return (
    <span class="deck-row-langs" title={MODE_LABELS[mode]} role="img" aria-label={MODE_LABELS[mode]}>
      <Flag lang={source} size={16} /> <span aria-hidden="true">→</span> <Flag lang={target} size={16} />
    </span>
  );
}

const Chevron = () => (
  <svg class="nav-icon deck-row-go" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M9.5 6l6 6-6 6" />
  </svg>
);

export default function DeckList({ decks, shared, archived, groups, here, newDeck, labels }: Props) {
  const { ui, b, deckUi, sharing, plurals, shell } = labels;
  const [own, setOwn] = useState(() => sortDecks(decks));
  const [arch, setArch] = useState(archived);
  const [view, setView] = useState<"main" | "archived">("main");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [impact, setImpact] = useState<{ cards: number; learners: number } | null>(null);

  const rows = view === "main" ? [...own, ...shared] : arch;
  const sel = useSelection({ ids: rows.map((row) => row.id), label: b.list });
  const ownIds = new Set((view === "main" ? own : arch).map((row) => row.id));
  const chosen = rows.filter((row) => sel.isSelected(row.id));
  const ownChosen = chosen.filter((row) => ownIds.has(row.id));
  const counts = { owned: ownChosen.length, shared: chosen.length - ownChosen.length };
  const ownedIds = ownChosen.map((row) => row.id);

  function switchView(next: "main" | "archived") {
    sel.clear();
    setView(next);
  }

  /** One bulk call; ids the server skipped stay where they are. */
  async function run(op: string, ids: string[], extra: Record<string, unknown> = {}): Promise<BulkResult | null> {
    setBusy(true);
    try {
      const result = await postJson<BulkResult>(BULK_URL, { op, ids, ...extra }, b.failed);
      if (result.done.length === 0) toast(b.nothingDone);
      return result.done.length > 0 ? result : null;
    } catch (error) {
      toast(error instanceof Error ? error.message : b.failed);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function archiveSelected() {
    const result = await run("archive", ownedIds);
    if (!result) return;
    const done = new Set(result.done);
    const moved = own.filter((row) => done.has(row.id));
    setOwn((cur) => cur.filter((row) => !done.has(row.id)));
    setArch((cur) => [...moved, ...cur]);
    sel.clear();
    toast(plural(b.archived, done.size), { actionLabel: ui.undo, onAction: () => void restore(moved, false) });
  }

  /** Archive's undo and the archived list's "Restaurar". */
  async function restore(list: DeckListRow[], withUndo: boolean) {
    const result = await run("unarchive", list.map((row) => row.id));
    if (!result) return;
    const done = new Set(result.done);
    const back = list.filter((row) => done.has(row.id));
    setArch((cur) => cur.filter((row) => !done.has(row.id)));
    setOwn((cur) => sortDecks([...cur, ...back]));
    sel.clear();
    if (arch.every((row) => done.has(row.id))) setView("main");
    toast(plural(b.restored, done.size), withUndo ? { actionLabel: ui.undo, onAction: () => void rearchive(back) } : {});
  }

  async function rearchive(list: DeckListRow[]) {
    const result = await run("archive", list.map((row) => row.id));
    if (!result) return;
    const done = new Set(result.done);
    setOwn((cur) => cur.filter((row) => !done.has(row.id)));
    setArch((cur) => [...list.filter((row) => done.has(row.id)), ...cur]);
  }

  async function pinSelected() {
    const mode = pinMode(ownChosen);
    const before = new Map(ownChosen.map((row) => [row.id, row.pinnedAt]));
    await setPins(mode, ownedIds, before);
  }

  async function setPins(mode: "pin" | "unpin", ids: string[], before: Map<string, string | null>) {
    const result = await run(mode, ids);
    if (!result) return;
    const done = new Set(result.done);
    const now = new Date().toISOString();
    setOwn((cur) => sortDecks(cur.map((row) => (done.has(row.id) ? { ...row, pinnedAt: mode === "pin" ? now : null } : row))));
    sel.clear();
    toast(plural(mode === "pin" ? b.pinned : b.unpinned, done.size), {
      actionLabel: ui.undo,
      onAction: () => void undoPins(mode === "pin" ? "unpin" : "pin", result.done, before),
    });
  }

  async function undoPins(op: "pin" | "unpin", ids: string[], before: Map<string, string | null>) {
    const result = await run(op, ids);
    if (!result) return;
    const done = new Set(result.done);
    setOwn((cur) => sortDecks(cur.map((row) => (done.has(row.id) ? { ...row, pinnedAt: before.get(row.id) ?? null } : row))));
  }

  async function duplicateSelected() {
    const result = await run("duplicate", chosen.map((row) => row.id));
    if (!result) return;
    const now = new Date().toISOString();
    const copies = (result.created ?? []).flatMap((made) => {
      const source = rows.find((row) => row.id === made.from);
      return source ? [{ ...source, id: made.id, createdAt: now, pinnedAt: null, due: 0, fresh: 0, studying: undefined, ownerName: undefined, groups: undefined }] : [];
    });
    setOwn((cur) => sortDecks([...cur, ...copies]));
    sel.clear();
    toast(plural(b.duplicated, result.done.length));
  }

  async function shareSelected(group: ShareTarget, permission: "view" | "edit") {
    const result = await run("share", ownedIds, { groupId: group.id, permission });
    setShareOpen(false);
    if (!result) return;
    sel.clear();
    toast(fmt(plural(b.shared, result.done.length), { group: group.name }));
  }

  async function deleteSelected() {
    const result = await run("delete", ownedIds);
    if (!result) return;
    const done = new Set(result.done);
    setOwn((cur) => cur.filter((row) => !done.has(row.id)));
    setArch((cur) => cur.filter((row) => !done.has(row.id)));
    sel.clear();
    toast(plural(b.deleted, done.size));
  }

  // The confirm sheet states the real cost: cards and other learners (never hard-coded).
  const askedIds = ownedIds.join(",");
  useEffect(() => {
    if (!confirmDelete) {
      setImpact(null);
      return;
    }
    let live = true;
    fetch(`/api/decks/impact?deckIds=${encodeURIComponent(askedIds)}`)
      .then((response) => (response.ok ? (response.json() as Promise<{ cards: number; learners: number }>) : Promise.reject(new Error())))
      .then((data) => live && setImpact(data))
      .catch(() => {
        if (!live) return;
        toast(b.failed);
        setConfirmDelete(false);
      });
    return () => {
      live = false;
    };
  }, [confirmDelete]);

  const none = sel.count === 0;
  const make = (id: DeckAction, label: string, icon: Parameters<typeof Icon>[0]["name"], onSelect: () => void, destructive = false): BarAction => {
    const blocked = deckActionBlock(id, counts) !== null;
    return {
      id,
      label,
      icon: <Icon name={icon} />,
      onSelect,
      destructive,
      disabled: none || blocked || busy,
      disabledReason: blocked && !none ? b.ownerOnly : undefined,
    };
  };
  const unpinning = pinMode(ownChosen) === "unpin";
  const mainActions: BarAction[] = [
    make("pin", unpinning ? b.unpin : b.pin, "pin", () => void pinSelected()),
    make("archive", b.archive, "archive", () => void archiveSelected()),
    make("duplicate", b.duplicate, "copy", () => void duplicateSelected()),
    make("share", b.share, "share", () => setShareOpen(true)),
    make("delete", b.delete, "trash", () => setConfirmDelete(true), true),
  ];
  const archivedActions: BarAction[] = [
    make("restore", b.restore, "reset", () => void restore(ownChosen, true)),
    make("delete", b.delete, "trash", () => setConfirmDelete(true), true),
  ];

  const selectButton =
    !sel.active && rows.length > 0 ? (
      <button type="button" class="btn-ghost btn-sm" data-sel-trigger onClick={() => sel.enter()}>
        {ui.select}
      </button>
    ) : null;

  function renderRow(row: DeckListRow, isShared: boolean) {
    const rp = sel.rowProps(row.id);
    const showStatus = !isShared || row.studying;
    return (
      <div
        key={row.id}
        {...rp}
        class={`deck-row ${rp.class}`}
      >
        {sel.active ? <SelectCheck selected={sel.isSelected(row.id)} selecting label="" onToggle={() => {}} /> : null}
        <a href={`/app/decks/${row.id}`} class="deck-row-link" tabIndex={sel.active ? -1 : undefined} draggable={false}>
          <DeckTile deck={row} size={48} pinned={row.pinnedAt !== null} />
          <span class="deck-row-text">
            <span class="deck-row-name">{row.name}</span>
            <span class="deck-row-meta">
              <Langs mode={row.mode} />
              <span>{plural(plurals.cards, row.cardCount)}</span>
              {showStatus && row.due > 0 ? (
                <span class="deck-row-due deck-row-status">{fmt(shell.due, { n: row.due })}</span>
              ) : showStatus && row.fresh > 0 ? (
                <span class="deck-row-status">{fmt(shell.fresh, { n: row.fresh })}</span>
              ) : null}
            </span>
            {isShared ? (
              <span class="deck-row-meta">
                {fmt(sharing.sharedBy, { name: row.ownerName ?? "" })}
                {row.groups ? ` · ${row.groups}` : ""}
              </span>
            ) : null}
          </span>
        </a>
        {isShared && !row.studying ? (
          <div class="deck-row-action sel-hide">
            <form method="post" action={`/api/decks/${row.id}/sharing`}>
              <input type="hidden" name="op" value="study" />
              <input type="hidden" name="redirect" value={here} />
              <input type="hidden" name="studying" value="on" />
              <button class="btn-ghost btn-sm" type="submit">{labels.study}</button>
            </form>
          </div>
        ) : (
          <span class="sel-hide"><Chevron /></span>
        )}
      </div>
    );
  }

  const list = (items: DeckListRow[], isShared: boolean) => (
    <div {...sel.containerProps} class={`deck-list ${sel.containerProps.class}`}>
      {items.map((row) => renderRow(row, isShared))}
    </div>
  );

  const impactText = impact ? (
    <>
      <p>{fmt(deckUi.deleteImpact, { cards: plural(plurals.cards, impact.cards) })}</p>
      {impact.learners > 0 ? <p>{impact.learners === 1 ? deckUi.deleteLearnersOne : fmt(deckUi.deleteLearners, { n: impact.learners })}</p> : null}
    </>
  ) : (
    <p>{deckUi.deleteLoading}</p>
  );

  return (
    <>
      {sel.active ? (
        <div class="card-select-bar">
          <SelectionBar count={sel.count} onExit={sel.clear} onSelectAll={sel.selectAll} allSelected={sel.allSelected} labels={ui} />
        </div>
      ) : null}

      {view === "archived" ? (
        <>
          <div class="section-head">
            <button type="button" class="btn-ghost btn-sm" onClick={() => switchView("main")}>← {b.backToDecks}</button>
            {selectButton}
          </div>
          <h2 class="section-title">
            {b.archivedTitle} <span class="section-count">{arch.length}</span>
          </h2>
          {arch.length === 0 ? <p class="mt-4 text-ink-soft">{b.archivedEmpty}</p> : <div class="mt-4">{list(arch, false)}</div>}
        </>
      ) : (
        <>
          {own.length > 0 ? (
            <>
              <div class="section-head">
                <h2 class="section-title">{labels.yourDecks}</h2>
                <span class="flex items-center gap-2">
                  {selectButton}
                  <NewDeckSheet {...newDeck} />
                </span>
              </div>
              {list(own, false)}
            </>
          ) : (
            <>
              <div class="section-head">
                <h2 class="section-title">{labels.yourDecks}</h2>
                {shared.length > 0 ? selectButton : null}
              </div>
              <div class="empty-card">
                <p class="font-display text-2xl">{deckUi.emptyTitle}</p>
                <p class="text-ink-soft">{shell.firstDeckHint}</p>
                <NewDeckSheet {...newDeck} variant="primary" openLabel={labels.createDeck} />
                {labels.hasGroups ? <p class="text-sm text-ink-soft">{labels.askTeacher}</p> : null}
              </div>
            </>
          )}

          {shared.length > 0 ? (
            <>
              <div class="section-head">
                <h2 class="section-title">{sharing.sharedWithYou}</h2>
              </div>
              {list(shared, true)}
            </>
          ) : null}

          {arch.length > 0 && !sel.active ? (
            <button type="button" class="archived-row" onClick={() => switchView("archived")}>
              <Icon name="archive" size={22} />
              <span>{fmt(b.archivedRow, { n: arch.length })}</span>
              <Chevron />
            </button>
          ) : null}
        </>
      )}

      {sel.active ? <ActionBar actions={view === "main" ? mainActions : archivedActions} labels={ui} /> : null}

      <DeckShareMany
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        groups={groups}
        busy={busy}
        onPick={(group, permission) => void shareSelected(group, permission)}
        title={b.shareTitle}
        hint={b.shareHint}
        labels={deckUi}
        sharing={sharing}
        closeLabel={ui.close}
      />

      <ConfirmSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void deleteSelected()}
        title={plural(b.deleteTitle, counts.owned)}
        consequence={impactText}
        confirmLabel={plural(b.deleteConfirm, counts.owned)}
        alternativeLabel={view === "main" ? deckUi.deleteArchiveInstead : undefined}
        onAlternative={() => void archiveSelected()}
        labels={ui}
      />
    </>
  );
}
