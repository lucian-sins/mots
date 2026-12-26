import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Dict } from "../../i18n";
import { fmt } from "../../i18n";
import { sideArticle, spokenSide } from "../../lib/articles";
import { type Person, type Tense, rightForms, verbsOf } from "../../lib/conjugate";
import { type CardGame, type GameMode, RECOGNITION, findWord, gameFor, seeded } from "../../lib/games";
import { genderHint } from "../../lib/gender-hints";
import { type Grammar, type GrammarGame, type GrammarTask, gradeGrammar, grammarTasks, isGrammarGame } from "../../lib/grammar";
import { type Verdict, gradeAnswer, hasArticle } from "../../lib/grading";
import { takesNoArticle, typedForms } from "../../lib/answer-check";
import { answerAlternatives, wordQuestion, yourAnswerLabel } from "../../lib/feedback-copy";
import { type ArticleMode, type Gender, type Lang, type LearntLang, learntOf } from "../../lib/lang";
import { deckColorFor, deckColorHex } from "../../lib/deck-colors";
import { holdAudio } from "../../lib/audio-engine";
import { pageSettled, warmPage } from "../../lib/go";
import { applyMotionAttr, readFx } from "../../lib/motion";
import { CARD_SPARKS, SPARK_COLORS, burst, confetti, dealTile, fadeIn, move, pop, shake } from "../../lib/moves";
import { beat, buzz, cue, sfx } from "../../lib/sfx";
import { play, prepare, stopSpeaking } from "../../lib/speech";
import { type Push, type Side, follow, letGo, pushedTo, take } from "../../lib/swipe";
import {
  DEAL_LAND_MS,
  FANFARE_CHORD_MS,
  FLIP_LAND_MS,
  FLIP_TURN_MS,
  LEVEL_UP_CHORD_MS,
  PAIR_LAND_MS,
  PAIR_STEP_MS,
  PICK_MS,
  PICK_WRONG_MS,
  SUMMARY_CHORD_MS,
  SUMMARY_GOAL_MS,
  SUMMARY_TICKS_MS,
  SUMMARY_TILES_MS,
  VERDICT_MS,
  WORD_AFTER_MS,
} from "../../lib/timeline";
import { ArticleWord } from "../ArticleWord";
import type { DeckTileDeck } from "../DeckTile";
import { FalseFriend } from "../FalseFriend";
import { WordForms } from "../WordForms";
import { Icon } from "../ui/icons";
import { tilt, useCountUp } from "./fx";
import AudioButtonBase from "../AudioButton";
import { type PastCard, useLookBack } from "./look-back";
import { SessionBar, SessionEyebrow } from "./SessionBar";
import { CardTable, Deck, Table, useAfterRender, useLater } from "./table";

/** Burst colours, with the deck's own in front. Set by Round for the current deck. */
let fxColors: readonly string[] = SPARK_COLORS;
const sparkle = (el: Element | null | undefined, at: number, count = 14) => burst(el, fxColors, { at, count });

/** An answer is heard (and felt) at `at`; the chime climbs from x3. `combo` is the combo this answer makes. */
function verdictSound(verdict: Verdict, combo: number, at?: number) {
  if (verdict === "wrong") sfx.wrong(at);
  else if (verdict !== "correct") sfx.almost(at);
  else if (combo >= 3) sfx.combo(combo, at);
  else sfx.correct(at);
  buzz(verdict === "wrong" ? "wrong" : "right", at);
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
  /** What the games on grammar can ask about the word being learnt. */
  grammar: Grammar | null;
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

type Labels = Dict["games"] & Pick<Dict, "gender" | "forms"> & { falseFriend: string };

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
  /** The word was right but a noun's article was missing, and the learner is asked for it. */
  articleMissing?: boolean;
  /** The word was right but takes no article (dans), and one was typed. */
  noArticle?: boolean;
  /** Everything but the article was right: this one belongs there. */
  articleHere?: string;
  /** The learner tapped "I was right": sent so the server accepts the claim as unverified. */
  override?: boolean;
  /** When the verdict is heard, and when the card began to turn over to it (performance.now()). */
  at?: number;
  turnedAt?: number;
}

type OnPick = (verdict: Verdict, el: Element | null) => void;

/** The clock of the answers, which stands still while earlier cards are looked at. */
type Clock = () => number;

interface Props {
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

/** The side in the language being learnt: French, or English next to Spanish. The only one that is ever said aloud. */
const frenchSide = (c: QueueCard) => {
  const lang = learntOf(c.sourceLang, c.targetLang);
  const isText = c.sourceLang === lang;
  return {
    word: isText ? c.text : c.answer,
    lang,
    gender: (isText ? c.sourceGender : c.targetGender) as Gender,
    other: isText ? c.answer : c.text,
    otherGender: (isText ? c.targetGender : c.sourceGender) as Gender,
  };
};

/** The learner's own side (Spanish or English). */
const otherSide = (c: QueueCard) => {
  const isText = c.sourceLang !== learntOf(c.sourceLang, c.targetLang);
  return {
    word: isText ? c.text : c.answer,
    lang: (isText ? c.sourceLang : c.targetLang) as Lang,
    gender: (isText ? c.sourceGender : c.targetGender) as Gender,
  };
};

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

/** Does a French noun need its article here? Unless the learner turned that off, or the deck shows none. */
const asksArticle = (c: QueueCard) => c.articleMode !== "none" && readFx().articles === "practice";

/** What a typed answer may be: bare or with the article, which a French noun needs. Verbs and the like never need one, nor does a word that was only heard. */
function answersFor(c: QueueCard, word: string, lang: Lang, gender: Gender, heard = false) {
  const noArticle = takesNoArticle(c, lang, frenchSide(c).lang);
  const mode = c.articleMode === "none" ? "definite" : c.articleMode;
  const { article, full } = sideArticle(sideOfCard(c, word, lang, gender), mode);
  // (The "to" of an English verb is no article: it may be typed or not.)
  if (full === word || article === "to") return { accepted: typedForms(word, lang, false, gender, c.articleMode, false, c.af), require: false, noArticle };
  const asked = lang !== "en" && lang === frenchSide(c).lang && !heard && asksArticle(c);
  return { accepted: typedForms(word, lang, true, gender, c.articleMode, asked, c.af), require: asked, noArticle };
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
    grammar: card.grammar,
    exampleFr: card.exampleFr,
  };
}

function blankOut(sentence: string, word: string): string {
  const index = findWord(sentence, word);
  if (index === -1) return sentence;
  return `${sentence.slice(0, index)}______${sentence.slice(index + word.length)}`;
}

const today = () => new Date().toISOString().slice(0, 10);
/** The day the round was dealt: an earlier card shows what it asked, also when it is looked at after midnight. */
let dealtOn = today();

function conjugationTask(card: QueueCard) {
  const fr = frenchSide(card);
  const [verb, verbs] = [fr.word.toLowerCase(), verbsOf(fr.lang)];
  const person = Math.floor(seeded(card.id + dealtOn) * 6) as Person;
  const tense: Tense = seeded(`${card.id}:${dealtOn}:tense`) < 0.5 ? "present" : "passe";
  const form = verbs.conjugate(verb, tense, person) ?? verb;
  return { verb, pronoun: verbs.pronouns[person]!, tense, accepted: rightForms(verbs, verb, tense, person), full: verbs.withPronoun(person, form) };
}

/** What a game on grammar asks about this card today: un acteur, or une actrice; went, or gone. */
function grammarTask({ card, game }: Item): GrammarTask {
  const tasks = grammarTasks(game as GrammarGame, playable(card));
  return tasks[Math.floor(seeded(`${card.id}:${dealtOn}`) * tasks.length)]!;
}

