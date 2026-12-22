/**
 * Wiktionary data via kaikki.org per-word JSONL extracts.
 *
 * Ported from the original Python app's dictionary.py. Data: French, Spanish
 * and English Wiktionary editions (CC BY-SA), extracted by wiktextract and
 * published at https://kaikki.org.
 *
 * URL pattern:
 *   https://kaikki.org/{edition}/{Language}/meaning/{w[0]}/{w[:2]}/{w}.jsonl
 * where the editions are frwiktionary, eswiktionary and "dictionary" (the
 * English edition, whose language names are English: English, French, Spanish).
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
 *
 * Results are cached in the SQL `cache` table (30 days for hits, 7 for misses).
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { AF_EPICENE, AF_H_ASPIRE, AF_PLURAL_ONLY, AF_VERIFIED } from "./articles";
import { singleFlight } from "./single-flight";
import { foldForSearch } from "./fold";
import { type Gender, type Lang, type Mode, MODE_LANGS } from "./lang";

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
};
const EDITION_LABEL: Record<Lang, string> = { fr: "fr.wikt", es: "es.wikt", en: "en.wikt" };

const HIT_TTL = 30 * 24 * 60 * 60;
const MISS_TTL = 7 * 24 * 60 * 60;
const MAX_SPLIT_WORDS = 4;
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

/** Keep only what the app uses, so cached entries stay small. */
export function slimRecord(record: Record<string, unknown>): SlimRecord {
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
  if (Array.isArray(record.ipa)) {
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
    if (t.lang_code !== "es" && t.lang_code !== "fr" && t.lang_code !== "en") continue;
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
    tags: strArray(record.tags),
    senses,
    forms,
    ipa,
    audio: audio.slice(0, 3),
    translations,
  };
}

// ---------------------------------------------------------------------------
// Glosses and IPA
// ---------------------------------------------------------------------------

function lowerFirst(text: string): string {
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
 * variant such as "Fr-ca-…"). A name with no mark at all scores 0 and is still usable.
 */
export function recordingScore(url: string, word: string, lang: Lang): number {
  let name = url.split("/").pop() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep the raw name
  }
  const plain = ` ${plainWords(name.replace(/(\.(mp3|ogg|oga|wav|flac|opus|webm))+$/i, ""))} `;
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
  return term.replace(/^(?:to|the|an|a)\s+(?=\S)/i, "");
}

