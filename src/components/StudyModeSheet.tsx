import { useEffect, useState } from "preact/hooks";
import { fmt, type Dict } from "../i18n";
import type { GameMode } from "../lib/games";
import { STUDY_SIZES, playHref } from "../lib/nav";
import type { SheetDeck } from "../lib/study-options";
import {
  EMPTY_ELIGIBLE,
  modeUnavailable,
  speechRecognitionSupported,
  sumEligible,
  type FilteredMode,
} from "../lib/study-modes";
import {
  DEFAULT_STUDY_PREFS,
  MODE_GROUPS,
  STUDY_PREFS_KEY,
  parseStudyPrefs,
  serializeStudyPrefs,
  type StudyPrefs,
} from "../lib/study-prefs";
import { DeckTile } from "./DeckTile";
import { Icon } from "./ui/icons";
import { Sheet } from "./ui/Sheet";

type Labels = Dict["studyMode"] & {
  eyebrow: string;
  groups: Record<string, string>;
  close: string;
  oneCard: string;
  manyCards: string; // "{n} tarjetas"
};

interface Props {
  /** Study tab: the chooser is the page. Otherwise a sheet opened by any `[data-study-open]` link (`data-deck` preselects a deck). */
  inline?: boolean;
  /** Decks with counts; the sheet fetches them on first open when the page did not pass them. */
  decks?: SheetDeck[];
  /** Deck from the URL (?deck=), already validated by the page. */
  initialDeck?: string;
  modeNames: Record<string, { name: string; hint: string }>;
  labels: Labels;
}

const ID = "study-mode-form";

/**
 * "¿Cómo quieres estudiar?": the recommended mix (one tap starts), "repeat last",
 * every mode as a tile with what you will do (disabled with the reason when the
 * chosen deck(s) have no card for it), the round size and — on the Study tab —
 * the deck. The choice is remembered per device. A plain GET form, so it also
 * starts a session before (or without) hydration.
 */