/** Prompt and accepted answers of a typing game. */
function typingTask(item: Item, t: Labels) {
  const { card: c, game } = item;
  const fr = frenchSide(c);
  if (isGrammarGame(item.game, fr.lang)) {
    const grammar = grammarTask(item);
    const questions = {
      definite: t.articleDefinite,
      indefinite: t.articleIndefinite,
      feminine: t.makeFeminine,
      masculine: t.makeMasculine,
      plural: t.makePlural,
      past: t.typePast,
      participle: t.typeParticiple,
    };
    return {
      prompt: grammar.prompt,
      promptLang: fr.lang,
      question: questions[grammar.ask],
      accepted: [],
      require: asksArticle(c) && grammar.rights[0]!.word !== "" && grammar.rights[0]!.articles.length > 0,
      answerLang: fr.lang,
      solution: grammar.solution,
      sub: fr.other,
      grammar,
    };
  }
  switch (game) {
    case "write":
      return {
        prompt: sayWord(c, c.text, c.sourceLang, c.sourceGender),
        promptLang: c.sourceLang,
        question: wordQuestion(c.sourceLang, fr.lang, t),
        ...answersFor(c, c.answer, c.targetLang, c.targetGender),
        answerLang: c.targetLang,
        solution: sayWord(c, c.answer, c.targetLang, c.targetGender),
      };
    case "write-rev":
      return {
        prompt: sayWord(c, c.answer, c.targetLang, c.targetGender),
        promptLang: c.targetLang,
        question: wordQuestion(c.targetLang, fr.lang, t),
        ...answersFor(c, c.text, c.sourceLang, c.sourceGender),
        answerLang: c.sourceLang,
        solution: sayWord(c, c.text, c.sourceLang, c.sourceGender),
      };
    case "dictation":
      return {
        prompt: "",
        promptLang: fr.lang,
        question: t.listenAndType,
        ...answersFor(c, fr.word, fr.lang, fr.gender, true),
        answerLang: fr.lang,
        solution: sayWord(c, fr.word, fr.lang, fr.gender),
      };
    case "cloze":
      return {
        prompt: blankOut(c.exampleFr, fr.word),
        promptLang: fr.lang,
        question: t.fillBlank,
        accepted: [fr.word],
        require: false,
        answerLang: fr.lang,
        solution: fr.word,
        sub: c.exampleEs,
      };
    case "conjugation": {
      const task = conjugationTask(c);
      return {
        prompt: `${task.verb} · ${task.pronoun}`,
        promptLang: fr.lang,
        question: `${t.conjugate} (${task.tense === "present" ? t.present : t.passe})`,
        accepted: task.accepted,
        require: false,
        answerLang: fr.lang,
        solution: task.full,
      };
    }
    default:
      return null;
  }
}

/**
 * What is said after an answer: always the word being learnt, whichever way the deck goes. The answers about
 * grammar are another form of it: the card's recording would say "beau" under "belle", so the
 * voice reads the form that is shown instead.
 */
function feedbackWord(item: Item, t: Labels): { src: string; text: string; lang: LearntLang } {
  const { card, game } = item;
  const { word, lang, gender } = frenchSide(card);
  if (isGrammarGame(item.game, lang)) return { src: "", text: grammarTask(item).said, lang };
  if (game === "conjugation") return { src: "", text: typingTask(item, t)?.solution ?? "", lang };
  return { src: card.audioUrl, text: spoken(card, word, lang, gender), lang };
}