/** Turn a gloss into one or more typeable answers. */
export function cleanGloss(gloss: string): string[] {
  let text = bareTerm(gloss);
  text = text.replace(/[ .:;…]+$/u, "");
  if (!text) return [];
  const parts = text
    .split(/\s*[,;]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const candidates =
    parts.length > 1 && parts.every((p) => p.split(/\s+/).length <= MAX_SPLIT_WORDS)
      ? parts
      : [text];
  return candidates.map(lowerFirst);
}

/** `\bɔ̃.ʒuʁ\` or `/ˈola/` -> `[bɔ̃.ʒuʁ]` / `[ˈola]`. */
export function normalizeIpa(raw: string): string {
  let ipa = raw.trim();
  if (ipa.length >= 2 && "\\/[".includes(ipa[0]) && "\\/]".includes(ipa[ipa.length - 1])) {
    ipa = ipa.slice(1, -1).trim();
  }
  return ipa ? `[${ipa}]` : "";
}

function normalizeKey(text: string): string {
  return text.normalize("NFC").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

function isFeminineFormGloss(sense: SlimSense): boolean {
  const gloss = (sense.glosses[sense.glosses.length - 1] ?? "").toLowerCase();
  return (
    sense.formOf.length > 0 &&
    (gloss.includes("féminin") || gloss.includes("femenino") || gloss.includes("feminine")) &&
    !gloss.includes("plur")
  );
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

const MAX_VERIFIED = 8;
const ARTICLE = /^(?:el|la|los|las|un|una|le|les|l'|l’|des|du|de la|une|the|an|a|to)\s+|^l['’]/i;

/** Comparison key for the back-translation check: no notes, case, accents or leading article. */
function verifyKey(text: string): string {
  const base = bareTerm(text).normalize("NFC").toLowerCase().replace(ARTICLE, "");
  return base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

/** A record that only says "form of X": no entry of the word itself. */
const LETTER_NAME = /^(lettre (latine|grecque)|nom de la lettre|nombre de la letra|letra |the name of the .*letter)/i;

/** A noun that only names a letter of the alphabet ("elle" = L, "esse" = S): never the word studied. */
export function isLetterName(record: SlimRecord): boolean {
  return record.pos === "noun" && record.senses.length > 0 && record.senses.every((sense) => LETTER_NAME.test((sense.glosses[0] ?? "").trim()));
}

function isFormOnly(record: SlimRecord, term: string): boolean {
  return record.senses.length > 0 && record.senses.every((sense) => sense.formOf.length > 0 && sense.formOf[0] !== term);
}

export interface NounFacts {
  gender: Gender;
  epicene: boolean;
  pluralOnly: boolean;
  hAspire: boolean;
}

/**
 * Gender and article facts of a noun from its noun records. When the word has several nouns of
 * different genders (le tour / la tour, le livre / la livre) the one whose translations or glosses
 * match `meaning` wins; if none does, the gender stays empty rather than guessed.
 */
export function nounFacts(records: SlimRecord[], meaning = ""): NounFacts {
  const nouns = records.filter((record) => record.pos === "noun");
  const genderOf = (record: SlimRecord): Gender | "both" => {
    const tags = new Set(record.tags);
    const m = tags.has("masculine") || tags.has("masculine-feminine");
    const f = tags.has("feminine") || tags.has("masculine-feminine");
    if (tags.has("epicene") || tags.has("common-gender") || (m && f)) return "both";
    return m ? "m" : f ? "f" : "";
  };
  const genders = nouns.map(genderOf);
  const epicene = genders.length > 0 && genders.every((g) => g === "both" || g === "");
  const hAspire = nouns.some((record) => record.hAspire === true);
  const pluralOnly = nouns.some(
    (record) => record.tags.includes("plural-only") || (record.tags.includes("plural") && !record.tags.includes("singular") && !record.senses.some((s) => s.formOf.length > 0)),
  );
  const distinct = [...new Set(genders.filter((g): g is Gender => g === "m" || g === "f"))];
  let gender: Gender = "";
  if (epicene && genders.includes("both")) gender = "";
  else if (distinct.length === 1) gender = distinct[0]!;
  else if (distinct.length > 1) {
    const wanted = verifyKey(meaning);
    const matching = wanted
      ? nouns.filter((record, i) => {
          if (genders[i] !== "m" && genders[i] !== "f") return false;
          if (record.translations.some((t) => verifyKey(t.word) === wanted)) return true;
          return record.senses.some((sense) => sense.glosses.some((g) => cleanGloss(g).some((part) => verifyKey(part) === wanted)));
        })
      : [];
    const matched = [...new Set(matching.map((record) => genderOf(record)))];
    gender = matched.length === 1 && matched[0] !== "both" ? matched[0]! : "";
  }
  return { gender, epicene: epicene && genders.includes("both"), pluralOnly, hAspire };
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

/** Results of whole lookups: short enough that a degraded answer (an upstream hiccup) does not stick. */
const LOOKUP_TTL = 24 * 60 * 60;
const LOOKUP_MISS_TTL = 60 * 60;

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

export class Kaikki {
  private readonly schema: Promise<void>;
  private readonly fetcher: Fetcher;
  private readonly inFlight = new Map<string, Promise<LookupResult>>();
  private readonly fetching = new Map<string, Promise<SlimRecord[]>>();

  constructor(
    private readonly client: Client = getDb(),
    fetcher: Fetcher = createHttpFetcher(),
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
  private async entriesExact(
    editionLang: Lang,
    entryLang: Lang,
    word: string,
  ): Promise<SlimRecord[]> {
    const url = entryUrl(editionLang, entryLang, word);
    const key = `kaikki3:${url}`;
    const cached = await this.cacheGet(key);
    if (cached !== null) return cached;

    // Two requests for the same entry at the same time share one download.
    return singleFlight(this.fetching, key, async () => {
      const body = await this.fetcher(url);
      if (body === null) {
        await this.cacheSet(key, [], MISS_TTL);
        return [];
      }
      const records = parseJsonl(body).map(slimRecord);
      await this.cacheSet(key, records, records.length > 0 ? HIT_TTL : MISS_TTL);
      return records;
    });
  }

  /** Slim records for `word` (tries a lower-cased form if not found). */
  async entries(editionLang: Lang, entryLang: Lang, word: string): Promise<SlimRecord[]> {
    const records = await this.entriesExact(editionLang, entryLang, word);
    if (records.length === 0 && word !== word.toLowerCase()) {
      return this.entriesExact(editionLang, entryLang, word.toLowerCase());
    }
    return records;
  }

  // -- meanings ----------------------------------------------------------
  private async rawMeanings(word: string, mode: Mode): Promise<Meaning[]> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const options: Meaning[] = [];
    // (verified is filled in by meanings())

    // (a) Glosses of the source-language entry in the target-language edition.
    for (const record of await this.entries(tgt, src, word)) {
      for (const sense of record.senses) {
        const gloss = sense.glosses[sense.glosses.length - 1] ?? "";
        if (isFeminineFormGloss(sense)) continue;
        for (const raw of cleanGloss(gloss)) {
          const term = tgt === "en" ? bareEnglish(raw) : raw;
          if (!term) continue;
          options.push({
            term,
            source: `${EDITION_LABEL[tgt]} ${record.pos}`.trim(),
            context: gloss,
            verified: false,
          });
        }
      }
    }

    // (b) Target-language translations listed in the source-language edition.
    for (const record of await this.entries(src, src, word)) {
      const senseText = new Map<string, string>();
      for (const sense of record.senses) {
        if (sense.senseIndex !== null) {
          senseText.set(sense.senseIndex, sense.glosses[sense.glosses.length - 1] ?? "");
        }
      }
      for (const translation of record.translations) {
        if (translation.langCode !== tgt) continue;
        const context =
          translation.sense ||
          (translation.senseIndex !== null ? senseText.get(translation.senseIndex) ?? "" : "");
        options.push({
          term: tgt === "en" ? bareEnglish(bareTerm(translation.word)) : bareTerm(translation.word),
          source: `${EDITION_LABEL[src]} translation`,
          context,
          verified: false,
        });
      }
    }
    return options;
  }

  private async feminineBases(word: string, src: Lang, tgt: Lang): Promise<string[]> {
    const bases: string[] = [];
    for (const edition of [src, tgt] as Lang[]) {
      for (const record of await this.entries(edition, src, word)) {
        if (!ADJECTIVE_POS.has(record.pos)) continue;
        for (const sense of record.senses) {
          if (!isFeminineFormGloss(sense)) continue;
          for (const base of sense.formOf) {
            if (base !== word && !bases.includes(base)) bases.push(base);
          }
        }
      }
    }
    return bases;
  }

  private async feminine(term: string, lang: Lang): Promise<string> {
    for (const record of await this.entries(lang, lang, term)) {
      if (!ADJECTIVE_POS.has(record.pos)) continue;
      for (const form of record.forms) {
        const tags = new Set(form.tags);
        if (
          tags.has("feminine") &&
          !tags.has("plural") &&
          !tags.has("obsolete") &&
          !tags.has("rare")
        ) {
          return form.form;
        }
      }
    }
    return term;
  }

  /** Candidate translations of `word` for `mode` (deduplicated, max 20). */
  async meanings(word: string, mode: Mode): Promise<Meaning[]> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const options = await this.rawMeanings(word, mode);

    const feminineCache = new Map<string, string>();
    const toFeminine = async (term: string): Promise<string> => {
      const key = normalizeKey(term);
      let converted = feminineCache.get(key);
      if (converted === undefined) {
        converted = await this.feminine(term, tgt);
        feminineCache.set(key, converted);
      }
      return converted;
    };

    for (const base of await this.feminineBases(word, src, tgt)) {
      for (const option of await this.rawMeanings(base, mode)) {
        options.push({
          term: await toFeminine(option.term),
          source: `${option.source} (fem. of ${base})`,
          context: option.context,
          verified: false,
        });
      }
    }

    const unique = new Map<string, { meaning: Meaning; origins: Set<string>; count: number }>();
    for (const option of options) {
      const key = normalizeKey(option.term);
      if (!key) continue;
      const origin = option.source.includes("translation") ? "b" : "a";
      const known = unique.get(key);
      if (known) {
        known.origins.add(origin);
        known.count++;
      } else {
        unique.set(key, {
          meaning: { ...option, verified: false },
          origins: new Set([origin]),
          count: 1,
        });
      }
    }

    const entriesList = [...unique.values()];
    await Promise.all(
      entriesList.slice(0, MAX_VERIFIED).map(async (entry) => {
        entry.meaning.verified = await this.backTranslates(word, entry.meaning.term, src, tgt);
      }),
    );

    return entriesList
      .map((entry, index) => ({ entry, index }))
      .sort(
        (x, y) =>
          Number(y.entry.meaning.verified) - Number(x.entry.meaning.verified) ||
          y.entry.origins.size - x.entry.origins.size ||
          y.entry.count - x.entry.count ||
          x.index - y.index,
      )
      .map(({ entry }) => entry.meaning)
      .slice(0, MAX_OPTIONS);
  }

  /** Does `candidate` (in tgt) lead back to `word` (in src)? Any failure counts as "no". */
  private async backTranslates(word: string, candidate: string, src: Lang, tgt: Lang): Promise<boolean> {
    const wanted = verifyKey(word);
    if (!wanted) return false;
    try {
      const [own, glossed] = await Promise.all([
        this.entries(tgt, tgt, candidate),
        this.entries(src, tgt, candidate),
      ]);
      for (const record of own) {
        for (const t of record.translations) {
          if (t.langCode === src && verifyKey(t.word) === wanted) return true;
        }
      }
      for (const record of glossed) {
        for (const sense of record.senses) {
          const gloss = sense.glosses[sense.glosses.length - 1] ?? "";
          if (verifyKey(gloss) === wanted) return true;
          if (cleanGloss(gloss).some((part) => verifyKey(part) === wanted)) return true;
        }
      }
    } catch {
      // network or cache failure: unverified, not an error
    }
    return false;
  }

  // -- gender and IPA ----------------------------------------------------
  private genderFromRecord(record: SlimRecord): Gender {
    const tags = new Set(record.tags);
    if (tags.has("masculine")) return "m";
    if (tags.has("feminine")) return "f";
    return "";
  }

  /** Records of the word (native edition first) and the one part of speech chosen for them. */
  private async chosenEntries(term: string, lang: Lang, hint: PosHint, other: Lang = lang === "fr" ? "es" : "fr") {
    const records: SlimRecord[] = [];
    for (const edition of [lang, other] as Lang[]) records.push(...(await this.entries(edition, lang, term)));
    // A noun entry that only says "plural of dan" is not the word itself (dans is a preposition).
    const lemmas = records.filter((record) => !(record.pos === "noun" && isFormOnly(record, term)) && !isLetterName(record));
    const formOnly = lemmas.length === 0 && records.length > 0;
    return { records, lemmas, pos: formOnly ? "form" : pickPos(lemmas, hint) };
  }

  /** Gender (only when the chosen part of speech is a noun) and IPA of a single word. */
  async wordInfo(term: string, lang: Lang, hint: PosHint = "", other?: Lang): Promise<WordInfo> {
    const { lemmas, pos } = await this.chosenEntries(term, lang, hint, other);
    return this.infoFrom(lemmas, pos, lang);
  }

  /** English has no grammatical gender: it is never read from a record. */
  private infoFrom(records: SlimRecord[], pos: string, lang: Lang): WordInfo {
    let gender: Gender = "";
    let ipa = "";
    for (const record of records) {
      if (!gender && lang !== "en" && pos === "noun" && record.pos === "noun") gender = this.genderFromRecord(record);
      if (!ipa) {
        for (const value of record.ipa) {
          const normalized = normalizeIpa(value);
          if (normalized) {
            ipa = normalized;
            break;
          }
        }
      }
    }
    if (pos === "noun" && lang !== "en") {
      const facts = nounFacts(records);
      gender = facts.gender;
      if (gender || facts.epicene || facts.pluralOnly) {
        const af = AF_VERIFIED | (facts.hAspire ? AF_H_ASPIRE : 0) | (facts.pluralOnly ? AF_PLURAL_ONLY : 0) | (facts.epicene ? AF_EPICENE : 0);
        return { gender, ipa, af };
      }
    }
    return { gender, ipa };
  }

  /**
   * Gender, IPA, part of speech, plural, feminine form, lemma and a native
   * recording for a single word. Gender, plural and feminine form come only
   * from records of the one chosen part of speech.
   */
  async details(rawTerm: string, lang: Lang, hint: PosHint = "", other?: Lang, meaning = ""): Promise<WordDetails> {
    const term = bareTerm(lang === "en" ? bareEnglish(rawTerm) : rawTerm);
    const { records, lemmas, pos } = await this.chosenEntries(term, lang, hint, other);
    const out: WordDetails = { ...this.infoFrom(lemmas, pos, lang), pos, plural: "", femForm: "", audioUrl: "", lemma: "" };
    if (pos === "noun" && lang !== "en") {
      // The gender of the meaning the card is about (le tour / la tour); none when the dictionary cannot tell.
      const facts = nounFacts(lemmas, meaning);
      out.gender = facts.gender;
      out.epicene = facts.epicene;
      out.pluralOnly = facts.pluralOnly;
      out.hAspire = facts.hAspire;
    }
    let audioScore = -1;
    for (const record of records) {
      for (const url of record.audio ?? []) {
        const score = recordingScore(url, term, lang);
        if (score > audioScore) {
          audioScore = score;
          out.audioUrl = url;
        }
      }
      if (record.pos !== pos) continue;
      for (const sense of record.senses) {
        if (!out.lemma && sense.formOf.length > 0 && sense.formOf[0] !== term) out.lemma = sense.formOf[0];
      }
      // Verb tables tag conjugations as "plural" (nous comprenons): only nouns and adjectives have a plural form.
      if (pos === "verb") continue;
      for (const form of record.forms) {
        const tags = new Set(form.tags);
        if (tags.has("obsolete") || tags.has("rare") || form.form === term) continue;
        if (!out.plural && tags.has("plural") && !tags.has("feminine")) out.plural = form.form;
        if (!out.femForm && lang !== "en" && tags.has("feminine") && !tags.has("plural")) out.femForm = form.form;
      }
    }
    return out;
  }

  /** Does the dictionary have an entry for this headword in its own language? (pomme de terre) */
  async hasHeadword(word: string, lang: Lang, other?: Lang): Promise<boolean> {
    return this.hasEntries(bareTerm(word), lang, other ?? (lang === "fr" ? "es" : "fr"));
  }

  /** Does the candidate lead back to the word in the dictionary (the back-translation check)? */
  verifies(word: string, candidate: string, src: Lang, tgt: Lang): Promise<boolean> {
    return this.backTranslates(word, candidate, src, tgt);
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

  /** The spelling this word is only a variant of, when it differs by accents/ligatures only (coeur → cœur). */
  private async variantOf(word: string, src: Lang, tgt: Lang): Promise<string> {
    const folded = foldForSearch(word);
    for (const edition of [src, tgt] as Lang[]) {
      for (const record of await this.entries(edition, src, word)) {
        for (const sense of record.senses) {
          const alt = (sense.altOf ?? []).find((w) => w !== word && foldForSearch(w) === folded);
          if (alt) return alt;
        }
      }
    }
    return "";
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

  private async lookupExact(word: string, mode: Mode): Promise<LookupResult> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const meanings = await this.meanings(word, mode);
    const source = await this.wordInfo(word, src, "", tgt);
    return { word, source, meanings };
  }

  /**
   * Everything the lookup UI needs: source info + candidate meanings. A word that is only a
   * typographic variant (coeur → cœur) is looked up under its proper spelling. A word with no
   * meanings as typed gets its accented form looked up (one candidate with meanings) or offered
   * as `suggestions` (several); a word that already has meanings never triggers the extra search.
   */
  async lookup(typed: string, mode: Mode): Promise<LookupResult> {
    // The whole result is cached by (direction, typed word) and identical lookups that are still
    // running share one run, so repeating a lookup costs one read instead of dozens of requests.
    const key = `lookup1:${mode}:${typed}`;
    const cached = await this.cacheGetJson<LookupResult>(key);
    if (cached) return cached;
    const running = this.inFlight.get(key);
    if (running) return running;
    const run = this.lookupUncached(typed, mode)
      .then(async (result) => {
        const found = result.meanings.length > 0 || (result.suggestions?.length ?? 0) > 0;
        await this.cacheSet(key, result, found ? LOOKUP_TTL : LOOKUP_MISS_TTL);
        return result;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, run);
    return run;
  }

  private async lookupUncached(typed: string, mode: Mode): Promise<LookupResult> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    // "ÉCOLE" or "Ecole": when the capitalized form has no entry of its own, use the lowercase one.
    let word = typed;
    if (typed !== typed.toLowerCase()) {
      let own = false;
      for (const edition of [src, tgt] as Lang[]) {
        if ((await this.entriesExact(edition, src, typed)).length > 0) own = true;
      }
      if (!own) word = typed.toLowerCase();
    }
    const result = await this.lookupResolved(word, mode);
    if (result.suggestions) return { ...result, word: typed };
    return result.word !== typed ? { ...result, correctedFrom: typed } : result;
  }

  private async lookupResolved(word: string, mode: Mode): Promise<LookupResult> {
    const { source: src, target: tgt } = MODE_LANGS[mode];
    const variant = await this.variantOf(word, src, tgt);
    if (variant) return { ...(await this.lookupExact(variant, mode)), correctedFrom: word };

    const exact = await this.lookupExact(word, mode);
    if (exact.meanings.length > 0) return exact;

    const suggestions = await this.suggest(word, src, tgt);
    if (suggestions.length === 0) return exact;
    const results = await Promise.all(suggestions.map((title) => this.lookupExact(title, mode)));
    const usable = results.filter((r) => r.meanings.length > 0);
    if (usable.length === 1) return { ...usable[0], correctedFrom: word };
    if (usable.length > 1) {
      return { word, source: { gender: "", ipa: "" }, meanings: [], suggestions: usable.map((r) => r.word) };
    }
    return exact;
  }
}

let singleton: Kaikki | null = null;

export function getKaikki(): Kaikki {
  singleton ??= new Kaikki();
  return singleton;
}
