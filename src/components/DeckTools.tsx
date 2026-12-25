import type { Mode } from "../lib/lang";
import { useEffect, useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import { go } from "../lib/go";
import { AddWordsSheet } from "./AddWordsSheet";
import { EditDeckSheet, type EditableDeck } from "./EditDeckSheet";
import { ShareSheet, type ShareGroup } from "./ShareSheet";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { FIND_AUDIO_EVENT } from "./AudioFinder";
import { Sheet } from "./ui/Sheet";
import { onOpenTrigger, postJson } from "./ui/api";
import { toast } from "./ui/toast";


interface Props {
  deck: EditableDeck & { mode: Mode; cardCount: number; archived: boolean };
  isOwner: boolean;
  /** May change every card / may put in new ones. */
  canEdit: boolean;
  canAdd: boolean;
  studying: boolean;
  here: string;
  groups: ShareGroup[];
  knownWords: string[];
  sourceLabel: string;
  targetLabel: string;
  openAdd: boolean;
  labels: {
    deckUi: Dict["deckUi"];
    deck: Dict["deck"];
    gender: Dict["gender"];
    articles: Dict["articles"];
    articlesLabel: string;
    sharing: Dict["sharing"];
    ui: Dict["ui"];
    quickAdd: Dict["quickAdd"];
    import: Dict["import"];
    harvest: Dict["harvest"];
    lang: Dict["lang"];
    plurals: Dict["plurals"];
    audio: Dict["audio"];
  };
}

type Sheetname = "menu" | "edit" | "share" | "add" | "delete" | null;

/**
 * Everything behind the deck page's `⋯` and `+ Añadir` buttons: the menu, the
 * edit / share / add-words sheets and the delete confirmation. The page renders
 * plain buttons with `data-open="menu|add|restore"`; this island listens for them.
 */
export default function DeckTools({ deck, isOwner, canEdit, canAdd, studying, here, groups, knownWords, sourceLabel, targetLabel, openAdd, labels: l }: Props) {
  const [sheet, setSheet] = useState<Sheetname>(null);
  const [impact, setImpact] = useState<{ cards: number; learners: number } | null>(null);
  const t = l.deckUi;
  const close = () => setSheet(null);

  useEffect(() => {
    const offMenu = onOpenTrigger("menu", () => setSheet("menu"));
    const offAdd = onOpenTrigger("add", () => canAdd && setSheet("add"));
    const offRestore = onOpenTrigger("restore", () => void setArchived(false));
    return () => {
      offMenu();
      offAdd();
      offRestore();
    };
  }, [canAdd]);

  useEffect(() => {
    if (!openAdd || !canAdd) return;
    setSheet("add");
    // Drop ?add=1 so a reload or Back does not reopen the sheet.
    const url = new URL(window.location.href);
    url.searchParams.delete("add");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);

  useEffect(() => {
    if (sheet !== "delete") return;
    setImpact(null);
    fetch(`/api/decks/impact?deckIds=${encodeURIComponent(deck.id)}`)
      .then((r) => r.json() as Promise<{ cards?: number; learners?: number }>)
      .then((d) => setImpact({ cards: d.cards ?? deck.cardCount, learners: d.learners ?? 0 }))
      .catch(() => setImpact({ cards: deck.cardCount, learners: 0 }));
  }, [sheet]);

  async function setArchived(archived: boolean) {
    try {
      await postJson("/api/decks/bulk", { op: archived ? "archive" : "unarchive", ids: [deck.id] }, t.saveFailed);
      go(here);
    } catch (err) {
      toast(err instanceof Error ? err.message : t.saveFailed);
    }
  }

  async function remove() {
    try {
      await postJson(`/api/decks/${deck.id}/delete`, {}, t.deleteFailed);
      go("/app?notice=deck-deleted", { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : t.deleteFailed);
    }
  }

  const items: { id: string; label: string; onSelect?: () => void; href?: string; destructive?: boolean; }[] = [
    { id: "edit", label: isOwner ? t.editDeck : t.editMine, onSelect: () => setSheet("edit") },
    ...(isOwner ? [{ id: "share", label: t.share, onSelect: () => setSheet("share") }] : []),
    { id: "export", label: t.exportTsv, href: `/api/decks/${deck.id}/export` },
    ...(canEdit
      ? [
          {
            id: "find-audio",
            label: l.audio.findMissing,
            onSelect: () => {
              close();
              window.dispatchEvent(new Event(FIND_AUDIO_EVENT));
            },
          },
        ]
      : []),
    ...(isOwner
      ? [
          { id: "archive", label: deck.archived ? t.unarchive : t.archive, onSelect: () => void setArchived(!deck.archived) },
          { id: "delete", label: t.delete, destructive: true, onSelect: () => setSheet("delete") },
        ]
      : []),
  ];

  const cardsText = impact ? plural(l.plurals.cards, impact.cards) : "";
  return (
    <>
      <Sheet open={sheet === "menu"} onClose={close} title={t.menu} closeLabel={l.ui.close}>
        <ul class="sheet-list">
          {items.map((item) => (
            <li key={item.id}>
              {item.href ? (
                <a class="sheet-item" href={item.href} onClick={close}>
                  <span>{item.label}</span>
                </a>
              ) : (
                <button type="button" class={item.destructive ? "sheet-item is-destructive" : "sheet-item"} onClick={item.onSelect}>
                  <span>{item.label}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      </Sheet>
      <EditDeckSheet
        open={sheet === "edit"}
        onClose={close}
        deck={deck}
        isOwner={isOwner}
        studying={studying}
        here={here}
        labels={t}
        deckLabels={l.deck}
        articleLabels={l.articles}
        articlesLabel={l.articlesLabel}
        closeLabel={l.ui.close}
      />
      {isOwner && (
        <ShareSheet open={sheet === "share"} onClose={close} deckId={deck.id} groups={groups} labels={t} sharing={l.sharing} closeLabel={l.ui.close} />
      )}
      {canAdd && (
        <AddWordsSheet
          open={sheet === "add"}
          onClose={close}
          deckId={deck.id}
          mode={deck.mode}
          knownWords={knownWords}
          sourceLabel={sourceLabel}
          targetLabel={targetLabel}
          labels={{
            deckUi: t,
            deck: l.deck,
            gender: l.gender,
            quickAdd: l.quickAdd,
            import: l.import,
            harvest: l.harvest,
            lang: l.lang,
            cardPlurals: l.plurals.cards,
          }}
          closeLabel={l.ui.close}
        />
      )}
      {isOwner && (
        <ConfirmSheet
          open={sheet === "delete"}
          onClose={close}
          onConfirm={remove}
          title={fmt(t.deleteTitle, { name: deck.name })}
          consequence={
            impact ? (
              <>
                <p>{fmt(t.deleteImpact, { cards: cardsText })}</p>
                {impact.learners > 0 && (
                  <p>{impact.learners === 1 ? t.deleteLearnersOne : fmt(t.deleteLearners, { n: impact.learners })}</p>
                )}
              </>
            ) : (
              <p>{t.deleteLoading}</p>
            )
          }
          confirmLabel={t.deleteConfirm}
          alternativeLabel={deck.archived ? undefined : t.deleteArchiveInstead}
          onAlternative={() => void setArchived(true)}
          labels={l.ui}
        />
      )}
    </>
  );
}
