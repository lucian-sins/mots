import { useEffect, useRef, useState } from "preact/hooks";
import { withArticle } from "../lib/articles";
import { genderLabel, type ArticleMode, type Gender, type Lang } from "../lib/lang";

interface Intervals {
  again: string;
  hard: string;
  good: string;
  easy: string;
}

interface StudyCard {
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
  isNew: boolean;
  intervals: Intervals;
}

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

function stripLeadingArticle(text: string): string {
  return text.replace(/^(el|la|los|las|un|una|le|les|une|l'|des|du)\s*/, "");
}

function typedCorrect(typed: string, card: StudyCard): boolean {
  const t = normalizeForCompare(typed);
  if (!t) return false;
  const candidates = [
    normalizeForCompare(card.answer),
    normalizeForCompare(
      withArticle(card.answer, card.targetLang, card.targetGender, card.articleMode),
    ),
  ];
  return candidates.some(
    (candidate) =>
      candidate === t || stripLeadingArticle(candidate) === stripLeadingArticle(t),
  );
}

function speak(text: string, lang: Lang): void {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === "es" ? "es-ES" : "fr-FR";
    utterance.rate = 0.92;
    const voices = synth.getVoices();
    const match = voices.find((voice) =>
      voice.lang.toLowerCase().startsWith(lang === "es" ? "es" : "fr"),
    );
    if (match) utterance.voice = match;
    synth.speak(utterance);
  } catch {
    // speech synthesis unavailable — audio is a nice-to-have
  }
}

const CONFETTI = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 41) % 100,
  delay: (i % 6) * 0.12,
  color: ["#c4553d", "#5f7a61", "#d9a441", "#1e1b16"][i % 4],
}));

interface Props {
  deckId?: string;
  title?: string;
}

