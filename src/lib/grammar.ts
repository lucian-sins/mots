/**
 * The games on grammar: the article of a French or Portuguese noun, the word of the other gender, the plural; the past
 * and the participle of an English verb. What is right comes from our own word list, which only the server reads (commonGrammar
 * in common-words.ts), and for the article from the checked facts of the card. Here is how it is asked, and what a typed
 * answer is worth; the games and the server both use it.
 */

import { AF_EPICENE, AF_LEARNS_ENGLISH, AF_PLURAL_ONLY, AF_VERIFIED, learntIn, sideArticle } from "./articles";
import { americanToo, british } from "./english";
import type { PlayableCard } from "./games";
import { type Verdict, levenshtein, normalizeAnswer, stripAccents } from "./grading";
import type { ArticleMode, Gender, LearntLang } from "./lang";
import { brazilian } from "./portuguese";

/** The past and the participle of an English verb: was and were, been. None that it does not have: must. */
export interface VerbForms {
  past: string[];
  participle: string[];
  /** Right as well, but not the forms to learn: learned. */
  otherPast: string[];
  otherParticiple: string[];
}

/** What the word list knows about the word being learnt on a card. */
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
  /** Only of an English verb. */
  verb?: VerbForms;
}

export type GrammarGame = "article" | "morph" | "plural" | "conjugation";
const GRAMMAR_GAMES: ReadonlySet<string> = new Set<GrammarGame>(["article", "morph", "plural"]);

/** Is this game one of those here? French and Portuguese verbs have rules of their own (conjugate.ts). */
export const isGrammarGame = (game: string, lang: LearntLang): game is GrammarGame => GRAMMAR_GAMES.has(game) || (game === "conjugation" && lang === "en");

interface Right {
  /** "" in the article game, where the word is there already. */
  word: string;
  /** The articles it can have, the one that is shown first; none for belle and madame. */
  articles: string[];
}

