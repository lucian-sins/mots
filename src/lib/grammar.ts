/**
 * The games on grammar: the article of a French noun, the word of the other gender, the plural. What is right comes from
 * our own word list, which only the server reads (commonGrammar in common-words.ts), and for the article from the checked
 * facts of the card. Here is how it is asked, and what a typed answer is worth; the games and the server both use it.
 */

import { AF_EPICENE, AF_PLURAL_ONLY, AF_VERIFIED, sideArticle } from "./articles";
import type { PlayableCard } from "./games";
import { type Verdict, levenshtein, normalizeAnswer, stripAccents } from "./grading";
import type { ArticleMode, Gender } from "./lang";

/** What the word list knows about the French word of a card. */
export interface Grammar {
  word: string;
  /** Only nouns have an article: belle, quelle. */
  noun: boolean;
  /** "" for a noun with one form for both genders (élève), and for all other words. */
  gender: Gender;
  /** The word for the other gender (fille: garçon and fils), the feminine of an adjective. */
  partners: string[];
  /** The plural of a noun; "" when it is hardly ever used. */
  plural: string;
  /** Right as well, but not shown: la professeur, maxima. */
  otherPartners: string[];
  otherPlurals: string[];
}

export type GrammarGame = "article" | "morph" | "plural";
export const GRAMMAR_GAMES: ReadonlySet<string> = new Set<GrammarGame>(["article", "morph", "plural"]);

interface Right {
  /** "" in the article game, where the word is there already. */
  word: string;
  /** The articles it can have, the one that is shown first; none for belle and madame. */
  articles: string[];
}

export interface GrammarTask {
  ask: "definite" | "indefinite" | "feminine" | "masculine" | "plural";
  /** The word that is asked about. */
  word: string;
  /** What is seen: le cheval, ____ école. */
  prompt: string;
  /** The answer as it is shown (le garçon · le fils) and said. */
  solution: string;
  said: string;
  rights: Right[];
  /** The gender of the answer; "" for a plural, or when both are right. */
  gender: Gender;
}

export interface GrammarVerdict {
  verdict: Verdict;
  /** The word is right without its article, and a noun needs one. */
  articleMissing?: boolean;
  /** The word is right, and takes no article. */
  noArticle?: boolean;
  /** The article that belongs there instead. */
  article?: string;
  errorKind?: "gender";
}

