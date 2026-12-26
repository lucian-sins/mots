/**
 * Server-side check of typed answers, so XP and the FSRS grade do not rest on
 * a verdict the client claims. Uses the same `gradeAnswer` rules as the games.
 */

import { type Card, type Deck } from "./decks";
import { AF_VERIFIED, articleFacts, articleForms, sideArticle } from "./articles";
import { PRONOUNS, type Person, type Tense, conjugate, withPronoun } from "./conjugate";
import { type Grammar, type GrammarGame, bestVerdict, grammarTasks, isGrammarGame } from "./grammar";
import { type Verdict, acceptedAnswers, gradeAnswer } from "./grading";
import { type Gender, type Lang, MODE_LANGS, type Mode, learntIsSource, learntLang } from "./lang";

/** Games whose answer is typed text the server can grade from the card. */
export const TYPED_GAMES: ReadonlySet<string> = new Set(["write", "write-rev", "article", "dictation", "cloze", "morph", "plural", "conjugation"]);

const RANK: Record<Verdict, number> = { wrong: 0, almost: 1, gender: 1, correct: 2 };

/**
 * Every typed form a card answer allows: each listed alternative ("con, junto con" → two), a noun
 * bare or with its article (`mode` "none" counts as definite); `fullOnly` keeps just the article
 * forms. The server and the client build their accepted lists with this one function.
 */
export function typedForms(word: string, lang: Lang, noun: boolean, gender: Gender, mode: string, fullOnly = false, af: number = AF_VERIFIED): string[] {
  const alternatives = acceptedAnswers(word, lang);
  if (alternatives.length === 0) alternatives.push(word);
  if (!noun) return alternatives;
  const m = (mode === "none" ? "definite" : mode) as Parameters<typeof articleForms>[1];
  return alternatives.flatMap((alt) => {
    // The displayed article only: l'homme (not le homme), le héros (not l'héros), les gens, el agua;
    // an épicène noun takes either gender. A side that shows no article accepts the bare word only.
    const fulls = articleForms({ word: alt, lang, gender, pos: "noun", af }, m);
    if (fulls.length === 0) return [alt];
    return fullOnly ? fulls : [alt, ...fulls];
  });
}

/** Does this card side show an article? (the same decision as the card display; the "to" of a verb is none) */
export function sideShowsArticle(card: Card, word: string, lang: Lang, gender: Gender, mode: Mode): boolean {
  const { article } = sideArticle({ word, lang, gender, pos: card.pos, af: articleFacts(card, mode) });
  return article !== "" && article !== "to";
}

function accepted(card: Card, deck: Deck, word: string, lang: Lang, gender: Gender): string[] {
  return typedForms(word, lang, sideShowsArticle(card, word, lang, gender, deck.mode), gender, deck.articleMode, false, articleFacts(card, deck.mode));
}

/** A word being learnt that the dictionary says is not a noun (or a phrase): a typed article is not part of the answer. */
export function takesNoArticle(card: Pick<Card, "pos">, lang: Lang, learnt: Lang): boolean {
  return lang === learnt && card.pos !== "" && card.pos !== "noun";
}

/** Accepted answers and their language for a typed game, or null when the server cannot tell. */
export function acceptedFor(card: Card, deck: Deck, game: string): { accepted: string[]; lang: Lang } | null {
  const { source, target } = MODE_LANGS[deck.mode];
  const learnt = learntLang(deck.mode);
  const learntIsText = learntIsSource(deck.mode);
  const french = learntIsText ? card.text : card.answer;
  const frenchGender = learntIsText ? card.sourceGender : card.targetGender;
  switch (game) {
    case "write":
      return { accepted: accepted(card, deck, card.answer, target, card.targetGender), lang: target };
    case "write-rev":
      return { accepted: accepted(card, deck, card.text, source, card.sourceGender), lang: source };
    case "dictation":
      return { accepted: accepted(card, deck, french, learnt, frenchGender), lang: learnt };
    case "cloze":
      return french ? { accepted: [french], lang: learnt } : null;
    case "conjugation": {
      // The client picks person and tense per day; any form of the verb can be right.
      const verb = french.toLowerCase();
      const forms = new Set<string>();
      for (const tense of ["present", "passe"] as Tense[]) {
        for (let person = 0; person < PRONOUNS.length; person++) {
          const form = conjugate(verb, tense, person as Person);
          if (form) {
            forms.add(form);
            forms.add(withPronoun(person as Person, form));
          }
        }
      }
      return forms.size > 0 ? { accepted: [...forms], lang: "fr" } : null;
    }
    default:
      return null;
  }
}

/** Everything a game on grammar can have asked about this card. */
function tasksFor(card: Card, deck: Deck, game: GrammarGame, grammar: Grammar | null) {
  const [french, frenchGender] = learntIsSource(deck.mode) ? [card.text, card.sourceGender] : [card.answer, card.targetGender];
  return grammarTasks(game, { id: card.id, isNew: false, stability: 0, french, frenchGender, pos: card.pos, af: articleFacts(card, deck.mode), grammar, exampleFr: "" });
}

/** Can the server tell what is right in this game for this card? */
export function isGradeable(card: Card, deck: Deck, game: string, grammar: Grammar | null = null): boolean {
  return isGrammarGame(game, learntLang(deck.mode)) ? tasksFor(card, deck, game, grammar).length > 0 : acceptedFor(card, deck, game) !== null;
}

/** The server's own verdict for a typed answer; null when it cannot grade this game or card. */
export function gradeTyped(card: Card, deck: Deck, game: string, typed: string, grammar: Grammar | null = null): Verdict | null {
  if (!TYPED_GAMES.has(game)) return null;
  if (isGrammarGame(game, learntLang(deck.mode))) {
    const tasks = tasksFor(card, deck, game, grammar);
    return tasks.length > 0 ? bestVerdict(typed.slice(0, 200), tasks) : null;
  }
  const spec = acceptedFor(card, deck, game);
  if (!spec) return null;
  // The server is lenient about articles; the client may be stricter ("Practise" mode) and that stands.
  return gradeAnswer(typed.slice(0, 200), spec.accepted, false, spec.lang, takesNoArticle(card, spec.lang, learntLang(deck.mode)));
}

/** The lower of two verdicts: a client can ask for less than the server grants, never more. */
export function lowerVerdict(claimed: Verdict, graded: Verdict): Verdict {
  return RANK[graded] < RANK[claimed] ? graded : claimed;
}