export interface GrammarTask {
  ask: "definite" | "indefinite" | "feminine" | "masculine" | "plural" | "past" | "participle";
  lang: LearntLang;
  /** The word that is asked about. */
  word: string;
  /** What is seen: le cheval, ____ école, to buy. */
  prompt: string;
  /** The answer as it is shown (le garçon · le fils) and said. */
  solution: string;
  said: string;
  rights: Right[];
  /** The gender of the answer; "" for a plural, or when both are right. */
  gender: Gender;
  /** The other forms of an English verb, which are no slips of the right one: drank, for drunk. */
  mistakes?: string[];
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
/** The languages whose nouns have a gender. */
type Gendered = Exclude<LearntLang, "en">;
const GENDER_OF: Record<Gendered, Record<string, Gender>> = {
  fr: { le: "m", un: "m", la: "f", une: "f" },
  pt: { o: "m", os: "m", um: "m", uns: "m", a: "f", as: "f", uma: "f", umas: "f" },
};
const TYPED_ARTICLE: Record<Gendered, RegExp> = {
  fr: /^(?:(le|la|les|un|une|des)\s+|(l')\s*)(?=\S)/,
  pt: /^(os?|as?|uma?|uns|umas)\s+(?=\S)/,
};
/** Les and des do not tell the gender, and des is another lesson. Portuguese: os livros, as casas. */
const SEVERAL: Record<Gendered, Record<Gender, string[]>> = {
  fr: { m: ["les", "des"], f: ["les", "des"], "": ["les", "des"] },
  pt: { m: ["os", "uns"], f: ["as", "umas"], "": ["os", "uns"] },
};
const ANOTHER_LESSON = new Set(["des", "uns", "umas"]);

const join = (article: string, word: string) => (!article ? word : article.endsWith("'") ? article + word : `${article} ${word}`);
const articleOf = (lang: Gendered, word: string, gender: Gender, mode: ArticleMode, af = AF_VERIFIED) => sideArticle({ word, lang, gender, pos: "noun", af }, mode).article;

/** Le père, la mère; and where l' would hide the gender un acteur, une actrice. */
function noun(lang: Gendered, word: string, gender: Gender, indefinite: boolean): Right {
  const articles = [articleOf(lang, word, gender, "definite"), articleOf(lang, word, gender, "indefinite")].filter(Boolean);
  return { word, articles: indefinite ? articles.reverse() : articles };
}

function task(lang: LearntLang, ask: GrammarTask["ask"], word: string, prompt: string, shown: Right[], others: Right[] = [], gender: Gender = ""): GrammarTask {
  const full = shown.map((right) => join(right.articles[0] ?? "", right.word));
  return { ask, lang, word, prompt, solution: full.join(" · "), said: full.join(", "), rights: [...shown, ...others], gender };
}

const withoutArticle = (word: string): Right => ({ word, articles: [] });

/** The same question both ways where one card is both: beau, belle; un élève, une élève. */
function otherGender(lang: Gendered, { word, noun: isNoun, gender, partners, otherPartners }: Grammar): GrammarTask[] {
  if (!isNoun) {
    const [feminine] = partners;
    if (!feminine || feminine === word) return [];
    return [task(lang, "feminine", word, word, partners.map(withoutArticle), otherPartners.map(withoutArticle)), task(lang, "masculine", feminine, feminine, [withoutArticle(word)])];
  }
  const towards = (to: "m" | "f", shown: string[], others: string[]) => {
    const from = to === "m" ? "f" : "m";
    const indefinite = [articleOf(lang, word, from, "definite"), ...shown.map((one) => articleOf(lang, one, to, "definite"))].includes("l'");
    const right = (one: string) => noun(lang, one, to, indefinite);
    return task(lang, to === "m" ? "masculine" : "feminine", word, join(noun(lang, word, from, indefinite).articles[0] ?? "", word), shown.map(right), others.map(right), to);
  };
  if (!gender) return [towards("f", [word], []), towards("m", [word], [])];
  return partners.length > 0 ? [towards(gender === "m" ? "f" : "m", partners, otherPartners)] : [];
}

function plural(lang: Gendered, { word, noun: isNoun, gender, plural: many, otherPlurals }: Grammar): GrammarTask[] {
  if (!isNoun || !many) return [];
  const article = articleOf(lang, word, gender, "definite", gender ? AF_VERIFIED : AF_VERIFIED | AF_EPICENE);
  // Madame, mesdames.
  const right = (one: string, of = gender): Right => ({ word: one, articles: article ? SEVERAL[lang][of] : [] });
  // O/a estudante: os estudantes, as estudantes.
  const shown = lang === "pt" && !gender ? [right(many, "m"), right(many, "f")] : [right(many)];
  return [task(lang, "plural", word, join(article, word), shown, otherPlurals.map((one) => right(one)), lang === "pt" ? gender : "")];
}

/** English nouns have no article to learn: child, children. */
const englishPlural = ({ word, noun: isNoun, plural: many, otherPlurals }: Grammar): GrammarTask[] =>
  isNoun && many ? [task("en", "plural", word, word, [withoutArticle(many)], otherPlurals.map(withoutArticle))] : [];

/** To buy: bought. The past and the participle, each of them a question. */
function englishForms({ word, verb }: Grammar): GrammarTask[] {
  if (!verb) return [];
  const { past, participle, otherPast, otherParticiple } = verb;
  const all = [word, ...past, ...participle, ...otherPast, ...otherParticiple];
  const prompt = sideArticle({ word, lang: "en", gender: "", pos: "verb", af: AF_VERIFIED | AF_LEARNS_ENGLISH }).full;
  const ask = (which: "past" | "participle", shown: string[], others: string[]): GrammarTask[] =>
    shown.length > 0
      ? [{ ...task("en", which, word, prompt, shown.map(withoutArticle), others.map(withoutArticle)), mistakes: all.filter((one) => ![...shown, ...others].includes(one)) }]
      : [];
  return [...ask("past", past, otherPast), ...ask("participle", participle, otherParticiple)];
}

function article(lang: Gendered, card: PlayableCard): GrammarTask[] {
  const tasks: GrammarTask[] = [];
  const plurals = ((card.af ?? AF_VERIFIED) & AF_PLURAL_ONLY) !== 0;
  for (const mode of ["definite", "indefinite"] as const) {
    const side = { word: card.french, lang, gender: card.frenchGender, pos: card.pos, af: card.af };
    const { article: wanted, word } = sideArticle(side, mode);
    // Le/la journaliste has no answer.
    if (!wanted || wanted.includes("/") || ANOTHER_LESSON.has(wanted) || /[,;/|]/.test(word)) continue;
    const other = sideArticle(side, mode === "definite" ? "indefinite" : "definite").article.split("/");
    const full = join(wanted, word);
    tasks.push({ ask: mode, lang, word, prompt: `${GAP} ${word}`, solution: full, said: full, rights: [{ word: "", articles: [wanted, ...other] }], gender: plurals && lang === "fr" ? "" : card.frenchGender });
  }
  return tasks;
}

/** What a game on grammar can ask about a card; nothing when there is no checked answer. */
export function grammarTasks(game: GrammarGame, card: PlayableCard): GrammarTask[] {
  const lang = learntIn(card.af);
  if (game === "article") return lang === "en" ? [] : article(lang, card);
  if (!card.grammar) return [];
  if (lang === "en") return game === "plural" ? englishPlural(card.grammar) : game === "conjugation" ? englishForms(card.grammar) : [];
  return game === "morph" ? otherGender(lang, card.grammar) : game === "plural" ? plural(lang, card.grammar) : [];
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

function gradeArticle(typed: string, lang: Gendered, { rights, gender }: GrammarTask): GrammarVerdict {
  // L' alone, or l'école in full.
  const found = TYPED_ARTICLE[lang].exec(typed);
  const alone = found?.[1] ?? found?.[2] ?? (typed === "l" ? "l'" : typed);
  const [wanted = "", ...others] = rights[0]!.articles;
  if (alone === wanted) return { verdict: "correct" };
  const said = GENDER_OF[lang][alone] ?? "";
  // Une école, or la école: the gender is known, only the article is another one here.
  if (others.includes(alone) || (said && wanted !== "les" && (said === gender || !gender))) return { verdict: "almost", article: wanted };
  return { verdict: "wrong", ...(said && gender ? { errorKind: "gender" as const } : {}) };
}

/** The children, to have gone, she bought: what may stand before an English form. */
const BEFORE_FORM: Partial<Record<GrammarTask["ask"], RegExp>> = {
  plural: /^the\s+(?=\S)/,
  past: /^(?:i|you|he|she|it|we|they)\s+(?=\S)/,
  participle: /^(?:(?:i|you|he|she|it|we|they|to)\s+)?(?:have|has|had)\s+(?=\S)/,
};

/** Childs, knifes, buyed, stoped: made by the rule, where there is another one. */
const byTheRule = (typed: string, word: string): boolean =>
  [word, word.replace(/[ey]$/, ""), word + word.slice(-1)].some((stem) => typed.startsWith(stem) && /^i?e?[sd]$/.test(typed.slice(stem.length)));

function gradeEnglish(typed: string, { ask, word, rights, mistakes = [] }: GrammarTask): GrammarVerdict {
  const same = (one: string) => british(normalizeAnswer(one));
  const right = rights.map((one) => same(one.word));
  // Had breakfast is the form itself, and not breakfast after a had.
  const whole = same(typed);
  const said = right.includes(whole) ? whole : same(typed.replace(BEFORE_FORM[ask] ?? /^$/, ""));
  // Was, were: one of them is enough, and so are both.
  if (right.includes(said) || said.split(/[\s/·]+/).every((one) => right.includes(one)) || rights.some((one) => said === americanToo(one.word))) return { verdict: "correct" };
  if (byTheRule(said, same(word)) || mistakes.some((one) => same(one) === said)) return { verdict: "wrong" };
  return { verdict: right.some((one) => closeness(said, one) !== "") ? "almost" : "wrong" };
}

/** What a typed answer is worth. With `strict` a noun without its article is only almost right. */
export function gradeGrammar(answer: string, task: GrammarTask, strict = false): GrammarVerdict {
  const { lang } = task;
  const like = (text: string) => (lang === "pt" ? brazilian(normalizeAnswer(text)) : normalizeAnswer(text));
  const typed = like(answer);
  if (!typed) return { verdict: "wrong" };
  if (lang === "en") return gradeEnglish(typed, task);
  if (task.ask === "definite" || task.ask === "indefinite") return gradeArticle(typed, lang, task);
  const found = TYPED_ARTICLE[lang].exec(typed);
  const [said, bare] = [found?.[1] ?? found?.[2] ?? "", typed.slice(found?.[0].length ?? 0)];
  const asked = like(task.word);
  const near = task.rights.map((right) => ({ right, how: closeness(bare, like(right.word)) })).filter(({ how }) => how !== "");
  // Os estudantes and as estudantes are both right: the one with the article that was typed.
  const match = near.find(({ how, right }) => how === "correct" && right.articles.includes(said)) ?? near.find(({ how }) => how === "correct") ?? near[0];
  // The word that was asked about is no slip of the answer: étudiant, for étudiante.
  if (!match || (match.how === "almost" && bare === asked)) return { verdict: "wrong" };
  const { right, how } = match as { right: Right; how: "correct" | "almost" };
  if (right.articles.length === 0) return said ? { verdict: "almost", noArticle: true } : { verdict: how };
  // Only its article tells une élève from un élève, and les bras from le bras.
  const alike = like(right.word) === asked;
  if (!said) return strict || alike ? { verdict: "almost", articleMissing: true } : { verdict: how };
  if (right.articles.includes(said) && !(alike && said === "l'")) return { verdict: how };
  const gender = GENDER_OF[lang][said];
  if (task.gender && gender && gender !== task.gender) return { verdict: "gender" };
  return { verdict: "almost", article: right.articles[0] };
}

const RANK: Record<Verdict, number> = { wrong: 0, almost: 1, gender: 1, correct: 2 };

/** The best a typed answer can be worth in this game: the server does not know which way round it was asked. */
export function bestVerdict(answer: string, tasks: readonly GrammarTask[]): Verdict {
  return tasks.map((one) => gradeGrammar(answer, one).verdict).reduce<Verdict>((best, one) => (RANK[one] > RANK[best] ? one : best), "wrong");
}