export default function StudySession({ deckId = "", title = "Study" }: Props) {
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
          `/api/study/queue${deckId ? `?deck=${encodeURIComponent(deckId)}` : ""}`,
        );
        const data = (await response.json()) as { cards?: StudyCard[]; error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error ?? "Could not load your study queue.");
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
          setError("Could not load your study queue — check your connection.");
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
      withArticle(card.answer, card.targetLang, card.targetGender, card.articleMode),
      card.targetLang,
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: card.id, rating: RATING[kind], durationMs }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setActionError(data.error ?? "Could not save the review.");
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
      setActionError("Could not save the review — check your connection and try again.");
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

  if (phase === "loading") {
    return (
      <div class="w-full rounded-card border border-line bg-white/70 p-10 text-center text-ink-soft shadow-card">
        Loading your study queue…
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div class="w-full rounded-card border border-terracotta/30 bg-terracotta/5 p-8 text-center shadow-card">
        <p class="font-display text-2xl">Could not start the session</p>
        <p class="mt-2 text-sm text-terracotta-deep">{error}</p>
        <a class="btn-ghost btn-sm mt-5" href={deckId ? `/app/decks/${deckId}` : "/app"}>
          Go back
        </a>
      </div>
    );
  }

  if (phase === "empty") {
    return (
      <div class="w-full rounded-card border border-line bg-white/70 p-10 text-center shadow-card">
        <p class="font-display text-3xl">All caught up</p>
        <p class="mx-auto mt-2 max-w-md text-sm text-ink-soft">
          No cards are due right now. New cards are limited per day (default 20) — you can
          raise that limit in the deck settings, or come back when the next reviews are due.
        </p>
        <a class="btn-primary mt-6" href={deckId ? `/app/decks/${deckId}` : "/app"}>
          {deckId ? "Back to deck" : "Back to decks"}
        </a>
      </div>
    );
  }

  if (phase === "summary") {
    const total = counts.again + counts.hard + counts.good + counts.easy;
    return (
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
            Session complete
          </p>
          <h2 class="mt-2 font-display text-4xl tracking-tight">
            {total} review{total === 1 ? "" : "s"} done
          </h2>
          <p class="mt-2 text-sm text-ink-soft">
            in {elapsedSeconds}s · {title}
          </p>
          <div class="mx-auto mt-8 grid max-w-md grid-cols-4 gap-2 text-sm">
            {GRADE_ORDER.map((kind) => (
              <div key={kind} class="rounded-xl border border-line bg-paper/60 px-2 py-3">
                <p class="font-display text-2xl">{counts[kind]}</p>
                <p class="capitalize text-xs text-ink-soft">{kind}</p>
              </div>
            ))}
          </div>
          <p class="mt-6 text-sm text-ink-soft">
            {counts.again === 0
              ? "Flawless session — keep the streak going."
              : "Every “again” is a card you will see sooner. That is how it sticks."}
          </p>
          <div class="mt-8 flex flex-wrap justify-center gap-3">
            <a class="btn-primary" href={deckId ? `/app/decks/${deckId}` : "/app"}>
              {deckId ? "Back to deck" : "Back to decks"}
            </a>
            <a class="btn-ghost" href="/app/stats">
              View stats
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!card) return null;

  const frontText = withArticle(card.text, card.sourceLang, card.sourceGender, card.articleMode);
  const answerText = withArticle(
    card.answer,
    card.targetLang,
    card.targetGender,
    card.articleMode,
  );
  const progress = Math.round((index / queue.length) * 100);

  return (
    <div class="w-full">
      <div class="mb-3 flex items-center justify-between text-sm text-ink-soft">
        <span>
          {title} · card {index + 1} of {queue.length}
        </span>
        <span class="flex items-center gap-2 text-xs">
          <span class="rounded-full bg-terracotta/10 px-2 py-0.5 text-terracotta-deep">
            again {counts.again}
          </span>
          <span class="rounded-full bg-sage/10 px-2 py-0.5 text-sage-deep">
            good {counts.good}
          </span>
        </span>
      </div>
      <div class="h-1.5 w-full overflow-hidden rounded-full bg-cream">
        <div
          class="h-full rounded-full bg-terracotta transition-[width] duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div class="flip-scene mt-6 h-80 sm:h-96">
        <div class={`flip-card h-full w-full ${revealed ? "is-flipped" : ""}`}>
          <div
            class="flip-face rounded-card border border-line bg-white/85 p-8 shadow-card"
            aria-hidden={revealed}
          >
            <p class="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              {card.isNew ? "New card" : "Review"} · {card.deckName}
            </p>
            <p class="mt-4 text-center font-display text-4xl leading-tight tracking-tight sm:text-5xl">
              {frontText}
            </p>
            <button
              type="button"
              class="btn-ghost btn-sm mt-5"
              onClick={() => speak(frontText, card.sourceLang)}
              aria-label="Play pronunciation"
            >
              🔊 Listen
            </button>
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
                  placeholder="Type the answer…"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellcheck={false}
                  aria-label="Type the answer"
                />
              </form>
            )}
            <p class="absolute bottom-5 text-xs text-ink-soft">
              Space or Enter to reveal answer
            </p>
          </div>

          <div
            class="flip-face flip-face-back rounded-card border border-line bg-white/90 p-8 shadow-card"
            aria-hidden={!revealed}
          >
            <p class="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              {frontText}
            </p>
            <p class="mt-3 text-center font-display text-4xl leading-tight tracking-tight text-sage-deep sm:text-5xl">
              {answerText}
            </p>
            {card.ipa && <p class="mt-2 font-ipa text-lg text-ink">{card.ipa}</p>}
            {card.targetGender && (
              <p class="mt-1 text-xs text-ink-soft">{genderLabel(card.targetGender)}</p>
            )}
            <button
              type="button"
              class="btn-ghost btn-sm mt-4"
              onClick={() => speak(answerText, card.targetLang)}
              aria-label="Play answer pronunciation"
            >
              🔊 Listen
            </button>
            {card.typingMode && typeVerdict && (
              <p
                aria-live="polite"
                class={`mt-3 text-sm font-medium ${
                  typeVerdict === "correct" ? "text-sage-deep" : "text-terracotta-deep"
                }`}
              >
                {typeVerdict === "correct"
                  ? "Correct!"
                  : `You typed “${typed.slice(0, 60)}”`}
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

      {!revealed ? (
        <button class="btn-primary mt-6 w-full" type="button" onClick={reveal}>
          Show answer
        </button>
      ) : (
        <div class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {GRADE_ORDER.map((kind, i) => (
            <button
              key={kind}
              type="button"
              class={`grade-btn grade-${kind}`}
              onClick={() => void grade(kind)}
              disabled={busy}
            >
              <span class="grade-key">{i + 1}</span>
              <span class="capitalize">{kind}</span>
              <span class="grade-interval">{card.intervals[kind]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
