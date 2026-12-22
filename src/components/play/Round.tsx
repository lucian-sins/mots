import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Dict } from "../../i18n";
import { fmt } from "../../i18n";
import { sideArticle, spokenSide } from "../../lib/articles";
import { PRONOUNS, type Person, type Tense, conjugate, withPronoun } from "../../lib/conjugate";
import { type CardGame, type GameMode, RECOGNITION, gameFor, seeded } from "../../lib/games";
import { genderHint } from "../../lib/gender-hints";
import { type Verdict, gradeAnswer, hasArticle } from "../../lib/grading";
import { takesNoArticle, typedForms } from "../../lib/answer-check";
import { answerAlternatives, yourAnswerLabel } from "../../lib/feedback-copy";
import type { ArticleMode, Gender, Lang } from "../../lib/lang";
import { deckColorFor, deckColorHex } from "../../lib/deck-colors";
import { applyMotionAttr, burst, flip, motionMode, pop, readFx, shake, shuffleStack } from "../../lib/motion";
import { sfx, setSfxEnabled, unlockAudio, whileSpeaking } from "../../lib/sfx";
import { micCaptureSupported, postAssess, probeAssess, startCapture } from "../../lib/mic-capture";
import { play as speechPlay, speakText as speechSay } from "../../lib/speech";
import { assessVerdict } from "../../lib/speech-assess";
import { ArticleWord } from "../ArticleWord";
import type { DeckTileDeck } from "../DeckTile";
import { Icon } from "../ui/icons";
import { tilt, useCountUp } from "./fx";
import AudioButtonBase from "../AudioButton";
import { SessionBar, SessionEyebrow } from "./SessionBar";

// Pronunciations: game sounds stay silent while one is playing.
const play = (...args: Parameters<typeof speechPlay>) => whileSpeaking(speechPlay(...args));
const speakText = (...args: Parameters<typeof speechSay>) => whileSpeaking(speechSay(...args));

/** Burst colours: the deck's own colour, sage and gold. Set by Round for the current deck. */
let fxColors = ["#4f9a63", "#e0a52b", "#c4553d"];
const sparkle = (el: Element | null | undefined, count = 14, power = 1) => burst(el, fxColors, count, power);

