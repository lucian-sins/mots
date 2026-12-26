/** Gender-aware articles for French, Portuguese and Spanish (plus the/a/an for English), shown next to single words. */

import { type ArticleMode, type Gender, type Lang, type LearntLang, MODE_LANGS, type Mode, learntLang } from "./lang";

/**
 * French: vowel or mute-h starts take l' — except words with an aspirated h, and those that start like a consonant:
 * le yaourt, le oui, le ouistiti, le onze.
 */
const FRENCH_ELISION = /^(?!y[aeiouéèêâô]|oui(?:$|st)|onz|uhlan)[aeiouyàâäéèêëîïôöùûüÿœæh]/i;

/**
 * Common French words whose initial h is "aspiré": no elision, no liaison
 * (le héros, la honte, le hibou). Derived forms share the property
 * (hauteur, hâtif…), so we also match these stems as prefixes.
 */
const H_ASPIRE_WORDS = new Set([
  "hache", "haie", "haillon", "haine", "haïr", "hall", "halle", "halte", "hamac", "hamburger",
  "hameau", "hamster", "hanche", "handball", "handicap", "hangar", "hanneton", "hanter", "happer",
  "harceler", "hardi", "hareng", "hargne", "haricot", "harnais", "harpe", "hasard", "hâte", "hausse",
  "haut", "haute", "hauteur", "havre", "hennir", "hérisson", "hernie", "héron", "héros", "hêtre",
  "heurter", "hibou", "hic", "hideux", "hiérarchie", "hippie", "hisser", "hobby", "hockey", "hollande",
  "homard", "hongrie", "honte", "hoquet", "hors", "hotte", "houblon", "houle", "housse", "houx",
  "hublot", "huer", "huit", "huitième", "hurler", "hutte", "hyène",
]);

/** Stems whose derivatives are also aspirated (haut → hauteur, honte → honteux). */
const H_ASPIRE_STEMS = ["haut", "hont", "hasard", "hâti", "hard", "hiérarch", "hurl", "hach", "harcel"];

export function hasAspiratedH(word: string): boolean {
  const first = word.trim().toLowerCase().split(/[\s-]/)[0] ?? "";
  if (!first.startsWith("h")) return false;
  if (H_ASPIRE_WORDS.has(first)) return true;
  // plural forms: héros is invariable, but hiboux / haricots
  if (H_ASPIRE_WORDS.has(first.replace(/(x|s)$/, ""))) return true;
  return H_ASPIRE_STEMS.some((stem) => first.startsWith(stem));
}

/** Spanish feminine nouns whose first letter is also a letter name keep la/una (la a, la hache). */
const SPANISH_LETTER_NAMES = new Set(["a", "alfa", "hache"]);

function syllableCount(word: string): number {
  const isVowel = (ch: string) => "aeiouüáéíóú".includes(ch);
  const isStrong = (ch: string) => "aeoáéó".includes(ch);
  const isWeak = (ch: string) => "iuüíú".includes(ch);
  let count = 0;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (!isVowel(ch)) continue;
    const prev = i > 0 ? word[i - 1] : "";
    if (!isVowel(prev)) {
      count += 1;
      continue;
    }
    // Two strong vowels (aorta, área) open a new syllable; a weak vowel joins a diphthong.
    if (isStrong(ch) && isStrong(prev)) count += 1;
    else if (isWeak(ch) && isWeak(prev)) count += 1;
  }
  return count;
}

/** Adjectives with a stressed initial a-, which keep la/una in front of their noun: la alta costura. */
const SPANISH_ADJECTIVES = new Set(["alta", "amplia", "ancha", "agria", "ágil", "árida", "áspera", "ávida", "árabe"]);

/**
 * Spanish uses el/un before feminine singular nouns with stressed initial a-/ha- (el agua, el hacha), and so do the
 * expressions that start with one (el agua mineral, el arma de fuego).
 */
