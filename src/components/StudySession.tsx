import { play } from "../lib/speech";
import AudioButton from "./AudioButton";
import { useEffect, useRef, useState } from "preact/hooks";
import { sideArticle, spokenSide } from "../lib/articles";
import { ArticleWord } from "./ArticleWord";
import { type ArticleMode, type Gender, type Lang } from "../lib/lang";
import { type Dict, fmt } from "../i18n";
import { SessionBar, SessionEyebrow } from "./play/SessionBar";
import type { DeckTileDeck } from "./DeckTile";

interface Intervals {
  again: string;
  hard: string;
  good: string;
  easy: string;
}

interface StudyCard {
  audioUrl?: string;
  audioUrlEs?: string;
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
  isNew: boolean;
  intervals: Intervals;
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
type Phase = "loading" | "error" | "empty" | "study" | "summary";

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
      : /^(?:el|la|los|las|un|una|le|les|une|l'|des|du)\s*/i,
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

/** A native recording of that side's word when the card has one; otherwise the browser voice. */
function speak(text: string, lang: Lang, audioUrl = ""): void {
  void play(audioUrl, text, lang);
}

/** The recording of a card's word in `lang`, or "". */
const recordingFor = (card: { audioUrl?: string; audioUrlEs?: string }, lang: Lang): string =>
  (lang === "fr" ? card.audioUrl : card.audioUrlEs) ?? "";

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 41) % 100,
  delay: (i % 6) * 0.12,
  color: ["#c4553d", "#5f7a61", "#d9a441", "#1e1b16"][i % 4],
}));

interface Props {
  deckId?: string;
  title?: string;
  tile?: DeckTileDeck;
  /** Where ✕ and the end-of-session buttons go (always the same place). */
  exitHref: string;
  labels: Dict["study"] & { gender: Dict["gender"] };
  shell: Dict["shell"];
}