function newRoundId(): string {
  return crypto.randomUUID();
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

function AudioButton({ text, lang, src, active }: { text: string; lang: LearntLang; src: string; active?: boolean }) {
  return <AudioButtonBase src={src} text={text} lang={lang} word={text} play={play} active={active} />;
}

/** A card word in a prompt: the noun with its article, any other word bare. */
function GenderWord({ c, word, lang, gender, labels }: { c: QueueCard; word: string; lang: Lang; gender: Gender; labels: Dict["gender"] }) {
  const mode = readFx().articles === "hide" ? "none" : c.articleMode;
  return <ArticleWord word={word} lang={lang} gender={gender} pos={c.pos} af={c.af} mode={mode} labels={labels} />;
}

/** The "to" of an English verb steps back in a text as well. */
const lightTo = (c: QueueCard, text: string) =>
  c.pos === "verb" && frenchSide(c).lang === "en" && /^to [^·]+$/.test(text) ? (
    <>
      <span class="verb-to">to</span>
      {text.slice(2)}
    </>
  ) : (
    text
  );

// ---------------------------------------------------------------------------
// Games
// ---------------------------------------------------------------------------

function TypingGame({ item, t, now, ready, onAnswer }: { item: Item; t: Labels; now: Clock; ready: number; onAnswer: (a: Answer) => void }) {
  const task = typingTask(item, t)! as ReturnType<typeof typingTask> & { noArticle?: boolean; grammar?: GrammarTask };
  const [typed, setTyped] = useState("");
  const [saying, setSaying] = useState(false);
  const started = useRef(now());
  const input = useRef<HTMLInputElement>(null);
  const heard = frenchSide(item.card);
  /** Dictation: the word, at once for a tap, or at `at` when the card brings it. */
  const say = (at?: number) =>
    void play(item.card.audioUrl, heard.word, heard.lang, "word", { at, auto: at !== undefined, onStart: () => setSaying(true) }).finally(() => setSaying(false));
  useEffect(() => {
    setTyped("");
    started.current = now();
    input.current?.focus({ preventScroll: true });
    if (item.game === "dictation") say(ready + 90);
  }, [item]);

  function submit(event?: Event, giveUp = false) {
    event?.preventDefault();
    if (task.grammar && !giveUp) {
      const { article, ...graded } = gradeGrammar(typed, task.grammar, task.require);
      onAnswer({ ...graded, articleHere: article, typed, durationMs: now() - started.current });
      return;
    }
    const verdict: Verdict = giveUp
      ? "wrong"
      : gradeAnswer(typed, task.accepted, task.require, task.answerLang, task.noArticle);
    const articleMissing =
      !giveUp && task.require && verdict === "almost" && !hasArticle(typed, task.answerLang);
    const noArticle = !giveUp && !!task.noArticle && verdict === "almost" && hasArticle(typed, task.answerLang);
    onAnswer({ verdict, typed: giveUp ? "" : typed, durationMs: now() - started.current, articleMissing, noArticle });
  }

  return (
    <form class="game-stage" onSubmit={submit}>
    <div class="card-place">
    <div class="game-card">
      <p class="game-eyebrow">{task.question}</p>
      {item.game === "dictation" ? (
        <button type="button" class={`big-audio ${saying ? "is-playing" : ""}`} onClick={() => say()}>
          <Icon name="volume" size={44} /> <span class="sr-only">{t.playAgain}</span>
        </button>
      ) : (
        <p class="game-prompt" lang={task.promptLang}>
          {lightTo(item.card, task.prompt)}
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
            item.game === "article"
              ? t.typeArticle
              : task.require
                ? t.typeWithArticle
                : task.answerLang === "es"
                  ? t.typeAnswer
                  : task.answerLang === "en"
                    ? t.typeEnglish
                    : t.typeFrench
          }
          autoComplete="off"
          autoCapitalize="off"
          spellcheck={false}
          aria-label={t.typeAnswer}
        />
      </div>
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

function ChoiceGame({ item, t, now, onAnswer, onPick }: { item: Item; t: Labels; now: Clock; onAnswer: (a: Answer) => void; onPick: OnPick }) {
  const c = item.card;
  const started = useRef(now());
  const grid = useRef<HTMLDivElement>(null);
  const later = useLater();
  const [picked, setPicked] = useState<string | null>(null);
  const options = useMemo(
    () => shuffle([c.answer, ...c.distractors].slice(0, 4), c.id),
    [c.id],
  );
  useEffect(() => {
    started.current = now();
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
    const durationMs = now() - started.current;
    onPick(verdict, grid.current?.children[options.indexOf(option)] ?? null);
    later(verdict === "wrong" ? PICK_WRONG_MS : PICK_MS, () => onAnswer({ verdict, typed: option, durationMs, sounded: true }));
  }

  return (
    <div class="game-stage">
    <div class="card-place">
    <div class="game-card">
      <p class="game-eyebrow">{wordQuestion(c.sourceLang, frenchSide(c).lang, t)}</p>
      <p class="game-prompt" lang={c.sourceLang}>
        <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
      </p>
    </div>
    </div>
    <div class="session-controls">
      <div class="grid w-full gap-2 sm:grid-cols-2" ref={grid}>
        {options.map((option, i) => (
          <button
            key={option}
            type="button"
            class={`choice-btn ${picked && option === c.answer ? (picked === option ? "is-right" : "is-right is-answer") : ""} ${picked === option && option !== c.answer ? "is-wrong" : ""}`}
            style={{ "--i": i }}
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

function DiscoverGame({ item, t, table, onDone }: { item: Item; t: Labels; table: Table; onDone: () => void }) {
  const c = item.card;
  const fr = frenchSide(c);
  /** The new word itself is on the front: what is guessed, and shown next, is its meaning. */
  const meaning = c.sourceLang === fr.lang;
  const [guess, setGuess] = useState("");
  const [shown, setShown] = useState(false);
  const [saying, setSaying] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const gotIt = useRef<HTMLButtonElement>(null);
  const after = useAfterRender();
  const guessed = guess.trim() !== "" && gradeAnswer(guess, [c.answer], false, c.targetLang) !== "wrong";
  useEffect(() => {
    setShown(false);
    setGuess("");
  }, [item]);

  /** The card is turned over: the word is said when it lies flat. */
  function reveal() {
    if (shown) return;
    const at = table.begin();
    const turned = table.turn(at);
    if (guessed) verdictSound("correct", 0, at + VERDICT_MS);
    after(() => {
      if (guessed) sparkle(place.current, at + VERDICT_MS, CARD_SPARKS);
      turned();
      gotIt.current?.focus({ preventScroll: true });
    });
    setShown(true);
    if (readFx().voice) {
      const { src, text, lang } = feedbackWord(item, t);
      const from = at + (guessed ? VERDICT_MS + WORD_AFTER_MS : FLIP_LAND_MS + 70);
      void play(src, text, lang, "word", { at: from, auto: true, onStart: () => setSaying(true) }).finally(() => setSaying(false));
    }
  }

  return (
    <div class="game-stage">
    <div class="card-place" ref={place}>
    <div class="game-card">
      <p class="game-eyebrow">{t.discover}</p>
      <p class="game-prompt" lang={c.sourceLang}>
        <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
      </p>
      {!shown ? (
        <label class="mt-6 block w-full max-w-md text-sm text-ink-soft">
          {meaning ? t.guessMeaning : t.guessPrompt}
          <input
            class="input mt-1.5 text-center"
            value={guess}
            onInput={(e) => setGuess((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                reveal();
              }
            }}
            placeholder={t.guessPlaceholder}
            autoComplete="off"
            lang={c.targetLang}
          />
        </label>
      ) : (
        <div class="mt-5 w-full max-w-md text-center">
          <p class="font-display text-3xl text-sage-deep" lang={c.targetLang}>
            <GenderWord c={c} word={c.answer} lang={c.targetLang} gender={c.targetGender} labels={t.gender} />
          </p>
          {guessed && <p class="with-sign mt-1 text-sm font-semibold text-sage-deep"><Icon name="check" size={18} /> {t.correct}</p>}
          <div class="mt-3 flex items-center justify-center gap-2">
            <AudioButton src={c.audioUrl} text={spoken(c, fr.word, fr.lang, fr.gender)} lang={fr.lang} active={saying} />
            {c.ipa && <span class="font-ipa text-ink-soft">{c.ipa}</span>}
          </div>
          {fr.lang === "en" && <WordForms plural={c.plural} verb={c.grammar?.verb} labels={t.forms} />}
          {c.exampleFr && (
            <p class="example mt-3 text-left" lang={fr.lang}>
              <em>{c.exampleFr}</em>
              <span class="block text-xs text-ink-soft" lang={otherSide(c).lang}>{c.exampleEs}</span>
            </p>
          )}
        </div>
      )}
    </div>
    </div>
    {shown && fr.lang !== "fr" && c.falseFriend && c.note && <FalseFriend note={c.note} label={t.falseFriend} />}
    <div class="session-controls">
      {!shown ? (
        <button key="reveal" class="btn-primary" type="button" onClick={reveal}>
          {meaning ? t.revealMeaning : t.reveal}
        </button>
      ) : (
        <button key="done" ref={gotIt} class="btn-primary" type="button" onClick={onDone}>
          {t.gotIt}
        </button>
      )}
    </div>
    </div>
  );
}

/** The card is sent to the left for "le", to the right for "la". */
const genderAt = (side: Side) => (side < 0 ? "m" : side > 0 ? "f" : "");

function GenderGame({ item, t, now, onAnswer, onPick }: { item: Item; t: Labels; now: Clock; onAnswer: (a: Answer) => void; onPick: OnPick }) {
  const fr = frenchSide(item.card);
  const started = useRef(now());
  const [drag, setDrag] = useState(0);
  const [held, setHeld] = useState(false);
  const [result, setResult] = useState<"" | "m" | "f">("");
  const finger = useRef<Push | null>(null);
  const swipe = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const later = useLater();
  useEffect(() => {
    started.current = now();
    setResult("");
    setDrag(0);
  }, [item]);

  function choose(gender: "m" | "f") {
    if (result) return;
    setResult(gender);
    const verdict: Verdict = gender === fr.gender ? "correct" : "wrong";
    const durationMs = now() - started.current;
    if (verdict === "correct") {
      // The card flies off to the side it was sent to.
      sfx.slide();
      onPick(verdict, buttons.current?.children[gender === "m" ? 0 : 1] ?? null);
    } else {
      // It comes back and shakes its head.
      setDrag(0);
      onPick(verdict, swipe.current);
    }
    later(verdict === "wrong" ? PICK_WRONG_MS : PICK_MS, () =>
      onAnswer({ verdict, typed: gender === "m" ? t.genderLeft : t.genderRight, durationMs, errorKind: verdict === "wrong" ? "gender" : "", sounded: true }),
    );
  }

  function dragTo(event: PointerEvent) {
    const push = finger.current;
    if (!push) return;
    // From here on it counts: felt, and seen on the button.
    if (follow(push, event.clientX, event.timeStamp)) buzz("light");
    setDrag(push.x - push.from);
  }

  /** The finger is lifted: far enough (or fast enough) is an answer, otherwise the card springs back. */
  function lift(event?: PointerEvent) {
    const push = finger.current;
    if (!push) return;
    finger.current = null;
    setHeld(false);
    const side = event ? genderAt(letGo(push, event.timeStamp)) : "";
    if (side) choose(side);
    else setDrag(0);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") choose("m");
      if (event.key === "ArrowRight") choose("f");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const flies = result === fr.gender ? result : "";
  const near = result ? "" : genderAt(pushedTo(drag));
  const tint = flies || (drag < -20 ? "m" : drag > 20 ? "f" : "");
  const side = (gender: "m" | "f") =>
    `gender-btn g-${gender} ${near === gender ? "is-near" : ""} ${result && gender === fr.gender ? (flies ? "is-right" : "is-right is-answer") : ""}`;
  return (
    <div class="game-stage">
    <div class="card-place">
    <div class="game-card">
      <div
        ref={swipe}
        class={`swipe-card ${tint ? `tint-${tint}` : ""} ${held ? "is-held" : ""} ${flies ? `fly-${flies}` : ""} ${flies && drag ? "is-thrown" : ""}`}
        style={{ transform: flies ? undefined : `translateX(${drag}px) rotate(${drag / 18}deg)` }}
        onPointerDown={(e) => {
          if (result || !e.isPrimary) return;
          finger.current = take(e.clientX, e.timeStamp);
          setHeld(true);
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={dragTo}
        onPointerUp={(e) => lift(e)}
        onPointerCancel={() => lift()}
      >
        <p class="game-eyebrow">{t.genderTitle}</p>
        <p class="game-prompt" lang={fr.lang}>
          {fr.word}
        </p>
        <p class="mt-2 text-ink-soft">{fr.other}</p>
      </div>
    </div>
    </div>
    <div class="session-controls">
      <div class="grid w-full grid-cols-2 gap-3" ref={buttons}>
        <button type="button" class={side("m")} onClick={() => choose("m")} disabled={!!result}>
          <Icon name="arrow-left" size={22} /> {t.genderLeft}
        </button>
        <button type="button" class={side("f")} onClick={() => choose("f")} disabled={!!result}>
          {t.genderRight} <Icon name="arrow-right" size={22} />
        </button>
      </div>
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
  now,
  ready,
  onCard,
  onDone,
}: {
  cards: QueueCard[];
  t: Labels;
  now: Clock;
  /** When the board lies on the table: the tiles are dealt onto it from then on. */
  ready: number;
  onCard: (card: QueueCard, a: Answer) => void;
  onDone: () => void;
}) {
  const left = useMemo(() => shuffle(cards.map((c) => c.id), "L" + cards.map((c) => c.id).join()), [cards]);
  const right = useMemo(() => shuffle(cards.map((c) => c.id), "R" + cards.map((c) => c.id).join()), [cards]);
  const [selected, setSelected] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const misses = useRef(new Set<string>());
  const started = useRef(now());
  const board = useRef<HTMLDivElement>(null);
  const later = useLater();
  const byId = new Map(cards.map((c) => [c.id, c]));
  const tile = (n: number) => board.current?.querySelector(`[data-n="${n}"]`);

  // Tiles are dealt one by one, left and right in turn, each with its tap.
  useLayoutEffect(() => {
    const taps = Array.from({ length: cards.length * 2 }, (_, n) => {
      const at = ready + n * PAIR_STEP_MS;
      dealTile(tile(n), at, n % 2 ? 6 : -6);
      return sfx.deal(at + PAIR_LAND_MS, n);
    });
    return () => taps.forEach((tap) => tap?.stop());
  }, []);

  function pickRight(id: string, el: Element) {
    if (!selected || matched.includes(id)) return;
    const first = tile(left.indexOf(selected) * 2);
    const at = beat();
    if (id === selected) {
      const card = byId.get(id)!;
      pop(el, at);
      pop(first, at);
      sparkle(el, at, 10);
      setMatched((m) => [...m, id]);
      onCard(card, {
        verdict: misses.current.has(id) ? "almost" : "correct",
        typed: card.answer,
        durationMs: now() - started.current,
        at,
      });
      setSelected(null);
      if (matched.length + 1 === cards.length) later(700, onDone);
    } else {
      misses.current.add(selected);
      sfx.wrong(at);
      buzz("wrong", at);
      shake(el, at);
      shake(first, at);
      setWrong(id);
      later(420, () => setWrong(null));
    }
  }

  return (
    <div class="game-stage">
    <div class="card-place">
    <div class="game-card">
      <p class="game-eyebrow">{matched.length === cards.length ? t.pairsDone : t.pairsTitle}</p>
      <div class="mt-4 grid w-full max-w-xl grid-cols-2 gap-3" ref={board}>
        <div class="space-y-2">
          {left.map((id, i) => {
            const c = byId.get(id)!;
            return (
              <button
                key={id}
                type="button"
                class={`pair-btn ${selected === id ? "is-selected" : ""} ${matched.includes(id) ? "is-matched" : ""}`}
                data-n={i * 2}
                onPointerMove={tilt.onPointerMove}
                onPointerLeave={tilt.onPointerLeave}
                onClick={() => {
                  if (matched.includes(id) || selected === id) return;
                  cue("select");
                  setSelected(id);
                }}
                lang={c.sourceLang}
              >
                <GenderWord c={c} word={c.text} lang={c.sourceLang} gender={c.sourceGender} labels={t.gender} />
              </button>
            );
          })}
        </div>
        <div class="space-y-2">
          {right.map((id, i) => {
            const c = byId.get(id)!;
            return (
              <button
                key={id}
                type="button"
                class={`pair-btn ${matched.includes(id) ? "is-matched" : ""} ${wrong === id ? "is-wrong" : ""}`}
                data-n={i * 2 + 1}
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
    </div>
    </div>
  );
}

/** A finished board: its pairs side by side, each with its sound. */
function PairsFace({ cards, t }: { cards: QueueCard[]; t: Labels }) {
  return (
    <div class="game-card">
      <p class="game-eyebrow">{t.pairsDone}</p>
      <ul class="pair-list">
        {cards.map((c) => {
          const fr = frenchSide(c);
          return (
            <li key={c.id}>
              <AudioButton src={c.audioUrl} text={spoken(c, fr.word, fr.lang, fr.gender)} lang={fr.lang} />
              <span lang={fr.lang}>
                <GenderWord c={c} word={fr.word} lang={fr.lang} gender={fr.gender} labels={t.gender} />
              </span>
              <span lang={otherSide(c).lang}>{fr.other}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Headphones mode
// ---------------------------------------------------------------------------

interface AudioLoopProps {
  card: QueueCard;
  place: string;
  table: Table;
  t: Labels;
  /** An earlier card is looked at: this one waits. */
  away: boolean;
  onCard: (c: QueueCard, a: Answer) => void;
}

function AudioLoop({ card, place, table, t, away, onCard }: AudioLoopProps) {
  const [running, setRunning] = useState(false);
  /** The card whose answer is showing: never the next one, not even for a moment. */
  const [shown, setShown] = useState("");
  /** The next word waits for the chime of the last answer. */
  const free = useRef(0);
  /** The card that was left with its answer showing: it still is when its player comes back. */
  const left = useRef("");
  const after = useAfterRender();

  useEffect(() => {
    if (away && running && shown === card.id) left.current = card.id;
  }, [away]);

  useEffect(() => {
    if (!running || away) return;
    if (left.current === card.id) {
      left.current = "";
      return;
    }
    let cancelled = false;
    (async () => {
      setShown("");
      const fr = frenchSide(card);
      const say = (at: number) => play(card.audioUrl, spoken(card, fr.word, fr.lang, fr.gender), fr.lang, "word", { at, auto: true });
      await say(free.current);
      if (cancelled) return;
      await new Promise((r) => setTimeout(r, 3500));
      if (cancelled) return;
      // The card is turned over to its translation, and the word is said once more.
      const at = table.begin();
      after(table.turn(at));
      setShown(card.id);
      await say(at + FLIP_LAND_MS + 70);
    })();
    return () => {
      cancelled = true;
    };
  }, [running, away, card.id]);

  function grade(knew: boolean) {
    // (The keys of the headphones are heard here also when an earlier card is in view.)
    if (away) return;
    const at = beat();
    free.current = at + 480;
    onCard(card, { verdict: knew ? "correct" : "wrong", typed: "", durationMs: 0, at });
  }

  useEffect(() => {
    const session = (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession;
    if (!session) return;
    session.metadata = new MediaMetadata({ title: place, artist: "Mots" });
    session.setActionHandler("nexttrack", () => grade(true));
    session.setActionHandler("previoustrack", () => grade(false));
    session.setActionHandler("pause", () => setRunning(false));
    session.setActionHandler("play", () => setRunning(true));
  });

  const fr = frenchSide(card);
  return (
    <div class="game-stage">
    <div class="card-place">
    <div class="game-card">
      <p class="game-eyebrow">{t.audioTitle}</p>
      <p class="text-sm text-ink-soft">{t.audioHint}</p>
      {shown === card.id ? (
        <>
          <p class="game-prompt mt-4" lang={fr.lang}>{fr.lang === "en" ? lightTo(card, sayWord(card, fr.word, fr.lang, fr.gender, "none")) : fr.word}</p>
          <p class="mt-2 text-xl text-sage-deep" lang={otherSide(card).lang}>{fr.other}</p>
        </>
      ) : (
        // Audio only: the word stays hidden until the answer is revealed.
        <div class="audio-wait">
          <Icon name="audio" size={56} />
          <p aria-live="polite">{running ? t.audioListening : t.audioPressStart}</p>
        </div>
      )}
    </div>
    </div>
    <div class="session-controls">
      <button class="btn-ghost" type="button" onClick={() => setRunning(!running)}>
        <Icon name={running ? "pause" : "play"} size={20} />
        {running ? t.audioPause : t.audioStart}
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

interface AnswerFaceProps {
  item: Item;
  answer: Answer;
  t: Labels;
  /** The word is being said. */
  saying: boolean;
  verdictLine?: preact.RefObject<HTMLParagraphElement | null>;
  /** What this answer has just earned (only as it is given). */
  children?: preact.ComponentChildren;
}

/** The solved side of a card: how it went, the right answer, and what helps to remember it. */
function AnswerFace({ item, answer, t, saying, verdictLine, children }: AnswerFaceProps) {
  const c = item.card;
  const fr = frenchSide(c);
  const other = otherSide(c);
  const task = typingTask(item, t);
  const answerLang: Lang =
    task?.answerLang ?? (item.game === "gender" ? fr.lang : c.targetLang);
  const solutionLang: Lang = item.game === "gender" ? fr.lang : task?.answerLang ?? answerLang;
  const grammar = isGrammarGame(item.game, fr.lang) ? grammarTask(item) : null;
  const solution =
    item.game === "gender"
      ? sideArticle({ word: fr.word, lang: fr.lang, gender: fr.gender, pos: c.pos, af: c.af }, "definite").full
      : task?.solution ?? sayWord(c, c.answer, c.targetLang, c.targetGender);
  const ok = answer.verdict === "correct";
  // A gloss that lists several meanings: show the one typed plus "También: …", or a short list.
  const listed = item.game === "write" || item.game === "write-rev" ? (item.game === "write" ? c.answer : c.text) : "";
  const listedSide = item.game === "write" ? { lang: c.targetLang, gender: c.targetGender } : { lang: c.sourceLang, gender: c.sourceGender };
  const alt = listed ? answerAlternatives(listed, listedSide.lang, answer.typed) : null;
  const say = (word: string) => sayWord(c, word, listedSide.lang, listedSide.gender);
  const shownSolution = alt && alt.alts.length > 0 ? (alt.matched && ok ? say(alt.matched) : alt.alts.slice(0, 4).map(say).join(" · ")) : solution;
  const alsoLine = alt && ok && alt.matched && alt.others.length > 0 ? fmt(t.alsoAccepted, { list: alt.others.join(", ") }) : "";
  // La mère, asked from le père: the hint is about the word that was typed.
  const [hinted, hintedGender] = grammar?.rights[0]?.word ? [grammar.rights[0].word, grammar.gender] : [fr.word, fr.gender];
  const hint =
    answerLang !== "en" && (answer.errorKind === "gender" || answer.verdict === "gender")
      ? genderHint(hinted, fr.lang)
      : null;
  const word = feedbackWord(item, t);
  return (
    <div class={`game-card feedback ${ok ? "is-ok" : answer.verdict === "wrong" ? "is-wrong" : "is-almost"}`}>
      {children}
      <p class="verdict" ref={verdictLine}>
        {answer.verdict !== "wrong" && <Icon name={ok ? "check" : answer.verdict === "gender" ? "gender" : "almost"} size={20} />}
        <span>
          {item.game === "audio"
            ? ok ? t.audioKnew : t.audioDidnt
            : ok ? t.correct
            : answer.verdict === "almost"
              ? answer.noArticle ? t.noArticleWord : answer.articleMissing ? t.articleMissing : answer.articleHere ? fmt(t.articleHere, { article: answer.articleHere }) : t.almost
              : answer.verdict === "gender" ? t.genderWrong : t.wrong}
        </span>
      </p>
      <p class="mt-2 font-display text-3xl tracking-tight" lang={solutionLang}>
        {item.game === "gender" || item.game === "article" ? (
          <ArticleWord word={fr.word} lang={fr.lang} gender={fr.gender} pos="noun" af={c.af} mode={grammar?.ask === "indefinite" ? "indefinite" : "definite"} labels={t.gender} />
        ) : (
          lightTo(c, shownSolution)
        )}
      </p>
      {alsoLine && <p class="mt-1 text-sm text-ink-soft" lang={listedSide.lang}>{alsoLine}</p>}
      {answer.typed && !ok && <p class="mt-1 text-sm text-ink-soft">{fmt(yourAnswerLabel(item.game, t), { typed: answer.typed.slice(0, 60) })}</p>}
      <div class="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm text-ink-soft">
        <AudioButton text={word.text} lang={word.lang} src={word.src} active={saying} />
        {/* (Not that of buy under bought.) */}
        {c.ipa && !(grammar && fr.lang === "en") && <span class="font-ipa">{c.ipa}</span>}
        {fr.lang !== "en" && answerLang !== "en" && c.plural && item.game !== "plural" && <span class="chip" lang={fr.lang}>pl. {c.plural}</span>}
        {fr.lang !== "en" && answerLang !== "en" && c.femForm && item.game !== "morph" && <span class="chip g-f" lang={fr.lang}><span class="chip-tag">{t.gender.tagF}</span> {c.femForm}</span>}
        <span>
          {sayWord(c, c.text, c.sourceLang, c.sourceGender)} → {sayWord(c, c.answer, c.targetLang, c.targetGender)}
        </span>
      </div>
      {fr.lang === "en" && <WordForms plural={item.game === "plural" ? "" : c.plural} verb={c.grammar?.verb} labels={t.forms} />}
      {hint && (
        <p class="hint-line">
          <Icon name="bulb" size={18} />
          <span>
            {hint.isException || hint.gender !== hintedGender
              ? fmt(t.hintException, { word: hinted, ending: hint.ending })
              : fmt(t.hint, { ending: hint.ending, gender: hint.gender === "m" ? t.masculine : t.feminine })}
          </span>
        </p>
      )}
      {c.falseFriend && c.note && <FalseFriend note={c.note} label={t.falseFriend} />}
      {c.mnemonic && <p class="hint-line"><Icon name="bulb" size={18} /><span>{c.mnemonic}</span></p>}
      {c.exampleFr && item.game !== "cloze" && (
        <p class="example mt-3 max-w-md text-left" lang={fr.lang}>
          <em>{c.exampleFr}</em>
          <span class="block text-xs text-ink-soft" lang={other.lang}>{c.exampleEs}</span>
        </p>
      )}
    </div>
  );
}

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
  const ok = answer.verdict === "correct";
  const place = useRef<HTMLDivElement>(null);
  const verdictLine = useRef<HTMLParagraphElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [saying, setSaying] = useState(false);
  const turnedAt = answer.turnedAt ?? 0;

  // The verdict shows as the card comes round. (A picked option has had its own reaction.)
  useLayoutEffect(() => {
    const seen = turnedAt + VERDICT_MS;
    if (ok) {
      pop(verdictLine.current, seen, 1.18);
      if (!answer.sounded) sparkle(place.current, seen, CARD_SPARKS);
    } else if (answer.verdict === "wrong" && !answer.sounded) shake(place.current, seen);
    nextButton.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (readFx().voice) {
      const word = feedbackWord(item, t);
      const at = Math.max((answer.at ?? 0) + WORD_AFTER_MS, turnedAt + FLIP_LAND_MS + 70);
      void play(word.src, word.text, word.lang, "word", { at, auto: true, onStart: () => setSaying(true) }).finally(() => setSaying(false));
    }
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
    <div class="card-place" ref={place}>
      <AnswerFace item={item} answer={answer} t={t} saying={saying} verdictLine={verdictLine}>
        {xp > 0 && <span class="xp-float">{fmt(t.xpEarned, { xp })}</span>}
        {combo >= 3 && ok && <span class="combo-badge"><Icon name="flame" size={16} /> {fmt(t.combo, { n: combo })}</span>}
      </AnswerFace>
    </div>
    <div class="session-controls">
      {!ok && answer.typed && item.game !== "choice" && item.game !== "gender" && item.game !== "article" && (
        <button class="btn-ghost" type="button" onClick={onOverride}>
          {t.iWasRight}
        </button>
      )}
      <button ref={nextButton} class="btn-primary" type="button" onClick={onNext}>
        {t.next} <Icon name="arrow-right" size={20} />
      </button>
    </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// End of the round
// ---------------------------------------------------------------------------

interface Summary {
  xp: number;
  level: { name: string };
  levelUp: boolean;
  streak: number;
  goal: number;
  doneToday: number;
}

const CONFETTI = ["#c4553d", "#5f7a61", "#d9a441", "#3d6e8f", "#a8487a"];

/**
 * The end of the round, on one clock that starts at `at`: the card lands, the results are dealt
 * onto it while the XP counts up, and the last chord sounds as the number stops. The server's part
 * (streak, goal, level) joins in when it comes; nothing waits for it.
 */
function RoundSummary({
  at,
  stats,
  summary,
  saving,
  eyebrow,
  mistakes,
  t,
  children,
}: {
  at: number;
  stats: Stats;
  summary: Summary | null;
  saving: boolean;
  eyebrow: string;
  mistakes: QueueCard[];
  t: Labels;
  children: preact.ComponentChildren;
}) {
  const accuracy = stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;
  const goalDone = summary ? summary.doneToday >= summary.goal : false;
  const place = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLParagraphElement>(null);
  const levelLine = useRef<HTMLParagraphElement>(null);
  const goalRow = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState(0);
  const xp = useCountUp(target, { at: at + DEAL_LAND_MS, ms: SUMMARY_CHORD_MS - DEAL_LAND_MS });
  const later = useLater();
  const news = useRef(summary);
  news.current = summary;
  const played = useRef<"" | "fanfare" | "level">("");
  const rained = useRef(false);
  const chord = at + SUMMARY_CHORD_MS;

  useEffect(() => setTarget(summary?.xp ?? stats.xp), [summary]);

  function rain(when: number) {
    if (rained.current) return;
    rained.current = true;
    confetti(CONFETTI, when);
  }

  useLayoutEffect(() => {
    const tiles = place.current?.querySelectorAll(".stat-tile") ?? [];
    const sounds = SUMMARY_TILES_MS.map((ms, i) => {
      dealTile(tiles[i], at + ms - PAIR_LAND_MS, (i - 1) * 5);
      return sfx.deal(at + ms, i);
    });
    if (stats.xp > 0) SUMMARY_TICKS_MS.forEach((ms, i) => sounds.push(sfx.tick(at + ms, i)));
    // The tune is chosen at the last moment: by then the server has usually said whether there is a new level.
    const longest = SUMMARY_CHORD_MS - LEVEL_UP_CHORD_MS;
    later(Math.max(0, at + longest - 90 - performance.now()), () => {
      played.current = news.current?.levelUp ? "level" : "fanfare";
      sounds.push(played.current === "level" ? sfx.levelUp(chord - LEVEL_UP_CHORD_MS) : sfx.fanfare(chord - FANFARE_CHORD_MS));
      buzz("big", chord);
    });
    pop(number.current, chord, 1.12);
    if (accuracy === 100) rain(chord);
    return () => sounds.forEach((sound) => sound?.stop(120));
  }, []);

  useLayoutEffect(() => {
    if (!summary) return;
    const now = performance.now();
    dealTile(goalRow.current, Math.max(at + SUMMARY_GOAL_MS - PAIR_LAND_MS, now), 0);
    if (goalDone || summary.levelUp) rain(Math.max(chord, now));
    if (!summary.levelUp) return;
    // The new line makes room for itself: what is below it glides down.
    const line = levelLine.current;
    const room = (line?.offsetHeight ?? 0) + 8;
    for (let el = line?.nextElementSibling; el; el = el.nextElementSibling) {
      if (!el.classList.contains("stat-tiles")) move(el, [{ ms: 0, transform: `translateY(${-room}px)`, easing: "ease-out" }, { ms: 260, transform: "translateY(0)" }], now);
    }
    // Too late for the tune of the round: the new level gets its own, after it.
    const when = played.current === "fanfare" ? Math.max(chord + 700, now + LEVEL_UP_CHORD_MS) : chord;
    if (played.current === "fanfare") sfx.levelUp(when - LEVEL_UP_CHORD_MS);
    fadeIn(line, now);
    pop(line, when, 1.14);
    burst(line, fxColors, { at: when, count: 28, power: 2, ring: false });
  }, [summary]);

  return (
    <div class="game-stage is-summary">
      <div class="card-place" ref={place}>
        <div class="game-card">
          <p class="game-eyebrow">{eyebrow}</p>
          <p class="summary-xp" ref={number}>{fmt(t.xpEarned, { xp })}</p>
          {summary?.levelUp && <p class="mt-2 text-lg text-terracotta-deep" ref={levelLine}>{fmt(t.levelUp, { level: summary.level.name })}</p>}
          <div class="stat-tiles mt-6 grid w-full max-w-md grid-cols-3 gap-2 text-sm">
            <div class="stat-tile"><p class="font-display text-2xl">{accuracy}%</p><p class="text-xs text-ink-soft">{t.accuracy}</p></div>
            <div class="stat-tile"><p class="font-display text-2xl">{stats.bestCombo}</p><p class="text-xs text-ink-soft">{t.bestCombo}</p></div>
            <div class="stat-tile"><p class="font-display text-2xl">{stats.newLearned}</p><p class="text-xs text-ink-soft">{t.newLearned}</p></div>
          </div>
          {(summary || saving) && (
            <div class="goal-row mt-5 w-full max-w-md" ref={goalRow}>
              {summary && (
                <>
                  <div class="goal-ring-row">
                    {goalDone ? (
                      <span class="with-sign text-sage-deep"><Icon name="check" size={18} /> {t.goalDone}</span>
                    ) : (
                      <span>{fmt(t.goalProgress, { done: summary.doneToday, goal: summary.goal })}</span>
                    )}
                    <span class="with-sign sign-flame"><Icon name="flame" size={18} /> {fmt(t.streakDays, { n: summary.streak })}</span>
                  </div>
                  <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-cream">
                    <div class="goal-bar" style={{ width: `${Math.min(100, Math.round((summary.doneToday / Math.max(1, summary.goal)) * 100))}%` }} />
                  </div>
                </>
              )}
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
        </div>
      </div>
      <div class="session-controls">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Round
// ---------------------------------------------------------------------------

/** Survival: three hearts. One is lost the moment a wrong answer is heard (`at`). */
function Lives({ left, at, label }: { left: number; at?: number; label: string }) {
  const hearts = useRef<HTMLSpanElement>(null);
  const before = useRef(left);
  useLayoutEffect(() => {
    if (left < before.current) shake(hearts.current, Math.max(at ?? 0, performance.now()));
    before.current = left;
  }, [left]);
  return (
    <span class="lives" ref={hearts} role="img" aria-label={`${label}: ${Math.max(0, left)}`}>
      {[0, 1, 2].map((i) => <Icon key={i} name={i < left ? "heart-fill" : "heart"} size={20} />)}
    </span>
  );
}

const NO_STATS = { correct: 0, answered: 0, combo: 0, bestCombo: 0, newLearned: 0, genderErrors: 0, xp: 0 };
type Stats = typeof NO_STATS;

type Loaded = { kind: "cards"; cards: QueueCard[] } | { kind: "empty" } | { kind: "over" } | { kind: "error"; message: string };

/** The round before this one may still be storing its last answers, and what is due depends on them. */
let storing: Promise<unknown> = Promise.resolve();
const STORING_MS = 4000;

export default function Round({ deckId = "", mode, size, cardIds = "", resume, challengeId = "", title, tile, exitHref, labels: t, shell }: Props) {
  const [phase, setPhase] = useState<"opening" | "error" | "empty" | "playing" | "summary">("opening");
  const [error, setError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  /** A picked option has its chime, combo and XP at once; the card turns over a moment later. */
  const [picked, setPicked] = useState<{ verdict: Verdict; at: number } | null>(null);
  const [stats, setStats] = useState<Stats>(resume?.stats ?? NO_STATS);
  const statsRef = useRef(stats);
  const [lives, setLives] = useState(3);
  const [mistakes, setMistakes] = useState<QueueCard[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [saving, setSaving] = useState(true);
  /** What has been solved in this round, to look back at. */
  const [solved, setSolved] = useState<PastCard[]>([]);
  /** Pairs found on the board in play. */
  const found = useRef(0);
  const [practice, setPractice] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const table = useState(() => new Table())[0];
  const after = useAfterRender();
  /** When the card in play lies on the table, and when the summary began (performance.now()). */
  const ready = useRef(0);
  const endedAt = useRef(0);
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
  if (tile) fxColors = [deckColorHex(deckColorFor(tile)), ...SPARK_COLORS];

  useEffect(() => {
    applyMotionAttr();
    // Headphones go to sleep between sounds and would swallow the start of the next word.
    const release = holdAudio({ background: mode === "audio" });
    return () => {
      release();
      table.leave();
      stopSpeaking();
    };
  }, []);

  // The deck is on the table from the first paint and is shuffled while its cards are fetched.
  useEffect(() => {
    let live = true;
    (async () => {
      setPhase("opening");
      const loading = load();
      await pageSettled();
      if (live && mode !== "audio") await table.shuffle(loading, () => live, setShuffling);
      const result = await loading;
      if (live) open(result);
    })();
    return () => {
      live = false;
    };
  }, [practice]);

  // The next words are fetched ahead: each is ready when it has to be said.
  useEffect(() => {
    prepare(items.slice(index, index + 3).map((next) => feedbackWord(next, t)));
  }, [items, index]);

  async function load(): Promise<Loaded> {
    // A saved session whose last card was already answered has nothing left to play: show its summary.
    if (resume && resume.position >= resume.cardIds.length) return { kind: "over" };
    const params = new URLSearchParams({ mode, size: String(size) });
    if (deckId) params.set("deck", deckId);
    if (cardIds) params.set("cards", cardIds);
    if (resume) params.set("cards", resume.cardIds.slice(resume.position).join(","));
    if (challengeId) params.set("challenge", challengeId);
    if (practice) params.set("practice", "1");
    try {
      await Promise.race([storing, new Promise((resolve) => setTimeout(resolve, STORING_MS))]);
      const response = await fetch(`/api/study/queue?${params}`);
      const data = (await response.json()) as { cards?: QueueCard[]; error?: string };
      if (!response.ok) return { kind: "error", message: data.error ?? "" };
      let cards = data.cards ?? [];
      if (resume) {
        // The remaining cards in their saved order; a card deleted meanwhile is simply not there.
        const order = resume.cardIds;
        cards = cards.filter((c) => order.includes(c.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      }
      if (cards.length > 0) return { kind: "cards", cards };
      // Resuming with every remaining card gone: close the session with its summary, not a dead end.
      return { kind: resume ? "over" : "empty" };
    } catch {
      return { kind: "error", message: "" };
    }
  }

  /** The first card comes off the deck: the question, a message, or the summary of a finished session. */
  function open(result: Loaded) {
    const at = table.begin();
    after(table.draw(at));
    ready.current = at + FLIP_LAND_MS;
    if (result.kind === "over") return end(at);
    if (result.kind === "error") setError(result.message);
    if (result.kind === "cards") {
      const { cards } = result;
      if (!resume) allIds.current = cards.map((c) => c.id);
      dealtOn = today();
      setItems(cards.map((card) => ({ card, game: gameFor(mode, playable(card), dealtOn), retry: false })));
      setIndex(0);
      setSolved([]);
      roundId.current = resume?.id ?? newRoundId();
      startedAt.current = resume?.startedAt ?? new Date().toISOString();
      setPhase("playing");
      return;
    }
    setPhase(result.kind);
  }

  const item = items[index];
  /** Its number in the session, as the line above the card says it. */
  const cardNumber = base + index + 1;

  /** An answered card can be looked at again from now on. */
  function keep(of: Item, a: Answer) {
    const face = (saying: boolean) => <AnswerFace item={of} answer={a} t={t} saying={saying} />;
    setSolved((all) => [...all, { n: cardNumber, ids: [of.card.id], face, word: feedbackWord(of, t) }]);
  }

  function submit(card: QueueCard, game: string, a: Answer, combo: number) {
    const sending = postAnswer(card, game, a, combo);
    pendingSaves.current.push(sending);
    return sending;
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

  const comboAfter = (verdict: Verdict) => (verdict === "wrong" ? 0 : statsRef.current.combo + 1);

  /** The card is turned over to its answer. A typed answer is heard as its verdict comes into view. */
  function onAnswer(a: Answer) {
    if (!item) return;
    const turnedAt = table.begin();
    after(table.turn(turnedAt));
    const at = a.sounded && picked ? picked.at : turnedAt + VERDICT_MS;
    if (!a.sounded) verdictSound(a.verdict, comboAfter(a.verdict), at);
    setAnswer({ ...a, at, turnedAt });
  }

  /** Choice/gender: the chime, the jump and the sparks (or the shake) of `el` come together, the moment an option is picked. */
  const pick: OnPick = (verdict, el) => {
    const at = beat();
    verdictSound(verdict, comboAfter(verdict), at);
    if (verdict === "wrong") shake(el, at);
    else {
      pop(el, at, 1.035);
      sparkle(el, at);
    }
    setPicked({ verdict, at });
  };

  function next(override = false) {
    if (!item || !answer) return;
    const at = table.begin();
    const final: Answer = override ? { ...answer, verdict: "correct", override: true } : answer;
    const combo = record(item.card, item.game, final);
    void submit(item.card, item.game, final, combo);
    keep(item, final);
    const failed = final.verdict === "wrong";
    const again = failed && !item.retry && mode !== "survival" && mode !== "audio";
    let queue = items;
    if (again) {
      queue = [...items, { ...item, retry: true, game: item.game === "discover" ? "choice" : item.game }];
      setItems(queue);
    }
    setAnswer(null);
    setPicked(null);
    // A missed card visibly goes back into the pile: it will come again.
    after(table.next(at, again));
    ready.current = at + DEAL_LAND_MS;
    if ((mode === "survival" && failed && lives - 1 <= 0) || index + 1 >= queue.length) end(at);
    else setIndex(index + 1);
  }

  /** The round is over: its summary is shown at once, and the server's part is added when it answers. */
  function end(at: number) {
    endedAt.current = at;
    setPhase("summary");
    storing = store();
  }

  async function store() {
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
    setSaving(false);
    saveSession("finish");
    await sessionQueue.current;
    // Everything is stored: the page the ✕ leads to can be fetched with today's numbers.
    warmPage(exitHref);
  }

  // ---- render --------------------------------------------------------------

  const look = useLookBack({
    table,
    solved,
    asked: answer ? "" : (item?.card.id ?? ""),
    closed: phase !== "playing",
    // An option has been picked, or the last pair found: the next thing is on its way.
    busy: (picked !== null && answer === null) || (mode === "pairs" && found.current >= Math.min(5, items.length - index)),
    onward: answer ? () => next(false) : undefined,
    labels: { previous: shell.previousCard, next: shell.nextCard },
  });

  const back = exitHref;
  // The counter and XP move at the moment of the answer, not when "next" is pressed.
  const verdict = answer?.verdict ?? picked?.verdict;
  const good = item && verdict && verdict !== "wrong";
  const liveCombo = verdict ? (good ? stats.combo + 1 : 0) : stats.combo;
  const liveXp = stats.xp + (good ? lastXpPreview(item.game, verdict, stats.combo + 1) : 0);
  // Leaving a started session keeps it: the study tab says so.
  const leaveHref = tracked && phase === "playing" && stats.answered > 0 ? exitHref + (exitHref.includes("?") ? "&" : "?") + "saved=1" : exitHref;
  // How many cards there will be, before they are here: what was asked for.
  const total = base + (items.length || (resume ? resume.cardIds.length - base : cardIds ? cardIds.split(",").length : challengeId ? 0 : size));
  const message = phase === "error" || phase === "empty";
  const progress = phase === "summary" ? 100 : Math.round(((base + index) / Math.max(1, total)) * 100);
  const position = total === 0 ? "" : fmt(shell.cardOf, { i: Math.min(look.n || cardNumber, total), n: total });

  let stage: preact.ComponentChildren = null;
  if (phase === "opening") {
    stage = <Deck label={t.shuffling} shuffling={shuffling} onSkip={table.skip} />;
  } else if (phase === "error") {
    stage = (
      <div class="game-stage">
        <div class="card-place">
          <div class="game-card">
            <p class="font-display text-3xl">{t.roundFailed}</p>
            <p class="mt-2 max-w-md text-sm text-ink-soft">{error || t.roundFailedHint}</p>
          </div>
        </div>
        <div class="session-controls">
          <a class="btn-primary" href={back}>{t.exitRound}</a>
        </div>
      </div>
    );
  } else if (phase === "empty") {
    stage = (
      <div class="game-stage">
        <div class="card-place">
          <div class="game-card">
            <p class="font-display text-3xl">{practice ? t.noCards : t.nothingDue}</p>
            <p class="mt-2 max-w-md text-sm text-ink-soft">{practice ? t.noCardsHint : t.nothingDueHint}</p>
          </div>
        </div>
        <div class="session-controls">
          {practice ? (
            <a class="btn-primary" href={back}>{t.exitRound}</a>
          ) : (
            <div class="session-controls-row">
              <a class="btn-ghost" href={back}>{t.exitRound}</a>
              <button class="btn-primary" type="button" onClick={() => setPractice(true)}>
                {t.practiceAnyway}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  } else if (phase === "summary") {
    stage = (
      <RoundSummary
        at={endedAt.current}
        stats={stats}
        summary={summary}
        saving={saving}
        eyebrow={`${challengeId ? t.challenge : t.summaryTitle} · ${title}`}
        mistakes={mistakes}
        t={t}
      >
        {mistakes.length > 0 && (
          <a class="btn-primary" href={`/app/study/play?mode=write&cards=${mistakes.map((c) => c.id).join(",")}`}>
            {t.repeatMistakes}
          </a>
        )}
        <div class="session-controls-row is-even">
          <a class="btn-ghost" href={`/app/study/play?mode=${mode}${deckId ? `&deck=${deckId}` : ""}&size=${size}`}>
            {t.playAgainBtn}
          </a>
          <a class={mistakes.length > 0 ? "btn-ghost" : "btn-primary"} href={back}>{t.exitRound}</a>
        </div>
      </RoundSummary>
    );
  } else if (mode === "pairs") {
    const start = index;
    stage = (
      <PairsBoard
        key={start}
        cards={items.slice(start, start + 5).map((i) => i.card)}
        t={t}
        now={look.now}
        ready={ready.current}
        onCard={(card, a) => {
          found.current += 1;
          const combo = record(card, "pairs", a);
          void submit(card, "pairs", a, combo);
          sfx.snap(a.at);
          if (combo >= 3) sfx.combo(combo, a.at);
          buzz("right", a.at);
        }}
        onDone={() => {
          const at = table.begin();
          const cards = items.slice(start, start + 5).map((i) => i.card);
          found.current = 0;
          setSolved((all) => [...all, { n: cardNumber, ids: cards.map((c) => c.id), face: () => <PairsFace cards={cards} t={t} /> }]);
          after(table.next(at));
          ready.current = at + DEAL_LAND_MS;
          if (start + 5 >= items.length) end(at);
          else setIndex(start + 5);
        }}
      />
    );
  } else if (item && mode === "audio") {
    stage = (
      <AudioLoop
        card={item.card}
        place={`${index + 1}/${items.length}`}
        table={table}
        t={t}
        away={look.away}
        onCard={(card, a) => {
          const at = table.begin();
          const combo = record(card, "audio", a);
          void submit(card, "audio", a, combo);
          keep(item, a);
          verdictSound(a.verdict, combo, a.at);
          after(table.next(at));
          if (index + 1 >= items.length) end(at);
          else setIndex(index + 1);
        }}
      />
    );
  } else if (item) {
    stage = answer ? (
      <Feedback
        key={`${item.card.id}-${index}-answer`}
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
        key={`${item.card.id}-${index}`}
        item={item}
        t={t}
        table={table}
        onDone={() => {
          // After meeting a new word, check it right away with the choice game: a question, and it is asked in silence.
          const at = table.begin();
          stopSpeaking(FLIP_TURN_MS);
          after(table.turn(at));
          const updated = items.slice();
          updated[index] = { ...item, game: "choice" };
          setItems(updated);
        }}
      />
    ) : item.game === "choice" ? (
      <ChoiceGame key={`${item.card.id}-${index}-choice`} item={item} t={t} now={look.now} onAnswer={onAnswer} onPick={pick} />
    ) : item.game === "gender" ? (
      <GenderGame key={`${item.card.id}-${index}`} item={item} t={t} now={look.now} onAnswer={onAnswer} onPick={pick} />
    ) : (
      <TypingGame key={`${item.card.id}-${index}`} item={item} t={t} now={look.now} ready={ready.current} onAnswer={onAnswer} />
    );
  }

  const left = items.length - index - 1;
  return (
    <div class="session">
      <SessionBar
        exitHref={leaveHref}
        exitLabel={shell.exitSession}
        progress={message ? undefined : progress}
        progressLabel={shell.progress}
        xp={phase === "playing" || phase === "opening" ? liveXp : undefined}
        xpTemplate={shell.xp}
        badges={phase === "playing" && mode === "survival" ? <Lives left={lives - (verdict === "wrong" ? 1 : 0)} at={answer?.at ?? picked?.at} label={t.lives} /> : undefined}
        combo={phase === "playing" ? liveCombo : 0}
        comboAt={answer?.at ?? picked?.at}
        comboTemplate={t.combo}
      />
      {!message && phase !== "summary" && (
        <SessionEyebrow tile={tile} title={title} place={position} back={look.open ? look.back : undefined} backLabel={shell.lookBack} />
      )}
      <CardTable table={table} pile={phase !== "playing" ? 0 : mode === "pairs" ? Math.ceil((left - 4) / 5) : left} look={look}>
        {stage}
      </CardTable>
    </div>
  );
}

function lastXpPreview(game: CardGame, verdict: Verdict, combo: number): number {
  const production = !RECOGNITION.has(game);
  return (verdict === "correct" ? 10 : 5) + (production ? 5 : 0) + (combo >= 10 ? 5 : combo >= 5 ? 3 : combo >= 3 ? 1 : 0);
}