function spanishTakesEl(word: string): boolean {
  const [raw = "", ...more] = word.trim().split(/\s+/);
  if (!raw || /^\p{Lu}/u.test(raw)) return false; // proper names keep la/una (la Ana)
  if (more.length > 0 && SPANISH_ADJECTIVES.has(raw.toLowerCase())) return false;
  const lower = raw.toLowerCase();
  if (SPANISH_LETTER_NAMES.has(lower)) return false;
  const body = lower.startsWith("h") ? lower.slice(1) : lower;
  if (!body.startsWith("a") && !body.startsWith("á")) return false;
  if (body.startsWith("á")) return true;
  if (/[áéíóú]/.test(body.slice(1))) return false; // stress is marked on a later syllable
  const syllables = syllableCount(body);
  if (syllables <= 1) return true;
  const llana = /[aeiouáéíóúüns]$/.test(body);
  return llana && syllables === 2;
}

/** English: "an" before a vowel sound (an apple, an hour), "a" otherwise (a university). */
export function englishIndefinite(word: string): string {
  const first = word.trim().toLowerCase().split(/[\s-]/)[0] ?? "";
  if (!first) return "a";
  if (/^(hour|honest|honou?r|heir)/.test(first)) return "an";
  if (/^(uni(?![mnd])|use|usu|uti|eu|one|once|ubiq)/.test(first)) return "a";
  return /^[aeiou]/.test(first) ? "an" : "a";
}

export function articleFor(word: string, lang: Lang, gender: Gender, mode: ArticleMode): string {
  if (mode === "none") return "";
  // English has no grammatical gender: the article never depends on it.
  if (lang === "en") return mode === "definite" ? "the" : englishIndefinite(word);
  if (gender === "") return "";
  if (lang === "fr") {
    if (mode === "definite") {
      if (FRENCH_ELISION.test(word) && !hasAspiratedH(word)) return "l'";
      return gender === "m" ? "le" : "la";
    }
    return gender === "m" ? "un" : "une";
  }
  if (lang === "pt") return mode === "definite" ? (gender === "m" ? "o" : "a") : gender === "m" ? "um" : "uma";
  // Spanish: feminine nouns with stressed initial a/ha take el/un (el agua, un hacha).
  // (the plural keeps las/unas: el agua, but las aguas)
  if (gender === "f" && spanishTakesEl(word)) {
    if (/^\S+s(?:\s|$)/i.test(word.trim())) return mode === "definite" ? "las" : "unas";
    return mode === "definite" ? "el" : "un";
  }
  if (mode === "definite") return gender === "m" ? "el" : "la";
  return gender === "m" ? "un" : "una";
}

/** e.g. withArticle("gato", "es", "m", "definite") -> "el gato". */
export function withArticle(
  word: string,
  lang: Lang,
  gender: Gender,
  mode: ArticleMode,
): string {
  const article = articleFor(word, lang, gender, mode);
  if (!article) return word;
  return article.endsWith("'") ? `${article}${word}` : `${article} ${word}`;
}

export function articleModeLabel(mode: ArticleMode): string {
  switch (mode) {
    case "definite":
      return "Definite (le/la · o/a · el/la · the)";
    case "indefinite":
      return "Indefinite (un/une · um/uma · un/una · a/an)";
    default:
      return "No articles";
  }
}

/** Article and word separately, so the article can be coloured by gender. */
export function articleParts(
  word: string,
  lang: Lang,
  gender: Gender,
  mode: ArticleMode,
): { article: string; joiner: string; word: string } {
  const article = articleFor(word, lang, gender, mode);
  return { article, joiner: article && !article.endsWith("'") ? " " : "", word };
}

/** CSS class for a grammatical gender ("g-m" / "g-f"), empty when unknown. */
export function genderClass(gender: Gender): string {
  return gender ? `g-${gender}` : "";
}

/**
 * Does this word take an article? Nouns do; verbs, adjectives, adverbs, pronouns and
 * proper names never do. Cards without a part of speech follow the gender the user set.
 * The one rule behind every article shown in the app (old stored genders of verbs are ignored).
 */
export function showsArticle(card: { pos: string; gender: Gender }): boolean {
  return card.pos === "noun" || (card.pos === "" && card.gender !== "");
}

