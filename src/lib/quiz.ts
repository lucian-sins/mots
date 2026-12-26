/**
 * Questions made from the words of a deck, for the class tests and the live class game: the prompt is
 * the learner's own language and the answer is always in the one they learn. A question carries its answer, so it
 * stays on the server; `asked` is the part a student may see.
 */

import { acceptedFor, takesNoArticle } from "./answer-check";
import { articleFacts, sideArticle } from "./articles";
import type { Card, Deck } from "./decks";
import { foldForSearch } from "./fold";
import { gradeAnswer } from "./grading";
import { type LearntLang, learntIsSource, learntLang, otherLang } from "./lang";

export type QuizKind = "choice" | "write";

export interface Question {
  cardId: string;
  prompt: string;
  lang: "es" | "en";
  /** The language of the answer; tests made before there was a second one do not say it: French. */
  learnt?: LearntLang;
  /** The answer as shown ("la maison"). */
  answer: string;
  /** What is accepted when it is typed. */
  accepted: string[];
  /** A verb, an adverb…: a typed article is a mistake. */
  noArticle: boolean;
  /** The options, the answer among them (empty when it is typed). */
  options: string[];
}

export const OPTIONS = 4;
/** Fewer different words than this cannot make a question with options. */
export const MIN_QUIZ_WORDS = 4;

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Up to `count` questions, or null when the deck has too few different words. */
export function buildQuestions(cards: readonly Card[], deck: Deck, count: number, kind: QuizKind, random: () => number = Math.random): Question[] | null {
  const frFirst = learntIsSource(deck.mode);
  const lang = otherLang(deck.mode);
  const learnt = learntLang(deck.mode);
  const words = cards.flatMap((card) => {
    const word = frFirst ? card.text : card.answer;
    const prompt = (frFirst ? card.answer : card.text).trim();
    if (!word.trim() || !prompt) return [];
    const mode = learnt !== "en" && deck.articleMode === "none" ? "definite" : deck.articleMode;
    const answer = sideArticle({ word, lang: learnt, gender: frFirst ? card.sourceGender : card.targetGender, pos: card.pos, af: articleFacts(card, deck.mode) }, mode).full || word;
    const accepted = [answer, ...(acceptedFor(card, deck, frFirst ? "write-rev" : "write")?.accepted ?? [word])];
    return [{ card, prompt, answer, accepted, asks: foldForSearch(prompt), says: foldForSearch(answer) }];
  });
  // Two cards may ask the same ("coche" → voiture, auto): one question, both answers right.
  const byPrompt = new Map<string, typeof words>();
  for (const word of words) byPrompt.set(word.asks, [...(byPrompt.get(word.asks) ?? []), word]);
  if (byPrompt.size < MIN_QUIZ_WORDS || new Set(words.map((word) => word.says)).size < MIN_QUIZ_WORDS) return null;

  return shuffled([...byPrompt.values()], random)
    .slice(0, count)
    .map((same) => {
      const { card, prompt, answer } = same[0]!;
      let options: string[] = [];
      if (kind === "choice") {
        const right = new Set(same.map((word) => word.says));
        const others = shuffled(words, random).filter((word) => !right.has(word.says));
        // The same kind of word first: a verb among nouns gives the answer away.
        others.sort((a, b) => Number(b.card.pos === card.pos) - Number(a.card.pos === card.pos));
        const seen = new Set<string>();
        const wrong = others.filter((word) => !seen.has(word.says) && seen.add(word.says)).slice(0, OPTIONS - 1);
        options = shuffled([answer, ...wrong.map((word) => word.answer)], random);
      }
      return { cardId: card.id, prompt, lang, learnt, answer, accepted: [...new Set(same.flatMap((word) => word.accepted))], noArticle: takesNoArticle(card, learnt, learnt), options };
    });
}

/** What a student sees of a question. */
export const asked = ({ prompt, lang, learnt = "fr", options }: Question) => ({ prompt, lang, learnt, options });

/** 1 for a right answer, half a point for a small slip (an accent, a letter, the article), else 0. */
export function pointsFor(question: Question, given: string): number {
  if (question.options.length > 0) return given === question.answer ? 1 : 0;
  const verdict = gradeAnswer(given.slice(0, 200), question.accepted, false, question.learnt ?? "fr", question.noArticle);
  return verdict === "correct" ? 1 : verdict === "wrong" ? 0 : 0.5;
}

/** The mark out of ten, with one decimal. */
export const gradeOf = (points: number, total: number): number => (total > 0 ? Math.round((points / total) * 100) / 10 : 0);

export function parseQuestions(raw: unknown): Question[] {
  try {
    const value: unknown = JSON.parse(String(raw));
    return Array.isArray(value) ? (value as Question[]) : [];
  } catch {
    return [];
  }
}