/** Sound of an answer; the combo chime climbs from x3. `combo` is the combo this answer makes. */
function verdictSound(verdict: Verdict, combo: number) {
  if (verdict === "wrong") sfx.wrong();
  else if (combo >= 3) sfx.combo(combo);
  else sfx.correct();
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface QueueCard {
  id: string;
  deckId: string;
  deckName: string;
  articleMode: "none" | "definite" | "indefinite";
  sourceLang: Lang;
  targetLang: Lang;
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  isNew: boolean;
  stability: number;
  pos: string;
  /** Article facts (articleFacts in articles.ts). */
  af: number;
  plural: string;
  femForm: string;
  exampleFr: string;
  exampleEs: string;
  audioUrl: string;
  audioUrlEs: string;
  falseFriend: boolean;
  note: string;
  mnemonic: string;
  distractors: string[];
  distractorsRev: string[];
}

type Labels = Dict["games"] & { gender: Dict["gender"] };

interface Item {
  card: QueueCard;
  game: CardGame;
  retry: boolean;
}

interface Answer {
  verdict: Verdict;
  typed: string;
  durationMs: number;
  errorKind?: string;
  /** The game already played the sound and burst when the answer was picked. */
  sounded?: boolean;
  /** "Practise" setting: the word was right but a noun's article was missing. */
  articleMissing?: boolean;
  /** The word was right but takes no article (dans), and one was typed. */
  noArticle?: boolean;
  /** The learner tapped "I was right": sent so the server accepts the claim as unverified. */
  override?: boolean;
  /** Pronunciation accuracy (0-100) from the cloud scorer in the speak game. */
  pron?: number;
}

type OnPick = (verdict: Verdict, el: Element | null) => void;

interface Props {
  sounds?: boolean;
  deckId?: string;
  mode: GameMode;
  size: number;
  cardIds?: string;
  /** Continue an unfinished session: cardIds lists the answered cards first, then the rest. */
  resume?: { id: string; cardIds: string[]; position: number; stats: Stats; startedAt: string };
  challengeId?: string;
  title: string;
  /** The deck's identity tile for the eyebrow (none for a mixed or challenge round). */
  tile?: DeckTileDeck;
  /** Where ✕ and the end-of-round buttons go (always the same place). */
  exitHref: string;
  labels: Labels;
  shell: Dict["shell"];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const frenchSide = (c: QueueCard) => {
  const isText = c.sourceLang === "fr";
  return {
    word: isText ? c.text : c.answer,
    lang: "fr" as Lang,
    gender: (isText ? c.sourceGender : c.targetGender) as Gender,
    other: isText ? c.answer : c.text,
    otherGender: (isText ? c.targetGender : c.sourceGender) as Gender,
  };
};

/** The non-French side (Spanish or English). */
const otherSide = (c: QueueCard) => {
  const isText = c.sourceLang !== "fr";
  return {
    word: isText ? c.text : c.answer,
    lang: (isText ? c.sourceLang : c.targetLang) as Lang,
    gender: (isText ? c.sourceGender : c.targetGender) as Gender,
  };
};

const audioFor = (c: QueueCard, lang: Lang): string => (lang === "fr" ? c.audioUrl : c.audioUrlEs);
const speechLocale = (lang: Lang): string => (lang === "en" ? "en-GB" : lang === "es" ? "es-ES" : "fr-FR");

/** One side of a card for the article helper (verified nouns only get an article). */
const sideOfCard = (c: QueueCard, word: string, lang: Lang, gender: Gender) => ({ word, lang, gender, pos: c.pos, af: c.af });

/** The word as the games show it: verified nouns with their article, everything else bare (or all bare when hidden). */
function sayWord(c: QueueCard, word: string, lang: Lang, gender: Gender, mode: ArticleMode = c.articleMode): string {
  const hidden = readFx().articles === "hide";
  return sideArticle(sideOfCard(c, word, lang, gender), hidden ? "none" : mode).full;
}

/** Same, for speech: exactly the displayed form (l'homme, le héros); "none" becomes the definite article so a noun is always said with one. */
const spoken = (c: QueueCard, word: string, lang: Lang, gender: Gender) =>
  readFx().articles === "hide"
    ? sideArticle(sideOfCard(c, word, lang, gender), "none").word
    : spokenSide(sideOfCard(c, word, lang, gender), c.articleMode === "none" ? "definite" : c.articleMode);

/** What a typed answer may be: bare or with the article; "Practise" asks nouns for the article. Verbs and the like never need one. */
function answersFor(c: QueueCard, word: string, lang: Lang, gender: Gender, speech = false) {
  const noArticle = takesNoArticle(c, lang);
  const mode = c.articleMode === "none" ? "definite" : c.articleMode;
  const full = sideArticle(sideOfCard(c, word, lang, gender), mode).full;
  if (full === word) return { accepted: typedForms(word, lang, false, gender, c.articleMode, false, c.af), require: false, noArticle };
  const practise = readFx().articles === "practice" && !speech;
  return { accepted: typedForms(word, lang, true, gender, c.articleMode, practise, c.af), require: practise, noArticle };
}

function shuffle<T>(items: T[], seed: string): T[] {
  return items
    .map((item, i) => ({ item, key: seeded(`${seed}:${i}:${String(item)}`) }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.item);
}

function playable(card: QueueCard) {
  const fr = frenchSide(card);
  return {
    id: card.id,
    isNew: card.isNew,
    stability: card.stability,
    frenchGender: fr.gender,
    french: fr.word,
    pos: card.pos,
    af: card.af,
    femForm: card.femForm,
    exampleFr: card.exampleFr,
  };
}

function blankOut(sentence: string, word: string): string {
  const index = sentence.toLowerCase().indexOf(word.toLowerCase());
  if (index === -1) return sentence;
  return `${sentence.slice(0, index)}______${sentence.slice(index + word.length)}`;
}

function conjugationTask(card: QueueCard) {
  const verb = frenchSide(card).word.toLowerCase();
  const r = seeded(card.id + new Date().toISOString().slice(0, 10));
  const person = Math.floor(r * 6) as Person;
  const tense: Tense = r > 0.5 ? "passe" : "present";
  const form = conjugate(verb, tense, person) ?? verb;
  return { verb, person, tense, form, full: withPronoun(person, form) };
}

/** Prompt and accepted answers of a typing game. */
function typingTask(item: Item, t: Labels) {
  const c = item.card;
  const fr = frenchSide(c);
  switch (item.game) {
    case "write":
      return {
        prompt: sayWord(c, c.text, c.sourceLang, c.sourceGender),
        promptLang: c.sourceLang,
        question: t.whichTranslation,
        ...answersFor(c, c.answer, c.targetLang, c.targetGender),
        answerLang: c.targetLang,
        solution: sayWord(c, c.answer, c.targetLang, c.targetGender),
      };
    case "write-rev":
      return {
        prompt: sayWord(c, c.answer, c.targetLang, c.targetGender),
        promptLang: c.targetLang,
        question:
          c.sourceLang === "fr" ? t.whichFrench : c.sourceLang === "en" ? t.whichEnglish : t.whichTranslation,
        ...answersFor(c, c.text, c.sourceLang, c.sourceGender),
        answerLang: c.sourceLang,
        solution: sayWord(c, c.text, c.sourceLang, c.sourceGender),
      };
    case "dictation":
      return {
        prompt: "",
        promptLang: "fr" as Lang,
        question: t.listenAndType,
        ...answersFor(c, fr.word, "fr", fr.gender),
        answerLang: "fr" as Lang,
        solution: sayWord(c, fr.word, "fr", fr.gender),
      };
    case "cloze":
      return {
        prompt: blankOut(c.exampleFr, fr.word),
        promptLang: "fr" as Lang,
        question: t.fillBlank,
        accepted: [fr.word],
        require: false,
        answerLang: "fr" as Lang,
        solution: fr.word,
        sub: c.exampleEs,
      };
    case "morph":
      return {
        prompt: fr.word,
        promptLang: "fr" as Lang,
        question: t.makeFeminine,
        accepted: [c.femForm],
        require: false,
        answerLang: "fr" as Lang,
        solution: c.femForm,
      };
    case "conjugation": {
      const task = conjugationTask(c);
      return {
        prompt: `${task.verb} · ${PRONOUNS[task.person]}`,
        promptLang: "fr" as Lang,
        question: `${t.conjugate} (${task.tense === "present" ? t.present : t.passe})`,
        accepted: [task.form, task.full],
        require: false,
        answerLang: "fr" as Lang,
        solution: task.full,
      };
    }
    default:
      return null;
  }
}

function newRoundId(): string {
  return crypto.randomUUID();
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

function AudioButton({ card, text, lang = "fr", src: own }: { card?: QueueCard; text: string; lang?: Lang; src?: string }) {
  const src = own ?? (card ? audioFor(card, lang) : "");
  return <AudioButtonBase src={src} text={text} lang={lang} word={text} play={play} />;
}

/** A card word in a prompt: the noun with its article, any other word bare. */
function GenderWord({ c, word, lang, gender, labels }: { c: QueueCard; word: string; lang: Lang; gender: Gender; labels: Dict["gender"] }) {
  const mode = readFx().articles === "hide" ? "none" : c.articleMode;
  return <ArticleWord word={word} lang={lang} gender={gender} pos={c.pos} af={c.af} mode={mode} labels={labels} />;
}

// ---------------------------------------------------------------------------
// Games
// ---------------------------------------------------------------------------

function TypingGame({ item, t, onAnswer }: { item: Item; t: Labels; onAnswer: (a: Answer) => void }) {
  const task = typingTask(item, t)! as ReturnType<typeof typingTask> & { noArticle?: boolean };
  const [typed, setTyped] = useState("");
  const started = useRef(Date.now());
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setTyped("");
    started.current = Date.now();
    input.current?.focus();
    if (item.game === "dictation") void play(audioFor(item.card, "fr"), frenchSide(item.card).word, "fr");
  }, [item]);

  function submit(event?: Event, giveUp = false) {
    event?.preventDefault();
    const verdict: Verdict = giveUp
      ? "wrong"
      : gradeAnswer(typed, task.accepted, task.require, task.answerLang, task.noArticle);
    const articleMissing =
      !giveUp && task.require && verdict === "almost" && !hasArticle(typed, task.answerLang);
    const noArticle = !giveUp && !!task.noArticle && verdict === "almost" && hasArticle(typed, task.answerLang);
    onAnswer({ verdict, typed: giveUp ? "" : typed, durationMs: Date.now() - started.current, articleMissing, noArticle });
  }

  return (
    <form class="game-stage" onSubmit={submit}>
    <div class="game-card card-deal">
      <p class="game-eyebrow">{task.question}</p>
      {item.game === "dictation" ? (
        <button type="button" class="big-audio" onClick={() => void play(audioFor(item.card, "fr"), frenchSide(item.card).word, "fr")}>
          <Icon name="volume" size={44} /> <span class="sr-only">{t.playAgain}</span>
        </button>
      ) : (
        <p class="game-prompt" lang={task.promptLang}>
          {task.prompt}
        </p>
      )}
      {"sub" in task && task.sub && <p class="mt-2 text-sm text-ink-soft" lang={otherSide(item.card).lang}>{task.sub}</p>}
      <div class="mt-6 flex w-full max-w-md flex-col gap-3">
        <input
          ref={input}
          class="input text-center text-lg"
          value={typed}
          lang={task.answerLang}
          onInput={(e) => setTyped((e.currentTarget as HTMLInputElement).value)}
          placeholder={
            task.answerLang === "fr"
              ? t.typeFrench
              : task.answerLang === "en"
                ? t.typeEnglish
                : t.typeAnswer
          }
          autoComplete="off"
          autoCapitalize="off"
          spellcheck={false}
          aria-label={t.typeAnswer}
        />
      </div>
    </div>
    <div class="session-controls session-controls-row">
      <button class="btn-ghost" type="button" onClick={() => submit(undefined, true)}>
        {t.dontKnow}
      </button>
      <button class="btn-primary" type="submit" disabled={!typed.trim()}>
        {t.check}
      </button>
    </div>
    </form>
  );
}

function ChoiceGame({ item, t, onAnswer, onPick }: { item: Item; t: Labels; onAnswer: (a: Answer) => void; onPick: OnPick }) {
  const c = item.card;
  const started = useRef(Date.now());
  const [picked, setPicked] = useState<string | null>(null);
  const options = useMemo(
    () => shuffle([c.answer, ...c.distractors].slice(0, 4), c.id),
    [c.id],
  );
  useEffect(() => {
    started.current = Date.now();
    setPicked(null);
  }, [item]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const n = Number(event.key);
      if (!picked && n >= 1 && n <= options.length) choose(options[n - 1]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function choose(option: string) {
    if (picked) return;
    setPicked(option);
    const verdict: Verdict = option === c.answer ? "correct" : "wrong";
    onPick(verdict, document.querySelector(`.choice-btn[data-i="${options.indexOf(option)}"]`));
    setTimeout(() => onAnswer({ verdict, typed: option, durationMs: Date.now() - started.current, sounded: true }), 450);
  }

  return (
    <div class="game-stage">
    <div class="game-card card-deal">
      <p class="game-eyebrow">{t.whichTranslation}</p>
      <p class="game-prompt" lang={c.sourceLang}>
        <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
      </p>
    </div>
    <div class="session-controls">
      <div class="grid w-full gap-2 sm:grid-cols-2">
        {options.map((option, i) => (
          <button
            key={option}
            type="button"
            class={`choice-btn ${picked && option === c.answer ? "is-right" : ""} ${picked === option && option !== c.answer ? "is-wrong" : ""}`}
            data-i={i}
            onClick={() => choose(option)}
            onPointerMove={tilt.onPointerMove}
            onPointerLeave={tilt.onPointerLeave}
            disabled={picked !== null}
            lang={c.targetLang}
          >
            <span class="choice-key">{i + 1}</span>
            {option}
          </button>
        ))}
      </div>
    </div>
    </div>
  );
}

function DiscoverGame({ item, t, onDone }: { item: Item; t: Labels; onDone: () => void }) {
  const c = item.card;
  const fr = frenchSide(c);
  const [guess, setGuess] = useState("");
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setShown(false);
    setGuess("");
  }, [item]);
  useEffect(() => {
    if (shown) void play(audioFor(c, "fr"), fr.word, "fr");
  }, [shown]);
  const promptIsFrench = c.sourceLang === "fr";
  return (
    <div class="game-stage">
    <div class="game-card card-deal">
      <p class="game-eyebrow">✨ {t.discover}</p>
      <p class="game-prompt" lang={c.sourceLang}>
        {shown || promptIsFrench ? (
          <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
        ) : (
          <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
        )}
      </p>
      {!shown ? (
        <label class="mt-6 block w-full max-w-md text-sm text-ink-soft">
          {t.guessPrompt}
          <input
            class="input mt-1.5 text-center"
            value={guess}
            onInput={(e) => setGuess((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setShown(true);
              }
            }}
            placeholder={t.guessPlaceholder}
            autoComplete="off"
            lang={c.targetLang}
          />
        </label>
      ) : (
        <div class="reveal-panel mt-5 w-full max-w-md text-center">
          <p class="font-display text-3xl text-sage-deep" lang={c.targetLang}>
            <GenderWord c={c} word={c.answer} lang={c.targetLang} gender={c.targetGender} labels={t.gender} />
          </p>
          {guess.trim() && gradeAnswer(guess, [c.answer], false, c.targetLang) !== "wrong" && <p class="mt-1 text-sm text-sage-deep">🎯 {t.correct}</p>}
          <div class="mt-3 flex items-center justify-center gap-2">
            <AudioButton card={c} text={spoken(c, fr.word, "fr", fr.gender)} lang="fr" />
            {c.ipa && <span class="font-ipa text-ink-soft">{c.ipa}</span>}
          </div>
          {c.exampleFr && (
            <p class="example mt-3 text-left" lang="fr">
              <em>{c.exampleFr}</em>
              <span class="block text-xs text-ink-soft" lang={otherSide(c).lang}>{c.exampleEs}</span>
            </p>
          )}
        </div>
      )}
    </div>
    <div class="session-controls">
      {!shown ? (
        <button class="btn-primary" type="button" onClick={() => setShown(true)}>
          {t.reveal}
        </button>
      ) : (
        <button class="btn-primary" type="button" onClick={onDone} autoFocus>
          {t.gotIt}
        </button>
      )}
    </div>
    </div>
  );
}

function GenderGame({ item, t, onAnswer, onPick }: { item: Item; t: Labels; onAnswer: (a: Answer) => void; onPick: OnPick }) {
  const fr = frenchSide(item.card);
  const started = useRef(Date.now());
  const [drag, setDrag] = useState(0);
  const [result, setResult] = useState<"" | "m" | "f">("");
  const origin = useRef<number | null>(null);
  useEffect(() => {
    started.current = Date.now();
    setResult("");
    setDrag(0);
  }, [item]);

  function choose(gender: "m" | "f") {
    if (result) return;
    setResult(gender);
    const verdict: Verdict = gender === fr.gender ? "correct" : "wrong";
    onPick(verdict, document.querySelector(".swipe-card"));
    setTimeout(
      () => onAnswer({ verdict, typed: gender === "m" ? "le" : "la", durationMs: Date.now() - started.current, errorKind: verdict === "wrong" ? "gender" : "", sounded: true }),
      380,
    );
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") choose("m");
      if (event.key === "ArrowRight") choose("f");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tint = drag < -20 ? "tint-m" : drag > 20 ? "tint-f" : "";
  return (
    <div class="game-stage">
    <div class="game-card card-deal">
      <p class="game-eyebrow">{t.genderTitle}</p>
      <div
        class={`swipe-card ${tint} ${result ? `fly-${result}` : ""}`}
        style={{ transform: result ? undefined : `translateX(${drag}px) rotate(${drag / 18}deg)` }}
        onPointerDown={(e) => {
          origin.current = e.clientX;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (origin.current !== null) setDrag(e.clientX - origin.current);
        }}
        onPointerUp={() => {
          if (drag < -80) choose("m");
          else if (drag > 80) choose("f");
          setDrag(0);
          origin.current = null;
        }}
      >
        <p class="game-prompt" lang="fr">
          {fr.word}
        </p>
        <p class="text-sm text-ink-soft">{fr.other}</p>
      </div>
    </div>
    <div class="session-controls">
      <div class="grid w-full grid-cols-2 gap-3">
        <button type="button" class="gender-btn g-m" onClick={() => choose("m")} disabled={!!result}>
          ← {t.genderLeft}
        </button>
        <button type="button" class="gender-btn g-f" onClick={() => choose("f")} disabled={!!result}>
          {t.genderRight} →
        </button>
      </div>
    </div>
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function SpeakGame({ item, t, onAnswer }: { item: Item; t: Labels; onAnswer: (a: Answer) => void }) {
  const c = item.card;
  const fr = frenchSide(c);
  const other = otherSide(c);
  // Speaking practice is always in French (the language being learned), whatever the other side is.
  const expected = {
    prompt: fr.other,
    promptLang: other.lang,
    word: fr.word,
    lang: "fr" as Lang,
    gender: fr.gender,
  };
  const [state, setState] = useState<"idle" | "listening" | "scoring">("idle");
  // Why listening did not work (denied microphone, nothing heard): said out loud, with typing as the way out.
  const [problem, setProblem] = useState<"" | "mic" | "silence" | "cloud">("");
  // Cloud scoring (Azure, through /api/speech/assess) works on iPhone home-screen apps where the
  // browser recognizer does not. "off" (not configured, over its cap, failed) keeps the browser one.
  const [cloud, setCloud] = useState<"unknown" | "on" | "off">(() => {
    try {
      const saved = typeof window !== "undefined" ? window.sessionStorage.getItem("mots:cloud-stt") : null;
      return saved === "on" || saved === "off" ? saved : "unknown";
    } catch {
      return "unknown";
    }
  });
  useEffect(() => {
    if (cloud !== "unknown" || !micCaptureSupported()) return;
    let live = true;
    void probeAssess().then((answer) => {
      if (!live || answer === "unknown") return;
      setCloud(answer);
      try {
        window.sessionStorage.setItem("mots:cloud-stt", answer);
      } catch {
        // best-effort
      }
    });
    return () => {
      live = false;
    };
  }, [cloud]);
  const useCloud = cloud === "on" && micCaptureSupported();
  const [typed, setTyped] = useState("");
  const heard = useRef(false);
  const started = useRef(Date.now());
  const Recognition =
    typeof window !== "undefined"
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : undefined;
  useEffect(() => {
    started.current = Date.now();
    setProblem("");
    setTyped("");
  }, [item]);
  function grade(alternatives: string[]) {
    const { accepted } = answersFor(item.card, expected.word, expected.lang, expected.gender, true);
    const best = alternatives.find((a) => gradeAnswer(a, accepted, false, expected.lang) !== "wrong");
    const said = best ?? alternatives[0] ?? "";
    const verdict: Verdict = best ? gradeAnswer(best, accepted, false, expected.lang) : "wrong";
    onAnswer({ verdict: verdict === "gender" ? "almost" : verdict, typed: said, durationMs: Date.now() - started.current });
  }
  function listenCloud() {
    setProblem("");
    setState("listening");
    const capture = startCapture();
    capture.result
      .then(async (wav) => {
        if (!wav) {
          setState("idle");
          return setProblem("silence");
        }
        setState("scoring");
        // The reference is what the card says aloud (l'homme, le héros), the same text the audio uses.
        const outcome = await postAssess(wav, spoken(item.card, expected.word, expected.lang, expected.gender));
        if (!outcome.ok) {
          // Not available any more: the next attempt uses the browser recognizer.
          if (outcome.reason === "unavailable") setCloud("off");
          setState("idle");
          return setProblem("cloud");
        }
        const { accepted } = answersFor(item.card, expected.word, expected.lang, expected.gender, true);
        const { verdict, heard } = assessVerdict(outcome.result, accepted, expected.lang);
        if (!heard) {
          setState("idle");
          return setProblem("silence");
        }
        onAnswer({
          verdict: verdict === "gender" ? "almost" : verdict,
          typed: heard,
          durationMs: Date.now() - started.current,
          pron: outcome.result.accuracy ?? undefined,
        });
      })
      .catch(() => {
        setState("idle");
        setProblem("mic");
      });
  }
  const typeInstead = (
    <form
      class="mt-4 flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (typed.trim()) grade([typed.trim()]);
      }}
    >
      <input
        class="input flex-1"
        value={typed}
        onInput={(event) => setTyped((event.target as HTMLInputElement).value)}
        placeholder={t.typeFrench}
        lang="fr"
        autocomplete="off"
        autocapitalize="off"
        aria-label={t.speakTypeInstead}
      />
      <button class="btn-primary" type="submit" disabled={!typed.trim()}>{t.check}</button>
    </form>
  );
  if (!Recognition && !useCloud) {
    return (
      <div class="game-stage">
        <div class="game-card">
          <p class="game-eyebrow">{t.speakTitle}</p>
          <p class="game-prompt" lang={expected.promptLang}>{expected.prompt}</p>
          <p class="mt-3 text-ink-soft" role="status">{t.speakUnsupported}</p>
          {typeInstead}
        </div>
        <div class="session-controls">
          <button class="btn-ghost" type="button" onClick={() => onAnswer({ verdict: "wrong", typed: "", durationMs: Date.now() - started.current })}>
            {t.dontKnow}
          </button>
        </div>
      </div>
    );
  }
  function listen() {
    setProblem("");
    heard.current = false;
    const recognizer = new (Recognition as new () => SpeechRecognitionLike)();
    recognizer.lang = speechLocale(expected.lang);
    recognizer.interimResults = false;
    recognizer.maxAlternatives = 3;
    recognizer.onresult = (event) => {
      heard.current = true;
      grade(Array.from(event.results[0] ?? []).map((r) => r.transcript));
    };
    recognizer.onerror = (event) => {
      setState("idle");
      const code = event?.error ?? "";
      setProblem(code === "no-speech" || code === "aborted" ? "silence" : "mic");
    };
    recognizer.onend = () => {
      setState("idle");
      if (!heard.current) setProblem((p) => p || "silence");
    };
    setState("listening");
    try {
      recognizer.start();
    } catch {
      setState("idle");
      setProblem("mic");
    }
  }
  return (
    <div class="game-stage">
      <div class="game-card card-deal">
        <p class="game-eyebrow">{t.speakTitle}</p>
        <p class="game-prompt" lang={expected.promptLang}>
          {expected.prompt}
        </p>
        <button type="button" class={`mic-btn ${state === "listening" ? "is-listening" : ""}`} onClick={useCloud ? listenCloud : listen} disabled={state !== "idle"}>
          🎙️ {state === "listening" ? t.speakListening : state === "scoring" ? t.speakScoring : t.speakStart}
        </button>
        {problem && (
          <div class="mt-3" role="alert">
            <p class="text-sm text-terracotta-deep">{problem === "mic" ? t.speakMicProblem : problem === "cloud" ? t.speakCloudProblem : t.speakNothingHeard}</p>
            {typeInstead}
          </div>
        )}
      </div>
      <div class="session-controls">
        <button class="btn-ghost" type="button" onClick={() => onAnswer({ verdict: "wrong", typed: "", durationMs: Date.now() - started.current })}>
          {t.dontKnow}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pairs (a whole board of 5 cards at once)
// ---------------------------------------------------------------------------

function PairsBoard({
  cards,
  t,
  onCard,
  onDone,
}: {
  cards: QueueCard[];
  t: Labels;
  onCard: (card: QueueCard, a: Answer) => void;
  onDone: () => void;
}) {
  const left = useMemo(() => shuffle(cards.map((c) => c.id), "L" + cards.map((c) => c.id).join()), [cards]);
  const right = useMemo(() => shuffle(cards.map((c) => c.id), "R" + cards.map((c) => c.id).join()), [cards]);
  const [selected, setSelected] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const misses = useRef(new Set<string>());
  const started = useRef(Date.now());
  const byId = new Map(cards.map((c) => [c.id, c]));

  // Tiles are dealt one by one (the CSS cascade): a slap for each.
  useEffect(() => {
    const timers = Array.from({ length: cards.length * 2 }, (_, n) => setTimeout(() => sfx.deal(n), n * 55));
    return () => timers.forEach(clearTimeout);
  }, []);

  function pickRight(id: string, el?: Element) {
    if (!selected || matched.includes(id)) return;
    if (id === selected) {
      const card = byId.get(id)!;
      sparkle(el, 10);
      setMatched((m) => [...m, id]);
      onCard(card, {
        verdict: misses.current.has(id) ? "almost" : "correct",
        typed: card.answer,
        durationMs: Date.now() - started.current,
      });
      setSelected(null);
      if (matched.length + 1 === cards.length) setTimeout(onDone, 700);
    } else {
      misses.current.add(selected);
      sfx.wrong();
      setWrong(id);
      setTimeout(() => setWrong(null), 400);
    }
  }

  return (
    <div class="game-card card-deal">
      <p class="game-eyebrow">{matched.length === cards.length ? `🎉 ${t.pairsDone}` : t.pairsTitle}</p>
      <div class="mt-4 grid w-full max-w-xl grid-cols-2 gap-3">
        <div class="space-y-2">
          {left.map((id) => {
            const c = byId.get(id)!;
            return (
              <button
                key={id}
                type="button"
                class={`pair-btn pair-deal ${selected === id ? "is-selected" : ""} ${matched.includes(id) ? "is-matched" : ""}`}
                style={{ "--i": left.indexOf(id) * 2 }}
                onPointerMove={tilt.onPointerMove}
                onPointerLeave={tilt.onPointerLeave}
                onClick={() => !matched.includes(id) && setSelected(id)}
                lang={c.sourceLang}
              >
                <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
              </button>
            );
          })}
        </div>
        <div class="space-y-2">
          {right.map((id) => {
            const c = byId.get(id)!;
            return (
              <button
                key={id}
                type="button"
                class={`pair-btn pair-deal ${matched.includes(id) ? "is-matched" : ""} ${wrong === id ? "shake" : ""}`}
                style={{ "--i": right.indexOf(id) * 2 + 1 }}
                onPointerMove={tilt.onPointerMove}
                onPointerLeave={tilt.onPointerLeave}
                onClick={(e) => pickRight(id, e.currentTarget)}
                lang={c.targetLang}
              >
                {c.answer}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Headphones mode
// ---------------------------------------------------------------------------

function AudioLoop({ items, t, onCard, onDone }: { items: Item[]; t: Labels; onCard: (c: QueueCard, a: Answer) => void; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<"question" | "answer">("question");
  const card = items[index]?.card;

  useEffect(() => {
    if (!running || !card) return;
    let cancelled = false;
    (async () => {
      setStage("question");
      const fr = frenchSide(card);
      const other = otherSide(card);
      await play(audioFor(card, "fr"), spoken(card, fr.word, "fr", fr.gender), "fr");
      await new Promise((r) => setTimeout(r, 3500));
      if (cancelled) return;
      setStage("answer");
      await speakText(spoken(card, other.word, other.lang, other.gender), other.lang);
    })();
    return () => {
      cancelled = true;
    };
  }, [running, index]);

  function grade(knew: boolean) {
    if (!card) return;
    onCard(card, { verdict: knew ? "correct" : "wrong", typed: "", durationMs: 0 });
    if (index + 1 >= items.length) onDone();
    else setIndex(index + 1);
  }

  useEffect(() => {
    const session = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession;
    if (!session || !card) return;
    session.metadata = new MediaMetadata({ title: `${index + 1}/${items.length}`, artist: "Mots" });
    session.setActionHandler("nexttrack", () => grade(true));
    session.setActionHandler("previoustrack", () => grade(false));
    session.setActionHandler("pause", () => setRunning(false));
    session.setActionHandler("play", () => setRunning(true));
  });

  if (!card) return null;
  const fr = frenchSide(card);
  return (
    <div class="game-stage">
    <div class="game-card card-deal">
      <p class="game-eyebrow">🎧 {t.audioTitle} · {index + 1}/{items.length}</p>
      <p class="text-sm text-ink-soft">{t.audioHint}</p>
      {stage === "answer" ? (
        <>
          <p class="game-prompt mt-4 animate-pop" lang="fr">{fr.word}</p>
          <p class="mt-2 text-xl text-sage-deep animate-pop" lang={otherSide(card).lang}>{fr.other}</p>
        </>
      ) : (
        // Audio only: the French word stays hidden until the answer is revealed.
        <p class="game-prompt mt-4" aria-live="polite">🎧 {running ? t.audioListening : t.audioPressStart}</p>
      )}
    </div>
    <div class="session-controls">
      <button class="btn-ghost" type="button" onClick={() => setRunning(!running)}>
        {running ? `⏸ ${t.audioPause}` : `▶ ${t.audioStart}`}
      </button>
      <div class="session-controls-row">
        <button class="btn-ghost" type="button" onClick={() => grade(false)}>{t.audioDidnt}</button>
        <button class="btn-primary" type="button" onClick={() => grade(true)}>{t.audioKnew}</button>
      </div>
    </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Feedback after an answer
// ---------------------------------------------------------------------------

function Feedback({
  item,
  answer,
  t,
  xp,
  combo,
  onNext,
  onOverride,
}: {
  item: Item;
  answer: Answer;
  t: Labels;
  xp: number;
  combo: number;
  onNext: () => void;
  onOverride: () => void;
}) {
  const c = item.card;
  const fr = frenchSide(c);
  const other = otherSide(c);
  const task = typingTask(item, t);
  const answerLang: Lang =
    item.game === "speak"
      ? "fr"
      : task?.answerLang ?? (item.game === "gender" ? "fr" : c.targetLang);
  const solutionLang: Lang = item.game === "gender" ? "fr" : task?.answerLang ?? answerLang;
  const solution =
    item.game === "gender"
      ? sideArticle({ word: fr.word, lang: "fr", gender: fr.gender, pos: c.pos, af: c.af }, "definite").full
      : task?.solution ?? sayWord(c, c.answer, c.targetLang, c.targetGender);
  const ok = answer.verdict === "correct";
  // A gloss that lists several meanings: show the one typed plus "También: …", or a short list.
  const listed = item.game === "write" || item.game === "write-rev" ? (item.game === "write" ? c.answer : c.text) : "";
  const listedSide = item.game === "write" ? { lang: c.targetLang, gender: c.targetGender } : { lang: c.sourceLang, gender: c.sourceGender };
  const alt = listed ? answerAlternatives(listed, listedSide.lang, answer.typed) : null;
  const say = (word: string) => sayWord(c, word, listedSide.lang, listedSide.gender);
  const shownSolution = alt && alt.alts.length > 0 ? (alt.matched && ok ? say(alt.matched) : alt.alts.slice(0, 4).map(say).join(" · ")) : solution;
  const alsoLine = alt && ok && alt.matched && alt.others.length > 0 ? fmt(t.alsoAccepted, { list: alt.others.join(", ") }) : "";
  const hint =
    answerLang !== "en" && (answer.errorKind === "gender" || answer.verdict === "gender")
      ? genderHint(fr.word)
      : null;
  // The feedback always plays the French word, as on Spanish decks.
  const audioLang: Lang = "fr";
  // Feminine and conjugation answers are another form of the word: the card's recording would
  // say "beau" under "belle", so the voice reads the form that is shown instead.
  const otherForm = !!task && (item.game === "morph" || item.game === "conjugation");
  const audioSrc = otherForm ? "" : audioFor(c, audioLang);
  const audioText = otherForm && task ? task.solution : spoken(c, fr.word, "fr", fr.gender);
  const card = useRef<HTMLDivElement>(null);
  const solutionEl = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (ok) {
      pop(card.current);
      if (!answer.sounded) sparkle(card.current);
    } else if (answer.verdict === "wrong") {
      shake(card.current);
      flip(solutionEl.current);
      const timer = setTimeout(sfx.flip, 140);
      return () => clearTimeout(timer);
    }
  }, [item]);
  useEffect(() => {
    void play(audioSrc, audioText, audioLang);
    function onKey(event: KeyboardEvent) {
      if (event.key === "Enter" || event.code === "Space") {
        event.preventDefault();
        onNext();
      }
    }
    const timer = setTimeout(() => window.addEventListener("keydown", onKey), 150);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [item]);

  return (
    <div class="game-stage">
    <div ref={card} class={`game-card feedback ${ok ? "is-ok" : answer.verdict === "wrong" ? "is-wrong" : "is-almost"}`}>
      {xp > 0 && <span class="xp-float">{fmt(t.xpEarned, { xp })}</span>}
      {combo >= 3 && ok && <span class="combo-badge">🔥 {fmt(t.combo, { n: combo })}</span>}
      <p class="verdict">
        {ok ? `✓ ${t.correct}` : answer.verdict === "almost" ? `≈ ${answer.noArticle ? t.noArticleWord : answer.articleMissing ? t.articleMissing : t.almost}` : answer.verdict === "gender" ? `⚥ ${t.genderWrong}` : t.wrong}
      </p>
      <p ref={solutionEl} class="mt-2 font-display text-3xl tracking-tight" lang={solutionLang}>
        {item.game === "gender" ? (
          <ArticleWord word={fr.word} lang="fr" gender={fr.gender} pos="noun" af={c.af} mode="definite" labels={t.gender} />
        ) : (
          shownSolution
        )}
      </p>
      {alsoLine && <p class="mt-1 text-sm text-ink-soft" lang={listedSide.lang}>{alsoLine}</p>}
      {answer.typed && !ok && <p class="mt-1 text-sm text-ink-soft">{fmt(yourAnswerLabel(item.game, t), { typed: answer.typed.slice(0, 60) })}</p>}
      {answer.pron != null && <p class="mt-1 text-sm text-ink-soft">{fmt(t.speakPronunciation, { score: answer.pron })}</p>}
      <div class="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm text-ink-soft">
        <AudioButton card={c} text={audioText} lang={audioLang} src={audioSrc} />
        {c.ipa && <span class="font-ipa">{c.ipa}</span>}
        {answerLang !== "en" && c.plural && <span class="chip" lang="fr">pl. {c.plural}</span>}
        {answerLang !== "en" && c.femForm && <span class="chip g-f" lang="fr"><span class="chip-tag">{t.gender.tagF}</span> {c.femForm}</span>}
        <span>
          {sayWord(c, c.text, c.sourceLang, c.sourceGender)} → {sayWord(c, c.answer, c.targetLang, c.targetGender)}
        </span>
      </div>
      {hint && (
        <p class="hint-line animate-pop">
          💡{" "}
          {hint.isException
            ? fmt(t.hintException, { word: fr.word, ending: hint.ending })
            : fmt(t.hint, { ending: hint.ending, gender: hint.gender === "m" ? t.masculine : t.feminine })}
        </p>
      )}
      {c.falseFriend && c.note && <p class="hint-line">⚠ {c.note}</p>}
      {c.mnemonic && <p class="hint-line">💡 {c.mnemonic}</p>}
      {c.exampleFr && item.game !== "cloze" && (
        <p class="example mt-3 max-w-md text-left" lang="fr">
          <em>{c.exampleFr}</em>
          <span class="block text-xs text-ink-soft" lang={other.lang}>{c.exampleEs}</span>
        </p>
      )}
    </div>
    <div class="session-controls">
      {!ok && answer.typed && item.game !== "choice" && item.game !== "gender" && (
        <button class="btn-ghost" type="button" onClick={onOverride}>
          {t.iWasRight}
        </button>
      )}
      <button class="btn-primary" type="button" onClick={onNext} autoFocus>
        {t.next} →
      </button>
    </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Round
// ---------------------------------------------------------------------------

interface Summary {
  xp: number;
  level: { name: string };
  levelUp: boolean;
  streak: number;
  goal: number;
  doneToday: number;
}

const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 7) * 0.1,
  color: ["#c4553d", "#5f7a61", "#d9a441", "#3d6e8f", "#a8487a"][i % 5],
}));

/** Intro: a stack of card backs riffles (split and merge, ~700 ms). Any tap or key skips it. */
function ShuffleIntro({ label, onDone }: { label: string; onDone: () => void }) {
  const stack = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    const end = () => {
      if (!live) return;
      live = false;
      onDone();
    };
    sfx.shuffle();
    void shuffleStack(Array.from(stack.current?.children ?? [])).then(end);
    window.addEventListener("keydown", end);
    return () => {
      live = false;
      window.removeEventListener("keydown", end);
    };
  }, []);
  return (
    <div class="game-card shuffle-intro" onPointerDown={() => onDone()} role="status">
      <div class="shuffle-stack" ref={stack} aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <span key={n} class="shuffle-card" style={{ zIndex: n, marginTop: -n * 1.5 }} />
        ))}
      </div>
      <p class="mt-6 text-sm text-ink-soft">{label}</p>
    </div>
  );
}

/** A number that counts up from 0 (the XP of the round). */
function CountUpText({ value, template }: { value: number; template: string }) {
  const [target, setTarget] = useState(0);
  useEffect(() => setTarget(value), [value]);
  return <>{fmt(template, { xp: useCountUp(target, 900) })}</>;
}

/** Summary choreography: the cards are dealt one by one (slaps), then the fanfare; a level-up adds a big burst. */
function SummaryFx({ levelUp }: { levelUp: boolean }) {
  useEffect(() => {
    const timers = [200, 300, 400].map((ms, i) => setTimeout(() => sfx.deal(i), ms));
    timers.push(setTimeout(sfx.fanfare, 560));
    if (levelUp) timers.push(setTimeout(() => sparkle(document.querySelector(".summary-card"), 28, 2.6), 600));
    return () => timers.forEach(clearTimeout);
  }, []);
  return null;
}

const NO_STATS = { correct: 0, answered: 0, combo: 0, bestCombo: 0, newLearned: 0, genderErrors: 0, xp: 0 };
type Stats = typeof NO_STATS;

export default function Round({ sounds = true, deckId = "", mode, size, cardIds = "", resume, challengeId = "", title, tile, exitHref, labels: t, shell }: Props) {
  const [phase, setPhase] = useState<"loading" | "error" | "empty" | "playing" | "saving" | "summary">("loading");
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [stats, setStats] = useState<Stats>(resume?.stats ?? NO_STATS);
  const statsRef = useRef(stats);
  const [lives, setLives] = useState(3);
  const [, setLastXp] = useState(0);
  const [mistakes, setMistakes] = useState<QueueCard[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [practice, setPractice] = useState(false);
  const [intro, setIntro] = useState(false);
  const roundId = useRef(resume?.id ?? newRoundId());
  // Unfinished sessions are kept on the server (not for challenges or "repeat my mistakes").
  const tracked = !challengeId && !cardIds;
  const allIds = useRef<string[]>(resume?.cardIds ?? []);
  const doneIds = useRef<string[]>(resume?.cardIds.slice(0, resume.position) ?? []);
  const base = resume?.position ?? 0;
  // Answer POSTs still in flight: the round is only saved after they are all stored (or queued offline).
  const pendingSaves = useRef<Promise<unknown>[]>([]);
  /** Session saves go out one after the other, so an older save cannot arrive after a newer one. */
  const sessionQueue = useRef<Promise<unknown>>(Promise.resolve());
  const startedAt = useRef(resume?.startedAt ?? new Date().toISOString());
  if (tile) fxColors = [deckColorHex(deckColorFor(tile)), "#4f9a63", "#e0a52b", "#c4553d"];

  useEffect(() => {
    applyMotionAttr();
    return unlockAudio();
  }, []);
  useEffect(() => setSfxEnabled(sounds), [sounds]);
  // Every new card is slapped onto the table (the pairs board deals its own tiles).
  useEffect(() => {
    if (phase === "playing" && !intro && mode !== "pairs" && mode !== "audio") sfx.deal(index);
  }, [phase, intro, index]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setPhase("loading");
      // A saved session whose last card was already answered has nothing left to play: show its summary.
      if (resume && resume.position >= resume.cardIds.length) {
        void finish();
        return;
      }
      const params = new URLSearchParams({ mode, size: String(size) });
      if (deckId) params.set("deck", deckId);
      if (cardIds) params.set("cards", cardIds);
      if (resume) params.set("cards", resume.cardIds.slice(resume.position).join(","));
      if (challengeId) params.set("challenge", challengeId);
      if (practice) params.set("practice", "1");
      try {
        const response = await fetch(`/api/study/queue?${params}`);
        const data = (await response.json()) as { cards?: QueueCard[]; error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error ?? "");
          setPhase("error");
          return;
        }
        let cards = data.cards ?? [];
        if (resume) {
          // The remaining cards in their saved order; a card deleted meanwhile is simply not there.
          const order = resume.cardIds;
          cards = cards.filter((c) => order.includes(c.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
        }
        if (cards.length === 0) {
          // Resuming with every remaining card gone: close the session with its summary, not a dead end.
          if (resume) {
            void finish();
            return;
          }
          setPhase("empty");
          return;
        }
        if (!resume) allIds.current = cards.map((c) => c.id);
        const seed = new Date().toISOString().slice(0, 10);
        setItems(cards.map((card) => ({ card, game: gameFor(mode, playable(card), seed), retry: false })));
        setIndex(0);
        roundId.current = resume?.id ?? newRoundId();
        startedAt.current = resume?.startedAt ?? new Date().toISOString();
        setIntro(mode !== "audio" && motionMode() === "full");
        setPhase("playing");
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [practice]);

  const item = items[index];

  function submit(card: QueueCard, game: string, a: Answer, combo: number) {
    const saving = postAnswer(card, game, a, combo);
    pendingSaves.current.push(saving);
    return saving;
  }

  async function postAnswer(card: QueueCard, game: string, a: Answer, combo: number) {
    try {
      await fetch("/api/study/review", {
        method: "POST",
        // One key per answer: a copy of it (offline replay, double send) is stored once, with or without the service worker.
        headers: { "Content-Type": "application/json", "Idempotency-Key": newRoundId() },
        body: JSON.stringify({
          cardId: card.id,
          game,
          verdict: a.verdict,
          typed: a.typed,
          ...(a.override ? { override: true } : {}),
          durationMs: a.durationMs,
          roundId: roundId.current,
          combo,
        }),
      });
    } catch {
      // offline: the service worker queues it (Fase 5)
    }
  }

  /** Best effort: offline or over the limit just means this answer is not in the saved session. */
  function saveSession(op: "save" | "finish", updated?: Stats) {
    if (!tracked) return;
    const done = doneIds.current;
    const body =
      op === "finish"
        ? { op, id: roundId.current }
        : {
            op,
            id: roundId.current,
            deckIds: deckId ? [deckId] : [],
            mode,
            size,
            cardIds: [...done, ...allIds.current.filter((id) => !done.includes(id))],
            position: done.length,
            stats: updated,
            startedAt: startedAt.current,
          };
    const sending = sessionQueue.current.then(() =>
      fetch("/api/study/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => undefined),
    );
    sessionQueue.current = sending;
    if (op === "save") pendingSaves.current.push(sending);
  }

  function record(card: QueueCard, game: CardGame | "pairs", a: Answer) {
    const ok = a.verdict !== "wrong";
    const combo = ok ? statsRef.current.combo + 1 : 0;
    const production = !RECOGNITION.has(game);
    const xp = a.verdict === "wrong" ? 0 : (a.verdict === "correct" ? 10 : 5) + (production ? 5 : 0) + (combo >= 10 ? 5 : combo >= 5 ? 3 : combo >= 3 ? 1 : 0);
    setLastXp(xp);
    const s = statsRef.current;
    const updated = {
      correct: s.correct + (a.verdict === "correct" ? 1 : 0),
      answered: s.answered + 1,
      combo,
      bestCombo: Math.max(s.bestCombo, combo),
      newLearned: s.newLearned + (card.isNew && ok ? 1 : 0),
      genderErrors: s.genderErrors + (a.verdict === "gender" || a.errorKind === "gender" ? 1 : 0),
      xp: s.xp + xp,
    };
    statsRef.current = updated;
    setStats(updated);
    if (!doneIds.current.includes(card.id)) doneIds.current.push(card.id);
    saveSession("save", updated);
    if (!ok) {
      setMistakes((m) => (m.some((c) => c.id === card.id) ? m : [...m, card]));
      if (mode === "survival") setLives((l) => l - 1);
    }
    return combo;
  }

  function onAnswer(a: Answer) {
    if (!item) return;
    if (!a.sounded) verdictSound(a.verdict, a.verdict === "wrong" ? 0 : statsRef.current.combo + 1);
    setAnswer(a);
  }

  /** Choice/gender: the chime, thud and burst land the moment a card is picked. */
  const pick: OnPick = (verdict, el) => {
    verdictSound(verdict, verdict === "wrong" ? 0 : statsRef.current.combo + 1);
    if (verdict !== "wrong") sparkle(el);
  };

  function next(override = false) {
    if (!item || !answer) return;
    const final: Answer = override ? { ...answer, verdict: "correct", override: true } : answer;
    const combo = record(item.card, item.game, final);
    void submit(item.card, item.game, final, combo);
    const failed = final.verdict === "wrong";
    let queue = items;
    if (failed && !item.retry && mode !== "survival" && mode !== "audio") {
      queue = [...items, { ...item, retry: true, game: item.game === "discover" ? "choice" : item.game }];
      setItems(queue);
    }
    setAnswer(null);
    advance(queue, mode === "survival" && failed && lives - 1 <= 0);
  }

  function advance(queue: Item[], gameOver = false) {
    if (gameOver || index + 1 >= queue.length) void finish();
    else setIndex(index + 1);
  }

  async function finish() {
    setPhase("saving");
    // The server sums the round's XP from its answer log: wait until every answer is in it.
    await Promise.allSettled(pendingSaves.current);
    try {
      const response = await fetch("/api/rounds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: roundId.current,
          deckId,
          gameMode: mode,
          challengeId,
          startedAt: startedAt.current,
          cards: statsRef.current.answered,
          correct: statsRef.current.correct,
          bestCombo: statsRef.current.bestCombo,
          newLearned: statsRef.current.newLearned,
          genderErrors: statsRef.current.genderErrors,
        }),
      });
      // Offline the service worker keeps the round and answers 202 { queued }: keep the local summary.
      if (response.ok) {
        const data = (await response.json()) as Summary & { queued?: boolean };
        if (!data.queued) setSummary(data);
      }
    } catch {
      // keep the local summary
    }
    saveSession("finish");
    setPhase("summary");
  }

  // ---- render --------------------------------------------------------------

  const back = exitHref;
  // The counter and XP move at the moment of the answer, not when "next" is pressed.
  const answered = answer && item && answer.verdict !== "wrong";
  const liveCombo = answer ? (answered ? stats.combo + 1 : 0) : stats.combo;
  const liveXp = stats.xp + (answered ? lastXpPreview(item.game, answer.verdict, stats.combo + 1) : 0);
  // Leaving a started session keeps it: the study tab says so.
  const leaveHref = tracked && phase === "playing" && stats.answered > 0 ? exitHref + (exitHref.includes("?") ? "&" : "?") + "saved=1" : exitHref;
  const bar = (progress?: number, extra?: preact.ComponentChildren) => (
    <SessionBar
      exitHref={leaveHref}
      exitLabel={shell.exitSession}
      progress={progress}
      xp={progress === undefined ? undefined : liveXp}
      xpTemplate={shell.xp}
      badges={extra}
      combo={progress === undefined ? 0 : liveCombo}
      comboTemplate={t.combo}
    />
  );
  if (phase === "loading" || phase === "saving") {
    return (
      <div class="session">
        {bar()}
        <div class="game-card text-ink-soft"><span class="enrich-dot" /> …</div>
      </div>
    );
  }
  if (phase === "error") {
    return (
      <div class="session">
        {bar()}
        <div class="game-card">
          <p class="font-display text-2xl">{t.noCards}</p>
          <p class="mt-2 text-sm text-terracotta-deep">{error}</p>
          <a class="btn-ghost btn-sm mt-4" href={back}>{t.exitRound}</a>
        </div>
      </div>
    );
  }
  if (phase === "empty") {
    return (
      <div class="session">
        {bar()}
      <div class="game-card">
        <p class="font-display text-3xl">{mode === "mix" || mode === "write" || mode === "choice" ? "✓" : ""} {t.noCards}</p>
        <p class="mt-2 max-w-md text-sm text-ink-soft">{t.noCardsHint}</p>
        <div class="mt-5 flex flex-wrap justify-center gap-2">
          {!practice && (
            <button class="btn-primary" type="button" onClick={() => setPractice(true)}>
              {t.practiceAnyway}
            </button>
          )}
          <a class="btn-ghost" href={back}>{t.exitRound}</a>
        </div>
      </div>
      </div>
    );
  }
  if (phase === "summary") {
    const accuracy = stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;
    const goalDone = summary ? summary.doneToday >= summary.goal : false;
    const celebrate = goalDone || summary?.levelUp || accuracy === 100;
    return (
      <div class="session">
        {bar()}
      <div class="relative w-full">
        <SummaryFx levelUp={!!summary?.levelUp} />
        {celebrate &&
          CONFETTI.map((piece, i) => (
            <span key={i} class="confetti-piece" style={{ left: `${piece.left}%`, backgroundColor: piece.color, animationDelay: `${piece.delay}s` }} />
          ))}
        <div class="game-card summary-card">
          <p class="game-eyebrow">{challengeId ? `🏆 ${t.challenge}` : t.summaryTitle} · {title}</p>
          <p class="mt-2 font-display text-5xl tracking-tight count-up"><CountUpText value={summary?.xp ?? stats.xp} template={t.xpEarned} /></p>
          {summary?.levelUp && <p class="mt-2 text-lg text-terracotta-deep animate-pop">🎉 {fmt(t.levelUp, { level: summary.level.name })}</p>}
          <div class="mt-6 grid w-full max-w-md grid-cols-3 gap-2 text-sm">
            <div class="stat-tile fan-in" style={{ "--i": 1 }}><p class="font-display text-2xl">{accuracy}%</p><p class="text-xs text-ink-soft">{t.accuracy}</p></div>
            <div class="stat-tile fan-in" style={{ "--i": 2 }}><p class="font-display text-2xl">{stats.bestCombo}</p><p class="text-xs text-ink-soft">{t.bestCombo}</p></div>
            <div class="stat-tile fan-in" style={{ "--i": 3 }}><p class="font-display text-2xl">{stats.newLearned}</p><p class="text-xs text-ink-soft">{t.newLearned}</p></div>
          </div>
          {summary && (
            <div class="mt-5 w-full max-w-md fan-in" style={{ "--i": 4 }}>
              <div class="goal-ring-row">
                <span>{goalDone ? `✓ ${t.goalDone}` : fmt(t.goalProgress, { done: summary.doneToday, goal: summary.goal })}</span>
                <span>🔥 {fmt(t.streakDays, { n: summary.streak })}</span>
              </div>
              <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-cream">
                <div class="goal-bar" style={{ width: `${Math.min(100, Math.round((summary.doneToday / Math.max(1, summary.goal)) * 100))}%` }} />
              </div>
            </div>
          )}
          {mistakes.length > 0 && (
            <div class="mt-6 w-full max-w-md text-left">
              <p class="text-sm font-semibold">{t.mistakes}</p>
              <ul class="mt-2 space-y-1 text-sm">
                {mistakes.map((c) => (
                  <li key={c.id}>
                    <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} /> →{" "}
                    <GenderWord c={c} word={c.answer} lang={c.targetLang} gender={c.targetGender} labels={t.gender} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div class="mt-7 flex flex-wrap justify-center gap-2">
            {mistakes.length > 0 && (
              <a class="btn-primary" href={`/app/study/play?mode=write&cards=${mistakes.map((c) => c.id).join(",")}`}>
                {t.repeatMistakes}
              </a>
            )}
            <a class="btn-ghost" href={`/app/study/play?mode=${mode}${deckId ? `&deck=${deckId}` : ""}&size=${size}`}>
              {t.playAgainBtn}
            </a>
            <a class="btn-ghost" href={back}>{t.exitRound}</a>
          </div>
        </div>
      </div>
      </div>
    );
  }

  // playing
  const progress = Math.round(((base + index) / Math.max(1, base + items.length)) * 100);
  const header = (
    <>
      {bar(
        progress,
        <>
          {mode === "survival" && <span class="lives">{"❤️".repeat(Math.max(0, lives))}{"🤍".repeat(Math.max(0, 3 - lives))}</span>}
        </>,
      )}
      <SessionEyebrow tile={tile} text={`${title} · ${fmt(shell.cardOf, { i: base + Math.min(index + 1, items.length), n: base + items.length })}`} />
    </>
  );

  if (intro) {
    return (
      <div class="session">
        {header}
        <ShuffleIntro label={t.shuffling} onDone={() => setIntro(false)} />
      </div>
    );
  }

  if (mode === "pairs") {
    const start = index;
    const batch = items.slice(start, start + 5).map((i) => i.card);
    return (
      <div class="session">
        {header}
        <PairsBoard
          key={start}
          cards={batch}
          t={t}
          onCard={(card, a) => {
            const combo = record(card, "pairs", a);
            void submit(card, "pairs", a, combo);
            sfx.snap();
            if (combo >= 3) sfx.combo(combo);
          }}
          onDone={() => {
            if (start + 5 >= items.length) void finish();
            else setIndex(start + 5);
          }}
        />
      </div>
    );
  }

  if (mode === "audio") {
    return (
      <div class="session">
        {header}
        <AudioLoop
          items={items}
          t={t}
          onCard={(card, a) => {
            const combo = record(card, "audio", a);
            void submit(card, "audio", a, combo);
            verdictSound(a.verdict, combo);
          }}
          onDone={() => void finish()}
        />
      </div>
    );
  }

  if (!item) return null;
  return (
    <div class="session">
      {header}
      <div key={`${item.card.id}-${index}`} class="game-stage" style={{ "--tilt": index % 2 ? "6deg" : "-6deg" }}>
        {answer ? (
          <Feedback
            item={item}
            answer={answer}
            t={t}
            xp={answer.verdict === "wrong" ? 0 : lastXpPreview(item.game, answer.verdict, stats.combo + 1)}
            combo={stats.combo + 1}
            onNext={() => next(false)}
            onOverride={() => next(true)}
          />
        ) : item.game === "discover" ? (
          <DiscoverGame
            item={item}
            t={t}
            onDone={() => {
              // After meeting a new word, check it right away with the choice game.
              const updated = items.slice();
              updated[index] = { ...item, game: "choice" };
              setItems(updated);
            }}
          />
        ) : item.game === "choice" ? (
          <ChoiceGame item={item} t={t} onAnswer={onAnswer} onPick={pick} />
        ) : item.game === "gender" ? (
          <GenderGame item={item} t={t} onAnswer={onAnswer} onPick={pick} />
        ) : item.game === "speak" ? (
          <SpeakGame item={item} t={t} onAnswer={onAnswer} />
        ) : (
          <TypingGame item={item} t={t} onAnswer={onAnswer} />
        )}
      </div>
    </div>
  );
}

function lastXpPreview(game: CardGame, verdict: Verdict, combo: number): number {
  const production = !RECOGNITION.has(game);
  return (verdict === "correct" ? 10 : 5) + (production ? 5 : 0) + (combo >= 10 ? 5 : combo >= 5 ? 3 : combo >= 3 ? 1 : 0);
}