const GAP = "____";
const GENDER_OF: Record<string, Gender> = { le: "m", un: "m", la: "f", une: "f" };
const TYPED_ARTICLE = /^(?:(le|la|les|un|une|des)\s+|(l')\s*)(?=\S)/;

const join = (article: string, word: string) => (!article ? word : article.endsWith("'") ? article + word : `${article} ${word}`);
const articleOf = (word: string, gender: Gender, mode: ArticleMode, af = AF_VERIFIED) => sideArticle({ word, lang: "fr", gender, pos: "noun", af }, mode).article;

/** Le père, la mère; and where l' would hide the gender un acteur, une actrice. */
function noun(word: string, gender: Gender, indefinite: boolean): Right {
  const articles = [articleOf(word, gender, "definite"), articleOf(word, gender, "indefinite")].filter(Boolean);
  return { word, articles: indefinite ? articles.reverse() : articles };
}

function task(ask: GrammarTask["ask"], word: string, prompt: string, shown: Right[], others: Right[] = [], gender: Gender = ""): GrammarTask {
  const full = shown.map((right) => join(right.articles[0] ?? "", right.word));
  return { ask, word, prompt, solution: full.join(" · "), said: full.join(", "), rights: [...shown, ...others], gender };
}

/** The same question both ways where one card is both: beau, belle; un élève, une élève. */
function otherGender({ word, noun: isNoun, gender, partners, otherPartners }: Grammar): GrammarTask[] {
  if (!isNoun) {
    const bare = (one: string): Right => ({ word: one, articles: [] });
    const [feminine] = partners;
    if (!feminine || feminine === word) return [];
    return [task("feminine", word, word, partners.map(bare), otherPartners.map(bare)), task("masculine", feminine, feminine, [bare(word)])];
  }
  const towards = (to: "m" | "f", shown: string[], others: string[]) => {
    const from = to === "m" ? "f" : "m";
    const indefinite = [articleOf(word, from, "definite"), ...shown.map((one) => articleOf(one, to, "definite"))].includes("l'");
    const right = (one: string) => noun(one, to, indefinite);
    return task(to === "m" ? "masculine" : "feminine", word, join(noun(word, from, indefinite).articles[0] ?? "", word), shown.map(right), others.map(right), to);
  };
  if (!gender) return [towards("f", [word], []), towards("m", [word], [])];
  return partners.length > 0 ? [towards(gender === "m" ? "f" : "m", partners, otherPartners)] : [];
}

function plural({ word, noun: isNoun, gender, plural: many, otherPlurals }: Grammar): GrammarTask[] {
  if (!isNoun || !many) return [];
  const article = articleOf(word, gender, "definite", gender ? AF_VERIFIED : AF_VERIFIED | AF_EPICENE);
  // Madame, mesdames.
  const right = (one: string): Right => ({ word: one, articles: article ? ["les", "des"] : [] });
  return [task("plural", word, join(article, word), [right(many)], otherPlurals.map(right))];
}

function article(card: PlayableCard): GrammarTask[] {
  const tasks: GrammarTask[] = [];
  const plurals = ((card.af ?? AF_VERIFIED) & AF_PLURAL_ONLY) !== 0;
  for (const mode of ["definite", "indefinite"] as const) {
    const side = { word: card.french, lang: "fr" as const, gender: card.frenchGender, pos: card.pos, af: card.af };
    const { article: wanted, word } = sideArticle(side, mode);
    // Le/la journaliste has no answer, and des is another lesson.
    if (!wanted || wanted.includes("/") || wanted === "des" || /[,;/|]/.test(word)) continue;
    const other = sideArticle(side, mode === "definite" ? "indefinite" : "definite").article.split("/");
    const full = join(wanted, word);
    tasks.push({ ask: mode, word, prompt: `${GAP} ${word}`, solution: full, said: full, rights: [{ word: "", articles: [wanted, ...other] }], gender: plurals ? "" : card.frenchGender });
  }
  return tasks;
}

/** What a game on grammar can ask about a card; nothing when there is no checked answer. */
export function grammarTasks(game: GrammarGame, card: PlayableCard): GrammarTask[] {
  if (game === "article") return article(card);
  if (!card.grammar) return [];
  return game === "morph" ? otherGender(card.grammar) : plural(card.grammar);
}

/**
 * How close a typed word is to the right one: a forgotten accent or a slip is only "almost". But the ending is what these
 * games are about: bijous is no slip of bijoux.
 */
function closeness(typed: string, right: string): "correct" | "almost" | "" {
  if (typed === right) return "correct";
  const [a, b] = [stripAccents(typed), stripAccents(right)];
  if (a === b) return "almost";
  return b.length >= 5 && a.slice(-2) === b.slice(-2) && levenshtein(a, b) <= 1 ? "almost" : "";
}

function gradeArticle(typed: string, { rights, gender }: GrammarTask): GrammarVerdict {
  // L' alone, or l'école in full.
  const found = TYPED_ARTICLE.exec(typed);
  const alone = found?.[1] ?? found?.[2] ?? (typed === "l" ? "l'" : typed);
  const [wanted = "", ...others] = rights[0]!.articles;
  if (alone === wanted) return { verdict: "correct" };
  const said = GENDER_OF[alone] ?? "";
  // Une école, or la école: the gender is known, only the article is another one here.
  if (others.includes(alone) || (said && wanted !== "les" && (said === gender || !gender))) return { verdict: "almost", article: wanted };
  return { verdict: "wrong", ...(said && gender ? { errorKind: "gender" as const } : {}) };
}

/** What a typed answer is worth. With `strict` a noun without its article is only almost right. */
export function gradeGrammar(answer: string, task: GrammarTask, strict = false): GrammarVerdict {
  const typed = normalizeAnswer(answer);
  if (!typed) return { verdict: "wrong" };
  if (task.ask === "definite" || task.ask === "indefinite") return gradeArticle(typed, task);
  const found = TYPED_ARTICLE.exec(typed);
  const [said, bare] = [found?.[1] ?? found?.[2] ?? "", typed.slice(found?.[0].length ?? 0)];
  const asked = normalizeAnswer(task.word);
  const near = task.rights.map((right) => ({ right, how: closeness(bare, normalizeAnswer(right.word)) })).filter(({ how }) => how !== "");
  const match = near.find(({ how }) => how === "correct") ?? near[0];
  // The word that was asked about is no slip of the answer: étudiant, for étudiante.
  if (!match || (match.how === "almost" && bare === asked)) return { verdict: "wrong" };
  const { right, how } = match as { right: Right; how: "correct" | "almost" };
  if (right.articles.length === 0) return said ? { verdict: "almost", noArticle: true } : { verdict: how };
  // Only its article tells une élève from un élève, and les bras from le bras.
  const alike = normalizeAnswer(right.word) === asked;
  if (!said) return strict || alike ? { verdict: "almost", articleMissing: true } : { verdict: how };
  if (right.articles.includes(said) && !(alike && said === "l'")) return { verdict: how };
  if (task.gender && GENDER_OF[said] && GENDER_OF[said] !== task.gender) return { verdict: "gender" };
  return { verdict: "almost", article: right.articles[0] };
}

const RANK: Record<Verdict, number> = { wrong: 0, almost: 1, gender: 1, correct: 2 };

/** The best a typed answer can be worth in this game: the server does not know which way round it was asked. */
export function bestVerdict(answer: string, tasks: readonly GrammarTask[]): Verdict {
  return tasks.map((one) => gradeGrammar(answer, one).verdict).reduce<Verdict>((best, one) => (RANK[one] > RANK[best] ? one : best), "wrong");
}
