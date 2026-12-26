import { play, prepare, stopSpeaking } from "../lib/speech";
import AudioButton from "./AudioButton";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { sideArticle, spokenSide } from "../lib/articles";
import { holdAudio } from "../lib/audio-engine";
import { comesBackIn, nextFirst, settle } from "../lib/learn-again";
import { pageSettled } from "../lib/go";
import { applyMotionAttr, readFx } from "../lib/motion";
import { CARD_SPARKS, SPARK_COLORS, burst, confetti, dealTile, shake } from "../lib/moves";
import { buzz, sfx } from "../lib/sfx";
import { FANFARE_CHORD_MS, FLIP_LAND_MS, PAIR_LAND_MS, SUMMARY_CHORD_MS, SUMMARY_TILES_MS, VERDICT_MS, WORD_AFTER_MS } from "../lib/timeline";
import { ArticleWord } from "./ArticleWord";
import { FalseFriend } from "./FalseFriend";
import { WordForms } from "./WordForms";
import type { Grammar } from "../lib/grammar";
import { type ArticleMode, type Gender, type Lang, type LearntLang, learntOf } from "../lib/lang";
import { type Dict, fmt } from "../i18n";
import { type PastCard, useLookBack } from "./play/look-back";
import { SessionBar, SessionEyebrow } from "./play/SessionBar";
import { CardTable, Deck, Table, useAfterRender } from "./play/table";
import type { DeckTileDeck } from "./DeckTile";

interface Intervals {
  again: string;
  hard: string;
  good: string;
  easy: string;
}

interface StudyCard {
  audioUrl?: string;
  id: string;
  deckId: string;
  deckName: string;
  mode: string;
  articleMode: ArticleMode;
  typingMode: boolean;
  sourceLang: Lang;
  targetLang: Lang;
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  pos: string;
  af: number;
  plural: string;
  /** What our word list knows about the word being learnt: the past of a verb. */
  grammar: Grammar | null;
  falseFriend: boolean;
  note: string;
  isNew: boolean;
  intervals: Intervals;
  /** Set on a card that comes back in this session: when it is due (Date.now()). */
  backAt?: number;
}

/** One side of the card for the article helper. */
const sideOf = (card: StudyCard, side: "text" | "answer") => {
  const front = side === "text";
  return {
    word: front ? card.text : card.answer,
    lang: front ? card.sourceLang : card.targetLang,
    gender: front ? card.sourceGender : card.targetGender,
    pos: card.pos,
    af: card.af,
  };
};

/** The word as said aloud: exactly the displayed form (l'homme, le héros), bare when it gets no article. */
const said = (card: StudyCard, side: "text" | "answer") =>
  card.articleMode === "none" ? sideArticle(sideOf(card, side), "none").word : spokenSide(sideOf(card, side), card.articleMode);

type GradeKey = "again" | "hard" | "good" | "easy";
type Phase = "opening" | "error" | "empty" | "study" | "summary";

const RATING: Record<GradeKey, number> = { again: 1, hard: 2, good: 3, easy: 4 };
const GRADE_ORDER: GradeKey[] = ["again", "hard", "good", "easy"];

