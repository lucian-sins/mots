import { useEffect, useRef, useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import { genderClass, sideArticle } from "../lib/articles";
import type { BulkResult } from "../lib/bulk";
import { allowedCardActions, type CardAction } from "../lib/card-actions";
import { searchCards, type SearchMatch } from "../lib/card-search";
import type { ArticleMode, Gender, Mode } from "../lib/lang";
import { learntLang, otherLang } from "../lib/lang";
import { cue } from "../lib/sfx";
import { cardsToTsv } from "../lib/tsv";
import { PendingDeletes } from "../lib/undo-delete";
import { ArticleWord } from "./ArticleWord";
import AudioButton from "./AudioButton";
import { DeckTile, type DeckTileDeck } from "./DeckTile";
import { ActionBar, type BarAction } from "./ui/ActionBar";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { SelectCheck } from "./ui/SelectCheck";
import { SelectionBar } from "./ui/SelectionBar";
import { Sheet } from "./ui/Sheet";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";
import { useSelection } from "./ui/useSelection";

export interface CardRow {
  id: string;
  text: string;
  answer: string;
  plural: string;
  femForm: string;
  note: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  audioUrl: string;
  /** The word being learnt / the learner's own language, already resolved for the deck's direction. */
  fr: string;
  es: string;
  frGender: Gender;
  esGender: Gender;
  /** Part of speech: only nouns show a gender dot (and get an article elsewhere). */
  pos: string;
  /** Article facts (articleFacts in articles.ts). */
  af: number;
  /** The word being learnt as read aloud (spokenSide). */
  say: string;
  /** Whether the current user added it. */
  mine: boolean;
}

export interface MoveTarget extends DeckTileDeck {
  cardCount: number;
}

interface Props {
  cards: CardRow[];
  deckName: string;
  mode: Mode;
  /** The articles this deck shows its nouns with. */
  articleMode: ArticleMode;
  /** May change every card; with only `canAdd`, just the ones they added. */
  canEdit: boolean;
  canAdd: boolean;
  /** Own decks with the same direction as this one, this deck excluded. */
  targets: MoveTarget[];
  labels: {
    audio: Dict["audio"];
    ui: Dict["ui"];
    cs: Dict["cardSelect"];
    deckUi: Dict["deckUi"];
    card: Dict["card"];
    plurals: Dict["plurals"];
    gender: Dict["gender"];
  };
}

const LONG_PRESS_MS = 500;
const UNDO_MS = 6000;
const BULK_URL = "/api/cards/bulk";
const SEARCH_MIN_CARDS = 8;
/** How this device searches its decks, kept for the next time. */
const MATCH_KEY = "mots.cards.match";
const MATCHES: SearchMatch[] = ["contains", "starts"];
const TYPING = /^(input|textarea|select)$/i;

/** The deck header (count, chips, "Estudiar (N)") refreshes itself: see scripts/deck-live.ts. */
function announceChange() {
  window.dispatchEvent(new CustomEvent("mots:cards-changed"));
}

function downloadTsv(name: string, rows: CardRow[]) {
  const blob = new Blob([cardsToTsv(rows)], { type: "text/tab-separated-values;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "mots"}.tsv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CardList({ cards, deckName, mode, articleMode, canEdit, canAdd, targets, labels }: Props) {
  const { ui, cs, deckUi, plurals, audio } = labels;
  const other = otherLang(mode);
  const learnt = learntLang(mode);
  const [rows, setRows] = useState(cards);
  const pending = useRef(new PendingDeletes()).current;
  /** Ids whose delete request is in flight: still hidden until the answer. */
  const inflight = useRef(new Set<string>());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);

  const hidden = new Set([...pending.hidden(), ...inflight.current]);
  const visible = rows.filter((row) => !hidden.has(row.id));
  const [query, setQuery] = useState("");
  const [match, setMatch] = useState<SearchMatch>("contains");
  const searchRef = useRef<HTMLInputElement>(null);
  const showSearch = rows.length >= SEARCH_MIN_CARDS;
  const activeQuery = showSearch ? query : "";
  const filtering = activeQuery.trim().length > 0;
  const filtered = filtering ? searchCards(visible, activeQuery, match) : visible;
  /** Nothing begins with it, but it is inside other words: how many. */
  const inside = filtering && match === "starts" && filtered.length === 0 ? searchCards(visible, activeQuery).length : 0;
  const sel = useSelection({ ids: filtered.map((row) => row.id), label: cs.list, longPressMs: LONG_PRESS_MS });
  const [pick, setPick] = useState<"move" | "copy" | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const allowed = allowedCardActions(canEdit, canAdd);
  /** Somebody else's word is chosen, which this person may not delete. */
  const foreign = !canEdit && rows.some((row) => !row.mine && sel.isSelected(row.id));

  useEffect(() => {
    try {
      if (localStorage.getItem(MATCH_KEY) === "starts") setMatch("starts");
    } catch {
      /* storage unavailable */
    }
  }, []);

  function chooseMatch(next: SearchMatch) {
    setMatch(next);
    try {
      localStorage.setItem(MATCH_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }

  function clearSearch() {
    setQuery("");
    searchRef.current?.focus();
  }

  // "/" focuses the search on desktop; Esc clears it when focus is not in a field.
  useEffect(() => {
    if (!showSearch) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      const target = event.target as HTMLElement | null;
      const typing = !!target && (TYPING.test(target.tagName) || target.isContentEditable);
      if (event.key === "/" && !typing && window.matchMedia("(min-width: 768px)").matches) {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === "Escape" && !typing && !sel.active && activeQuery) {
        event.preventDefault();
        setQuery("");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showSearch, sel.active, activeQuery]);

  /** Send a delete batch. Rows leave the list only when the server says so; on failure they come back. */
  async function sendDelete(ids: string[], keepalive = false) {
    if (ids.length === 0) return;
    ids.forEach((id) => inflight.current.add(id));
    refresh();
    try {
      const result = await postJson<BulkResult>(BULK_URL, { op: "delete", ids }, cs.deleteFailed, keepalive);
      const gone = new Set(result.done);
      setRows((current) => current.filter((row) => !gone.has(row.id)));
      if (gone.size > 0) announceChange();
    } catch {
      toast(cs.deleteFailed);
    } finally {
      ids.forEach((id) => inflight.current.delete(id));
      refresh();
    }
  }

  // Closing the page flushes the waiting deletes (the request outlives the page).
  useEffect(() => {
    const flush = () => void sendDelete(pending.takeAll(), true);
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  function deleteSelected() {
    const ids = [...sel.selected];
    if (ids.length === 0) return;
    sel.clear();
    const token = pending.stage(ids);
    refresh();
    cue("trash");
    toast(plural(cs.deleted, ids.length), {
      actionLabel: ui.undo,
      timeoutMs: UNDO_MS,
      onAction: () => {
        pending.undo(token);
        refresh();
      },
      // Timeout, dismissal or a newer toast: the batch is final (undo already emptied it).
      onClose: (reason) => {
        if (reason !== "action") void sendDelete(pending.take(token));
      },
    });
  }

  async function transfer(op: "move" | "copy", target: MoveTarget) {
    const ids = [...sel.selected];
    setBusy(true);
    try {
      const result = await postJson<BulkResult>(BULK_URL, { op, ids, targetDeckId: target.id }, cs.failed);
      const done = new Set(result.done);
      const duplicates = result.skipped.filter((s) => s.reason === "duplicate").length;
      if (op === "move" && done.size > 0) {
        setRows((current) => current.filter((row) => !done.has(row.id)));
        announceChange();
      }
      const head =
        done.size > 0
          ? fmt(plural(op === "move" ? cs.moved : cs.copied, done.size), { deck: target.name })
          : cs.nothingDone;
      toast(duplicates > 0 ? `${head} · ${plural(plurals.duplicates, duplicates)}` : head);
      setPick(null);
      sel.clear();
    } catch (error) {
      toast(error instanceof Error ? error.message : cs.failed);
    } finally {
      setBusy(false);
    }
  }

  async function resetProgress() {
    const ids = [...sel.selected];
    try {
      const result = await postJson<BulkResult>(BULK_URL, { op: "reset-progress", ids }, cs.failed);
      toast(fmt(cs.resetDone, { cards: plural(plurals.cards, result.done.length) }));
      announceChange();
      sel.clear();
    } catch (error) {
      toast(error instanceof Error ? error.message : cs.failed);
    }
  }

  function exportSelected() {
    const chosen = new Set(sel.selected);
    const list = filtered.filter((row) => chosen.has(row.id));
    downloadTsv(deckName, list);
    toast(plural(cs.exported, list.length));
    sel.clear();
  }

  const none = sel.count === 0;
  const make = (id: CardAction, label: string, icon: Parameters<typeof Icon>[0]["name"], onSelect: () => void, destructive = false): BarAction => ({
    id,
    label,
    icon: <Icon name={icon} />,
    onSelect,
    destructive,
    disabled: none,
  });
  const defs: Record<CardAction, BarAction> = {
    move: make("move", cs.move, "move", () => setPick("move")),
    copy: make("copy", cs.copy, "copy", () => setPick("copy")),
    export: make("export", cs.export, "download", exportSelected),
    delete: { ...make("delete", cs.delete, "trash", deleteSelected, true), ...(foreign ? { disabled: true, disabledReason: cs.onlyMine } : {}) },
    reset: make("reset", cs.reset, "reset", () => setConfirmReset(true)),
  };
  const barActions = allowed.filter((id) => id !== "reset").map((id) => defs[id]);
  const moreActions = allowed.includes("reset") ? [defs.reset] : [];

  return (
    <section class="mt-8" id="cards">
      {sel.active ? (
        <div class="card-select-bar">
          <SelectionBar count={sel.count} onExit={sel.clear} onSelectAll={sel.selectAll} allSelected={sel.allSelected} labels={ui} />
        </div>
      ) : null}
      <div class="section-head">
        <h2 class="section-title">
          {deckUi.cardsHead} <span class="section-count">{visible.length}</span>
        </h2>
        {filtered.length > 0 && !sel.active ? (
          <button type="button" class="btn-quiet" data-sel-trigger onClick={() => sel.enter()}>
            {cs.select}
          </button>
        ) : null}
      </div>
      {showSearch ? (
        <div class="card-search">
          <div class="card-search-field">
            <span class="card-search-icon" aria-hidden="true">
              <Icon name="search" size={20} />
            </span>
            <input
              ref={searchRef}
              type="search"
              class="card-search-input"
              value={query}
              placeholder={cs.searchPlaceholder}
              aria-label={cs.searchLabel}
              autocomplete="off"
              onInput={(event) => setQuery((event.target as HTMLInputElement).value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  event.stopPropagation();
                  setQuery("");
                }
              }}
            />
            {query ? (
              <button type="button" class="card-search-clear" aria-label={cs.clearSearch} onClick={clearSearch}>
                <Icon name="close" size={20} />
              </button>
            ) : null}
          </div>
          {filtering ? (
            <div class="card-search-how">
              <p class="card-search-status" role="status" aria-live="polite">
                {fmt(cs.searchCount, { n: filtered.length, total: visible.length })}
              </p>
              <div class="segmented segmented-compact" role="radiogroup" aria-label={cs.searchMatch}>
                {MATCHES.map((id) => (
                  <button key={id} type="button" role="radio" aria-checked={match === id} class="segmented-item" onClick={() => chooseMatch(id)}>
                    {cs.searchMatches[id]}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {sel.active && !canAdd ? <p class="card-select-note">{cs.viewerNote}</p> : null}

      {visible.length === 0 ? (
        <div class="empty-card">
          <p class="font-display text-2xl">{deckUi.emptyDeck}</p>
          {canAdd && <p class="text-ink-soft">{deckUi.emptyDeckHint}</p>}
          {canAdd && (
            <button type="button" class="btn-primary" data-open="add">
              {deckUi.addWords}
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div class="empty-card" role="status">
          <p class="font-display text-2xl">{fmt(match === "starts" ? cs.noStarts : cs.noMatches, { q: activeQuery.trim() })}</p>
          {inside > 0 ? (
            <button type="button" class="btn-primary" onClick={() => chooseMatch("contains")}>
              {plural(cs.showInside, inside)}
            </button>
          ) : null}
          <button type="button" class="btn-ghost" onClick={clearSearch}>
            {cs.clearSearch}
          </button>
        </div>
      ) : (
        <ul {...sel.containerProps} class={`card-rows ${sel.containerProps.class}`}>
          {filtered.map((card) => {
            const rp = sel.rowProps(card.id);
            return (
              <li
                key={card.id}
                id={`card-${card.id}`}
                {...rp}
                class={`card-row ${rp.class}`}
                onClick={(event) => {
                  rp.onClick(event);
                  // Tapping a row while selecting must not also open the card sheet (a document listener).
                  if (sel.active) event.stopPropagation();
                }}
              >
                {sel.active ? (
                  <SelectCheck selected={sel.isSelected(card.id)} selecting label="" onToggle={() => {}} />
                ) : null}
                <button type="button" class="card-row-main" data-card-open={card.id} aria-label={fmt(deckUi.openCard, { word: `${card.fr} — ${card.es}` })}>
                  {articleMode === "none" ? (
                    <span class={`gender-dot ${sideArticle({ word: card.fr, lang: learnt, gender: card.frGender, pos: card.pos, af: card.af }).gender ? genderClass(card.frGender) : ""}`} aria-hidden="true"></span>
                  ) : null}
                  <span class="card-row-words">
                    <ArticleWord class="card-row-fr" word={card.fr} lang={learnt} gender={card.frGender} pos={card.pos} af={card.af} mode={articleMode} labels={labels.gender} />
                    <span class={`card-row-${other}`} lang={other}>{card.es}</span>
                  </span>
                </button>
                <AudioButton delegated class="card-row-audio" src={card.audioUrl} text={card.say} lang={learnt} word={card.say} labels={audio} size={22} />
              </li>
            );
          })}
        </ul>
      )}

      {sel.active ? <ActionBar actions={barActions} more={moreActions} labels={ui} /> : null}

      <Sheet
        open={pick !== null}
        onClose={() => setPick(null)}
        title={pick === "copy" ? cs.pickCopy : cs.pickMove}
        closeLabel={ui.close}
      >
        {targets.length === 0 ? (
          <p class="text-ink-soft">{cs.noTargets}</p>
        ) : (
          <ul class="sheet-list">
            {targets.map((target) => (
              <li key={target.id}>
                <button type="button" class="sheet-item" disabled={busy} onClick={() => pick && void transfer(pick, target)}>
                  <DeckTile deck={target} size={32} />
                  <span class="sheet-item-text">
                    <span class="sheet-item-name">{target.name}</span>
                    <span class="sheet-item-meta">{plural(plurals.cards, target.cardCount)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void resetProgress()}
        title={cs.resetTitle}
        consequence={<p>{fmt(cs.resetBody, { cards: plural(plurals.cards, sel.count) })}</p>}
        confirmLabel={fmt(cs.resetConfirm, { cards: plural(plurals.cards, sel.count) })}
        labels={ui}
      />
    </section>
  );
}

export default CardList;