export default function StudyModeSheet({ inline = false, decks: given, initialDeck = "", modeNames, labels }: Props) {
  const [decks, setDecks] = useState<SheetDeck[] | null>(given ?? null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<StudyPrefs>({ ...DEFAULT_STUDY_PREFS, deck: initialDeck });
  const [hasLast, setHasLast] = useState(false);
  // Detection happens on the client so SSR never hides the mode on a capable browser.
  const [speechOk, setSpeechOk] = useState(true);

  function load(known: string[]) {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STUDY_PREFS_KEY);
    } catch {
      // storage can be blocked
    }
    setHasLast(stored !== null);
    return parseStudyPrefs(stored, known);
  }

  useEffect(() => {
    if (!inline || !given) return;
    const saved = load(given.map((d) => d.id));
    // A deck in the URL wins over the remembered one.
    setPrefs({ ...saved, deck: initialDeck || saved.deck });
  }, []);

  useEffect(() => {
    setSpeechOk(speechRecognitionSupported(window as unknown as Record<string, unknown>));
  }, []);

  // Sheet mode: any link marked data-study-open opens it (the href still works without JS).
  useEffect(() => {
    if (inline) return;
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest<HTMLElement>("[data-study-open]");
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      const deck = link.dataset.deck ?? "";
      setPrefs(() => ({ ...load(decks?.map((d) => d.id) ?? []), deck }));
      setOpen(true);
      if (!decks) {
        fetch("/api/study/options")
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error("options"))))
          .then((data: { decks: SheetDeck[] }) => {
            setDecks(data.decks);
            setFailed(false);
            setPrefs(() => ({ ...load(data.decks.map((d) => d.id)), deck: deck && data.decks.some((d2) => d2.id === deck) ? deck : "" }));
          })
          .catch(() => setFailed(true));
      }
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [inline, decks]);

  function update(patch: Partial<StudyPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    // The deck is the page's (or the link's) choice; only the game and size are remembered.
    try {
      window.localStorage.setItem(STUDY_PREFS_KEY, serializeStudyPrefs(inline ? next : { ...next, deck: "" }));
    } catch {
      // best effort
    }
  }

  const list = decks ?? [];
  const scope = prefs.deck ? list.filter((d) => d.id === prefs.deck) : list;
  const eligible = scope.length ? sumEligible(scope.map((d) => d.eligible)) : EMPTY_ELIGIBLE;
  const due = scope.reduce((sum, d) => sum + d.due, 0);
  const fresh = scope.reduce((sum, d) => sum + d.fresh, 0);
  const cardsLabel = (n: number) => (n === 1 ? labels.oneCard : fmt(labels.manyCards, { n }));
  type BlockReason = FilteredMode | "speak";
  const blocked = (m: GameMode): BlockReason | null => {
    if (m === "speak" && !speechOk) return "speak";
    return decks ? modeUnavailable(m, eligible) : null;
  };
  const mode = blocked(prefs.mode) ? "mix" : prefs.mode;
  const last = hasLast && !blocked(prefs.mode) ? prefs : null;

  function remember(event: Event) {
    const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value) update({ mode: submitter.value as GameMode });
  }

  const body = (
    <form id={ID} method="get" action="/app/study/play" onSubmit={remember} class="mode-sheet">
      {inline && (
        <>
          <p class="picker-eyebrow">{fmt(labels.eyebrow, { fresh, due })}</p>
          <h1 class="picker-title">{labels.title}</h1>
        </>
      )}
      <div role="radiogroup" aria-label={labels.title}>
        <button
          type="button"
          role="radio"
          aria-checked={mode === "mix"}
          class="mix-card"
          onClick={() => update({ mode: "mix" })}
        >
          <span class="mix-card-label">{labels.recommended}</span>
          <span class="mix-card-head">
            <Icon name="mix" size={22} />
            <span class="mix-card-title">{modeNames.mix.name}</span>
          </span>
          <span class="mix-card-line">{labels.mixLine}</span>
          {mode === "mix" && <span class="select-check"><Icon name="check" size={14} /></span>}
        </button>

        {last && (
          <a class="repeat-chip" href={playHref({ deck: prefs.deck, mode: last.mode, size: last.size })}>
            <span class="repeat-chip-label">{labels.repeatLast}</span>
            <span class="repeat-chip-what">{`${modeNames[last.mode].name} · ${cardsLabel(last.size)}`}</span>
          </a>
        )}

        {inline && (
          <>
            <p class="picker-label" id="picker-deck">{labels.deck}</p>
            <div class="deck-chips" role="radiogroup" aria-labelledby="picker-deck">
              <label class="deck-chip">
                <input type="radio" name="deck" value="" checked={prefs.deck === ""} class="sr-only" onChange={() => update({ deck: "" })} />
                <span class="deck-tile deck-tile-all" style={{ "--tile": "32px" }} aria-hidden="true">✨</span>
                <span class="deck-chip-name">{labels.allDecks}</span>
              </label>
              {list.map((deck) => (
                <label class="deck-chip" key={deck.id}>
                  <input type="radio" name="deck" value={deck.id} checked={prefs.deck === deck.id} class="sr-only" onChange={() => update({ deck: deck.id })} />
                  <DeckTile deck={deck} size={32} />
                  <span class="deck-chip-name">{deck.name}</span>
                </label>
              ))}
            </div>
          </>
        )}
        {!inline && prefs.deck && <input type="hidden" name="deck" value={prefs.deck} />}

        {!decks ? (
          <p class="picker-label" role="status">{failed ? labels.loadError : "…"}</p>
        ) : (
          MODE_GROUPS.filter((g) => g.key !== "recommended").map((group) => (
            <section key={group.key}>
              <h3 class="mode-group-title">{labels.groups[group.key]}</h3>
              <div class="mode-grid">
                {group.modes.map((m) => {
                  const reason = blocked(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={mode === m}
                      aria-disabled={reason ? true : undefined}
                      class="mode-tile"
                      onClick={() => !reason && update({ mode: m })}
                    >
                      <span class="mode-tile-icon"><Icon name={m} size={22} /></span>
                      <span class="mode-tile-name">{modeNames[m].name}</span>
                      <span class="mode-tile-hint">{modeNames[m].hint}</span>
                      {reason && (
                        <span class="mode-tile-reason"><Icon name="info" size={14} />{labels.unavailable[reason]}</span>
                      )}
                      {mode === m && <span class="select-check"><Icon name="check" size={14} /></span>}
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </form>
  );

  // One bar starts: the chosen game and the round size above a single button.
  const start = (
    <div class="start-bar">
      <div class="start-bar-row">
        <span class="start-bar-mode">{modeNames[mode].name}</span>
        <div class="segmented segmented-compact" role="radiogroup" aria-label={labels.size}>
          {STUDY_SIZES.map((n) => (
            <label class="segmented-item" key={n}>
              <input type="radio" form={ID} name="size" value={n} checked={prefs.size === n} class="sr-only" onChange={() => update({ size: n })} />
              {n}
            </label>
          ))}
        </div>
      </div>
      <button type="submit" form={ID} name="mode" value={mode} class="btn-primary picker-start" disabled={!decks}>
        {fmt(labels.startMode, { n: prefs.size })}
      </button>
    </div>
  );

  if (inline) {
    return (
      <div class="picker">
        {body}
        <div class="picker-foot">{start}</div>
      </div>
    );
  }
  return (
    <Sheet open={open} onClose={() => setOpen(false)} title={labels.title} closeLabel={labels.close} footer={start}>
      {body}
    </Sheet>
  );
}
