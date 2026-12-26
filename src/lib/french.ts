/** Tokenizing and telling languages apart in free text (chat, "import from a text"). */

import type { Lang, LearntLang } from "./lang";

const FR_STOP = new Set(
  ("le la les l un une des du de d au aux et ou mais donc car ni or que qu qui quoi dont où ce c cet cette ces " +
    "je j tu il elle on nous vous ils elles me m te t se s lui leur leurs y en ne n pas plus moins très " +
    "mon ma mes ton ta tes son sa ses notre nos votre vos à dans sur sous avec sans pour par chez entre vers " +
    "est sont suis es sommes êtes être ai as a avons avez ont avoir fait faire va vais vont aller c'est " +
    "oui non si bien aussi alors comme quand comment pourquoi tout tous toute toutes rien cela ça ici là").split(" "),
);

const ES_STOP = new Set(
  ("el la los las un una unos unas de del al y o pero que qué quien quién como cómo cuando cuándo donde dónde " +
    "es son soy eres somos está están estoy estar ser tengo tiene tienen hay muy más menos también ya no sí " +
    "yo tú él ella nosotros vosotros ellos ellas me te se nos os le les lo mi mis tu tus su sus nuestro " +
    "en con sin para por sobre entre hasta desde hola gracias bueno vale eso esto esta este estos estas").split(" "),
);

const EN_STOP = new Set(
  ("the and is are of to in it that this with for you was have not but they we he she his her their " +
    "what which where when who how why there here very just from your my our an at be do does did can will would").split(" "),
);

const PT_STOP = new Set(
  ("o a os as um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para pra pro ao aos à às com sem sob sobre entre até desde " +
    "e ou mas que se não nem porque pois quando onde como qual quais quem quanto quanta eu tu você vocês ele ela eles elas nós a gente me te lhe lhes " +
    "meu minha meus minhas teu tua seu sua seus suas nosso nossa nossos nossas dele dela deles delas este esta esse essa isso isto aquele aquela aquilo " +
    "é são sou somos era foi ser está estão estou estava tem têm tenho ter há vai vou vão já ainda também só muito muita mais menos bem aqui ali lá sim").split(" "),
);

/** Characters typical of French and not Spanish. */
const FR_CHARS = /[àâçèêëîïôœùûÿ]|\b(qu|l|d|j|n|c|s|m|t)'/i;
const ES_CHARS = /[ñ¿¡]|[áíóú]/i;
/** Next to Portuguese the accents of Spanish say nothing: água, café. */
const PT_CHARS = /[ãõçâêô]|\p{L}(?:nh|lh)[aeiouáéíóú]/iu;
const ES_NOT_PT = /[ñ¿¡]|\p{L}ción(?!\p{L})/iu;

/** Greetings and courtesies that count as language evidence (not stopwords). */
const FR_GREET = new Set([
  "bonjour", "bonsoir", "salut", "merci", "coucou", "bienvenue", "bisous", "pardon", "s'il", "plaît", "plait",
]);
const ES_GREET = new Set(["hola", "gracias", "buenos", "buenas", "adiós", "adios"]);
const EN_GREET = new Set(["hello", "hi", "thanks", "bye"]);
const PT_GREET = new Set(["olá", "oi", "obrigado", "obrigada", "bom", "boa", "tchau", "valeu", "legal", "beleza"]);

export interface Token {
  text: string;
  /** Normalised word (lowercase, elided article removed): "l'école" → "école". */
  word: string;
  isWord: boolean;
}

/** Split text into word and non-word tokens, keeping everything for rendering. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const re = /[\p{L}][\p{L}'’-]*/gu;
  let last = 0;
  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > last) tokens.push({ text: text.slice(last, index), word: "", isWord: false });
    const raw = match[0];
    const lower = raw.toLowerCase().replace(/’/g, "'");
    const elided = lower.match(/^(?:qu|[ldjncsmt])'(.+)$/);
    tokens.push({ text: raw, word: (elided ? elided[1] : lower).replace(/-+$/, ""), isWord: true });
    last = index + raw.length;
  }
  if (last < text.length) tokens.push({ text: text.slice(last), word: "", isWord: false });
  return tokens;
}

export function isStopword(word: string, lang: Lang = "fr"): boolean {
  if (lang === "pt") return PT_STOP.has(word);
  return FR_STOP.has(word) || FR_STOP.has(word.replace(/'.*$/, ""));
}

/** Rough language guess for a short message: the one learnt, "es", "en" or "" (unsure). Where English is learnt nobody writes French: "come on" is not. */
export function guessLanguage(text: string, learnt: LearntLang = "fr"): Lang | "" {
  const words = tokenize(text).filter((t) => t.isWord).map((t) => t.text.toLowerCase().replace(/’/g, "'"));
  if (words.length === 0) return "";
  let fr = FR_CHARS.test(text) ? 1.5 : 0;
  let es = (learnt === "pt" ? ES_NOT_PT : ES_CHARS).test(text) ? 1.5 : 0;
  let en = 0;
  let pt = learnt === "pt" && PT_CHARS.test(text) ? 1.5 : 0;
  for (const word of words) {
    const bare = word.replace(/^(?:qu|[ldjncsmt])'/, "");
    const frStop = FR_STOP.has(word) || FR_STOP.has(bare);
    if (frStop || word !== bare) fr += 1;
    else if (FR_GREET.has(word) || FR_GREET.has(bare)) fr += 1;
    if (ES_STOP.has(word)) es += 1;
    else if (ES_GREET.has(word)) es += 1;
    if (EN_STOP.has(word)) en += 1;
    else if (EN_GREET.has(word)) en += 1;
    if (PT_STOP.has(word) || PT_GREET.has(word)) pt += 1;
  }
  if (learnt !== "fr") fr = 0;
  if (learnt !== "pt") pt = 0;
  const best = Math.max(fr, es, en, pt);
  if (best === 0) return "";
  const winners = (Object.entries({ fr, es, en, pt }) as Array<[Lang, number]>).filter(([, points]) => points === best);
  return winners.length === 1 ? winners[0]![0] : "";
}

/** Chat messages with no clear language are treated as the one everybody there learns. */
export function chatLanguage(text: string, learnt: LearntLang = "fr"): Lang {
  return guessLanguage(text, learnt) || learnt;
}

/** The dictionary word in an English one as written: the teacher's → teacher. A contraction (don't, I'm) has none: "". */
export function englishWord(word: string): string {
  const bare = word.replace(/'s$/, "");
  return bare.includes("'") && !/^o'/.test(bare) ? "" : bare;
}

/** The word in the dictionary for one of a text: without the pronoun behind a Portuguese verb (disse-me → disse). */
export const dictionaryWord = (word: string, lang: Lang): string =>
  lang === "en" ? englishWord(word) : lang === "pt" ? word.replace(/-(?:me|te|se|lhes?|nos|vos|[oa]s?|l[oa]s?|n[oa]s?)$/, "") : word;

/** Distinct content words of a text (French and Portuguese stopwords removed; the caller has the English ones), in order of appearance. */
export function contentWords(text: string, lang: Lang = "fr"): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of tokenize(text)) {
    const word = dictionaryWord(token.word, lang);
    if (!token.isWord || word.length < 2 || (lang !== "en" && isStopword(word, lang))) continue;
    if (!seen.has(word)) {
      seen.add(word);
      out.push(word);
    }
  }
  return out;
}