/** Gender the article hides (l'eau, el agua): shown as a small "m." / "f." tag. Empty when the article already tells. */
export function genderTag(word: string, lang: Lang, gender: Gender, mode: ArticleMode): Gender {
  if (lang === "en") return "";
  const article = articleFor(word, lang, gender, mode);
  if (!article) return "";
  const hidden = article === "l'" || (lang === "es" && gender === "f" && (article === "el" || article === "un"));
  return hidden ? gender : "";
}

/** How the games treat articles (per device): show them, require them for nouns, or hide them. */
export type GameArticles = "show" | "practice" | "hide";

// ---------------------------------------------------------------------------
// Verified article display — the one rule behind every article the app shows.
// ---------------------------------------------------------------------------

/**
 * Bump when the verification rules change: cards whose `verifiedVersion` is lower are checked
 * again against the dictionary by the enrichment loop (no deck has to be recreated).
 */
export const VERIFY_VERSION = 4;
/**
 * Articles checked with these rules stay on the card while it waits for the check with the newest ones. Also the
 * version of a card whose words are checked, but which still lacks something (its sentence could not be searched).
 */
export const SHOWN_VERSION = 2;

/** pos value for a free phrase kept from before decks were limited to single words: never gets an article. */
export const PHRASE_POS = "phrase";