export default function StudySession({ deckId = "", title = "", tile, exitHref, labels: t, shell }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [queue, setQueue] = useState<StudyCard[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState("");
  const [typeVerdict, setTypeVerdict] = useState<"correct" | "wrong" | null>(null);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState({ again: 0, hard: 0, good: 0, easy: 0 });
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const startedAt = useRef(0);
  const cardShownAt = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(
          `/api/study/queue?mode=flip${deckId ? `&deck=${encodeURIComponent(deckId)}` : ""}`,
        );
        const data = (await response.json()) as { cards?: StudyCard[]; error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error ?? t.loadFailed);
          setPhase("error");
          return;
        }
        const cards = data.cards ?? [];
        if (cards.length === 0) {
          setPhase("empty");
          return;
        }
        setQueue(cards);
        setIndex(0);
        startedAt.current = Date.now();
        cardShownAt.current = Date.now();
        setPhase("study");
      } catch {
        if (!cancelled) {
          setError(t.loadFailedNetwork);
          setPhase("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const card = phase === "study" ? queue[index] : undefined;

  function reveal() {
    if (!card || revealed) return;
    setRevealed(true);
    if (card.typingMode) {
      setTypeVerdict(typedCorrect(typed, card) ? "correct" : "wrong");
    }
    speak(
      said(card, "answer"),
      card.targetLang,
      recordingFor(card, card.targetLang),
    );
  }

  async function grade(kind: GradeKey) {
    if (!card || busy) return;
    setBusy(true);
    setActionError("");
    const durationMs = Date.now() - cardShownAt.current;
    try {
      const response = await fetch("/api/study/review", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ cardId: card.id, rating: RATING[kind], durationMs }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setActionError(data.error ?? t.saveFailed);
        setBusy(false);
        return;
      }
      setCounts((previous) => ({ ...previous, [kind]: previous[kind] + 1 }));
      const nextIndex = index + 1;
      setRevealed(false);
      setTyped("");
      setTypeVerdict(null);
      if (nextIndex >= queue.length) {
        setElapsedSeconds(Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)));
        setPhase("summary");
      } else {
        setIndex(nextIndex);
        cardShownAt.current = Date.now();
      }
      setBusy(false);
    } catch {
      setActionError(t.saveFailedNetwork);
      setBusy(false);
    }
  }

  useEffect(() => {
    if (phase !== "study" || !card) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const inField =
        !!target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (!revealed) {
        if (inField) return; // Enter submits the typing form
        if (event.code === "Space" || event.code === "Enter") {
          event.preventDefault();
          reveal();
        }
        return;
      }
      if (busy || inField) return;
      if (event.key === "1") {
        event.preventDefault();
        void grade("again");
      } else if (event.key === "2") {
        event.preventDefault();
        void grade("hard");
      } else if (event.key === "3") {
        event.preventDefault();
        void grade("good");
      } else if (event.key === "4") {
        event.preventDefault();
        void grade("easy");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, card, revealed, busy, typed, index, queue.length]);

  const bar = (progress?: number) => (
    <SessionBar exitHref={exitHref} exitLabel={shell.exitSession} progress={progress} progressLabel={shell.progress} xpTemplate={shell.xp} />
  );

  if (phase === "loading") {
    return (
      <div class="session">
        {bar()}
        <div class="w-full rounded-card border border-line bg-white/70 p-10 text-center text-ink-soft shadow-card">
          {t.loading}
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div class="session">
        {bar()}
        <div class="w-full rounded-card border border-terracotta/30 bg-terracotta/5 p-8 text-center shadow-card">
          <p class="font-display text-2xl">{t.startFailed}</p>
          <p class="mt-2 text-sm text-terracotta-deep">{error}</p>
          <a class="btn-ghost btn-sm mt-5" href={exitHref}>
            {t.goBack}
          </a>
        </div>
      </div>
    );
  }

  if (phase === "empty") {
    return (
      <div class="session">
        {bar()}
        <div class="w-full rounded-card border border-line bg-white/70 p-10 text-center shadow-card">
          <p class="font-display text-3xl">{t.caughtUp}</p>
          <p class="mx-auto mt-2 max-w-md text-sm text-ink-soft">{t.caughtUpHint}</p>
          <a class="btn-primary mt-6" href={exitHref}>
            {shell.done}
          </a>
        </div>
      </div>
    );
  }

  if (phase === "summary") {
    const total = counts.again + counts.hard + counts.good + counts.easy;
    return (
      <div class="session">
      {bar()}
      <div class="relative w-full">
        {CONFETTI.map((piece, i) => (
          <span
            key={i}
            class="confetti-piece"
            style={{
              left: `${piece.left}%`,
              backgroundColor: piece.color,
              animationDelay: `${piece.delay}s`,
            }}
          />
        ))}
        <div class="rounded-card border border-line bg-white/80 p-10 text-center shadow-card">
          <p class="text-xs font-semibold tracking-wide text-ink-soft uppercase">
            {t.complete}
          </p>
          <h2 class="mt-2 font-display text-4xl tracking-tight">
            {total === 1 ? t.reviewsDoneOne : fmt(t.reviewsDone, { n: total })}
          </h2>
          <p class="mt-2 text-sm text-ink-soft">
            {fmt(t.inSeconds, { s: elapsedSeconds, title })}
          </p>
          <div class="mx-auto mt-8 grid max-w-md grid-cols-4 gap-2 text-sm">
            {GRADE_ORDER.map((kind) => (
              <div key={kind} class="rounded-xl border border-line bg-paper/60 px-2 py-3">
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
          <div class="mt-8 flex flex-wrap justify-center gap-3">
            <a class="btn-primary" href={exitHref}>
              {shell.done}
            </a>
            <a class="btn-ghost" href="/app/stats">
              {t.viewStats}
            </a>
          </div>
        </div>
      </div>
      </div>
    );
  }

  if (!card) return null;

  const frontText = said(card, "text");
  const answerText = said(card, "answer");
  const front = (
    <ArticleWord word={card.text} lang={card.sourceLang} gender={card.sourceGender} pos={card.pos} af={card.af} mode={card.articleMode} labels={t.gender} />
  );
  const answer = (
    <ArticleWord word={card.answer} lang={card.targetLang} gender={card.targetGender} pos={card.pos} af={card.af} mode={card.articleMode} labels={t.gender} />
  );
  const progress = Math.round((index / queue.length) * 100);

  return (
    <div class="session">
      {bar(progress)}
      <SessionEyebrow tile={tile} text={`${title} · ${fmt(shell.cardOf, { i: index + 1, n: queue.length })}`} />

      <div class="flip-scene h-80 sm:h-96">
        <div class={`flip-card h-full w-full ${revealed ? "is-flipped" : ""}`}>
          <div
            class="flip-face rounded-card border border-line bg-white/85 p-8 shadow-card"
            aria-hidden={revealed}
          >
            <p class="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              {card.isNew ? t.newCard : t.review} · {card.deckName}
            </p>
            <p class="mt-4 text-center font-display text-4xl leading-tight tracking-tight sm:text-5xl">
              {front}
            </p>
            <AudioButton
              base="btn-ghost btn-sm"
              class="mt-5 inline-flex items-center gap-2"
              src={recordingFor(card, card.sourceLang)}
              text={frontText}
              lang={card.sourceLang}
              word={frontText}
              size={18}
            >
              {t.listen.replace(/^🔊\s*/u, "")}
            </AudioButton>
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
            <p class="absolute bottom-5 text-xs text-ink-soft">
              {t.revealHint}
            </p>
          </div>

          <div
            class="flip-face flip-face-back rounded-card border border-line bg-white/90 p-8 shadow-card"
            aria-hidden={!revealed}
          >
            <p class="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              {front}
            </p>
            <p class="mt-3 text-center font-display text-4xl leading-tight tracking-tight text-sage-deep sm:text-5xl">
              {answer}
            </p>
            {card.ipa && <p class="mt-2 font-ipa text-lg text-ink">{card.ipa}</p>}
            {card.targetGender && sideArticle(sideOf(card, "answer"), "definite").gender !== "" && (
              <p class={`mt-1 gender-chip g-${card.targetGender}`}>{t.gender[card.targetGender]}</p>
            )}
            <AudioButton
              base="btn-ghost btn-sm"
              class="mt-4 inline-flex items-center gap-2"
              src={recordingFor(card, card.targetLang)}
              text={answerText}
              lang={card.targetLang}
              word={answerText}
              size={18}
            >
              {t.listen.replace(/^🔊\s*/u, "")}
            </AudioButton>
            {card.typingMode && typeVerdict && (
              <p
                aria-live="polite"
                class={`mt-3 text-sm font-medium ${
                  typeVerdict === "correct" ? "text-sage-deep" : "text-terracotta-deep"
                }`}
              >
                {typeVerdict === "correct"
                  ? t.correct
                  : fmt(t.youTyped, { typed: typed.slice(0, 60) })}
              </p>
            )}
          </div>
        </div>
      </div>

      {actionError && (
        <p
          role="alert"
          class="mt-4 rounded-xl border border-terracotta/30 bg-terracotta/10 px-4 py-2 text-sm text-terracotta-deep"
        >
          {actionError}
        </p>
      )}

      <div class="session-controls">
      {!revealed ? (
        <button class="btn-primary w-full" type="button" onClick={reveal}>
          {t.showAnswer}
        </button>
      ) : (
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {GRADE_ORDER.map((kind, i) => (
            <button
              key={kind}
              type="button"
              class={`grade-btn grade-${kind}`}
              onClick={() => void grade(kind)}
              disabled={busy}
            >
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