function normalizeForCompare(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function stripLeadingArticle(text: string, lang: Lang): string {
  return text.replace(
    lang === "en"
      ? /^(?:the|an|a)\s+/i
      : lang === "pt"
        ? /^(?:os?|as?|uma?|uns|umas)\s+/i
        : /^(?:(?:el|la|los|las|un|una|le|les|une|des|du)\s+|l'\s*)/i,
    "",
  );
}

function typedCorrect(typed: string, card: StudyCard): boolean {
  const t = normalizeForCompare(typed);
  if (!t) return false;
  const candidates = [
    normalizeForCompare(card.answer),
    normalizeForCompare(
      said(card, "answer"),
    ),
  ];
  return candidates.some(
    (candidate) =>
      candidate === t ||
      stripLeadingArticle(candidate, card.targetLang) === stripLeadingArticle(t, card.targetLang),
  );
}

/** The language being learnt. */
const learntIn = (card: StudyCard): LearntLang => learntOf(card.sourceLang, card.targetLang);
/** The side in that language: the only one that is ever said aloud, whichever way the deck goes. */
const learntSide = (card: StudyCard): "text" | "answer" => (card.sourceLang === learntIn(card) ? "text" : "answer");

/** The front and the back of a card, as they are read. */
function CardWord({ card, side, t }: { card: StudyCard; side: "text" | "answer"; t: Props["labels"] }) {
  const shown = sideOf(card, side);
  return <ArticleWord word={shown.word} lang={shown.lang} gender={shown.gender} pos={card.pos} af={card.af} mode={card.articleMode} labels={t.gender} />;
}

function Listen({ card, saying, t }: { card: StudyCard; saying: boolean; t: Props["labels"] }) {
  const word = said(card, learntSide(card));
  return (
    <AudioButton
      base="btn-ghost btn-sm"
      class="mt-5 inline-flex items-center gap-2"
      src={card.audioUrl ?? ""}
      text={word}
      lang={learntIn(card)}
      word={word}
      size={18}
      active={saying}
    >
      {t.listen}
    </AudioButton>
  );
}

interface BackProps {
  card: StudyCard;
  t: Props["labels"];
  saying: boolean;
  typed: string;
  verdict: "correct" | "wrong" | null;
  /** How it was graded (an earlier card). */
  grade?: GradeKey;
}

/** An English word with all that belongs to it, whichever side was asked: to go, its sound, ir, went and gone. */
function EnglishWord({ card, t, saying }: Pick<BackProps, "card" | "t" | "saying">) {
  const word = said(card, learntSide(card));
  return (
    <>
      <p class="game-prompt">
        <CardWord card={card} side={learntSide(card)} t={t} />
      </p>
      <p class="word-say">
        <AudioButton src={card.audioUrl ?? ""} text={word} lang="en" word={word} active={saying} />
        {card.ipa && <span class="font-ipa">{card.ipa}</span>}
      </p>
      <p class="word-means">
        <CardWord card={card} side={learntSide(card) === "text" ? "answer" : "text"} t={t} />
      </p>
      <WordForms plural={card.plural} verb={card.grammar?.verb} labels={t.forms} />
    </>
  );
}

/**
 * An English or Portuguese word that is easily taken for another one: under its solved card, and on it (`is-inside`) where the
 * four buttons leave no room below. The style sheet shows one of the two.
 */
const warningOf = (card: StudyCard, t: Props["labels"], cls = "") =>
  learntIn(card) !== "fr" && card.falseFriend && card.note ? <FalseFriend class={cls} note={card.note} label={t.falseFriend} /> : null;

/** The solved side of a card: in play, before it is graded, and later when it is looked at again. */
function CardBack({ card, t, saying, typed, verdict, grade }: BackProps) {
  return (
    <div class="game-card">
      {grade && <p class={`past-grade is-${grade}`}>{t.grades[grade]}</p>}
      {learntIn(card) === "en" ? (
        <EnglishWord card={card} t={t} saying={saying} />
      ) : (
        <>
          <p class="game-eyebrow">
            <CardWord card={card} side="text" t={t} />
            {card.ipa && learntSide(card) === "text" && <span class="ml-2 font-ipa">{card.ipa}</span>}
          </p>
          <p class="mt-3 text-center font-display text-4xl leading-tight tracking-tight text-sage-deep sm:text-5xl">
            <CardWord card={card} side="answer" t={t} />
          </p>
          {card.ipa && learntSide(card) === "answer" && <p class="mt-2 font-ipa text-lg text-ink">{card.ipa}</p>}
          {card.targetGender && sideArticle(sideOf(card, "answer"), "definite").gender !== "" && (
            <p class={`mt-1 gender-chip g-${card.targetGender}`}>{t.gender[card.targetGender]}</p>
          )}
          <Listen card={card} saying={saying} t={t} />
        </>
      )}
      {card.typingMode && verdict && (
        <p aria-live="polite" class={`mt-3 text-sm font-medium ${verdict === "correct" ? "text-sage-deep" : "text-terracotta-deep"}`}>
          {verdict === "correct" ? t.correct : fmt(t.youTyped, { typed: typed.slice(0, 60) })}
        </p>
      )}
      {warningOf(card, t, "is-inside")}
    </div>
  );
}

interface Props {
  deckId?: string;
  title?: string;
  tile?: DeckTileDeck;
  /** Where ✕ and the end-of-session buttons go (always the same place). */
  exitHref: string;
  labels: Dict["study"] & Pick<Dict, "gender" | "forms"> & { shuffling: string; falseFriend: string };
  shell: Dict["shell"];
}

type Loaded = { kind: "cards"; cards: StudyCard[] } | { kind: "empty" } | { kind: "error"; message: string };

export default function StudySession({ deckId = "", title = "", tile, exitHref, labels: t, shell }: Props) {
  const [phase, setPhase] = useState<Phase>("opening");
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [queue, setQueue] = useState<StudyCard[]>([]);
  const [index, setIndex] = useState(0);
  /** `index` for answers that arrive from the server meanwhile. */
  const playing = useRef(0);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState("");
  const [typeVerdict, setTypeVerdict] = useState<"correct" | "wrong" | null>(null);
  const [counts, setCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 });
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [shuffling, setShuffling] = useState(false);
  const [saying, setSaying] = useState(false);
  /** The graded cards, to look back at. */
  const [solved, setSolved] = useState<PastCard[]>([]);
  const startedAt = useRef(0);
  const cardShownAt = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const table = useState(() => new Table())[0];
  const after = useAfterRender();
  /** When the summary began (performance.now()). */
  const endedAt = useRef(0);

  useEffect(() => {
    applyMotionAttr();
    const release = holdAudio();
    return () => {
      release();
      table.leave();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      const loading = load();
      await pageSettled();
      if (live) await table.shuffle(loading, () => live, setShuffling);
      const result = await loading;
      if (!live) return;
      after(table.draw(table.begin()));
      if (result.kind === "error") setError(result.message);
      if (result.kind === "cards") {
        setQueue(result.cards);
        setIndex(0);
        startedAt.current = Date.now();
        cardShownAt.current = look.now();
      }
      setPhase(result.kind === "cards" ? "study" : result.kind);
    })();
    return () => {
      live = false;
    };
  }, []);

  // The next words are fetched ahead: each is ready when it is to be said.
  useEffect(() => {
    prepare(
      queue.slice(index, index + 3).map((next) => ({ text: said(next, learntSide(next)), lang: learntIn(next), src: next.audioUrl ?? "" })),
    );
  }, [queue, index]);

  async function load(): Promise<Loaded> {
    try {
      const response = await fetch(
        `/api/study/queue?mode=flip${deckId ? `&deck=${encodeURIComponent(deckId)}` : ""}`,
      );
      const data = (await response.json()) as { cards?: StudyCard[]; error?: string };
      if (!response.ok) return { kind: "error", message: data.error ?? t.loadFailed };
      const cards = data.cards ?? [];
      return cards.length > 0 ? { kind: "cards", cards } : { kind: "empty" };
    } catch {
      return { kind: "error", message: t.loadFailedNetwork };
    }
  }

  const card = phase === "study" ? queue[index] : undefined;
  const look = useLookBack({
    table,
    solved,
    asked: revealed ? "" : (card?.id ?? ""),
    closed: !card,
    labels: { previous: shell.previousCard, next: shell.nextCard },
  });

  /** The card whose word was already heard. */
  const heard = useRef("");

  function sayWord(of: StudyCard, at: number) {
    if (!readFx().voice) return;
    void play(of.audioUrl ?? "", said(of, learntSide(of)), learntIn(of), "word", {
      at,
      auto: true,
      onStart: () => {
        heard.current = of.id;
        setSaying(true);
      },
    }).finally(() => setSaying(false));
  }

  // The word being learnt on the front: said as the card is dealt. (On the back it would give the answer away.)
  useEffect(() => {
    heard.current = "";
    if (card && learntSide(card) === "text") sayWord(card, performance.now() + FLIP_LAND_MS + 70);
  }, [phase, index]);

  function reveal() {
    if (!card || revealed) return;
    const at = table.begin();
    const turned = table.turn(at);
    let react: () => void = () => undefined;
    setRevealed(true);
    let sayAt = at + FLIP_LAND_MS + 70;
    if (card.typingMode) {
      const right = typedCorrect(typed, card);
      setTypeVerdict(right ? "correct" : "wrong");
      if (typed.trim()) {
        // Heard and seen as the answer comes into view; the word follows.
        const seen = at + VERDICT_MS;
        if (right) sfx.correct(seen);
        else sfx.wrong(seen);
        buzz(right ? "right" : "wrong", seen);
        react = () => {
          const { place } = table;
          if (right) burst(place, SPARK_COLORS, { at: seen, count: CARD_SPARKS });
          else shake(place, seen);
        };
        sayAt = Math.max(sayAt, seen + WORD_AFTER_MS);
      }
    }
    after(() => {
      react();
      turned();
    });
    // It has been said already on the front, unless the card was turned over before that.
    if (heard.current !== card.id) sayWord(card, sayAt);
  }

  function grade(kind: GradeKey) {
    if (!card || !revealed) return;
    const at = table.begin();
    save(card.id, RATING[kind], look.now() - cardShownAt.current);
    setCounts((previous) => ({ ...previous, [kind]: previous[kind] + 1 }));
    const face = (saying: boolean) => <CardBack card={card} t={t} saying={saying} typed={typed} verdict={typeVerdict} grade={kind} />;
    setSolved((all) => [...all, { n: index + 1, ids: [card.id], face, below: warningOf(card, t), word: { src: card.audioUrl ?? "", text: said(card, learntSide(card)), lang: learntIn(card) } }]);
    // Not known yet: back into the pile, to be asked again before the session ends (as in Anki).
    const back = comesBackIn(card.intervals[kind]);
    const rest = queue.slice(index + 1);
    if (back !== null) rest.push({ ...card, isNew: false, backAt: Date.now() + back });
    after(table.next(at, back !== null));
    setRevealed(false);
    setTyped("");
    setTypeVerdict(null);
    if (rest.length === 0) {
      endedAt.current = at;
      setElapsedSeconds(Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)));
      setPhase("summary");
    } else {
      setQueue([...queue.slice(0, index + 1), ...nextFirst(rest, Date.now())]);
      playing.current = index + 1;
      setIndex(index + 1);
      cardShownAt.current = look.now();
    }
  }

  // The next card does not wait for the last answer to be stored. Answers go out in order, each
  // with its own key, so one that failed can be sent again with the next one without counting twice.
  const unsaved = useRef<{ key: string; body: string }[]>([]);
  const sending = useRef<Promise<void>>(Promise.resolve());

  function save(cardId: string, rating: number, durationMs: number) {
    unsaved.current.push({ key: crypto.randomUUID(), body: JSON.stringify({ cardId, rating, durationMs }) });
    sending.current = sending.current.then(sendUnsaved);
  }

  async function sendUnsaved() {
    while (unsaved.current.length > 0) {
      const { key, body } = unsaved.current[0];
      try {
        const response = await fetch("/api/study/review", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": key },
          body,
        });
        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          setActionError(data.error ?? t.saveFailed);
          // Refused for good (a deleted card): the others still have to go out.
          if (response.status >= 500 || response.status === 429) return;
          unsaved.current.shift();
          continue;
        }
        // A card that comes back shows the times it has now. (An answer kept offline brings none.)
        const { intervals, due } = (await response.json().catch(() => ({}))) as { intervals?: Intervals; due?: string };
        const id = (JSON.parse(body) as { cardId: string }).cardId;
        if (intervals && due) setQueue((all) => settle(all, playing.current, id, { intervals, due: Date.parse(due) }, Date.now()));
      } catch {
        return setActionError(t.saveFailedNetwork);
      }
      unsaved.current.shift();
      setActionError("");
    }
  }

  useEffect(() => {
    if (phase !== "study" || !card) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const inField =
        !!target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (inField) return; // Enter submits the typing form
      if (!revealed) {
        if (event.code === "Space" || event.code === "Enter") {
          event.preventDefault();
          reveal();
        }
        return;
      }
      const kind = GRADE_ORDER[Number(event.key) - 1];
      if (!kind) return;
      event.preventDefault();
      grade(kind);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, card, revealed, typed, index, queue.length]);

  /** A message on the table (nothing to study, something went wrong) and the way out. */
  const message = (children: preact.ComponentChildren, leave: string) => (
    <div class="game-stage">
      <div class="card-place">
        <div class="game-card">{children}</div>
      </div>
      <div class="session-controls">
        <a class="btn-primary" href={exitHref}>
          {leave}
        </a>
      </div>
    </div>
  );

  let stage: preact.ComponentChildren = null;
  if (phase === "opening") {
    stage = <Deck label={t.shuffling} shuffling={shuffling} onSkip={table.skip} />;
  } else if (phase === "error") {
    stage = message(
      <>
        <p class="font-display text-2xl">{t.startFailed}</p>
        <p class="mt-2 text-sm text-terracotta-deep">{error}</p>
      </>,
      t.goBack,
    );
  } else if (phase === "empty") {
    stage = message(
      <>
        <p class="font-display text-3xl">{t.caughtUp}</p>
        <p class="mx-auto mt-2 max-w-md text-sm text-ink-soft">{t.caughtUpHint}</p>
      </>,
      shell.done,
    );
  } else if (phase === "summary") {
    stage = <SessionSummary at={endedAt.current} counts={counts} seconds={elapsedSeconds} title={title} exitHref={exitHref} t={t} shell={shell} />;
  } else if (card) {
    const listen = <Listen card={card} saying={saying} t={t} />;
    stage = (
      <div key={`${card.id}-${revealed}`} class="game-stage">
        <div class="card-place">
          {!revealed ? (
            <div
              class="game-card is-turnable"
              onClick={(event) => {
                if (!(event.target as Element).closest("button, input, a")) reveal();
              }}
            >
              <p class="game-eyebrow">
                {card.isNew ? t.newCard : t.review} · {card.deckName}
              </p>
              <p class="mt-4 text-center font-display text-4xl leading-tight tracking-tight sm:text-5xl">
                <CardWord card={card} side="text" t={t} />
              </p>
              {learntSide(card) === "text" && listen}
              {card.typingMode && (
                <form
                  class="mt-5 w-full max-w-sm"
                  onSubmit={(event) => {
                    event.preventDefault();
                    reveal();
                  }}
                >
                  <input
                    ref={inputRef}
                    class="input text-center"
                    value={typed}
                    onInput={(event) =>
                      setTyped((event.currentTarget as HTMLInputElement).value)
                    }
                    placeholder={t.typePlaceholder}
                    lang={card.targetLang}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellcheck={false}
                    aria-label={t.typeLabel}
                  />
                </form>
              )}
              <p class="key-hint absolute bottom-5 text-xs text-ink-soft">{t.revealHint}</p>
            </div>
          ) : (
            <CardBack card={card} t={t} saying={saying} typed={typed} verdict={typeVerdict} />
          )}
        </div>
        {revealed && warningOf(card, t)}
        <div class="session-controls">
          {!revealed ? (
            <button class="btn-primary w-full" type="button" onClick={reveal}>
              {t.showAnswer}
            </button>
          ) : (
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {GRADE_ORDER.map((kind, i) => (
                <button key={kind} type="button" class={`grade-btn grade-${kind}`} style={{ "--i": i }} onClick={() => grade(kind)}>
                  <span class="grade-key">{i + 1}</span>
                  <span>{t.grades[kind]}</span>
                  <span class="grade-interval">{card.intervals[kind]}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const progress = phase === "summary" ? 100 : queue.length > 0 ? Math.round((index / queue.length) * 100) : 0;
  return (
    <div class="session">
      <SessionBar
        exitHref={exitHref}
        exitLabel={shell.exitSession}
        progress={phase === "error" || phase === "empty" ? undefined : progress}
        progressLabel={shell.progress}
        xpTemplate={shell.xp}
      />
      {(phase === "opening" || phase === "study") && (
        <SessionEyebrow
          tile={tile}
          title={title}
          place={card && fmt(shell.cardOf, { i: look.n || index + 1, n: queue.length })}
          back={look.open ? look.back : undefined}
          backLabel={shell.lookBack}
        />
      )}
      <CardTable table={table} pile={card ? queue.length - index - 1 : 0} look={look}>
        {stage}
      </CardTable>
      {actionError && (
        <p
          role="alert"
          class="mt-4 rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-2 text-sm text-terracotta-deep"
        >
          {actionError}
        </p>
      )}
    </div>
  );
}

const CONFETTI = ["#c4553d", "#5f7a61", "#d9a441", "#1e1b16"];

/** The end of the session: the results are dealt onto the card, then the tune, with the same clock as a round's. */
function SessionSummary({
  at,
  counts,
  seconds,
  title,
  exitHref,
  t,
  shell,
}: Pick<Props, "exitHref" | "shell"> & { at: number; counts: Record<GradeKey, number>; seconds: number; title: string; t: Props["labels"] }) {
  const total = counts.again + counts.hard + counts.good + counts.easy;
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const chord = at + SUMMARY_CHORD_MS;
    const tiles = place.current?.querySelectorAll(".stat-tile") ?? [];
    const sounds = [...tiles].map((tile, i) => {
      const lands = at + SUMMARY_TILES_MS[0] + i * (SUMMARY_TILES_MS[1] - SUMMARY_TILES_MS[0]);
      dealTile(tile, lands - PAIR_LAND_MS, (i - 1.5) * 4);
      return sfx.deal(lands, i);
    });
    sounds.push(sfx.fanfare(chord - FANFARE_CHORD_MS));
    buzz("big", chord);
    confetti(CONFETTI, chord, 34);
    return () => sounds.forEach((sound) => sound?.stop(120));
  }, []);
  return (
    <div class="game-stage is-summary">
      <div class="card-place" ref={place}>
        <div class="game-card">
          <p class="game-eyebrow">{t.complete}</p>
          <h2 class="mt-2 font-display text-4xl tracking-tight">
            {total === 1 ? t.reviewsDoneOne : fmt(t.reviewsDone, { n: total })}
          </h2>
          <p class="mt-2 text-sm text-ink-soft">
            {fmt(t.inSeconds, { s: seconds, title })}
          </p>
          <div class="mx-auto mt-8 grid w-full max-w-md grid-cols-4 gap-2 text-sm">
            {GRADE_ORDER.map((kind) => (
              <div key={kind} class="stat-tile">
                <p class="font-display text-2xl">{counts[kind]}</p>
                <p class="text-xs text-ink-soft">{t.grades[kind]}</p>
              </div>
            ))}
          </div>
          <p class="mt-6 text-sm text-ink-soft">
            {counts.again === 0
              ? t.flawless
              : t.againHint}
          </p>
        </div>
      </div>
      <div class="session-controls">
        <div class="session-controls-row is-even">
          <a class="btn-ghost" href="/app/stats">
            {t.viewStats}
          </a>
          <a class="btn-primary" href={exitHref}>
            {shell.done}
          </a>
        </div>
      </div>
    </div>
  );
}