const STRIP_ARTICLES: Record<Lang, Array<[RegExp, Gender, boolean]>> = {
  // [pattern, gender hint, plural]
  fr: [
    [/^(?:le|un)\s+/i, "m", false],
    [/^(?:la|une)\s+/i, "f", false],
    [/^l['’]\s*/i, "", false],
    [/^(?:les|des)\s+/i, "", true],
  ],
  es: [
    [/^(?:el|un)\s+/i, "m", false],
    [/^(?:la|una)\s+/i, "f", false],
    [/^(?:los|unos)\s+/i, "m", true],
    [/^(?:las|unas)\s+/i, "f", true],
  ],
  en: [[/^(?:the|an|a)\s+/i, "", false]],
  pt: [
    [/^(?:o|um)\s+/i, "m", false],
    [/^(?:a|uma)\s+/i, "f", false],
    [/^(?:os|uns)\s+/i, "m", true],
    [/^(?:as|umas)\s+/i, "f", true],
  ],
};

/**
 * Expressions that mean something else without their article (un peu: a little, peu: little) or nothing at all (le long
 * de). For each language: fixed ones and those where no noun follows (les deux, le mien, un par un); the ones that end
 * in "of" (un tas de); when something happens (la semaine dernière); names, with two capitals (La Havane, not "La casa").
 * In Portuguese the last ones begin with a preposition that looks like the article (a pé, a cavalo); nearly every country
 * has its article there, which is none of the word (o Brasil).
 */
const FIXED_EXPRESSIONS: Record<Lang, RegExp[]> = {
  fr: [
    /^(?:un (?:petit )?peu|l[ea]s? (?:plus|moins|mieux)|une fois|des fois|un (?:beau )?jour|l['’]une?|les une?s|les deux|les autres|une? autre|l[ea]s? (?:(?:mien|tien|sien)(?:ne)?s?|[nv]ôtres?|leurs?)|le cas échéant|la plupart (?:du|de|des)|une? (?:à|de|par|sur))(?:\s|$)/i,
    /^(?:(?:une?|l[ea]s?) |l['’]).*\S (?:de|du|des|d['’]|à|que)$/i,
    /^(?:l[ea]s? |l['’]).*\S (?:derni(?:er|ère)|prochaine?|passée?|suivante?)s?$/i,
    /^(?:l[ea] |l['’])(?:prochaine?|derni(?:er|ère)|premi(?:er|ère)|autre|même) (?:fois|jour|soir|nuit|matin|semaine|mois|année)$/i,
    /^L[ea]s? \p{Lu}/u,
  ],
  es: [
    /^(?:un (?:poco|poquito|día)|una vez|un[oa]s cuant[oa]s|(?:el|la|l[oa]s) (?:más|menos|cual(?:es)?|(?:mí|tuy|suy|nuestr|vuestr)[oa]s?)|l[oa]s (?:demás|dos)|la (?:mayoría|mayor parte) del?|un[oa]?s? (?:a|con|contra|de|en|por|tras|y))(?:\s|$)/i,
    /^(?:un|una|el|la|los|las) .*\S (?:de|del|a|que)$/i,
    /^(?:el|la|los|las) .*\S (?:pasad[oa]s?|próxim[oa]s?|siguientes?|que vienen?)$/i,
    /^(?:el|la) (?:próxim[oa]|pasad[oa]|últim[oa]|primera|otr[oa]|mism[oa]) (?:vez|día|noche|semana|mes|año)$/i,
    /^(?:El|La|Los|Las) \p{Lu}/u,
  ],
  en: [
    /^(?:a (?:little|few|lot|bit|while|long time|(?:great|good) (?:deal|many)|priori|posteriori|cappella)|the (?:most|least|ones?))(?:\s|$)/i,
    /^(?:a|an|the) .*\S of$/i,
    /^the (?:day|night|week|month|year|morning|evening) (?:before|after)(?:\s|$)/i,
    /^the (?:next|following|previous|same|other) (?:day|night|week|month|year|morning|evening|time)$/i,
    /^The \p{Lu}/u,
  ],
  pt: [
    /^(?:um (?:pouco|pouquinho|bocado|dia)|uma vez|uns poucos|umas poucas|um ao outro|uma à outra|uns aos outros|umas às outras|[oa]s? (?:mais|menos|qual|quais|que|quê|(?:meu|teu|seu|nosso)s?|(?:minha|tua|sua|nossa)s?)|os (?:demais|outros|dois)|as (?:demais|outras|duas)|a gente|os? senhor(?:es)?|as? senhoras?|a maior(?:ia| parte) d[eoa]s?|uma? (?:a|com|contra|de|em|e|ou|por))(?:\s|$)/i,
    /^(?:o|a|os|as|um|uma) .*\S (?:de|d[oa]s?|a|que)$/i,
    /^[oa] (?:próxim[oa]|últim[oa]|primeir[oa]|outr[oa]|mesm[oa]) (?:vez|dia|noite|semana|mês|ano|hora)$/i,
    /^a (?:bordo|caminho|cavalo|cada|dedo|dois|favor|frio|fundo|gás|gosto|jato|lápis|mais|mando|menos|mim|nado|óleo|pé|pedido|prazo|princípio|propósito|quente|rigor|saber|salvo|sangue frio|seco|seguir|sério|sós|tempo|ti|três|vapor|varejo|vácuo|(?:curto|longo|médio) prazo|céu aberto|olho nu|passos largos)(?:\s|$)/i,
  ],
};

export const keepsItsArticle = (text: string, lang: Lang): boolean => FIXED_EXPRESSIONS[lang].some((pattern) => pattern.test(text));

/**
 * Remove a leading article ("le chat" → "chat") and report what it said: the gender it implies and
 * whether it was plural. The article is only a hint to verify against the dictionary — never stored.
 * A lone article ("la") is kept: it may be the word itself. So is the one of an expression (les deux), unless `always`:
 * for what only looks like one ("El Gato").
 */
export function stripLeadingArticle(text: string, lang: Lang, always = false): { word: string; gender: Gender; plural: boolean; stripped: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!always && keepsItsArticle(clean, lang)) return { word: clean, gender: "", plural: false, stripped: false };
  for (const [pattern, gender, plural] of STRIP_ARTICLES[lang]) {
    const rest = clean.replace(pattern, "").trim();
    if (rest !== clean && rest) return { word: rest, gender, plural, stripped: true };
  }
  return { word: clean, gender: "", plural: false, stripped: false };
}

/** The word one side of a card is about: "la libra, el medio kilo (peso)" → "libra". */
export function mainWord(text: string, lang: Lang): string {
  return stripLeadingArticle(bareText(text).split(/\s*[,;/]\s*/)[0] ?? "", lang).word;
}

/**
 * A dictionary headword on its own: one word (aujourd'hui, peut-être, arc-en-ciel). Several
 * words only count when the dictionary has that entry (pomme de terre) — checked by the caller.
 */
export function isSingleWord(text: string): boolean {
  const word = text.trim();
  return word !== "" && !/\s/.test(word);
}

/** The article facts of a card packed in one small number, so view models carry one field next to `pos`. */
export const AF_H_ASPIRE = 1;
export const AF_PLURAL_ONLY = 2;
export const AF_EPICENE = 4;
export const AF_VERIFIED = 8;
/** The same two facts of the word on the other side (las vacaciones, el/la turista): the ones above are about the one being learnt. */
export const AF_OTHER_PLURAL = 16;
export const AF_OTHER_EPICENE = 32;
/** English is the language being learnt: the facts above are of the English word, and a verb is shown with its "to". */
export const AF_LEARNS_ENGLISH = 64;
/** Portuguese is. With neither of the two it is French. */
export const AF_LEARNS_PORTUGUESE = 128;

/** The language the word of a card teaches. */
export const learntIn = (af = 0): LearntLang => ((af & AF_LEARNS_ENGLISH) !== 0 ? "en" : (af & AF_LEARNS_PORTUGUESE) !== 0 ? "pt" : "fr");
const LEARNS: Record<LearntLang, number> = { fr: 0, en: AF_LEARNS_ENGLISH, pt: AF_LEARNS_PORTUGUESE };

export interface ArticleFactsSource {
  hAspire?: boolean;
  pluralOnly?: boolean;
  epicene?: boolean;
  otherPlural?: boolean;
  otherEpicene?: boolean;
  /** Verification rules the card was last checked with (see VERIFY_VERSION). Missing counts as verified. */
  verifiedVersion?: number;
}

export function articleFacts(card: ArticleFactsSource, mode: Mode): number {
  return (
    LEARNS[learntLang(mode)] |
    (card.hAspire ? AF_H_ASPIRE : 0) |
    (card.pluralOnly ? AF_PLURAL_ONLY : 0) |
    (card.epicene ? AF_EPICENE : 0) |
    (card.otherPlural ? AF_OTHER_PLURAL : 0) |
    (card.otherEpicene ? AF_OTHER_EPICENE : 0) |
    ((card.verifiedVersion ?? VERIFY_VERSION) >= SHOWN_VERSION ? AF_VERIFIED : 0)
  );
}

/** What a card says about one side's article; the fields come from the card row. */
export interface ArticleCard extends ArticleFactsSource {
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  pos: string;
}

export interface DisplayedArticle {
  /** "le", "l'", "le/la", "les", "el", "o"… — empty when no article is shown. */
  article: string;
  /** The bare word the article belongs to. */
  word: string;
  /** Article + word as one string ("l'homme", "la maison"). */
  full: string;
  /** Gender the article stands for ("" for plural-only or épicène). */
  gender: Gender;
  /** A noun whose article could not be verified: no article, a small marker may be shown. */
  unverified: boolean;
  /** Not checked against the dictionary yet: no article until the enrichment loop has run. */
  pending: boolean;
}

/** One side of a card, as the display and the games see it. */
export interface SideInput {
  word: string;
  lang: Lang;
  gender: Gender;
  pos: string;
  /** See articleFacts; absent means verified, no special facts. */
  af?: number;
}

/** Nouns that are said without an article: months, minuit, madame, and in English every name (Monday, French, Christmas; not the T-shirt, the TV). */
const WITHOUT_ARTICLE: Record<Lang, RegExp> = {
  fr: /^(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|minuit|noël|madame|mademoiselle|monsieur)$/i,
  es: /^(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)$/i,
  en: /^\p{Lu}(?!-|\p{Lu}+$)/u,
  pt: /^(?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/i,
};
/** Names of our word lists that have none either: España, but la India; Portugal, but o Brasil. Written small they are another word (china). */
const NAMES_ALONE: Partial<Record<Lang, RegExp>> = {
  fr: /^Paris$/,
  es: /^(?:Afganistán|África|Alemania|América(?: Latina| del (?:Norte|Sur))?|Angola|Argentina|Asia|Australia|Austria|Barcelona|Bélgica|Berlín|Bolivia|Brasil|Brasilia|Buenos Aires|California|Canadá|Chile|China|Colombia|Corea(?: del (?:Norte|Sur))?|Cristo|Croacia|Cuba|Dinamarca|Dios|Ecuador|EE\. UU\.|Egipto|Escocia|Eslovaquia|Eslovenia|España|Estados Unidos|Europa|Filipinas|Finlandia|Francia|Gales|Gran Bretaña|Grecia|Halloween|Holanda|Hungría|Indonesia|Inglaterra|Irak|Irán|Irlanda(?: del Norte)?|Islandia|Israel|Italia|Japón|Jesús|Kenia|Latinoamérica|Lisboa|Londres|Madrid|Marruecos|México|Moscú|Mozambique|Nigeria|Norteamérica|Noruega|Nueva (?:York|Zelanda)|Oriente Medio|Pakistán|Papá Noel|Paraguay|París|Perú|Polonia|Portugal|Río de Janeiro|Roma|Rumanía|Rusia|Sudáfrica|Sudamérica|Suecia|Suiza|Tailandia|Texas|Turquía|Ucrania|Uruguay|Venecia|Venezuela|Viena|Vietnam|Washington)$/,
  pt: /^(?:Angola|Barcelona|Berlim|Brasília|Buenos Aires|Cristo|Cuba|Deus|Israel|Jesus|Lisboa|Londres|Madri|Moçambique|Moscou|Nova York|Paris|Portugal|Roma|Salvador|São Paulo|Veneza|Viena)$/,
};

/** English verbs without a "to": to can, to must are nothing. */
const WITHOUT_TO = /^(?:can|could|may|might|must|shall|should|will|would|ought|used to|let['’]s)(?:\s|$)/i;

const bareText = (text: string) => text.replace(/\s*[([{][^()[\]{}]*[)\]}]\s*/g, " ").replace(/\s+/g, " ").trim();

/** The definite and the indefinite article: el or la turista, los or las turistas. */
const ONE = { es: { m: ["el", "un"], f: ["la", "una"] }, pt: { m: ["o", "um"], f: ["a", "uma"] } } as const;
const SEVERAL = { es: { m: ["los", "unos"], f: ["las", "unas"] }, pt: { m: ["os", "uns"], f: ["as", "umas"] } } as const;

function joinArticle(article: string, word: string): string {
  if (!article) return word;
  return article.endsWith("'") ? `${article}${word}` : `${article} ${word}`;
}

/**
 * The article to show in front of one side of a card — the single decision used by cards, study,
 * games, lookup, grading and the spoken form. Only a word verified as a noun in its own language's
 * dictionary entry gets one; if the gender is uncertain there is none (never a guess) and the
 * result is flagged `unverified`.
 *
 * pos, h aspiré, plural and épicène come from the dictionary. Spanish: el/la/los/las including el agua. Portuguese: o/a/os/as.
 * English: the/a/an only for verified nouns, and only when the mode asks. Where it is the language being learnt, a verb
 * has its "to" in that place, whatever the mode: to go.
 */
export function sideArticle(input: SideInput, articleMode: ArticleMode = "definite"): DisplayedArticle {
  const { lang, gender, pos } = input;
  const af = input.af ?? AF_VERIFIED;
  const word = stripLeadingArticle(bareText(input.word), lang).word;
  const none = (unverified = false, pending = false): DisplayedArticle => ({ article: "", word, full: word, gender: "", unverified, pending });
  // A preview has only the facts of its word (WordInfo). French and Portuguese are always the ones being learnt.
  const learnt = lang === "fr" || lang === "pt" ? lang : learntIn(af);
  if (lang === "en" && learnt === "en" && pos === "verb" && word && !WITHOUT_TO.test(word)) {
    const bare = word.replace(/^to\s+(?=\S)/i, "");
    return { ...none(), article: "to", word: bare, full: `to ${bare}` };
  }
  if (articleMode === "none" || !word) return none();
  // Phrases and every non-noun: never an article, whatever gender an old row kept.
  if (pos === PHRASE_POS || (pos !== "" && pos !== "noun")) return none();
  const checked = (af & AF_VERIFIED) !== 0;
  if (pos === "") {
    // Unknown part of speech: nothing is shown. Once checked, a gender that could not be
    // confirmed is marked; before that the card waits for the enrichment loop.
    return checked ? none(gender !== "" && lang !== "en") : none(false, true);
  }
  if (!checked) return none(false, true);
  if (WITHOUT_ARTICLE[lang].test(word) || NAMES_ALONE[lang]?.test(word) || keepsItsArticle(word, lang)) return none();

  const plural = (af & (lang === learnt ? AF_PLURAL_ONLY : AF_OTHER_PLURAL)) !== 0;
  const both = (af & (lang === learnt ? AF_EPICENE : AF_OTHER_EPICENE)) !== 0;
  const definite = articleMode === "definite";
  if (lang === "en") {
    const article = plural && !definite ? "" : articleFor(word, "en", "", articleMode); // glasses, not "a glasses"
    return { article, word, full: joinArticle(article, word), gender: "", unverified: false, pending: false };
  }
  // French says "les" for every plural; Spanish and Portuguese need the gender (los ojos, os óculos).
  if (!both && gender === "" && !(plural && lang === "fr")) return none(true);

  let article: string;
  if (lang === "fr") {
    if (plural) article = definite ? "les" : "des";
    else {
      const elide = FRENCH_ELISION.test(word) && !((af & AF_H_ASPIRE) !== 0 || hasAspiratedH(word));
      if (both) article = definite ? (elide ? "l'" : "le/la") : "un/une";
      else if (definite && elide) article = "l'";
      else article = articleFor(word, "fr", gender, articleMode).replace(/^l'$/, gender === "m" ? "le" : "la");
    }
  } else {
    const forms = (plural ? SEVERAL : ONE)[lang];
    const at = definite ? 0 : 1;
    if (both || gender === "") article = `${forms.m[at]}/${forms.f[at]}`;
    else article = plural ? forms[gender][at] : articleFor(word, lang, gender, articleMode);
  }
  return { article, word, full: joinArticle(article, word), gender: both || (plural && lang === "fr") ? "" : gender, unverified: false, pending: false };
}

/** The language, gender and raw text of one side of a card. */
function cardSide(card: ArticleCard, side: "text" | "answer", mode: Mode): SideInput {
  const { source, target } = MODE_LANGS[mode];
  return {
    word: side === "text" ? card.text : card.answer,
    lang: side === "text" ? source : target,
    gender: side === "text" ? card.sourceGender : card.targetGender,
    pos: card.pos,
    af: articleFacts(card, mode),
  };
}

/** displayArticle for a card row: `side` is "text" (front) or "answer" (back) of a deck of direction `mode`. */
export function displayArticle(
  card: ArticleCard,
  side: "text" | "answer",
  mode: Mode,
  articleMode: ArticleMode = "definite",
): DisplayedArticle {
  return sideArticle(cardSide(card, side, mode), articleMode);
}

/**
 * Every full form a typed answer may take for this side: the displayed one, and for épicène nouns
 * the other gender too ("le ministre", "la ministre"). Empty when the side shows no article.
 */
export function articleForms(input: SideInput, articleMode: ArticleMode = "definite"): string[] {
  const shown = sideArticle(input, articleMode);
  if (!shown.article) return [];
  if (!shown.article.includes("/")) return [shown.full];
  return shown.article.split("/").map((part) => joinArticle(part, shown.word));
}

/**
 * Exactly what to pronounce for one side of a card: "l'homme", "le héros", "la maison", the bare
 * word for anything that gets no article. The audio code speaks this text, never the raw card text.
 */
export function spokenForm(
  card: ArticleCard,
  side: "text" | "answer",
  mode: Mode,
  articleMode: ArticleMode = "definite",
): string {
  return spokenSide(cardSide(card, side, mode), articleMode);
}

/** spokenForm for a side already split out (view models of the study and game screens). */
export function spokenSide(input: SideInput, articleMode: ArticleMode = "definite"): string {
  // English is said without: the voice reads "go" and "dog", as the recordings do.
  const english = input.lang === "en" && ((input.af ?? 0) & AF_LEARNS_ENGLISH) !== 0;
  const shown = sideArticle(input, articleMode === "none" ? "definite" : articleMode);
  if (!shown.article || english) return shown.word;
  // "le/la ministre" is said "le ministre".
  const article = shown.article.includes("/") ? shown.article.split("/")[0]! : shown.article;
  return joinArticle(article, shown.word);
}
