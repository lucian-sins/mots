/**
 * Wiktionary data via kaikki.org per-word JSONL extracts.
 *
 * Ported from the original Python app's dictionary.py. Data: the French, Spanish,
 * English and Portuguese editions of Wiktionary (CC BY-SA), extracted by wiktextract and
 * published at https://kaikki.org.
 *
 * URL pattern:
 *   https://kaikki.org/{edition}/{Language}/meaning/{w[0]}/{w[:2]}/{w}.jsonl
 * where the editions are frwiktionary, eswiktionary, ptwiktionary and "dictionary" (the
 * English edition, whose language names are English: English, French, Spanish, Portuguese).
 *
 * Sources per direction (answer language = target):
 *   esfr (Spanish → French): glosses of the Spanish entry in fr.wiktionary
 *     (written in French), plus French translations from es.wiktionary.
 *   fres (French → Spanish): glosses of the French entry in es.wiktionary
 *     (written in Spanish), plus Spanish translations from fr.wiktionary.
 *   fren (French → English): glosses of the French entry in en.wiktionary
 *     (written in English), plus English translations from fr.wiktionary.
 *   enfr (English → French): glosses of the English entry in fr.wiktionary
 *     (written in French), plus French translations from en.wiktionary.
 *   esen (Spanish → English) and enes (English → Spanish), for people who learn English: in the same
 *     way with the Spanish and the English edition. The English word comes with its British sound.
 *   ptes, espt, pten, enpt, for people who learn Portuguese: in the same way with the Portuguese edition. What a
 *     Portuguese word is like (gender, forms, its sound in Brazil) comes from the English one, which knows it best.
 *
 * Results are cached in the SQL `cache` table (30 days for hits, 7 for misses).
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { firstTranslation, listedAs, readBackwards } from "../data/first-translations";
import { isOddForm, isRarelyNoun, meantAsNoun, singularsOf, usualGender } from "../data/nouns";
import { AF_EPICENE, AF_H_ASPIRE, AF_OTHER_EPICENE, AF_OTHER_PLURAL, AF_PLURAL_ONLY, AF_VERIFIED, isSingleWord, keepsItsArticle, mainWord, stripLeadingArticle } from "./articles";
import { englishEntries, englishPlural } from "./common-english";
import { asBritish } from "./english";
import { type EnglishSounds, englishRecording, englishSounds } from "./english-sounds";
import { spanishPlural } from "./plurals";
import { brazilian, withoutSe } from "./portuguese";
import { brazilianIpa, notInBrazil, saidInBrazil } from "./portuguese-sounds";
import { singleFlight } from "./single-flight";
import { foldForSearch } from "./fold";
import { type Gender, type Lang, type LearntLang, type Mode, MODE_LANGS, learntOf } from "./lang";
import { nameMeant } from "../data/names";
import { commonDetails, commonEntries, commonLookup } from "./common-words";
import { sameLetters, withAccents, wordRank } from "./word-rank";

export const BASE_URL = "https://kaikki.org";

const SECTIONS: Record<string, [string, string]> = {
  "fr:es": ["frwiktionary", "Espagnol"],
  "fr:fr": ["frwiktionary", "Français"],
  "es:fr": ["eswiktionary", "Francés"],
  "es:es": ["eswiktionary", "Español"],
  "fr:en": ["frwiktionary", "Anglais"],
  "es:en": ["eswiktionary", "Inglés"],
  "en:en": ["dictionary", "English"],
  "en:fr": ["dictionary", "French"],
  "en:es": ["dictionary", "Spanish"],
  "pt:pt": ["ptwiktionary", "Português"],
  "pt:es": ["ptwiktionary", "Espanhol"],
  "pt:en": ["ptwiktionary", "Inglês"],
  "es:pt": ["eswiktionary", "Portugués"],
  "en:pt": ["dictionary", "Portuguese"],
};
const EDITION_LABEL: Record<Lang, string> = { fr: "fr.wikt", es: "es.wikt", en: "en.wikt", pt: "pt.wikt" };

const HIT_TTL = 30 * 24 * 60 * 60;
const MISS_TTL = 7 * 24 * 60 * 60;
/** Longer than this (in words), a piece of a gloss explains the word instead of translating it. */
const MAX_TERM_WORDS = 4;
const MAX_OPTIONS = 20;
const ADJECTIVE_POS = new Set(["adj", "adjective", "participle"]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** RFC 3986 percent-encoding (matches Python's urllib.parse.quote(safe="")). */
function quotePart(part: string): string {
  return encodeURIComponent(part).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function entryUrl(editionLang: Lang, entryLang: Lang, word: string): string {
  const [edition, section] = SECTIONS[`${editionLang}:${entryLang}`];
  const parts = [section, "meaning", word.slice(0, 1), word.slice(0, 2), `${word}.jsonl`];
  return `${BASE_URL}/${edition}/${parts.map(quotePart).join("/")}`;
}

export function parseJsonl(text: string): Record<string, unknown>[] {
  const records: Record<string, unknown>[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith("{")) continue;
    try {
      const value: unknown = JSON.parse(line);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        records.push(value as Record<string, unknown>);
      }
    } catch {
      // skip malformed lines
    }
  }
  return records;
}

// ---------------------------------------------------------------------------
// Raw record -> slim record
// ---------------------------------------------------------------------------

export interface SlimTranslation {
  word: string;
  langCode: string;
  sense: string;
  senseIndex: string | null;
}

export interface SlimSense {
  glosses: string[];
  senseIndex: string | null;
  formOf: string[];
  /** Spelling variants this sense points to (coeur → cœur); absent in older cache entries. */
  altOf?: string[];
}

export interface SlimForm {
  form: string;
  tags: string[];
}

export interface SlimRecord {
  word: string;
  pos: string;
  tags: string[];
  senses: SlimSense[];
  forms: SlimForm[];
  ipa: string[];
  /** The dictionary marks the word as having an aspirated h (le héros); absent in older cache entries. */
  hAspire?: boolean;
  /** Native recordings (Wikimedia Commons / Lingua Libre), mp3 preferred. */
  audio: string[];
  translations: SlimTranslation[];
  /** Only of an English word in its own dictionary: how it sounds for those who learn it… */
  british?: EnglishSounds;
  /** …and whether it goes without a or an, and without a plural: advice, scissors. */
  mass?: boolean;
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

const ASPIRATED_H = /h[-\s]?aspir|aspirated[-\s]?h|aspirate[-\s]?h|h[-\s]?aspir[ée]/i;

/** Does the dictionary say this word has an aspirated h? (record tags, head template, pronunciation notes) */
function marksAspiratedH(record: Record<string, unknown>): boolean {
  const texts: string[] = [...strArray(record.tags)];
  for (const raw of Array.isArray(record.head_templates) ? record.head_templates : []) {
    const template = asRecord(raw);
    if (!template) continue;
    if (typeof template.expansion === "string") texts.push(template.expansion);
    const args = asRecord(template.args);
    if (args) for (const value of Object.values(args)) if (typeof value === "string") texts.push(value);
  }
  for (const raw of Array.isArray(record.sounds) ? record.sounds : []) {
    const sound = asRecord(raw);
    if (!sound) continue;
    texts.push(...strArray(sound.tags));
    if (typeof sound.note === "string") texts.push(sound.note);
  }
  return texts.some((text) => ASPIRATED_H.test(text));
}

/** "advice (uncountable)", "scissors (plural only)": what the English dictionary puts behind a noun. */
const isMass = (record: Record<string, unknown>) =>
  (Array.isArray(record.head_templates) ? record.head_templates : []).some((raw) => /\((?:(?:usually|chiefly|mostly|generally) )?uncountable|\bplural only|\b(?:normally|usually) plural\b/.test(String(asRecord(raw)?.expansion ?? "")));

const GENDERS = ["masculine", "feminine"];

/**
 * The tags of a Portuguese word. The English edition has its gender at each meaning; that of a noun with another one in
 * Portugal is in its head: "sanduíche (Brazil) m or (Portugal) f". "Comum de dois" is o estudante and a estudante.
 */
function portugueseTags(record: Record<string, unknown>): string[] {
  const own = strArray(record.tags);
  const head = (Array.isArray(record.head_templates) ? record.head_templates : []).map((raw) => String(asRecord(raw)?.expansion ?? "")).join(" ");
  const here = /\(Brazil\) ([mf])(?!\p{L})/u.exec(head)?.[1];
  if (own.includes("common") && own.includes("dual")) return [...own, ...GENDERS];
  if (own.some((tag) => GENDERS.includes(tag))) return own;
  const meanings = (Array.isArray(record.senses) ? record.senses : []).map((raw) => strArray(asRecord(raw)?.tags));
  const first = meanings.find((tags) => tags.some((tag) => GENDERS.includes(tag))) ?? [];
  const genders = here ? [here === "m" ? "masculine" : "feminine"] : first.filter((tag) => GENDERS.includes(tag));
  return [...own, ...genders, ...first.filter((tag) => tag === "invariable" || (tag === "plural-only" && !first.includes("sometimes")))];
}

/** Keep only what the app uses, so cached entries stay small. `about`: the language of the word, where it takes something more. */
export function slimRecord(record: Record<string, unknown>, about: "" | "en" | "pt" = ""): SlimRecord {
  const senses: SlimSense[] = [];
  for (const rawSense of Array.isArray(record.senses) ? record.senses : []) {
    const sense = asRecord(rawSense);
    if (!sense) continue;
    const glosses = strArray(sense.glosses);
    if (glosses.length === 0) continue;
    const formOf: string[] = [];
    for (const raw of Array.isArray(sense.form_of) ? sense.form_of : []) {
      if (typeof raw === "string" && raw) formOf.push(raw);
      else {
        const obj = asRecord(raw);
        if (obj && typeof obj.word === "string" && obj.word) formOf.push(obj.word);
      }
    }
    const altOf: string[] = [];
    for (const raw of Array.isArray(sense.alt_of) ? sense.alt_of : []) {
      const obj = asRecord(raw);
      if (obj && typeof obj.word === "string" && obj.word) altOf.push(obj.word);
    }
    senses.push({
      glosses,
      ...(altOf.length > 0 ? { altOf } : {}),
      senseIndex: sense.sense_index !== undefined && sense.sense_index !== null
        ? String(sense.sense_index)
        : null,
      formOf,
    });
  }

  const forms: SlimForm[] = [];
  for (const rawForm of Array.isArray(record.forms) ? record.forms : []) {
    const form = asRecord(rawForm);
    if (form && typeof form.form === "string" && form.form) {
      forms.push({ form: form.form, tags: strArray(form.tags) });
    }
  }

  const ipa: string[] = [];
  if (about === "pt") {
    ipa.push(...brazilianIpa(record.sounds));
  } else if (Array.isArray(record.ipa)) {
    for (const value of record.ipa) if (typeof value === "string" && value) ipa.push(value);
  } else if (Array.isArray(record.sounds)) {
    for (const rawSound of record.sounds) {
      const sound = asRecord(rawSound);
      if (sound && typeof sound.ipa === "string" && sound.ipa) ipa.push(sound.ipa);
    }
  }

  const audio: string[] = [];
  for (const rawSound of Array.isArray(record.sounds) ? record.sounds : []) {
    const sound = asRecord(rawSound);
    if (!sound) continue;
    const url =
      (typeof sound.mp3_url === "string" && sound.mp3_url) ||
      (typeof sound.ogg_url === "string" && sound.ogg_url) ||
      "";
    if (url.startsWith("https://upload.wikimedia.org/") && !audio.includes(url)) audio.push(url);
  }

  const translations: SlimTranslation[] = [];
  for (const rawTranslation of Array.isArray(record.translations) ? record.translations : []) {
    const t = asRecord(rawTranslation);
    if (!t) continue;
    if (t.lang_code !== "es" && t.lang_code !== "fr" && t.lang_code !== "en" && t.lang_code !== "pt") continue;
    if (t.lang_code === "pt" && notInBrazil(strArray(t.tags))) continue;
    if (typeof t.word !== "string" || !t.word) continue;
    translations.push({
      word: t.word,
      langCode: t.lang_code,
      sense: typeof t.sense === "string" ? t.sense : "",
      senseIndex: t.sense_index !== undefined && t.sense_index !== null
        ? String(t.sense_index)
        : null,
    });
  }

  return {
    word: typeof record.word === "string" ? record.word : "",
    pos: typeof record.pos === "string" ? record.pos : "",
    ...(marksAspiratedH(record) ? { hAspire: true } : {}),
    tags: about === "pt" ? portugueseTags(record) : strArray(record.tags),
    senses,
    forms,
    ipa,
    audio: audio.slice(0, 3),
    translations,
    ...(about === "en" ? { british: englishSounds(record), ...(isMass(record) ? { mass: true } : {}) } : {}),
  };
}

// ---------------------------------------------------------------------------
// Glosses and IPA
// ---------------------------------------------------------------------------

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

function lowerFirst(text: string): string {
  if (text.length === 1) return text.toLowerCase(); // "O." is the word o
  if (text.length > 1) {
    const first = text[0];
    const second = text[1];
    // first is uppercase, second is not (Python's str.isupper() semantics).
    if (first !== first.toLowerCase() && second === second.toLowerCase()) {
      return first.toLowerCase() + text.slice(1);
    }
  }
  return text;
}

/**
 * The word itself, without the notes Wiktionary puts in brackets:
 * "chien (animal)" → "chien", "(Canis lupus familiaris) Perro" → "Perro".
 * If the brackets are all there is, their content is kept.
 */
export function bareTerm(term: string): string {
  const text = term.replace(/\s+/g, " ").trim();
  const stripped = text
    .replace(/\s*[([{][^()[\]{}]*[)\]}]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped || text.replace(/[()[\]{}]/g, "").trim();
}

const RECORDING_LANG: Record<Lang, { code: string; ll: string }> = {
  fr: { code: "fr", ll: "fra" },
  es: { code: "es", ll: "spa" },
  en: { code: "en", ll: "eng" },
  pt: { code: "pt", ll: "por" },
};

/** A recording whose file name says the right word in the right language (see recordingScore). */
export const RECORDING_MATCH = 7;

function plainWords(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * How well a Wikimedia recording fits a word, from its file name; -1 when it is clearly
 * another language. +4 when the name contains the word, +3 for an explicit language mark
 * ("Fr-…", "LL-Q150 (fra)-…"; "Es-…", "LL-Q1321 (spa)-…"; "En-…", "LL-Q1860 (eng)-…"; +2 for a regional
 * variant such as "Fr-ca-…"). A name with no mark at all scores 0 and is still usable. Portuguese must be of Brazil.
 */
export function recordingScore(url: string, word: string, lang: Lang): number {
  let name = url.split("/").pop() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep the raw name
  }
  const plain = ` ${plainWords(name.replace(/(\.(mp3|ogg|oga|wav|flac|opus|webm))+$/i, ""))} `;
  if (lang === "pt" && !saidInBrazil(name)) return -1;
  const own = RECORDING_LANG[lang];
  const ll = /^ ll q\d+ ([a-z]+) /.exec(plain)?.[1];
  const prefix = /^ ([a-z]{2}) /.exec(plain)?.[1];
  let score = 0;
  for (const other of Object.keys(RECORDING_LANG) as Lang[]) {
    if (other === lang) continue;
    if (ll === RECORDING_LANG[other].ll || prefix === RECORDING_LANG[other].code) return -1;
  }
  if (ll === own.ll) score += 3;
  else if (prefix === own.code) score += /^ [a-z]{2} (ca|be|ch|qc|lb|ma|sn|dz|tn|ci|cm|mx|ar|co|cl|pe|ve|us|gb|uk|au|nz|ie|za|in) /.test(plain) ? 2 : 3;
  const target = plainWords(word);
  if (target && plain.includes(` ${target} `)) score += 4;
  return score;
}

/** An English answer without its infinitive "to" or leading article: "to understand" → "understand". */
export function bareEnglish(term: string): string {
  return keepsItsArticle(term, "en") ? term : term.replace(/^(?:to|the|an|a)\s+(?=\S)/i, "");
}

/** The meaning a gloss links to: "Naranja₁", "mes₁₋₃". */
const FOOTNOTE = /[\u2070-\u209c\u00b9\u00b2\u00b3]+/g;
/** Where a gloss stops translating: "Peuple. Note d'usage…", "le: pronombre personal", "Porc → voir cerdo", "tais-toi! informal". */
const REMARK = /(?<=\p{L}{2})\s?[.:]\s+(?=\S)|\s+:\s+|\s*→|\s*[,;]\s*(?=(?:véase|voir|see)\s)|(?<=!)\s+(?=(?:in)?formal\b)/iu;
/** "huile d’ olive": nobody writes it with a space. */
const ELISION = /(?<!\p{L})((?:[cdjlmnst]|qu|jusqu)['’])\s+(?=\p{L})/giu;
/** "take away or out": the second word alone is no answer. */
const PARTICLE = /^(?:out|off|up|down|in|on|away|over|back|around|along|through|about|by|to|from|for|with|of|at|into|onto)$/i;
/** Two words joined by "or" that are one answer. */
const SET_PAIR =
  /^(?:más o menos|tarde o temprano|cara o cruz|todo o nada|uno u otro|de una? (?:manera|forma|modo) u otr[ao]|mais ou menos|mais cedo ou mais tarde|cara ou coroa|tudo ou nada|de um jeito ou de outro|plus ou moins|tôt ou tard|pile ou face|tout ou rien|l['’]un ou l['’]autre|d['’]une (?:manière|façon) ou d['’]une autre|more or less|give or take|sooner or later|all or nothing|(?:in )?one way or another)$/i;
/** A piece that explains, however short: "action de pleurer", "qui a tort", "relatif à l'Angleterre", "color verde oscuro". */
const EXPLAINS =
  /^(?:(?:action|fait|acci[oó]n|hecho) (?:de |d['’])(?!gr[aâ]c)|(?:qui|que|quien|who|which) (?!ce |que |quoi |one)\S|(?:personne|chose|persona|cosa|celui|celle|quelqu['’]un|quelque chose|algo|alguien|person|someone|something) (?:qui |que |qu['’]|who |that |which )|(?:relati[fv][aeo]?|perteneciente|pertaining|relating) (?:à |au |aux |a |al |to )|(?:relativ[oa]|pertencente|referente) (?:ou |a |[aà]o?s? )|(?:ato|ação|qualidade|característica|condição) (?:ou |d[eoa]s? )|(?:aquel[ea]|aquilo|pessoa|coisa|indivíduo|alguém) que |diz-se |(?:de )?(?:couleur|color) (?!blind)\S)/iu;

/** "people, mainly young, who engage in …; rabble": the first words belong to the explanation. */
const TELLS = /^[^,]+,[^,]+,(?:[^,]+,)* (?:who|which|that|qui|que|quien|dont) /i;

/**
 * The answers in a gloss, in its order: "Tempestad o tormenta₂" has two, "Frère, homme qui a le même père" only
 * frère. A gloss without a short answer ("persona que trabaja en un hospital") comes back whole, as an explanation.
 */
export function readGloss(gloss: string): { terms: string[]; explains: boolean } {
  const text = bareTerm(gloss)
    .replace(FOOTNOTE, "")
    .replace(/(?<=\p{L})[·•]\p{L}+/gu, "") // professeur·e
    .replace(ELISION, "$1")
    .replace(/^[\s.,:;]+/, "")
    .split(REMARK)[0]!
    .replace(/[\s.,:;…]+$/u, "");
  if (!text) return { terms: [], explains: false };
  const terms: string[] = [];
  const translates = text.split(/\s*;\s*/).filter((part) => !TELLS.test(part)).join("; ");
  for (const piece of translates.split(/\s*[,;]\s*|\s+\/\s+|(?<=[!?])\s+/)) {
    const term = piece.split("/")[0]!.replace(/^[\s¡¿]+|[\s!?]+$/g, ""); // cousin/cousine, ¡Aquí está!, allez !
    const two = SET_PAIR.test(term) ? null : /^(.+?)\s+(?:o|u|ou|or)\s+(.+)$/i.exec(term);
    if (two && wordCount(two[1]!) <= 3 && wordCount(two[2]!) <= 3) {
      terms.push(two[1]!);
      if (wordCount(two[1]!) === 1 || !PARTICLE.test(two[2]!)) terms.push(two[2]!);
    } else if (term) terms.push(term);
  }
  const end = terms.findIndex((term) => wordCount(term) > MAX_TERM_WORDS || EXPLAINS.test(term));
  const short = end < 0 ? terms : terms.slice(0, end);
  return short.length > 0 ? { terms: short, explains: false } : { terms: [text], explains: true };
}

/** Turn a gloss into one or more typeable answers. */
export function cleanGloss(gloss: string): string[] {
  return readGloss(gloss).terms.map(lowerFirst);
}

/** Something a person would write as an answer: no "for ~", "-er", "con ella etc". */
export const ANSWER = /^(?!.*\betc\b)[\p{L}\p{M}¿¡][\p{L}\p{M}\s'’.¿?¡!-]*$/u;

const ABOUT_A_WORD = [
  // "pluriel de eye", "participio pasado de faire", "prétérit de catch", "sigle de computer-aided translation"
  /^(?:abr[ée]viation|abreviatura|sigl[ea]|acronyme|acr[oó]nimo|ap[oó]cope|contraction|contracci[oó]n|diminuti[fv]o?|comparati[fv]o?|superlati[fv]o?|pluriel|plural|f[ée]minin|femenino|masculino?|graphie|graf[ií]a|variante?|synonyme|sin[oó]nimo|participe|participio|pr[ée]t[ée]rito?|g[ée]rondif|gerundio)(?: \p{L}+)? (?:(?:de|du|del) |d['’])/iu,
  // "forme pronominale de llamar", "forme de grande devant un nom singulier", "forme du passé du verbe to turn", but not "forma de pago"
  /^form[ea] (?:(?:pronominale?|r[ée]fl\p{L}+|f[ée]min\p{L}+|femenin[ao]|mascul\p{L}+|plur\p{L}+|verbale?|abr\p{L}+|contract\p{L}+|emphatique|enf[áa]tica) (?:(?:de|du|del) |d['’])|(?:de|du|del) (?:pass[ée]|pasado|pr[ée]sente?|pr[ée]t[ée]rito?|\p{L}+ (?:devant|delante|avant|antes)) )/iu,
  // "alternative spelling of clé", "archaic, formal spelling of roi", "variant of tô"
  /^(?:[\p{L}\d-]+,? ){0,3}(?:(?:mis)?spelling|form|plural|participle|abbreviation|acronym|initialism|clipping|contraction|ellipsis|synonym|diminutive|variant) of /iu,
  // "only used in parce que", "expressing skepticism", "signifying indifference"
  /^(?:only |chiefly |mainly |often )?used (?:other than|to|in|as|with|when|before|after|for|by) \S|^(?:express|indicat|signify|denot)ing \S|^(?:expresses|indicates|signifies|denotes) \S/i,
  // "short for mille nautique", "female equivalent of saint", "forms the partitive article", "introduces a contradiction"
  /^(?:short for|(?:fe)?male equivalent of|(?:mascul|femin)ine of|forms the|introduces|substitutes for|occasionally) \S/i,
  // "utilisé pour confirmer sa présence", "indique qu'une situation…", "mot servant à…", "usado para…", "se dice de…"
  /^(?:(?:utilis|employ)[ée]e?s? (?:pour|dans|avec|comme|devant|apr[èe]s|avant)|s['’](?:utilise|emploie)|se dit|exprime|indique|(?:mot|terme|expression) (?:servant|utilis\p{L}+|employ\p{L}+|g[ée]n[ée]rique)|(?:onomatop[ée]e|interjection) (?:de|qui|pour|servant|exprim\p{L}+)|expression de (?:surprise|joie|col[èe]re|douleur|doute)) /iu,
  /^(?:(?:us|utiliz|emple)ad[oa]s? (?:para|en|como|con|por|ante|antes|despu[ée]s)|se (?:usa|utiliza|emplea|dice)|[úu]sase|d[íi]cese|expresa|indica|(?:palabra|t[ée]rmino|expresi[óo]n) (?:que|usad[oa]|utilizad[oa])|(?:onomatopeya|interjecci[óo]n) (?:de|que|para)) /iu,
  // "huitième lettre de l'alphabet", "nom de la lettre o", "deuxième personne du pluriel", "tercera persona singular de être"
  /^(?:primera|segunda|tercera|premi[èe]re|deuxi[èe]me|troisi[èe]me|first|second|third)[ -]person(?:ne|a)?(?!\p{L})/iu,
  /^(?:\p{L}[\p{L}-]* )?(?:lettre|letra|personne|persona) (?:de l['’]|du |del )(?:alphabet|alfabeto|singulier|singular|pluriel|plural)|^nom(?:bre)? de la (?:lettre|letra) /iu,
  // "feminino de gato", "terceira pessoa do singular", "usado em perguntas", "nome da letra", "décima letra do alfabeto", "contração da preposição de"
  /^(?:feminino|particípio|gerúndio|aumentativo|contração|redução|sinônimo|abreviação|abreviatura)(?: \p{L}+)? d[eoa]s? |^(?:primeira|terceira) pessoa(?!\p{L})|^(?:us|utiliz|empreg)ad[oa]s? (?:para|em|como|com|por|antes|depois) |^(?:expressa|exprime) |^nome da letra |^(?:\p{L}+ )?letra do alfabeto/iu,
];

/** What the dictionaries say of a word that is only another spelling of one: "Misspelling of receive", "US standard spelling of jewellery". */
const [MISSPELLED, SPELLED_TOO, ONCE_SPELLED] = [
  "^misspelling of|^orthographe erronée de|^variante orthographique considérée fautive de",
  "\\b(?:standard|alternative) (?:spelling|form) of|^variante (?:orthographique )?de|^autre orthographe possible pour|^grafía alternativa de",
  "\\b(?:archaic|obsolete|dated|post-1990) spelling of|^ancienne orthographe de",
];
/** The word or short expression after it, whole: "Misspelling of per se.", "Variante de franc, au sens de…". */
const saidOf = (...ways: string[]) => new RegExp(`(?:${ways.join("|")}) (?:to )?(\\p{L}[\\p{L}\\p{M}'’-]*(?: [\\p{L}\\p{M}'’-]+){0,2})(?=\\s*(?:[.,;:(]|$))`, "iu");
/** Right as well: realise, jewelry, yogurt. */
const SPELLING_OF = saidOf(SPELLED_TOO);
/** To be corrected. In French everything but the usual spelling is: its dictionary calls mistakes like cauchemard and dilemne variants. */
const WRONG_FOR: Record<Lang, RegExp> = {
  fr: saidOf(MISSPELLED, SPELLED_TOO, ONCE_SPELLED),
  es: saidOf(MISSPELLED),
  en: saidOf(MISSPELLED),
  pt: saidOf(MISSPELLED, ONCE_SPELLED, "^european portuguese standard (?:spelling|form) of", "^pre-reform spelling \\([^)]*\\) of", "^graf[ií]a (?:obsoleta|antiga) de"),
};
/** Oxigênio is no variant of oxigénio, where the English edition has its meanings: it is how Brazil writes it. */
const RIGHT_IN_BRAZIL = /^brazilian portuguese standard (?:spelling|form) of /i;

/** Does this say what a word is a form or a spelling of, or how it is used, instead of translating it? */
export const isAboutAWord = (term: string) => ABOUT_A_WORD.some((pattern) => pattern.test(term));

/** The dictionaries give insults and swear words as slang meanings of harmless words (tante, baguette, bike, balls)… */
const COARSE: Record<Lang, RegExp> = {
  fr: /^(?:put(?:ain|e|es)|merde|con(?:ne|nard|nasse)?s?|salope|encul(?:é|ée|er)|bites?|couilles?|chatte|culs?|foutre|baiser|niquer|pédé|gouine|bordel|garce|chier|pisser)$/i,
  es: /^(?:put[oa]s?|mierda|coño|culos?|marica|mari(?:cón|cones)|bollera|verga|polla|picha|follar|joder|chingar|culear|cagar|carajo|cojones|cabr(?:ón|ona|ones)|pendej[oa]|huevón|gilipollas|zorra)$/i,
  pt: /^(?:put[oa]s?|merda|porra|caralho|buceta|boceta|cu|cuz(?:ão|ona)|foder|fodid[oa]|viado|vadia|vagabunda|cagar|mijar|bosta|punheta|xoxota|boquete|sapatão|filho da puta)$/i,
  en: /^(?:(?:mother)?fuck(?:s|ed|er|ing|head)?|(?:bull)?shit(?:s|ty|head)?|crap|cunt|pussy|twat|dick(?:head)?|cocks?|prick|tits?|ass|arse|(?:ass|arse)hole|bitch|whore|slut|fag(?:got)?|nigger|bugger|wank(?:er)?|piss)$/i,
};

/** …and intimate ones, which are fine as the word itself: cat, abricot, lait, neige. */
const INTIMATE: Record<Lang, RegExp> = {
  fr: /(?<!\p{L})(?:vulve|vagin|pénis|sperme|clitoris|testicules?|sexe|sex toys?|préservatifs?|cocaïne|cannabis)(?!\p{L})/iu,
  es: /(?<!\p{L})(?:vulva|vagina|pene|semen|esperma|clítoris|testículos?|sexo|prostitutas?|condón|cocaína|marihuana|porro)(?!\p{L})/iu,
  pt: /(?<!\p{L})(?:vulva|vagina|pênis|sêmen|esperma|clitóris|testículos?|sexo|prostitutas?|camisinha|preservativos?|cocaína|maconha)(?!\p{L})/iu,
  en: /(?<!\p{L})(?:vulva|vagina|penis|semen|sperm|clitoris|testicles?|genitals?|boobs?|sex|prostitutes?|condoms?|cocaine|marijuana|cannabis)(?!\p{L})/iu,
};

/** `\bɔ̃.ʒuʁ\` or `/ˈola/` -> `[bɔ̃.ʒuʁ]` / `[ˈola]`. */
export function normalizeIpa(raw: string): string {
  // The French edition writes which h it is in front: ^((h muet))\a.bi.te\
  let ipa = raw.replace(/\^?\(\(h (?:muet|aspiré)\)\)/g, "").trim();
  if (ipa.length >= 2 && "\\/[".includes(ipa[0]) && "\\/]".includes(ipa[ipa.length - 1])) {
    ipa = ipa.slice(1, -1).trim();
  }
  return ipa ? `[${ipa}]` : "";
}

/** How our own lists write a pronunciation: [ʃa] in French, and /kæt/ in English, as its learner's dictionaries do. */
const ownIpa = (ipa: string, learnt: LearntLang) => (learnt === "en" && ipa ? `/${ipa}/` : normalizeIpa(ipa));

function normalizeKey(text: string): string {
  return text.normalize("NFC").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

/** "Féminin singulier de petit", or with `plural` "Féminin pluriel de petit". */
function isFeminineFormGloss(sense: SlimSense, plural: boolean): boolean {
  const gloss = glossOf(sense).toLowerCase();
  return /f[ée]minin|femenino|feminine/.test(gloss) && gloss.includes("plur") === plural;
}

/** What the card itself says about the word: a noun (the user gave a gender) or a verb (Spanish infinitive). */
export type PosHint = "noun" | "verb" | "";

/** A Spanish infinitive (hablar, ser, quedarse); with several answers only the first counts. */
export function isSpanishInfinitive(answer: string): boolean {
  const first = bareTerm(answer).split(/\s*[,;/]\s*/)[0] ?? "";
  return /^[a-záéíóúüñ]*(ar|er|ir)(se)?$/i.test(first);
}

/** An English infinitive written with "to" (to understand); the bare form can't be told from a noun. */
export function isEnglishInfinitive(answer: string): boolean {
  const first = bareTerm(answer).split(/\s*[,;/]\s*/)[0] ?? "";
  return /^to\s+[a-z]/i.test(first);
}

/**
 * The user's gender means noun; a Spanish infinitive (or an English "to …") means verb.
 * `otherLang` is the language of the non-French side (Spanish unless the deck is English).
 */
export function posHint(userGender: Gender, otherSide: string, otherLang: Lang = "es"): PosHint {
  if (userGender) return "noun";
  const verb = otherLang === "en" ? isEnglishInfinitive(otherSide) : isSpanishInfinitive(otherSide);
  return verb ? "verb" : "";
}

/**
 * One part of speech per word. Wiktionary's order decides, unless the hint names a
 * part of speech the word really has (parler: noun "le parler" and verb; hint "verb" → verb).
 */
const CLOSED_CLASS = new Set(["pron", "prep", "conj", "det", "article", "particle"]);
/** The kinds one spelling often has two of: a noun and an adjective, a noun and a form of a verb. */
const OPEN_CLASS = new Set(["noun", "adj", "verb", "participle", "name", "phrase"]);

export function pickPos(records: { pos: string }[], hint: PosHint = ""): string {
  const all = records.map((r) => r.pos).filter(Boolean);
  // A word that is first a pronoun, preposition… stays one: a stored gender (often left by an old
  // enrichment) must not turn "elle" into a rare noun and give it an article.
  if (hint === "noun" && CLOSED_CLASS.has(all[0] ?? "")) return all[0];
  if (hint && all.includes(hint)) return hint;
  return all[0] ?? "";
}

// ---------------------------------------------------------------------------
// Fetching with SQL cache
// ---------------------------------------------------------------------------

export type Fetcher = (url: string) => Promise<string | null>;

export class KaikkiError extends Error {}

export function createHttpFetcher(): Fetcher {
  return async (url: string) => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(url, {
          headers: {
            "User-Agent": "mots/0.1 (personal vocabulary study app)",
            Accept: "application/jsonl, application/json, text/plain, */*",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(15_000),
        });
        if (response.status === 404) return null;
        if (response.status === 429 || response.status >= 500) {
          lastError = new Error(`HTTP ${response.status}`);
          if (attempt === 0) {
            await sleep(600);
            continue;
          }
          throw new KaikkiError(`Wiktionary returned HTTP ${response.status}`);
        }
        if (!response.ok) throw new KaikkiError(`Wiktionary returned HTTP ${response.status}`);
        return await response.text();
      } catch (error) {
        if (error instanceof KaikkiError) throw error;
        lastError = error;
        if (attempt === 0) {
          await sleep(400);
          continue;
        }
      }
    }
    const detail = lastError instanceof Error ? lastError.message : String(lastError);
    throw new KaikkiError(`Could not reach kaikki.org (${detail})`);
  };
}

// ---------------------------------------------------------------------------
// Lookup
// ---------------------------------------------------------------------------

export interface Meaning {
  term: string;
  source: string;
  context: string;
  /** The candidate's own entry translates back to the looked-up word. */
  verified: boolean;
}

const ARTICLE = /^(?:el|la|los|las|un|una|le|les|l'|l’|des|du|de la|une|the|an|a|to)\s+|^l['’]/i;

/** Comparison key for the back-translation check: no notes, case, accents or leading article, and one apostrophe. */
function verifyKey(text: string): string {
  const base = bareTerm(text).normalize("NFC").toLowerCase().replace(ARTICLE, "");
  return base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/’/g, "'").trim();
}

/** As the reform of 1990 has it: traîner may be written trainer today. It left dû, mûr, sûr and jeûne alone, and soul is also the music. */
const reformed = (word: string) => (/^(?:dû|mûre?s?|sûre?s?|jeûnes?|soûls?)$/.test(word) ? word : word.replace(/î/g, "i").replace(/û/g, "u"));

/** The spelling in most books, of the two that are right: connaitre → connaître, Etat → État. */
function asInBooks(text: string): string {
  return text.replace(/\p{L}+/gu, (word) => {
    const lower = word.toLowerCase();
    const [traditional, onCapital] = [(one: string) => one !== lower && reformed(one) === lower, (one: string) => word !== lower && word.length > 2 && one.slice(1) === word.slice(1)];
    const other = withAccents(word, "fr").find((one) => traditional(one) || onCapital(one));
    return !other ? word : word === lower ? other : capital(other);
  });
}

/** Two ways to write the same letters, of which only the other one is right: mémoria (memoria), "de aqui en adelante". Not frappe and frappé. */
function isSlipOf(term: string, other: string, lang: Lang): boolean {
  const letters = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u0302\u0308]/g, "");
  if (termKey(term) === termKey(other) || letters(term) !== letters(other)) return false;
  if (isSingleWord(term)) return rankOf(term, lang) > FAR_MORE_FREQUENT * Math.max(100, rankOf(other, lang));
  const rare = (text: string) => text.split(" ").reduce((sum, word) => sum + Math.log(rankOf(word, lang)), 0);
  return rare(term) > rare(other);
}

/**
 * Is what a dictionary says this word? A forgotten accent does not matter (ecole), unless it makes another word: frappe
 * is not frappé.
 */
function isWord(said: string, word: string, lang: Lang): boolean {
  const key = verifyKey(word);
  if (key === "" || verifyKey(said) !== key) return false;
  const [plain, own] = [said, word].map((text) => termKey(bareTerm(text).replace(ARTICLE, ""))) as [string, string];
  return plain === own || plain === reformed(own) || wordRank(plain, lang) === 0;
}

const glossOf = (sense: SlimSense) => sense.glosses[sense.glosses.length - 1] ?? "";

/** A sense that only says which word this is a form of. Some entries mark a translation that way too ("glasses: Lunettes."). */
function onlyForm(sense: SlimSense): boolean {
  if (sense.formOf.length === 0) return false;
  const gloss = verifyKey(glossOf(sense).replace(/[\s.]+$/, ""));
  return !sense.formOf.some((word) => verifyKey(word) === gloss);
}

const PLURAL_OF = /^(?:(?:masculin )?pluriels? d|forma del (?:masculino )?plural d|plural of )/i;
const isPluralForm = (sense: SlimSense) => onlyForm(sense) && PLURAL_OF.test(glossOf(sense));
/** "Forma del femenino singular de panadero", "Féminin pluriel de vecino". */
const FEMININE_OF = /^(?:f[ée]minin (?:singulier |pluriel )?d|forma del femenino (?:singular |plural )?d)/i;

/** How a verb is written in the dictionary; in English like any word. */
const INFINITIVE: Record<Lang, RegExp> = { fr: /(?:[eiï]r|re)$/i, es: /[aeií]r(?:se)?$/i, pt: /[aeioôí]r(?:-se)?$/i, en: /./ };
/** "Hacer, con el enclítico lo", "Participio irregular de ver", "Féminin pluriel de joli": not every form has its link. */
const BASE_IN_A_GLOSS =
  /^(\p{L}+), con (?:el|los) encl[íi]ticos? |^(?:participio|gerundio)(?: irregular)? de(?: verbo)? (\p{L}+)|^(?:f[ée]minin|(?:forma del )?femenino) (?:pluriel|plural) (?:de |d['’])(\p{L}+)/iu;
/** Spanish pronouns written after the verb: hacerlo, decirte, dármelo. */
const WITH_PRONOUNS = /^(\p{L}*[aeiáéí]r)(?:[mts]e|n?os|l[aeo]s?){1,2}$/iu;

/** Aujourdhui, quelquun, daccord, sil vous plaît. */
const LOST_APOSTROPHE = /^(aujourd|quelqu|jusqu|presqu|d|s)(?=[aeiouyhàâéèêëîïôûœ])/i;

/** The verb without its pronoun: se laver → laver, s'habiller → habiller, lavarse → lavar, lavar-se → lavar. "" for any other word. */
function withoutPronoun(word: string, lang: Lang): string {
  if (lang === "pt") return withoutSe(word);
  const verb = (lang === "fr" ? /^s(?:e\s+|['’]\s*)([\p{L}-]+)$/iu : /^(\p{L}*[aeiáéí]r)se$/iu).exec(word)?.[1] ?? "";
  return lang !== "en" && INFINITIVE[lang].test(verb) ? verb : "";
}

/** The word a sense says this one is a form of. "" when it has a meaning of its own. */
function baseOf(sense: SlimSense): string {
  if (sense.formOf.length > 0) return onlyForm(sense) ? sense.formOf[0]!.split(",")[0]!.trim() : "";
  const named = BASE_IN_A_GLOSS.exec(glossOf(sense));
  return (named?.[1] ?? named?.[2] ?? named?.[3] ?? "").toLowerCase();
}

/** Where the dictionary gives a translation: in which entry of the word, for which of its meanings, how far along. */
interface Place {
  entry: number;
  meaning: number;
  position: number;
  /** It explains the word: taken only when nothing translates it. */
  explains: boolean;
}

interface Mention {
  term: string;
  place: Place;
  /** The gloss or the note that says which meaning this is. */
  context: string;
  pos: string;
}

/** What the French edition writes for a meaning nobody has described: "Définition manquante ou à compléter." */
const UNWRITTEN = /^d[ée]finition manquante/i;

/** What the dictionaries say of Robert or Martin, and no translation: "Prénom masculin ou féminin", "a male given name, from Latin". */
const KIND_OF_NAME =
  /^(?:pr[ée]nom|nom de famille|patronyme|nombre|apellido|prenome|sobrenome|(?:\p{L}+ )*(?:surname|given name|patronymic)|(?:(?:fe)?male|f[ée]minine?|masculine?) ?(?:equivalent|$)|equivalent|from|originating|usually|variant|diminutive|cognate|transliteration)(?!\p{L})/iu;

/** The translations in the glosses of a foreign word, in `lang`, the language of the edition. Those of a name keep their capital. */
function glossMentions(records: SlimRecord[], lang: Lang, isName = false): Mention[] {
  const out: Mention[] = [];
  let entry = 0;
  for (const { pos, senses } of records) {
    const own = senses.filter((sense) => !onlyForm(sense));
    for (const [meaning, sense] of own.entries()) {
      if (UNWRITTEN.test(glossOf(sense)) || isAboutAWord(bareTerm(glossOf(sense)))) continue;
      const { terms, explains } = readGloss(glossOf(sense));
      for (const [position, raw] of terms.entries()) {
        if (pos === "name" && KIND_OF_NAME.test(raw)) continue;
        // Every gloss starts with a capital, except in the English edition; only names keep it.
        const term = lang === "en" ? bareEnglish(raw) : pos === "name" || isName ? raw : lowerFirst(raw);
        if (term && !isAboutAWord(term) && (explains || ANSWER.test(term))) out.push({ term, place: { entry, meaning, position, explains }, context: glossOf(sense), pos });
      }
    }
    if (own.length > 0) entry++;
  }
  return out;
}

/** Translations nobody has given a meaning yet. */
const UNSORTED = /à trier|à classer|à vérifier|to be checked|ordenar/i;

/** The translations into `lang` that an entry of the word in its own language lists. */
function tableMentions(records: SlimRecord[], lang: Lang): Mention[] {
  const out: Mention[] = [];
  let entry = 0;
  for (const { pos, senses, translations } of records) {
    const glosses = new Map(senses.map((sense) => [sense.senseIndex, glossOf(sense)]));
    const meanings = new Map<string, { index: number; size: number }>();
    for (const { langCode, word, sense, senseIndex } of translations) {
      if (langCode !== lang) continue;
      const id = senseIndex ?? sense;
      let meaning = meanings.get(id);
      if (!meaning) {
        const number = /\d+/.exec(senseIndex ?? "")?.[0] ?? /^\s*(\d+)/.exec(sense)?.[1];
        meaning = { index: UNSORTED.test(sense) ? 9 : number ? Math.max(0, Number(number) - 1) : meanings.size, size: 0 };
        meanings.set(id, meaning);
      }
      const position = meaning.size++;
      const context = sense || (senseIndex !== null ? (glosses.get(senseIndex) ?? "") : "");
      const { terms, explains } = readGloss(word.replace(/ [mf](?= or )/g, ""));
      for (const raw of terms) {
        const term = lang === "en" ? bareEnglish(raw) : raw;
        if (ANSWER.test(term) && !isAboutAWord(term)) out.push({ term, place: { entry, meaning: meaning.index, position, explains }, context, pos });
      }
    }
    if (senses.some((sense) => !onlyForm(sense))) entry++;
  }
  return out;
}

/** 1 for the first word a dictionary gives, less the further down it stands, 0 if it does not give it. */
function nearness(places: readonly Place[]): number {
  if (places.length === 0) return 0;
  return 1 / (1 + Math.min(...places.map((p) => p.entry + 0.5 * p.meaning + 0.2 * p.position + (p.explains ? 5 : 0))));
}

/** The frequency lists have no expressions and not every word. */
const RANK_OF_AN_EXPRESSION = 3_000;
const RANK_OF_AN_UNKNOWN_WORD = 60_000;

const rankOf = (term: string, lang: Lang) => wordRank(term, lang) || (wordCount(term) > 1 ? RANK_OF_AN_EXPRESSION : RANK_OF_AN_UNKNOWN_WORD);

/** What a translation loses for being rare or long: nothing for the hundred most frequent words. */
function rarity(term: string, lang: Lang, relief = 0): number {
  return Math.max(0, Math.log10(rankOf(term, lang) / 100) - relief) + 0.3 * (wordCount(term) - 1);
}

/** Rare words have rare translations, which lose less for it: a gem is a joyau, and not a chose. */
const reliefFor = (word: string, lang: Lang) => 2.5 * Math.max(0, Math.log10(rankOf(word, lang) / 1_500));

interface Ranked {
  meaning: Meaning;
  score: number;
  /** In a table of translations, or checked by hand: not only words of a gloss ("Livre, mesure de masse"). */
  listed: boolean;
  /** No translation, only a gloss that explains the word: "piece of wood from which an instrument is made". */
  explains?: boolean;
  /** Neither dictionary gives it: only its English words say so. */
  guessed?: boolean;
}

const byScore = (a: Ranked, b: Ranked) => b.score - a.score;

/** Translations whose own entries are asked whether they lead back to the word: two requests each. */
const MAX_CONFIRMED = 6;
/** Below this a word's own translations are rare or doubtful ones: "huesos: cendres". */
const DOUBTFUL = 0;
const likely = (option: Ranked) => option.score > DOUBTFUL;
/** More than any place in the dictionaries can give. */
const CHECKED_BY_HAND = 9;
const isListed = (word: string, src: Lang, tgt: Lang) => (firstTranslation(word, src, tgt) ?? readBackwards(word, src, tgt)) !== undefined;
/** What a translation loses for being one of the word with a capital. */
const WITH_A_CAPITAL = 1;
/** Translations of petit that are looked up in their feminine for petite. */
const MAX_FROM_A_BASE = 8;
/** On the way through English: its words for joli (pretty, cute), and their translations that are checked. */
const MAX_ENGLISH_WORDS = 4;
const MAX_THROUGH_ENGLISH = 8;
/** Ways to write an expression that are tried when it has no page as typed. */
const MAX_SPELLINGS = 9;
/** So many times more frequent, the word with its accents is the one that was meant: ano (anus) → año, mas (mais) → más. */
const FAR_MORE_FREQUENT = 6;
/** So many times rarer, a word is not what was meant: sale is a form of salir, and hardly of salar. */
const FAR_RARER = 20;
/** The names of people in films are among the most frequent words: Mary, Frank, Clark. */
const RANK_OF_FREQUENT_NAMES = 5000;
/** So many times rarer than a form of a verb, its translation is one of another word: came is no strip of lead (plomb). */
const RARER_THAN_A_FORM = 8;

/** Two spellings of one translation: coeur and cœur, Lundi and lundi. */
const termKey = (term: string) => normalizeKey(term).replace(/’/g, "'").replace(/œ/g, "oe").replace(/æ/g, "ae");
const capital = (word: string) => word.slice(0, 1).toUpperCase() + word.slice(1);
/** The letters of a word, without accents, hyphens, spaces and apostrophes: week-end and weekend. */
const lettersOf = (word: string) => foldForSearch(word).replace(/[\s'-]+/g, "");
/** With its ligature; a name with its capital, and every other word without the one its gloss starts with. */
const betterSpelling = (a: string, b: string, isName: boolean) =>
  (/[œæ]/i.test(b) && !/[œæ]/i.test(a)) || (a !== b && (isName ? lowerFirst(b) === a : lowerFirst(a) === b)) ? b : a;

/** A record that only says "form of X": no entry of the word itself. */
const LETTER_NAME = /^(lettre (latine|grecque)|nom de la lettre|nombre de la letra|letra |the name of the .*letter)/i;

/** A noun that only names a letter of the alphabet ("elle" = L, "esse" = S): never the word studied. */
export function isLetterName(record: SlimRecord): boolean {
  return record.pos === "noun" && record.senses.length > 0 && record.senses.every((sense) => LETTER_NAME.test((sense.glosses[0] ?? "").trim()));
}

function isFormOnly(record: SlimRecord, term: string): boolean {
  return record.senses.length > 0 && record.senses.every((sense) => onlyForm(sense) && sense.formOf[0] !== term);
}

/** Does the entry list this translation into `lang`? */
const translatesAs = (record: SlimRecord, wanted: string, lang: Lang) => tableMentions([record], lang).some((mention) => isWord(mention.term, wanted, lang));

/** Does the entry, written in `lang`, give this translation? */
const glossedAs = (record: SlimRecord, wanted: string, lang: Lang) =>
  record.senses.some((sense) => !onlyForm(sense) && cleanGloss(glossOf(sense)).some((term) => isWord(term, wanted, lang)));

/** Some of the entries of a page. */
type Only = (records: SlimRecord[]) => SlimRecord[];
const VERBS: Only = (records) => records.filter((record) => record.pos === "verb");

/** The entries that have this feminine: fine is the thin of fin, and not the end. Without forms, the adjectives. */
function entriesWith(feminine: string, records: SlimRecord[]): SlimRecord[] {
  const having = records.filter((record) => record.forms.some(({ form }) => form === feminine));
  const adjectives = having.length > 0 ? having : records.filter((record) => ADJECTIVE_POS.has(record.pos));
  return adjectives.length > 0 ? adjectives : records;
}

/** Records that are about the word itself: not only a form of another one, not the name of a letter. */
const ofTheWord = (records: SlimRecord[], term: string) => records.filter((record) => !isFormOnly(record, term) && !isLetterName(record));

/** The kinds of word in some records (noun, verb…), each once, in their order. */
const kindsIn = (records: SlimRecord[]) => [...new Set(records.map((record) => record.pos).filter(Boolean))];

function genderOf(record: SlimRecord): Gender | "both" {
  const tags = new Set(record.tags);
  if (tags.has("epicene") || tags.has("common-gender")) return "both";
  const m = tags.has("masculine") || tags.has("masculine-feminine");
  const f = tags.has("feminine") || tags.has("masculine-feminine");
  if (!m || !f) return m ? "m" : f ? "f" : "";
  // "primo, prima" is one entry: the word itself is the masculine one. "turista" is both.
  const alone = record.forms.some(
    ({ form, tags: of }) => of.includes("feminine") && !of.includes("masculine") && form !== record.word && !record.forms.some((other) => other.form === form && !other.tags.includes("feminine")),
  );
  return alone ? "m" : "both";
}

export interface NounFacts {
  gender: Gender;
  epicene: boolean;
  pluralOnly: boolean;
  hAspire: boolean;
  /** Set for a word that is nothing but the plural of this one (ojos → ojo), whose gender it has. */
  pluralOf: string;
}

/** The gender the ending of a Spanish noun stands for, where it is a clear one: not in treinta or problema. */
const endingGender = (noun: string): Gender => (/o$/.test(noun) ? "m" : /(?:[^mt]a|[cs]ión|dad)$/.test(noun) ? "f" : "");

/**
 * Gender and article facts of a noun, from its records in the dictionary of its own language and in the `other` one.
 * When it is several nouns of different genders (le tour / la tour, la mañana / el mañana) the one with the `meaning`
 * of the card wins; if none has it, the gender stays empty rather than guessed. Its own dictionary knows best: the
 * other one is only asked for what that one leaves open.
 */
export function nounFacts(term: string, lang: Lang, own: SlimRecord[], foreign: SlimRecord[], other: Lang, meaning = ""): NounFacts {
  const nouns = (records: SlimRecord[]) => ofTheWord(records, term).filter((record) => record.pos === "noun");
  const [here, there] = [nouns(own), nouns(foreign)];
  const all = [...here, ...there];
  const meaningAs = (said: string) => ({ listed: here.filter((record) => translatesAs(record, said, other)), glossed: there.filter((record) => glossedAs(record, said, other)) });
  const some = ({ listed, glossed }: ReturnType<typeof meaningAs>) => listed.length + glossed.length > 0;
  const asSaid = meaning ? meaningAs(meaning) : { listed: [], glossed: [] };
  const inPlural = singularsOf(meaning).map(meaningAs).find(some);
  const { listed, glossed } = some(asSaid) ? asSaid : (inPlural ?? asSaid);

  const single = (records: SlimRecord[]) => [...new Set(records.map(genderOf).filter((g): g is "m" | "f" => g === "m" || g === "f"))];
  const genders = single(here).length > 0 ? single(here) : single(there);
  // Le bus, although some say la bus.
  const usual = genders.length === 0 ? usualGender(term, lang) : "";
  let gender: Gender = usual;
  // The Spanish edition has a few wrong ones (estantería, inframundo): the other one notices, and the ending decides.
  const disagree = lang === "es" && genders.length === 1 && single(there).length === 1 && single(there)[0] !== genders[0];
  if (genders.length === 1) gender = (disagree && endingGender(term)) || genders[0]!;
  else if (genders.length > 1) {
    const [byTable, byGloss] = [single(listed), single(glossed)];
    if (lang === "es" && byGloss.length === 1) gender = byGloss[0]!;
    else if (byTable.length === 1) gender = byTable[0]!;
    else if (byGloss.length > 0) gender = byGloss[0]!;
    // Two nouns with one translation (l'orange, the fruit and the colour): the first is the usual one. The Spanish
    // edition has one list for the whole page, which does not tell its nouns apart.
    else if (byTable.length > 1 && lang !== "es") gender = byTable[0]!;
  }

  // Vecina and panadera have no entry of their own as a noun, only one as the feminine of vecino and panadero.
  const forms = [...own, ...foreign].flatMap((record) => (record.pos === "noun" ? record.senses.filter(onlyForm) : []));
  if (all.length === 0 && forms.some((sense) => FEMININE_OF.test(glossOf(sense)))) gender = "f";

  // Said of the noun that is meant: "les frais" (the costs) and not "le frais" (the cool).
  const meant = listed.length + glossed.length > 0 ? [...listed, ...glossed] : all;
  const has = (record: SlimRecord, ...tags: string[]) => tags.some((tag) => record.tags.includes(tag));
  const hasPlural = (record: SlimRecord) => record.forms.some((form) => form.tags.includes("plural") && form.form !== term);
  const markedPlural = meant.some(
    // The French edition marks perra as a plural, and the Spanish one has its plural, perras.
    (record) => has(record, "plural-only") || (has(record, "plural") && !has(record, "singular", "invariable") && (here.includes(record) || !here.some(hasPlural))),
  );
  const pluralForm = forms.find(isPluralForm);
  // The Spanish edition does not mark them: "gafas" is the plural of gafa too, and has no plural of its own.
  const unmarkedPlural = lang === "es" && !all.some((record) => has(record, "singular", "invariable") || hasPlural(record));
  // With amigos, amis are friends, and not the language of that name. Devoirs has "homework" next to "plural of devoir".
  const ofAnother =
    pluralForm !== undefined && (all.length === 0 || meant.some(({ senses }) => senses.some(isPluralForm)) || (lang === "fr" && !some({ listed, glossed }) && /s$/.test(meaning)));
  return {
    gender,
    epicene: genders.length === 0 && !usual && all.some((record) => genderOf(record) === "both"),
    // Bras and fils are the same in the plural, which is what brazos and hijos tell.
    pluralOnly: markedPlural || (lang === "fr" && /[sxz]$/.test(term) && inPlural !== undefined) || ofAnother || (pluralForm !== undefined && unmarkedPlural),
    hAspire: all.some((record) => record.hAspire === true),
    pluralOf: ofAnother ? (pluralForm.formOf[0] ?? "") : "",
  };
}

/** Forms no card shows, even if a table has them: "y z’" for y. Of Portuguese, those of Portugal. */
const UNUSUAL_FORM = ["obsolete", "rare", "familiar", "Portugal"];
/** Nor these for those who learn English: childer, oxes. */
const WRONG_IN_ENGLISH = [...UNUSUAL_FORM, "nonstandard", "archaic", "dialectal", "dated", "proscribed", "misspelling"];

/**
 * The plural or the feminine of a word, from the table of its forms: the one that shares its gender or number (elle:
 * elles, not ils; ceux: celles, not celle). "" for a word that is one already, and for what is no spelling: some tables
 * have the phonetics between the forms.
 */
function formOf(wanted: "plural" | "feminine", term: string, forms: SlimRecord["forms"], unusual: readonly string[] = UNUSUAL_FORM): string {
  const only = (tags: readonly string[], tag: string, other: string) => tags.includes(tag) && !tags.includes(other);
  const isTerm = (form: string) => termKey(form) === termKey(term);
  const own = forms.filter(({ form }) => isTerm(form)).flatMap(({ tags }) => tags);
  // Elles is a plural next to elle. Sympa is none, though some people write "ils sont sympa".
  const itself = (tag: string, other: string) => only(own, tag, other) && forms.some(({ form, tags }) => !isTerm(form) && only(tags, other, tag));
  const [plural, feminine] = [itself("plural", "singular"), itself("feminine", "masculine")];
  if (wanted === "plural" ? plural : feminine) return "";
  const found = forms.find(
    ({ form, tags }) =>
      !isTerm(form) &&
      /^[\p{L}\p{M}'’ -]+$/u.test(form) &&
      /\s/.test(form) === /\s/.test(term) &&
      !unusual.some((tag) => tags.includes(tag)) &&
      only(tags, "plural", "singular") === (wanted === "plural" || plural) &&
      only(tags, "feminine", "masculine") === (wanted === "feminine" || feminine) &&
      !isOddForm(form),
  );
  return found?.form ?? "";
}

export interface WordInfo {
  gender: Gender;
  ipa: string;
  /**
   * Set only when the word's own entry verifies a noun with a gender (or épicène / plural-only):
   * article facts for a preview before the card exists (see articleFacts). Absent = show no article.
   */
  af?: number;
}

/** The records of a word, and the one kind of word it is on a card. */
interface ChosenEntries {
  records: SlimRecord[];
  /** Those about the word itself. */
  lemmas: SlimRecord[];
  pos: string;
  /** Only for nouns. */
  facts: NounFacts | null;
  ipa: string;
}

/** Everything the card enrichment needs about one word. */
export interface WordDetails extends WordInfo {
  pos: string;
  /** The dictionary marks an aspirated h (le héros). */
  hAspire?: boolean;
  /** Only used in the plural (les gens). */
  pluralOnly?: boolean;
  /** One form for both genders (un/une élève). */
  epicene?: boolean;
  plural: string;
  femForm: string;
  audioUrl: string;
  lemma: string;
  /** The pages with the recordings did not load. */
  unheard?: boolean;
  /** An English word that is said in two ways (close, use): a recording from elsewhere may be the other one. */
  twoWays?: boolean;
}

/** The recording that says the word most surely; "" when the pages have none. */
function bestRecording(records: readonly SlimRecord[], term: string, lang: Lang): string {
  let best = { url: "", score: -1 };
  for (const url of records.flatMap((record) => record.audio ?? [])) {
    const score = recordingScore(url, term, lang);
    if (score > best.score) best = { url, score };
  }
  return best.url;
}

export interface LookupResult {
  /** The word the meanings belong to (the corrected, accented form when the typed one was not found). */
  word: string;
  source: WordInfo;
  meanings: Meaning[];
  /** Set when the typed word was not found and `word` is its accented/cased form. */
  correctedFrom?: string;
  /** Several accented forms of the typed word (pate → pâte, pâté); the UI asks which one. */
  suggestions?: string[];
  /** Some of the checks could not be made (a page did not load), so another meaning may be the first one. */
  unsure?: boolean;
}

const SUGGEST_TTL = 30 * 24 * 60 * 60;
const SUGGEST_MISS_TTL = 7 * 24 * 60 * 60;
const MAX_SUGGESTIONS = 5;

/** Wiktionary title searches (server-side only) in the edition of the typed word's language. */
export function wiktionarySearchUrls(lang: Lang, query: string): string[] {
  const q = encodeURIComponent(query);
  const api = `https://${lang}.wiktionary.org/w/api.php`;
  return [
    `${api}?action=query&list=search&srsearch=intitle:${q}&srnamespace=0&srlimit=20&srprop=&format=json&formatversion=2`,
    `${api}?action=opensearch&search=${q}&limit=20&namespace=0&format=json`,
  ];
}

/** Page titles out of a MediaWiki list=search or opensearch JSON answer. */
export function parseWiktionaryTitles(body: string): string[] {
  try {
    const data: unknown = JSON.parse(body);
    if (Array.isArray(data)) {
      return Array.isArray(data[1]) ? data[1].filter((t): t is string => typeof t === "string") : [];
    }
    const search = asRecord(asRecord(data)?.query)?.search;
    if (!Array.isArray(search)) return [];
    return search
      .map((hit) => asRecord(hit)?.title)
      .filter((t): t is string => typeof t === "string");
  } catch {
    return [];
  }
}

/** Most external requests one Kaikki instance has in flight at once (a lookup can fan out to dozens). */
export const MAX_CONCURRENT_FETCHES = 6;

/** Results of whole lookups; one that is `unsure` (an upstream hiccup) is soon asked again. */
const LOOKUP_TTL = 24 * 60 * 60;
const LOOKUP_MISS_TTL = 60 * 60;
const LOOKUP_UNSURE_TTL = 5 * 60;

/** Wrap a fetcher so at most `limit` calls run at once; the rest wait their turn. */
export function limitFetcher(fetcher: Fetcher, limit: number): Fetcher {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async (url) => {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
      return await fetcher(url);
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}

/** The language of a word's other side when nobody says it: the learner's own, which is mostly Spanish. */
const otherSideOf = (lang: Lang): Lang => (lang === "fr" || lang === "pt" ? "es" : "fr");

export class Kaikki {
  private readonly schema: Promise<void>;
  private readonly fetcher: Fetcher;
  private readonly inFlight = new Map<string, Promise<LookupResult>>();
  private readonly fetching = new Map<string, Promise<SlimRecord[]>>();
  /** How many checks could not be made so far. */
  private unmade = 0;

  constructor(
    private readonly client: Client = getDb(),
    fetcher: Fetcher = createHttpFetcher(),
    /** Common words are answered by our own list, and the dictionaries only asked for all others. */
    private readonly ownList = false,
  ) {
    this.schema = ensureSchema(client);
    this.fetcher = limitFetcher(fetcher, MAX_CONCURRENT_FETCHES);
  }

  // -- cache -------------------------------------------------------------
  private async cacheGet(key: string): Promise<SlimRecord[] | null> {
    return this.cacheGetJson<SlimRecord[]>(key);
  }

  private async cacheGetJson<T>(key: string): Promise<T | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: "SELECT value, expires_at FROM cache WHERE key = ?",
      args: [key],
    });
    const row = result.rows[0];
    if (!row) return null;
    if (Number(row.expires_at) < Math.floor(Date.now() / 1000)) {
      await this.client.execute({ sql: "DELETE FROM cache WHERE key = ?", args: [key] });
      return null;
    }
    try {
      return JSON.parse(String(row.value)) as T;
    } catch {
      return null;
    }
  }

  private async cacheSet(key: string, records: unknown, ttlSeconds: number): Promise<void> {
    await this.schema;
    const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
    await this.client.execute({
      sql: "INSERT OR REPLACE INTO cache (key, value, expires_at) VALUES (?, ?, ?)",
      args: [key, JSON.stringify(records), expiresAt],
    });
  }

  // -- raw entries -------------------------------------------------------
  private async entriesExact(editionLang: Lang, entryLang: Lang, word: string): Promise<SlimRecord[]> {
    if (editionLang !== "pt" || entryLang !== "pt") return this.page(editionLang, entryLang, word);
    // What the Portuguese edition has of its own words are their translations. All the rest is better in the English one.
    const [facts, own] = await Promise.all([this.page("en", "pt", word), this.page("pt", "pt", word)]);
    const isNoun = (record: SlimRecord) => record.pos === "noun";
    const [gender, ...others] = new Set(facts.filter(isNoun).map(genderOf).filter(Boolean));
    if (!gender || others.length > 0) return [...facts, ...own];
    const tags = gender === "both" ? GENDERS : [gender === "m" ? "masculine" : "feminine"];
    return [...facts, ...own.map((record) => (isNoun(record) ? { ...record, tags: [...record.tags.filter((tag) => !GENDERS.includes(tag)), ...tags] } : record))];
  }

  private async page(editionLang: Lang, entryLang: Lang, word: string): Promise<SlimRecord[]> {
    const url = entryUrl(editionLang, entryLang, word);
    // What was kept of the Spanish and the English pages before has no translations into Portuguese.
    const translates = editionLang === entryLang && (entryLang === "es" || entryLang === "en");
    const key = `${translates ? "kaikki5" : "kaikki3"}:${url}`;
    const cached = await this.cacheGet(key);
    if (cached !== null) return cached;

    // Two requests for the same entry at the same time share one download.
    return singleFlight(this.fetching, key, async () => {
      const body = await this.fetcher(url);
      if (body === null) {
        await this.cacheSet(key, [], MISS_TTL);
        return [];
      }
      const about = entryLang === "pt" ? "pt" : editionLang === "en" && entryLang === "en" ? "en" : "";
      const records = parseJsonl(body).map((record) => slimRecord(record, about));
      await this.cacheSet(key, records, records.length > 0 ? HIT_TTL : MISS_TTL);
      return records;
    });
  }

  /** Slim records for `word` with either apostrophe: the French edition has s’habiller, and keyboards write s'habiller. */
  private async entriesTyped(editionLang: Lang, entryLang: Lang, word: string): Promise<SlimRecord[]> {
    const records = await this.entriesExact(editionLang, entryLang, word);
    const other = word.includes("'") ? word.replaceAll("'", "’") : word.replaceAll("’", "'");
    return records.length > 0 || other === word ? records : this.entriesExact(editionLang, entryLang, other);
  }

  /** Slim records for `word` (tries a lower-cased form if not found). */
  async entries(editionLang: Lang, entryLang: Lang, word: string): Promise<SlimRecord[]> {
    const records = await this.entriesTyped(editionLang, entryLang, word);
    if (records.length === 0 && word !== word.toLowerCase()) {
      return this.entriesTyped(editionLang, entryLang, word.toLowerCase());
    }
    return records;
  }

  /** The result of a check, or `otherwise` when a page of it does not load: the word has its answer all the same. */
  private async tried<T>(check: Promise<T>, otherwise: T): Promise<T> {
    try {
      return await check;
    } catch {
      this.unmade++;
      return otherwise;
    }
  }

  // -- meanings ----------------------------------------------------------
  /**
   * What the dictionaries give for this very word, the likeliest first. Both put the everyday meaning first almost
   * always, so a translation counts by its place: in the glosses of the target edition, in the translation table of
   * the word's own entry, and in its own entries, which should lead back to the word. Rare words lose against usual ones.
   * With `only` some of the entries count: the verbs, or those with this feminine for a word that is looked up through
   * its masculine.
   */
  private async ranked(word: string, src: Lang, tgt: Lang, relief = reliefFor(word, src), only?: Only): Promise<Ranked[]> {
    const [allForeign, allOwn] = await Promise.all([this.entries(tgt, src, word), this.entries(src, src, word)]);
    const [foreign, own] = only ? [only(allForeign), only(allOwn)] : [allForeign, allOwn];
    const found = new Map<string, { meaning: Meaning; glosses: Place[]; table: Place[] }>();
    // Unlike English, French and Spanish write nothing but names with a capital.
    const isName = src !== "en" && word !== word.toLowerCase();
    const collect = (mentions: Mention[], from: "glosses" | "table") => {
      for (const { term, place, context, pos } of mentions) {
        const known = found.get(termKey(term));
        if (known) {
          known[from].push(place);
          known.meaning.term = betterSpelling(known.meaning.term, term, isName);
          continue;
        }
        const source = from === "table" ? `${EDITION_LABEL[src]} translation` : `${EDITION_LABEL[tgt]} ${pos}`.trim();
        found.set(termKey(term), { meaning: { term, source, context, verified: false }, glosses: [], table: [], [from]: [place] });
      }
    };
    collect(glossMentions(foreign, tgt, isName), "glosses");
    collect(tableMentions(own, tgt), "table");

    const near = new Map([...found.values()].map(({ meaning, glosses, table }) => [meaning, nearness(glosses) + nearness(table)]));
    const ranked = [...found.values()]
      .map(({ meaning, glosses, table }): Ranked => ({
        meaning,
        score: near.get(meaning)! - rarity(meaning.term, tgt, relief),
        listed: table.some((place) => !place.explains),
        explains: table.length === 0 && glosses.every((place) => place.explains),
      }))
      .sort(byScore);
    await Promise.all(ranked.map(async ({ meaning }) => (meaning.term = await this.tried(this.spelled(meaning.term, tgt), meaning.term))));
    // The one both dictionaries give first is asked however rare it is.
    const nearest = [...ranked].sort((a, b) => near.get(b.meaning)! - near.get(a.meaning)!).slice(0, 1);
    await Promise.all(
      [...new Set([...ranked.slice(0, MAX_CONFIRMED), ...nearest])].map(async (option) => {
        const back = await this.leadsBack(word, option.meaning.term, src, tgt);
        option.meaning.verified = back.table.length + back.glosses.length > 0;
        option.score += 0.75 * (nearness(back.table) + nearness(back.glosses));
      }),
    );
    if (!ranked.some(likely)) {
      const known = new Set(ranked.map((option) => termKey(option.meaning.term)));
      const english = this.throughEnglish(word, src, tgt, relief);
      const more = (ranked.length > 0 ? await this.tried(english, []) : await english).filter((option) => !known.has(termKey(option.meaning.term)));
      // What is only guessed never comes before what a dictionary says.
      ranked.push(...(ranked.length > 0 ? more.filter((option) => !option.guessed) : more));
    }
    const asVerb = only === VERBS ? firstTranslation(`to ${word}`, src, tgt) : undefined;
    const usual = asVerb ?? firstTranslation(word, src, tgt) ?? (ranked.some(likely) ? undefined : readBackwards(word, src, tgt));
    const known = usual ? ranked.find((option) => termKey(option.meaning.term) === termKey(usual)) : undefined;
    if (!usual) return ranked.sort(byScore);
    // Plat is a dish, and plate is not. Love is amour, and "to love" is aimer.
    const elsewhere = () => [...glossMentions(allForeign, tgt), ...tableMentions(allOwn, tgt)].some((mention) => termKey(mention.term) === termKey(usual));
    if (only && !asVerb && !known && elsewhere()) return ranked.sort(byScore);
    const meaning = { source: `${tgt}.mots`, context: "", ...known?.meaning, term: usual, verified: true };
    return [{ meaning, score: CHECKED_BY_HAND, listed: true }, ...ranked.filter((option) => option !== known).sort(byScore)];
  }

  /** A translation somebody wrote without its accents: idolo is no word, and ídolo is. */
  private async spelled(term: string, lang: Lang): Promise<string> {
    const [accented] = isSingleWord(term) && wordRank(term, lang) === 0 ? withAccents(term, lang) : [];
    if (accented && !(await this.hasEntries(term, lang, lang))) return accented;
    return lang === "fr" ? asInBooks(term) : term;
  }

  /**
   * For a word neither dictionary translates (joli, recién): the translations of its English words, and of those only
   * the ones whose own entries lead back to the word (pretty: bonito → joli, but not bastante) or to the same English
   * word: seriamente and sérieusement are both seriously.
   */
  private async throughEnglish(word: string, src: Lang, tgt: Lang, relief: number): Promise<Ranked[]> {
    if (src === "en" || tgt === "en") return [];
    const english = new Map<string, Mention>();
    const glosses = glossMentions(await this.entries("en", src, word), "en");
    for (const mention of glosses.length > 0 ? glosses : tableMentions(await this.entries(src, src, word), "en")) {
      if (!mention.place.explains && !english.has(mention.term)) english.set(mention.term, mention);
    }
    const found = new Map<string, { term: string; context: string; near: number; pos: string }>();
    await Promise.all(
      [...english.values()].slice(0, MAX_ENGLISH_WORDS).map(async ({ term: context, place, pos }) => {
        const [own, foreign] = await Promise.all([this.entries("en", "en", context), this.entries(tgt, "en", context)]);
        for (const mention of [...tableMentions(own, tgt), ...glossMentions(foreign, tgt)]) {
          const near = nearness([place]) * nearness([mention.place]);
          const known = found.get(termKey(mention.term));
          if (!mention.place.explains && near > (known?.near ?? 0)) found.set(termKey(mention.term), { term: mention.term, context, near, pos });
        }
      }),
    );
    const checked = await Promise.all(
      [...found.values()].sort((a, b) => b.near - a.near).slice(0, MAX_THROUGH_ENGLISH).map(async ({ term, context, near, pos }): Promise<Ranked> => {
        const back = await this.leadsBack(word, term, src, tgt);
        const direct = nearness(back.table) + nearness(back.glosses);
        const again = direct > 0 ? [] : glossMentions(await this.entries("en", tgt, term), "en").filter((mention) => mention.pos === pos && termKey(mention.term) === termKey(context));
        const agreed = direct + nearness(again.map((mention) => mention.place));
        // A translation is about as frequent as the word: pongo is a form of poner, not the orang-utan.
        const rarer = Math.max(0, rarity(term, tgt) - rarity(word, src));
        return { meaning: { term, source: `${EDITION_LABEL.en} translation`, context, verified: agreed > 0 }, score: near + 0.75 * agreed - rarity(term, tgt, relief) - rarer, listed: false, guessed: direct === 0 };
      }),
    );
    return checked.filter((option) => option.meaning.verified && likely(option));
  }

  /** The adjectives this word is the feminine of (petite → petit), or with `plural` the feminine plural (bonnes → bon). */
  private async feminineBases(word: string, src: Lang, tgt: Lang, plural = false): Promise<string[]> {
    const bases = new Set<string>();
    for (const edition of [src, tgt] as Lang[]) {
      for (const record of await this.entries(edition, src, word)) {
        if (!ADJECTIVE_POS.has(record.pos)) continue;
        for (const sense of record.senses) if (isFeminineFormGloss(sense, plural)) bases.add(baseOf(sense));
      }
    }
    return [...bases].filter((base) => base && base !== word);
  }

  /** Pequeño → pequeña (or pequeñas), avocat → avocate; "" for a noun that has no feminine: chica is no garçon. */
  private async feminine(term: string, lang: Lang, plural = false): Promise<string> {
    if (lang === "en") return term;
    const records = await this.entries(lang, lang, term);
    for (const record of records) {
      if (!ADJECTIVE_POS.has(record.pos) && record.pos !== "noun") continue;
      // Célibataire is both, whatever the célibatrice in its table. (The Spanish edition marks every such pair as both.)
      const both = lang === "fr" && record.tags.includes("masculine") && record.tags.includes("feminine");
      if (both && !plural) return term;
      const forms = record.forms.filter(({ tags }) => tags.includes("plural") === plural && !tags.includes("obsolete") && !tags.includes("rare"));
      // Grande has one plural for both.
      const form = (both ? undefined : forms.find(({ tags }) => tags.includes("feminine"))) ?? (plural && record.pos !== "noun" ? forms.find(({ tags }) => !tags.includes(both ? "feminine" : "masculine")) : undefined);
      if (form) return form.form;
    }
    return records.length > 0 && records.every((record) => record.pos === "noun") ? "" : term;
  }

  /**
   * The nouns and adjectives this word is the plural of: yeux → œil, zapatos → zapato. None for been, a form of be
   * before it is one of bee, nor for étais: a form of être, and hardly ever of étai.
   */
  private async singulars(word: string, src: Lang, tgt: Lang): Promise<string[]> {
    const bases = new Set<string>();
    const editions = await Promise.all([this.entries(src, src, word), this.entries(tgt, src, word)]);
    const kinds = editions.map((records) => records.find((record) => record.senses.some(onlyForm))?.pos).filter(Boolean);
    if (kinds.length > 0 && kinds.every((kind) => kind === "verb")) return [];
    for (const edition of [src, tgt] as Lang[]) {
      for (const record of await this.entries(edition, src, word)) {
        for (const sense of record.senses) {
          const base = sense.formOf[0];
          if (base && base !== word && record.pos !== "verb" && isPluralForm(sense)) bases.add(base);
        }
      }
    }
    const verbs = (await this.infinitives(word, src, tgt)).map((verb) => rankOf(verb, src));
    return [...bases].filter((base) => rankOf(base, src) <= FAR_RARER * Math.max(100, Math.min(...verbs)));
  }

  /**
   * The words this one is said to be another spelling of, the most frequent first, and the kinds of word it is as such:
   * programme → program, a noun and a verb. Not a far rarer one (cherche is also cerce), and none for a frequent name:
   * Mary was once a mari.
   */
  private async spellingsOf(word: string, src: Lang, tgt: Lang, pattern: RegExp): Promise<{ others: string[]; several: boolean; kinds: Set<string> }> {
    const kinds = new Set<string>();
    const others = new Set<string>();
    for (const { pos, senses } of (await Promise.all([this.entries(src, src, word), this.entries(tgt, src, word)])).flat()) {
      for (const sense of senses) {
        const other = pattern.exec(glossOf(sense))?.slice(1).find(Boolean);
        if (!other || other === word) continue;
        others.add(other);
        kinds.add(pos);
      }
    }
    const near = [...others].filter((other) => rankOf(other, src) <= FAR_RARER * Math.max(100, rankOf(word, src)));
    const isName = async () => rankOf(word, src) <= RANK_OF_FREQUENT_NAMES && (await this.entriesExact(src, src, capital(word))).some((record) => record.pos === "name");
    return { others: near.length > 0 && !(await isName()) ? near.sort((a, b) => rankOf(a, src) - rankOf(b, src)) : [], several: others.size > 1, kinds };
  }

  /** Realise, jewelry and yogurt are as right as realize, jewellery and yogur: they have those translations where they have none (`own`). */
  private async orOfOtherSpelling(own: Ranked[], word: string, src: Lang, tgt: Lang, only: Only = (records) => records): Promise<Ranked[]> {
    if (src === "fr" || own.some((option) => option.score !== CHECKED_BY_HAND)) return own;
    // Is, also written for us and i's, is another word.
    const { others: [usual], several, kinds } = await this.spellingsOf(word, src, tgt, SPELLING_OF);
    if (!usual || several) return own;
    const alike: Only = (records) => only(records).filter((record) => kinds.has(record.pos));
    return this.offered([...own, ...(await this.through(word, usual, src, tgt, async (term) => term, "spelling", 0, alike))], src, tgt);
  }

  /** The translations of the word this one is a form of, in the same form: petite → petit → pequeño → pequeña. */
  private async through(word: string, base: string, src: Lang, tgt: Lang, inForm: (term: string) => Promise<string>, label: string, lost = 0, only?: Only): Promise<Ranked[]> {
    if (!only && label !== "plural") only = (records) => entriesWith(word, records);
    const options = (await this.ranked(base, src, tgt, reliefFor(word, src), only)).slice(0, MAX_FROM_A_BASE);
    return Promise.all(
      options.map(async ({ meaning, score, guessed, explains }) => ({ score: score - lost, listed: false, guessed, explains, meaning: { ...meaning, term: await inForm(meaning.term), source: `${meaning.source} (${label} of ${base})` } })),
    );
  }

  /** The verb with its pronoun, when there is such a verb: lavar → lavarse, lavar-se, habiller → s’habiller. English has none. */
  private async pronominal(term: string, lang: Lang, other: Lang): Promise<string> {
    if (lang === "en" || withoutPronoun(term, lang)) return term;
    if (!isSingleWord(term) || !INFINITIVE[lang].test(term)) return "";
    const elided = /^[aeiouyhœ]/.test(foldForSearch(term)) ? [`s’${term}`] : [];
    for (const verb of lang === "es" ? [`${term}se`] : lang === "pt" ? [`${term}-se`] : [...elided, `se ${term}`]) {
      if (wordRank(verb, lang) > 0 || (await this.hasEntries(verb, lang, other))) return verb;
    }
    return "";
  }

  /** What a verb is with its pronoun, when the dictionaries only say that it is one: se laver → laver → lavar → lavarse. */
  private async withItsPronoun(word: string, src: Lang, tgt: Lang): Promise<Ranked[]> {
    const verb = withoutPronoun(word, src);
    if (!verb) return [];
    const options = (await this.ranked(verb, src, tgt)).slice(0, MAX_FROM_A_BASE);
    const verbs = await Promise.all(
      options.map(async ({ meaning, score, explains }) => ({ score, listed: false, explains, meaning: { ...meaning, term: await this.pronominal(meaning.term, tgt, src), source: `${meaning.source} (pronoun of ${verb})` } })),
    );
    return verbs.filter((option) => option.meaning.term !== "");
  }

  /** Peoples and languages have a capital in English, and are often typed without it: english. */
  private async withCapital(word: string, tgt: Lang): Promise<Ranked[]> {
    const name = capital(word);
    const records = name === word ? [] : await this.entriesExact("en", "en", name);
    if (!records.some((record) => record.pos === "adj")) return [];
    return (await this.ranked(name, "en", tgt)).map((option) => ({ ...option, score: option.score - WITH_A_CAPITAL }));
  }

  /** Candidate translations of `word` for `mode`, the likeliest first (deduplicated, max 20). */
  async meanings(word: string, mode: Mode): Promise<Meaning[]> {
    return (await this.options(word, mode)).map((option) => option.meaning);
  }

  private async options(word: string, mode: Mode): Promise<Ranked[]> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    // Aime is a form of aimer, and hardly ever the old measure of that name.
    if (firstTranslation(word, src, tgt) === "") return [];
    const options = await this.ranked(word, src, tgt);
    const own = options.length > 0;
    const known = (option: Ranked) => likely(option) && !option.guessed;
    // Behind the answer that was checked by hand there should be others to choose from.
    const listed = (option: Ranked) => known(option) && option.score !== CHECKED_BY_HAND;
    // A page that does not load is a failure only for a word that has no good answer without it.
    const add = async (more: Promise<Ranked[]>) => options.push(...(options.some(known) ? await this.tried(more, []) : await more));
    for (const base of await this.feminineBases(word, src, tgt)) {
      // Roma is the city, and hardly ever the feminine of romo.
      if (rankOf(base, src) > FAR_RARER * Math.max(100, rankOf(word, src))) continue;
      // A word with meanings of its own is hardly the feminine of a rarer one: malaise is not malais.
      const lost = own ? 2 * Math.max(0, Math.log10(rankOf(base, src) / rankOf(word, src))) : 0;
      await add(this.through(word, base, src, tgt, (term) => this.feminine(term, tgt), "fem.", lost));
    }
    if (src === "en") await add(this.withCapital(word, tgt));
    if (!options.some(listed)) await add(this.withItsPronoun(word, src, tgt));
    // Gafas is a word of its own; zapatos, and huesos with only a rare meaning, have those of their singular.
    if (!options.some(listed)) {
      for (const base of await this.singulars(word, src, tgt)) {
        const learnt = learntOf(src, tgt);
        const plural = async (term: string) => {
          // In English only nouns have one: petits is small, and portes is doors.
          if (tgt === "en" && (this.ownDetails(base, src, "", tgt, term) ?? (await this.details(base, src, "", tgt, term))).pos !== "noun") return term;
          const own = this.ownDetails(term, tgt, "noun", src, base);
          // Our lists have the plurals of the words being learnt, and only of those.
          if (own && tgt !== learnt && tgt !== "fr") return own.pos !== "noun" && own.pos !== "adj" ? "" : tgt === "es" ? spanishPlural(term) : englishPlural(term);
          const one = own ?? (await this.details(term, tgt, "noun", src, base));
          // Consejos is advice.
          return one.plural || (/[sxz]$/i.test(term) || (one.pluralOnly && learnt === "en") ? term : "");
        };
        const ours = this.ownAnswer(base, mode)?.meanings;
        // Then nobody needs what is doubtful: flores is no menstruation.
        if (ours) options.splice(0, options.length, ...options.filter(({ score }) => score === CHECKED_BY_HAND));
        await add(
          ours
            ? Promise.all(ours.map(async (meaning, place) => ({ score: CHECKED_BY_HAND - 1 - place / 10, listed: false, meaning: { ...meaning, context: "", term: await plural(meaning.term) } })))
            : this.through(word, base, src, tgt, plural, "plural"),
        );
      }
      for (const base of await this.feminineBases(word, src, tgt, true)) {
        await add(this.through(word, base, src, tgt, (term) => this.feminine(term, tgt, true), "fem. plural"));
      }
    }
    const offered = await this.offered(options.some(listed) ? options.filter((option) => !option.guessed) : options, src, tgt);
    return this.orOfOtherSpelling(offered, word, src, tgt);
  }

  /** What an English verb is that was written with its "to", which tells it from the noun: "to water" is arroser, not eau. */
  private async asVerb(verb: string, src: Lang, tgt: Lang): Promise<Ranked[]> {
    const options = await this.offered(await this.ranked(verb, src, tgt, reliefFor(verb, src), VERBS), src, tgt);
    return this.orOfOtherSpelling(options, verb, src, tgt, VERBS);
  }

  /** What a person can choose from: each translation once and spelled right, the likeliest first. */
  private async offered(said: Ranked[], src: Lang, tgt: Lang): Promise<Ranked[]> {
    const unique = new Map<string, Ranked>();
    const learnt = learntOf(src, tgt);
    // A learner sees the British word, and may write the other one.
    if (learnt === "en" && tgt === "en") for (const { meaning } of said) meaning.term = asBritish(meaning.term);
    if (tgt === "pt") for (const { meaning } of said) meaning.term = brazilian(meaning.term);
    for (const { meaning, score } of said) {
      const right = score === CHECKED_BY_HAND ? undefined : said.find((other) => isSlipOf(meaning.term, other.meaning.term, tgt));
      if (right) meaning.term = right.meaning.term;
    }
    for (const option of said.sort(byScore)) {
      const key = termKey(option.meaning.term);
      if (key && !unique.has(key)) unique.set(key, option);
    }
    // Nobody chooses an explanation when there is a translation.
    const translates = [...unique.values()].filter((option) => !option.explains);
    const all = translates.length > 0 ? translates : [...unique.values()];
    // Merde may have them all: a word like that first means that this one is of the same kind.
    const kind = ({ meaning }: Ranked) => (COARSE[tgt].test(meaning.term) ? 2 : INTIMATE[tgt].test(meaning.term) ? 1 : 0);
    const list = all.filter((option) => kind(option) <= kind(all[0]!)).slice(0, MAX_OPTIONS);
    // What the French side of a card cannot be (see isFrenchSide) is no answer: "mesure de masse", "personne qui aide".
    const fits = await Promise.all(list.map(({ meaning, listed }) => tgt !== learnt || listed || isSingleWord(meaning.term) || this.tried(this.hasEntries(meaning.term, tgt, src), false)));
    return list.filter((_, index) => fits[index]);
  }

  /** Where the entries of `candidate` (in tgt) lead back to `word` (in src). Any failure counts as "nowhere". */
  private async leadsBack(word: string, candidate: string, src: Lang, tgt: Lang): Promise<{ table: Place[]; glosses: Place[] }> {
    const back = (mentions: Mention[]) => mentions.filter((mention) => isWord(mention.term, word, src)).map((mention) => mention.place);
    const [own, foreign] = await this.tried(Promise.all([this.entries(tgt, tgt, candidate), this.entries(src, tgt, candidate)]), [[], []]);
    return { table: back(tableMentions(own, src)), glosses: back(glossMentions(foreign, src)) };
  }

  // -- gender and IPA ----------------------------------------------------
  /**
   * The kind of word a card is about. One spelling is often several words (dîner: to dine, and the dinner; merci:
   * thanks, and mercy) and the `meaning` tells which, in the entries of both words. "" when they do not say.
   */
  private async kindWith(meaning: string, term: string, lang: Lang, other: Lang, hint: PosHint, own: SlimRecord[], foreign: SlimRecord[]): Promise<string> {
    const [its, itsForeign] = await Promise.all([this.entries(other, other, meaning), this.entries(lang, other, meaning)]);
    const { best, sure } = this.kindListed(meaning, term, lang, other, hint, own, foreign, its, itsForeign);
    const rarely = lang === "fr" && hint !== "noun" && isRarelyNoun(term);
    if (sure && !(rarely && best === "noun")) return best;
    // Belle is a noun too, but with "beautiful" it is the adjective beau; nuits with "nights" is the noun nuit.
    const base = (records: SlimRecord[], word: string) => records.filter((record) => record.pos !== "verb").flatMap((record) => record.senses.map(baseOf)).find((found) => found && found !== word);
    const itsBase = base([...its, ...itsForeign], meaning) ?? meaning;
    for (const record of hint === "noun" ? [] : [...own, ...foreign]) {
      const adjective = ADJECTIVE_POS.has(record.pos);
      const mine = adjective || record.pos === "noun" ? base([record], term) : undefined;
      if (!mine) continue;
      const entries = await Promise.all([this.entries(lang, lang, mine), this.entries(other, lang, mine), this.entries(other, other, itsBase), this.entries(lang, other, itsBase)]);
      const kind = this.kindListed(itsBase, mine, lang, other, "", ...entries).best;
      if (kind && adjective === (kind !== "noun")) return kind;
    }
    // Cours is the same in the plural: with "lessons" it is the noun, as it is with "lesson".
    if (hint !== "noun" && itsBase !== meaning) {
      const kind = this.kindListed(itsBase, term, lang, other, "", own, foreign, ...(await Promise.all([this.entries(other, other, itsBase), this.entries(lang, other, itsBase)]))).best;
      if (kind) return kind;
    }
    const [here, there] = [kindsIn([...own, ...foreign]), kindsIn([...its, ...itsForeign])];
    // Soi and "self" are both listed as nouns, but they are pronouns.
    if (best) return (rarely && here.find((kind) => CLOSED_CLASS.has(kind) && there.includes(kind))) || best;
    // A translation the dictionaries do not list (ami: cuate): the kind both words can be.
    if (hint === "noun" || there.length === 0) return "";
    if (hint === "verb" && here.includes("verb") && there.includes("verb")) return "verb";
    // Une with "one" is the number, and vu with "seen" the form of voir: what the other word is first of all.
    const first = there[0]!;
    if (!OPEN_CLASS.has(first) || (first === "verb" && other === "en")) return first;
    const both = here.filter((kind) => there.includes(kind));
    const shared = rarely && both.length > 1 ? both.filter((kind) => kind !== "noun") : both;
    return shared.sort((a, b) => here.indexOf(a) + there.indexOf(a) - here.indexOf(b) - there.indexOf(b))[0] ?? "";
  }

  /** The kind under which the entries of either word give the other one; `sure` when it needs no second look. */
  private kindListed(meaning: string, term: string, lang: Lang, other: Lang, hint: PosHint, own: SlimRecord[], foreign: SlimRecord[], its: SlimRecord[], itsForeign: SlimRecord[]): { best: string; sure: boolean } {
    const kinds = kindsIn(ofTheWord([...own, ...foreign], term));
    const votes = new Map<string, number>();
    const vote = (records: SlimRecord[]) => {
      const having = kindsIn(records);
      for (const [index, kind] of having.entries()) votes.set(kind, (votes.get(kind) ?? 0) + 1 / (index + 1));
      return having;
    };
    const mine = [
      ...vote(ofTheWord(own, term).filter((record) => translatesAs(record, meaning, other))),
      ...vote(ofTheWord(foreign, term).filter((record) => glossedAs(record, meaning, other))),
    ];
    vote(ofTheWord(its, meaning).filter((record) => translatesAs(record, term, lang)));
    vote(ofTheWord(itsForeign, meaning).filter((record) => glossedAs(record, term, lang)));
    // Peu is a noun too (le peu), but not with "few", which is none.
    const there = kindsIn([...its, ...itsForeign]);
    if (hint !== "noun" && there.length > 0 && !there.includes("noun")) votes.delete("noun");
    let best = "";
    for (const kind of kinds) if ((votes.get(kind) ?? 0) > (votes.get(best) ?? 0)) best = kind;
    if (best && hint === "verb" && kinds.includes("verb") && votes.has("verb")) return { best: "verb", sure: true };
    // "le voisin": the person who wrote the card said it is the noun.
    if (best && hint === "noun" && mine.includes("noun") && best !== "intj" && !CLOSED_CLASS.has(best)) return { best: "noun", sure: true };
    // Disparu is le disparu too, but much more often the adjective.
    if (best === "noun" && hint !== "noun" && lang === "fr" && isRarelyNoun(term)) best = kinds.filter((kind) => kind !== "noun" && votes.has(kind)).sort((a, b) => votes.get(b)! - votes.get(a)!)[0] ?? best;
    return { best, sure: best !== "" && (best !== "noun" || mine.includes("noun")) };
  }

  /** Records of the word (native edition first), and the one part of speech they are read as. */
  private async chosenEntries(term: string, lang: Lang, hint: PosHint, other: Lang, meaning: string): Promise<ChosenEntries> {
    const learnt = learntOf(lang, other);
    const [own, foreign] = await Promise.all([this.entries(lang, lang, term), this.entries(other, lang, term)]);
    const records = [...own, ...foreign];
    // An entry that only says "plural of dan" is not the word itself (dans is a preposition), unless there is no other.
    const words = ofTheWord(records, term);
    // Cielos has an entry of its own only as an exclamation, but with cieux it is the plural of cielo.
    const isPlural = hint === "noun" && lang !== "fr" && !kindsIn(words).includes("noun") && kindsIn(records).includes("noun");
    const lemmas = words.length > 0 && !isPlural ? words : records.filter((record) => !isLetterName(record));
    // Devoir with "deber" is the verb, unless somebody said it is the noun (le devoir).
    hint ||= meaning ? (lang === learnt ? posHint("", meaning, other) : posHint("", term, lang)) : "";
    const byHand = learnt !== "fr" ? undefined : lang === "fr" ? meantAsNoun(term, meaning) : meantAsNoun(meaning, term);
    const known = byHand?.[lang === "fr" ? "fr" : "other"] || (await this.nominalGender(term, lang, hint, lemmas, meaning, learnt));
    // La barra de pan, las patatas fritas: a Spanish expression has the gender and the number of its first noun.
    const head = lang === "es" && hint === "noun" && !known && /\s/.test(term) ? (await this.chosenEntries(term.split(/\s/)[0]!, lang, hint, other, "")).facts : null;
    const isNoun = head?.gender ? true : byHand ? lang === "es" || lemmas.length === 0 || kindsIn(lemmas).includes("noun") : known !== "";
    const pos = isNoun ? "noun" : (meaning && lemmas.length > 0 ? await this.kindWith(meaning, term, lang, other, hint, own, foreign) : "") || pickPos(lemmas, hint);
    let facts: NounFacts | null = null;
    // English has no grammatical gender: it is never read from a record.
    if (pos === "noun" && lang !== "en") {
      facts = nounFacts(term, lang, own, foreign, other, meaning);
      // Las ayudas has the gender of ayuda, which is the aide of aides.
      if (facts.pluralOf && facts.pluralOf !== term) {
        const itself = records.filter((record) => record.pos === "noun").map(genderOf).find((gender): gender is "m" | "f" => gender === "m" || gender === "f");
        const one = (await this.chosenEntries(facts.pluralOf, lang, "noun", other, meaning)).facts;
        facts.gender = usualGender(term, lang) || one?.gender || (itself ?? "");
        // Los/las estudiantes, as el/la estudiante.
        facts.epicene = facts.gender === "" && one?.epicene === true;
      }
      if (head?.gender) Object.assign(facts, { gender: head.gender, epicene: false, pluralOnly: head.pluralOnly });
      if (known) {
        const gender = known.replace("p", "");
        Object.assign(facts, { gender: gender === "mf" ? "" : gender || facts.gender, epicene: gender === "mf", pluralOnly: known.endsWith("p") });
      }
    }
    const ofKind = lemmas.filter((record) => record.pos === pos);
    if (lang === "en" && learnt === "en") {
      // To bow is /baʊ/, and the bow of a violin /bəʊ/: the meaning tells.
      const meant = meaning ? ofKind.filter((record) => translatesAs(record, meaning, other)) : [];
      const mass = (meant.length > 0 ? meant : ofKind.slice(0, 1)).some((record) => record.mass);
      // With pies, feet are those of foot: no word of its own, and never "a feet".
      const plural = ({ senses }: SlimRecord) => senses.some(isPluralForm);
      const several = records.some((record) => record.pos === "noun" && plural(record)) && (ofKind.every(plural) || (meant.length > 0 ? meant.some(plural) : /s$/.test(meaning)));
      const said = [...meant, ...ofKind, ...lemmas, ...records].map((record) => record.british?.ipa).find(Boolean) ?? "";
      return { records, lemmas, pos, facts: pos === "noun" && (mass || several) ? { gender: "", epicene: false, pluralOnly: true, hAspire: false, pluralOf: "" } : null, ipa: said };
    }
    const ipa = [...ofKind, ...lemmas].flatMap((record) => record.ipa.map(normalizeIpa)).find(Boolean) ?? "";
    return { records, lemmas, pos, facts, ipa };
  }

  /**
   * The dictionaries have asesino only as an adjective, but with le meurtrier it is a noun: el asesino. Its ending tells
   * the gender when the French noun has the same one, or the English word is a noun too; "" for all other words.
   */
  private async nominalGender(term: string, lang: Lang, hint: PosHint, lemmas: SlimRecord[], meaning: string, learnt: LearntLang): Promise<Gender> {
    const ending: Gender = /or?$/.test(term) ? "m" : term.endsWith("a") ? "f" : "";
    if (lang !== "es" || hint !== "noun" || !meaning || !ending) return "";
    if (kindsIn(lemmas).includes("noun") || !lemmas.some((record) => ADJECTIVE_POS.has(record.pos))) return "";
    const { pos, facts } = await this.chosenEntries(meaning, learnt, "noun", lang, term);
    return (learnt === "en" ? pos === "noun" : facts?.gender === ending) ? ending : "";
  }

  /** Gender (only when the chosen part of speech is a noun) and IPA of a single word, for its `meaning` when it is known. */
  async wordInfo(term: string, lang: Lang, hint: PosHint = "", other: Lang = otherSideOf(lang), meaning = ""): Promise<WordInfo> {
    const learnt = learntOf(lang, other);
    const own = this.ownDetails(term, lang, hint, other, meaning);
    // The lists only have the pronunciation of the word being learnt.
    if (own) return { gender: own.gender, af: own.af, ipa: own.ipa ? ownIpa(own.ipa, learnt) : await this.tried(this.chosenEntries(term, lang, hint, other, "").then(({ ipa }) => ipa), "") };
    let kind: string = hint;
    // The Spanish word is a noun when the other one is: el placer with le plaisir, and segunda with deuxième is none.
    if (!hint && lang === "es" && meaning) kind = (await this.chosenEntries(mainWord(meaning, other), other, "", lang, mainWord(term, lang))).pos;
    const { facts, ipa } = await this.chosenEntries(term, lang, kind === "noun" ? "noun" : hint, other, mainWord(meaning, other));
    if (kind && kind !== "noun") return { gender: "", ipa };
    // An English word is shown bare wherever it is looked up.
    if (!facts || lang === "en" || !(facts.gender || facts.epicene || facts.pluralOnly)) return { gender: facts?.gender ?? "", ipa };
    const [plural, both] = lang === learnt ? [AF_PLURAL_ONLY, AF_EPICENE] : [AF_OTHER_PLURAL, AF_OTHER_EPICENE];
    const af = AF_VERIFIED | (facts.hAspire ? AF_H_ASPIRE : 0) | (facts.pluralOnly ? plural : 0) | (facts.epicene ? both : 0);
    return { gender: facts.gender, ipa, af };
  }

  /**
   * Gender, IPA, part of speech, plural, feminine form, lemma and a native
   * recording for a single word. The `meaning` on the card tells which word it is (le tour / la tour,
   * dîner / le dîner); gender, plural and feminine form come only from records of that part of speech.
   */
  async details(rawTerm: string, lang: Lang, hint: PosHint = "", other: Lang = otherSideOf(lang), meaning = ""): Promise<WordDetails> {
    const term = bareTerm(lang === "en" ? bareEnglish(rawTerm) : rawTerm);
    const own = this.ownDetails(term, lang, hint, other, meaning);
    const learnt = learntOf(lang, other);
    const recording = (pages: SlimRecord[], pos: string, said: string) => {
      if (lang !== "en" || learnt !== "en") return { audioUrl: bestRecording(pages, term, lang) };
      const ways = new Set(this.ownList ? englishEntries(term).map((entry) => entry.ipa) : []);
      const { url, usual } = englishRecording(pages, pos, said, ways.size > 1);
      return { audioUrl: url, ...(usual ? {} : { twoWays: true }) };
    };
    if (own) {
      // Only its recording is on their pages, and the word is right without it.
      const pages = await this.tried<SlimRecord[] | null>(Promise.all([this.entries(lang, lang, term), this.entries(other, lang, term)]).then((found) => found.flat()), null);
      const said = ownIpa(own.ipa, learnt);
      return { ...own, ipa: said, ...recording(pages ?? [], own.pos, said), lemma: "", ...(pages ? {} : { unheard: true }) };
    }
    const { records, lemmas, pos, facts, ipa } = await this.chosenEntries(term, lang, hint, other, mainWord(meaning, other));
    const out: WordDetails = { gender: facts?.gender ?? "", ipa, pos, plural: "", femForm: "", ...recording(records, pos, ipa), lemma: "" };
    if (facts) Object.assign(out, { epicene: facts.epicene, pluralOnly: facts.pluralOnly, hAspire: facts.hAspire });
    for (const record of lemmas) {
      if (record.pos !== pos) continue;
      for (const sense of record.senses) {
        if (!out.lemma && sense.formOf.length > 0 && sense.formOf[0] !== term) out.lemma = sense.formOf[0];
      }
      // Verb tables tag conjugations as "plural" (nous comprenons): only nouns and adjectives have a plural form.
      if (pos === "verb") continue;
      // French words in s, x or z stay as they are: autobi and fulus are jokes about autobus and fils.
      const none = lang === "fr" ? /^[^\s-]+[sxz]$/.test(term) : lang === learnt && facts?.pluralOnly === true;
      if (!none) out.plural ||= formOf("plural", term, record.forms, lang === learnt && lang === "en" ? WRONG_IN_ENGLISH : UNUSUAL_FORM);
      if (lang !== "en") out.femForm ||= formOf("feminine", term, record.forms);
    }
    return out;
  }

  /** The grammar our own list has for this word with this meaning. */
  private ownDetails(term: string, lang: Lang, hint: PosHint, other: Lang, meaning: string) {
    return this.ownList ? commonDetails(term, lang, hint, other, mainWord(meaning, other)) : undefined;
  }

  /** All forms of one word, itself first: comer → como, comiendo…; quedarse → quedo, as in "me quedo". */
  async forms(term: string, lang: Lang, learnt: LearntLang = "fr"): Promise<string[]> {
    const word = bareTerm(term).toLowerCase();
    const verb = lang === "es" ? word.replace(/(?<=[aeií]r)se$/, "") : (lang === "pt" && withoutSe(word)) || word;
    const records = await Promise.all([...new Set([word, verb])].flatMap((asked) => [this.entries(lang, lang, asked), this.entries(learnt, lang, asked)]));
    const forms = records.flat().flatMap((record) => record.forms.map(({ form }) => form.toLowerCase().split(/\s+/).pop()!));
    return [...new Set([word, ...forms.filter((form) => form.length > 1)])];
  }

  /** Does the dictionary have an entry for this headword in its own language? (pomme de terre) */
  async hasHeadword(word: string, lang: Lang, other?: Lang): Promise<boolean> {
    return this.hasEntries(bareTerm(word), lang, other ?? otherSideOf(lang));
  }

  /**
   * Can several words be the French side of a card? A headword of the dictionary can (pomme de terre), a verb with its
   * pronoun, what was checked by hand (il pleut), and what is listed as the translation of the `word` on the other side
   * (conmigo: avec moi, tonight: ce soir). The same for the English side of a card for people who learn English.
   */
  async isFrenchSide(typed: string, word: string, other: Lang, learnt: LearntLang = "fr"): Promise<boolean> {
    const french = learnt === "en" ? bareEnglish(typed) : typed;
    if (this.ownList && (learnt === "en" ? englishEntries(french) : commonEntries(french, learnt)).length > 0) return true;
    if (firstTranslation(french, learnt, other) || (await this.hasHeadword(french, learnt, other))) return true;
    // Se préparer has no page of its own.
    const verb = withoutPronoun(french, learnt);
    if (verb && (await this.entries(learnt, learnt, verb)).some((record) => record.pos === "verb")) return true;
    const main = mainWord(word, other);
    const asked = other === "en" ? bareEnglish(main) : main;
    const wanted = termKey(french);
    if (!asked || !wanted) return false;
    if ([main, asked].some((said) => termKey(firstTranslation(said, other, learnt) ?? "") === wanted)) return true;
    return tableMentions(await this.entries(other, other, asked), learnt).some(({ term, place }) => !place.explains && termKey(term) === wanted);
  }

  /** Does the candidate lead back to the word in the dictionary (the back-translation check)? */
  async verifies(word: string, candidate: string, src: Lang, tgt: Lang): Promise<boolean> {
    const back = await this.leadsBack(word, candidate, src, tgt);
    return back.table.length + back.glosses.length > 0;
  }

  async ipa(term: string, lang: Lang): Promise<string> {
    return (await this.wordInfo(term, lang)).ipa;
  }

  /** Does either edition have an entry for the word in its own language? (cached) */
  private async hasEntries(word: string, src: Lang, tgt: Lang): Promise<boolean> {
    for (const edition of [src, tgt] as Lang[]) {
      if ((await this.entries(edition, src, word)).length > 0) return true;
    }
    return false;
  }

  /**
   * The spelling this word is only a variant of, when it has the same letters (coeur → cœur, weekend → week-end). "" for a
   * word with a meaning of its own: mur is also written for mûr, but it is the wall. (`loose`: whatever else it means.)
   */
  private async variantOf(word: string, src: Lang, tgt: Lang, loose = false): Promise<string> {
    const folded = lettersOf(word);
    let variant = "";
    for (const edition of [src, tgt] as Lang[]) {
      for (const record of await this.entries(edition, src, word)) {
        for (const sense of record.senses) {
          if (src === "pt" && RIGHT_IN_BRAZIL.test(glossOf(sense))) return "";
          // Faite is also written for faîte, but it is a form of faire; and murs, for mûrs, are the walls.
          const base = loose || lettersOf(baseOf(sense)) === folded ? "" : baseOf(sense);
          if (base) {
            if (record.pos === "verb") return "";
            // Coeurs: cœur + s. The accents of a form may differ from those of its word: calcetín, calcetines.
            const spelled = (await this.variantOf(base, src, tgt)) || (/[œæ]/.test(base) ? base : "");
            const proper = spelled + folded.slice(lettersOf(base).length);
            if (!spelled || proper === word || lettersOf(proper) !== folded) return "";
            variant ||= proper;
          }
          // "Grafía obsoleta de también": not every remark has its link.
          const named = sense.altOf ?? (isAboutAWord(glossOf(sense)) ? (glossOf(sense).match(/[\p{L}\p{M}'’-]+/gu) ?? []) : []);
          const alt = named.find((w) => w !== word && lettersOf(w) === folded && !/^-|-$/.test(w)); // no ending: -is
          if (alt && alt.replace(/œ/g, "oe").replace(/æ/g, "ae") === word) return alt; // only a way of typing cœur
          if (alt) variant ||= alt;
          else if (!loose && !sense.altOf?.length && !onlyForm(sense) && !isAboutAWord(cleanGloss(glossOf(sense))[0] ?? "")) return "";
        }
      }
    }
    return variant;
  }

  /**
   * What was typed with other hyphens, spaces, apostrophes or accents than the dictionary has: grand mère → grand-mère,
   * buenos dias → buenos días, daccord → d’accord.
   */
  private async spelledOut(word: string, src: Lang, tgt: Lang): Promise<string> {
    const parts = word.split(/[\s-]+/).filter(Boolean);
    if (parts.length > 5) return "";
    let ways: string[][] = [[]];
    for (const part of parts) {
      const elided = src === "fr" ? part.replace(LOST_APOSTROPHE, "$1’") : part;
      const spellings = [...new Set([part, ...sameLetters(part, src).slice(0, 2), part.replace(/oe/g, "œ"), elided])];
      ways = ways.flatMap((way) => spellings.map((spelling) => [...way, spelling])).slice(0, MAX_SPELLINGS);
    }
    const joints = word.includes("-") ? ["-", " "] : [" ", "-"];
    const others = [...new Set(ways.flatMap((way) => joints.map((joint) => way.join(joint))))].filter((spelling) => spelling !== word);
    const known = await Promise.all(others.map(async (spelling) => ((await this.hasEntries(spelling, src, tgt)) ? spelling : "")));
    const found = known.find(Boolean) ?? "";
    return found && ((await this.variantOf(found, src, tgt, true)) || found);
  }

  /** The verbs this word is a conjugated form of: suis → être, suivre; hacerlo → hacer; ya → il y a. */
  private async infinitives(word: string, src: Lang, tgt: Lang): Promise<string[]> {
    const verbs: string[] = [];
    for (const edition of [src, tgt] as Lang[]) {
      for (const { pos, senses } of await this.entries(edition, src, word)) {
        if (pos === "verb") verbs.push(...senses.map(baseOf).filter((verb) => INFINITIVE[src].test(verb) || /\s/.test(verb)));
      }
    }
    if (src === "es") verbs.push(foldForSearch(WITH_PRONOUNS.exec(word)?.[1] ?? ""));
    if (src === "fr" || src === "pt") verbs.push(withoutPronoun(word, src));
    const known = await Promise.all(
      [...new Set(verbs)].filter(Boolean).map(async (verb) => {
        // The French edition has the verb in its new spelling: connaitre, for connaître. Dolar is no verb, and no dólar.
        const usual = withAccents(verb, src)[0];
        return usual && (await this.tried(this.entries(src, src, usual), [])).some((record) => record.pos === "verb") ? usual : verb;
      }),
    );
    return [...new Set(known)].filter((verb) => verb !== word).slice(0, MAX_SUGGESTIONS);
  }

  /** The words this one is a form of: its verbs, or for jolies the adjective joli. */
  private async bases(word: string, src: Lang, tgt: Lang): Promise<string[]> {
    const verbs = await this.infinitives(word, src, tgt);
    if (verbs.length > 0) return verbs;
    const editions = await Promise.all([this.entries(src, src, word), this.entries(tgt, src, word)]);
    const others = editions.flat().filter((record) => record.pos !== "verb").flatMap((record) => record.senses.map(baseOf));
    return [...new Set(others)].filter((base) => base && base !== word).slice(0, MAX_SUGGESTIONS);
  }

  /**
   * Accented/cased spellings of a word that has no entry as typed ("ecole" → "école",
   * "nino" → "niño", "coeur" → "cœur"): titles from the Wiktionary search of the word's
   * own edition whose folded form equals the folded query, kept only when kaikki has an
   * entry for them. Failures and misses give []; results are cached like other lookups.
   */
  async suggest(word: string, src: Lang, tgt: Lang): Promise<string[]> {
    const folded = foldForSearch(word);
    if (!folded) return [];
    const key = `suggest1:${src}:${tgt}:${folded}`;
    const cached = await this.cacheGetJson<string[]>(key);
    if (cached !== null) return cached.filter((title) => title !== word.trim());

    const titles: string[] = [];
    try {
      for (const url of wiktionarySearchUrls(src, folded)) {
        const body = await this.fetcher(url);
        if (body !== null) titles.push(...parseWiktionaryTitles(body));
      }
    } catch {
      this.unmade++;
      return []; // search unavailable: not cached, plain "not found"
    }

    let candidates = [...new Set(titles)].filter((title) => foldForSearch(title) === folded);
    // A common word beats the proper noun with the same letters (école, not École).
    if (candidates.some((t) => t === t.toLowerCase())) {
      candidates = candidates.filter((t) => t === t.toLowerCase());
    }
    candidates = candidates.slice(0, MAX_SUGGESTIONS + 3);
    const found = await Promise.all(
      candidates.map(async (title) => {
        try {
          return (await this.hasEntries(title, src, tgt)) ? title : "";
        } catch {
          return "";
        }
      }),
    );
    const result = found.filter(Boolean).slice(0, MAX_SUGGESTIONS);
    await this.cacheSet(key, result, result.length > 0 ? SUGGEST_TTL : SUGGEST_MISS_TTL);
    return result.filter((title) => title !== word.trim());
  }

  private async lookupExact(word: string, mode: Mode, options?: Ranked[]): Promise<LookupResult> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const meanings = (options ?? (await this.options(word, mode))).map((option) => option.meaning);
    // The word as its first meaning has it: merci (gracias) is no noun, la tour (torre) is feminine.
    const source = await this.tried(this.wordInfo(word, src, "", tgt, meanings[0]?.term), { gender: "", ipa: "" });
    return { word, source, meanings };
  }

  /**
   * Everything the lookup UI needs: source info + candidate meanings. A word that is only a
   * typographic variant (coeur → cœur) is looked up under its proper spelling. A word with no
   * meanings as typed gets its accented form looked up (one candidate with meanings) or offered
   * as `suggestions` (several); a word that already has meanings never triggers the extra search.
   * A conjugated form (suis) has no translation of its own: its verbs are the suggestions.
   * Common words come from our own list, and with `more` what the dictionaries add to it. When these are out of reach
   * the list also answers what it is less sure of.
   */
  async lookup(typed: string, mode: Mode, more = false): Promise<LookupResult> {
    const own = this.ownAnswer(typed, mode);
    if (!own) {
      const guess = this.ownAnswer(typed, mode, true);
      const found = await (guess ? this.tried<LookupResult | null>(this.lookupCached(typed, mode), null) : this.lookupCached(typed, mode));
      if (!found) return { ...guess!, unsure: true };
      return found.meanings.length > 0 || found.suggestions?.length ? found : (guess ?? found);
    }
    const further = more ? await this.tried<LookupResult | null>(this.lookupCached(own.word, mode), null) : null;
    if (further?.word !== own.word) return own;
    const known = new Set(own.meanings.map(({ term }) => termKey(term)));
    return { ...own, meanings: [...own.meanings, ...further.meanings.filter(({ term }) => !known.has(termKey(term)))] };
  }

  /** What our own list answers. Turkey is a country and no bird: a name is only in it with its capital. */
  private ownAnswer(typed: string, mode: Mode, loose = false): LookupResult | null {
    if (!this.ownList) return null;
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const name = this.nameFor(typed, src, tgt);
    const found = commonLookup(name || typed, mode, loose);
    if (!found || (name && found.word === found.word.toLowerCase())) return null;
    const { word, gender, af, ipa } = found;
    const meanings = found.meanings.map((meaning) => ({ ...meaning, source: `${src}.mots translation`, verified: true }));
    return { word, source: { gender, af, ipa: ownIpa(ipa, learntOf(src, tgt)) }, meanings, ...(word === typed ? {} : { correctedFrom: typed }) };
  }

  /** The name that was typed (see nameMeant). For those who learn English, polish and turkey are words of our own list. */
  private nameFor(typed: string, src: Lang, tgt: Lang): string {
    const name = nameMeant(typed, src);
    const word = this.ownList && name !== typed && src === "en" && learntOf(src, tgt) === "en" ? englishEntries(typed)[0]?.word : undefined;
    return word === typed ? "" : name;
  }

  private async lookupCached(typed: string, mode: Mode): Promise<LookupResult> {
    // The whole result is cached by (direction, typed word) and identical lookups that are still
    // running share one run, so repeating a lookup costs one read instead of dozens of requests.
    const key = `lookup3:${mode}:${typed}`;
    const cached = await this.cacheGetJson<LookupResult>(key);
    if (cached) return cached;
    const running = this.inFlight.get(key);
    if (running) return running;
    const unmade = this.unmade;
    const run = this.lookupUncached(typed, mode)
      .then(async (answer) => {
        const result = this.unmade > unmade ? { ...answer, unsure: true } : answer;
        const found = result.meanings.length > 0 || (result.suggestions?.length ?? 0) > 0;
        await this.cacheSet(key, result, result.unsure ? LOOKUP_UNSURE_TTL : found ? LOOKUP_TTL : LOOKUP_MISS_TTL);
        return result;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, run);
    return run;
  }

  private async lookupUncached(typed: string, mode: Mode): Promise<LookupResult> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const listed = listedAs(typed, src, tgt);
    if (listed && listed !== typed) return { ...(await this.lookup(listed, mode)), correctedFrom: typed };
    const verb = src === "en" && !/^to \p{Lu}/u.test(typed) ? /^to\s+(\p{L}.*)$/iu.exec(typed)?.[1]?.toLowerCase() : undefined;
    const translated = verb ? await this.asVerb(verb, src, tgt) : [];
    if (translated.length > 0) {
      // Who learns English has the bare verb on the card.
      const result = await this.lookupExact(learntOf(src, tgt) === "en" ? verb! : `to ${verb}`, mode, translated);
      return result.word === typed ? result : { ...result, correctedFrom: typed };
    }
    if (verb && isSingleWord(verb)) {
      const { word } = await this.lookup(verb, mode); // to recieve
      const right = word === verb ? null : await this.lookup(`to ${word}`, mode);
      if (right && right.meanings.length > 0) return { ...right, correctedFrom: typed };
    }
    const small = typed.toLowerCase();
    const bare = stripLeadingArticle(typed, src, true).word;
    if (bare !== typed && !listed) {
      // Un jour and La Havane are words with their article; "le chat" and "La France" are asked without it.
      const kept = keepsItsArticle(typed, src);
      for (const phrase of kept ? new Set([typed, small]) : []) {
        const pages = await Promise.all([this.entriesTyped(src, src, phrase), this.entriesTyped(tgt, src, phrase)]);
        const whole = pages.some((records) => records.length > 0) ? await this.lookupResolved(phrase, mode) : null;
        if (whole && whole.meanings.length > 0) return phrase === typed ? whole : { ...whole, correctedFrom: typed };
      }
      const result = await this.lookup(bare, mode);
      // Nothing either way: an expression stays as it was typed, for its translation to be written by hand.
      return result.meanings.length > 0 || !kept ? { ...result, correctedFrom: typed } : { ...result, word: typed };
    }
    const name = this.nameFor(typed, src, tgt);
    let result: LookupResult | null = null;
    // Phones write a capital at the start of a line: Chat is chat, and Pierre a stone. Not so TV.
    if (!name && !listed && typed !== small && (typed.length === 1 || typed !== typed.toUpperCase()) && (wordRank(small, src) > 0 || firstTranslation(small, src, tgt) !== undefined)) {
      result = await this.lookup(small, mode);
    }
    // Laura and Boston are the same in every language.
    if (!result || result.meanings.length === 0 || result.meanings[0]!.term === typed) {
      let word = name || typed;
      if (!name && !listed && word !== small) {
        // "ÉCOLE" or "Ecole": when the capitalized form has no entry of its own, use the lowercase one.
        const own = await Promise.all([this.entriesTyped(src, src, word), this.entriesTyped(tgt, src, word)]);
        if (own.every((records) => records.length === 0)) word = small;
      }
      const before = result;
      result = await this.lookupResolved(word, mode);
      if (!name && result.meanings.length === 0 && word !== small) {
        const usual = before ?? (await this.lookupResolved(small, mode));
        if (usual.meanings.length > 0 || usual.suggestions) result = usual;
      }
    }
    if (result.meanings.length === 0) return { ...result, word: typed };
    const { correctedFrom, ...found } = result;
    return result.word !== typed ? { ...result, correctedFrom: typed } : found;
  }

  /** The name (a country, a city, a person) this word is when it is written with a capital: espagne → Espagne. */
  private async nameLike(word: string, mode: Mode): Promise<LookupResult | null> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const name = capital(word);
    if (name === word) return null;
    const own = (await this.entriesExact(src, src, name)).filter((record) => record.pos === "name");
    // Cesse and Lis are surnames nobody translates.
    const translated = tableMentions(own, tgt).length > 0 || (await this.entriesExact(tgt, src, name)).some((record) => record.pos === "name");
    if (own.length === 0 || !translated) return null;
    const options = await this.options(name, mode);
    return options.some(likely) ? this.lookupExact(name, mode, options) : null;
  }

  /**
   * Is the word a frequent form of a verb with nothing but rare translations of its own, or explanations? Came is the
   * past of come, and hardly ever a strip of lead; but lost is also perdu.
   */
  private async isMereForm(word: string, options: Ranked[], bases: string[], mode: Mode): Promise<boolean> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    if (bases.length === 0 || firstTranslation(word, src, tgt) !== undefined) return false;
    const usual = options[0]?.meaning.term;
    if (!usual || wordCount(usual) > MAX_TERM_WORDS || options.every((option) => option.guessed)) return true;
    const first = (await this.entries(src, src, word))[0];
    return Boolean(first?.senses.every(baseOf)) && isSingleWord(usual) && rankOf(usual, tgt) >= RARER_THAN_A_FORM * rankOf(word, src);
  }

  private async lookupResolved(word: string, mode: Mode): Promise<LookupResult> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const instead = (result: LookupResult): LookupResult => ({ ...result, correctedFrom: word });

    // Ano and mas are words, but who types no accents means año and más. Papa is on the list of words checked by hand: it stays.
    const checked = isListed(word, src, tgt);
    const accented = withAccents(word, src);
    const far = !checked && accented.length > 0 && foldForSearch(word) === word.toLowerCase() && wordRank(word, src) >= FAR_MORE_FREQUENT * rankOf(accented[0]!, src);
    if (far) {
      const usual = await this.lookupResolved(accented[0]!, mode);
      if (usual.meanings.length > 0) return instead(usual);
    }
    const variant = checked ? "" : await this.variantOf(word, src, tgt);
    const [intended] = checked || variant ? [] : (await this.spellingsOf(word, src, tgt, WRONG_FOR[src])).others; // recieve
    const usually = async (spelling: string | undefined) => {
      const found = spelling ? await this.lookupExact(spelling, mode) : null;
      return found && found.meanings.length > 0 ? instead(found) : null;
    };
    // A word nobody writes is corrected at once, any other when it is nothing else.
    const proper = await usually(variant || (wordRank(word, src) === 0 ? intended : ""));
    if (proper) return proper;

    const bases = await this.bases(word, src, tgt);
    const own = await this.options(word, mode);
    const options = (await this.isMereForm(word, own, bases, mode)) ? [] : own;
    if (options.some(likely)) return this.lookupExact(word, mode, options);

    // Without a usual translation it is another word that lost its accents (boite: boîte), a form (suis: être, suivre) or a name.
    const near: LookupResult[] = [];
    if (far || !options.some((option) => option.meaning.verified)) {
      for (const other of accented.slice(0, 2)) {
        // Rate and raté are both forms of rater.
        const same = bases.length > 0 && (await this.bases(other, src, tgt)).some((base) => bases.includes(base));
        if (!same) near.push(await this.lookupResolved(other, mode));
      }
    }
    const right = near.filter((result) => result.meanings.length > 0);
    const name = right.length > 0 ? null : await this.nameLike(word, mode);
    // Japon is the country, and hardly ever the paper of that name.
    if (name && own.length > 0) return instead(name);
    if (options.length > 0 && right.length === 0 && !far) return this.lookupExact(word, mode, options);

    const others = [...near.flatMap((result) => (result.meanings.length > 0 ? [result.word] : (result.suggestions ?? []))), ...bases];
    const results = await Promise.all([...new Set(others)].map((other) => right.find((result) => result.word === other) ?? this.lookupExact(other, mode)));
    const known = results.filter((result) => result.meanings.length > 0);
    // Roma is the city, and hardly ever the feminine of romo.
    if (name && known.every((result) => rankOf(result.word, src) > FAR_RARER * Math.max(100, rankOf(word, src)))) return instead(name);
    const nearest = Math.max(100, Math.min(...known.map((result) => rankOf(result.word, src))));
    const meant = known.filter((result) => rankOf(result.word, src) <= FAR_RARER * nearest);
    if (meant.length === 1 && right.includes(meant[0]!)) return instead(meant[0]!);
    const suggested = meant.map((result) => result.word);
    // Vienne is a form of venir, and Vienna.
    if (name && name.meanings[0]?.term !== name.word) suggested.push(name.word);
    if (suggested.length > 0) return { word, source: { gender: "", ipa: "" }, meanings: [], suggestions: suggested };

    const exact = await this.lookupExact(word, mode, options);
    if (exact.meanings.length > 0) return exact;
    const corrected = await usually(intended);
    if (corrected) return corrected;
    const spelling = (await this.variantOf(word, src, tgt, true)) || (await this.spelledOut(word, src, tgt));
    const spellings = spelling ? [spelling] : await this.suggest(word, src, tgt);
    const usable = (await Promise.all(spellings.map((title) => this.lookupExact(title, mode)))).filter((result) => result.meanings.length > 0);
    if (usable.length === 1) return instead(usable[0]!);
    return usable.length > 1 ? { ...exact, source: { gender: "", ipa: "" }, suggestions: usable.map((result) => result.word) } : exact;
  }
}

let singleton: Kaikki | null = null;

export function getKaikki(): Kaikki {
  singleton ??= new Kaikki(undefined, undefined, true);
  return singleton;
}
