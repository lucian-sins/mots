/**
 * Wiktionary data via kaikki.org per-word JSONL extracts.
 *
 * Ported from the original Python app's dictionary.py. Data: French and
 * Spanish Wiktionary editions (CC BY-SA), extracted by wiktextract and
 * published at https://kaikki.org.
 *
 * URL pattern:
 *   https://kaikki.org/{edition}/{Language}/meaning/{w[0]}/{w[:2]}/{w}.jsonl
 *
 * Sources per direction (answer language = target):
 *   esfr (Spanish → French): glosses of the Spanish entry in fr.wiktionary
 *     (written in French), plus French translations from es.wiktionary.
 *   fres (French → Spanish): glosses of the French entry in es.wiktionary
 *     (written in Spanish), plus Spanish translations from fr.wiktionary.
 *
 * Results are cached in the SQL `cache` table (30 days for hits, 7 for misses).
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { type Gender, type Lang, type Mode, MODE_LANGS } from "./lang";

export const BASE_URL = "https://kaikki.org";

const SECTIONS: Record<string, [string, string]> = {
  "fr:es": ["frwiktionary", "Espagnol"],
  "fr:fr": ["frwiktionary", "Français"],
  "es:fr": ["eswiktionary", "Francés"],
  "es:es": ["eswiktionary", "Español"],
};
const EDITION_LABEL: Record<Lang, string> = { fr: "fr.wikt", es: "es.wikt" };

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
    senses.push({
      glosses,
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
    if (t.lang_code !== "es" && t.lang_code !== "fr") continue;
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
 * ("Fr-…", "LL-Q150 (fra)-…"; "Es-…", "LL-Q1321 (spa)-…"; +2 for a regional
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
  const own = lang === "fr" ? { code: "fr", ll: "fra" } : { code: "es", ll: "spa" };
  const foreign = lang === "fr" ? { code: "es", ll: "spa" } : { code: "fr", ll: "fra" };
  const ll = /^ ll q\d+ ([a-z]+) /.exec(plain)?.[1];
  const prefix = /^ ([a-z]{2}) /.exec(plain)?.[1];
  let score = 0;
  if (ll === foreign.ll || prefix === foreign.code) return -1;
  if (ll === own.ll) score += 3;
  else if (prefix === own.code) score += /^ [a-z]{2} (ca|be|ch|qc|lb|ma|sn|dz|tn|ci|cm|mx|ar|co|cl|pe|ve|us) /.test(plain) ? 2 : 3;
  const target = plainWords(word);
  if (target && plain.includes(` ${target} `)) score += 4;
  return score;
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
    (gloss.includes("féminin") || gloss.includes("femenino")) &&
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

/** The user's gender means noun; a Spanish infinitive means verb. */
export function posHint(userGender: Gender, spanishSide: string): PosHint {
  if (userGender) return "noun";
  return isSpanishInfinitive(spanishSide) ? "verb" : "";
}

/**
 * One part of speech per word. Wiktionary's order decides, unless the hint names a
 * part of speech the word really has (parler: noun "le parler" and verb; hint "verb" → verb).
 */
export function pickPos(records: { pos: string }[], hint: PosHint = ""): string {
  const all = records.map((r) => r.pos).filter(Boolean);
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
const ARTICLE = /^(?:el|la|los|las|un|una|le|les|l'|l’|des|du|de la|une)\s+|^l['’]/i;

/** Comparison key for the back-translation check: no notes, case, accents or leading article. */
function verifyKey(text: string): string {
  const base = bareTerm(text).normalize("NFC").toLowerCase().replace(ARTICLE, "");
  return base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export interface WordInfo {
  gender: Gender;
  ipa: string;
}

/** Everything the card enrichment needs about one word. */
export interface WordDetails extends WordInfo {
  pos: string;
  plural: string;
  femForm: string;
  audioUrl: string;
  lemma: string;
}

export interface LookupResult {
  word: string;
  source: WordInfo;
  meanings: Meaning[];
}

export class Kaikki {
  private readonly schema: Promise<void>;

  constructor(
    private readonly client: Client = getDb(),
    private readonly fetcher: Fetcher = createHttpFetcher(),
  ) {
    this.schema = ensureSchema(client);
  }

  // -- cache -------------------------------------------------------------
  private async cacheGet(key: string): Promise<SlimRecord[] | null> {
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
      return JSON.parse(String(row.value)) as SlimRecord[];
    } catch {
      return null;
    }
  }

  private async cacheSet(key: string, records: SlimRecord[], ttlSeconds: number): Promise<void> {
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

    const body = await this.fetcher(url);
    if (body === null) {
      await this.cacheSet(key, [], MISS_TTL);
      return [];
    }
    const records = parseJsonl(body).map(slimRecord);
    await this.cacheSet(key, records, records.length > 0 ? HIT_TTL : MISS_TTL);
    return records;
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
        for (const term of cleanGloss(gloss)) {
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
          term: bareTerm(translation.word),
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
  private async chosenEntries(term: string, lang: Lang, hint: PosHint) {
    const other: Lang = lang === "fr" ? "es" : "fr";
    const records: SlimRecord[] = [];
    for (const edition of [lang, other] as Lang[]) records.push(...(await this.entries(edition, lang, term)));
    return { records, pos: pickPos(records, hint) };
  }

  /** Gender (only when the chosen part of speech is a noun) and IPA of a single word. */
  async wordInfo(term: string, lang: Lang, hint: PosHint = ""): Promise<WordInfo> {
    const { records, pos } = await this.chosenEntries(term, lang, hint);
    return this.infoFrom(records, pos);
  }

  private infoFrom(records: SlimRecord[], pos: string): WordInfo {
    let gender: Gender = "";
    let ipa = "";
    for (const record of records) {
      if (!gender && pos === "noun" && record.pos === "noun") gender = this.genderFromRecord(record);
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
    return { gender, ipa };
  }

  /**
   * Gender, IPA, part of speech, plural, feminine form, lemma and a native
   * recording for a single word. Gender, plural and feminine form come only
   * from records of the one chosen part of speech.
   */
  async details(rawTerm: string, lang: Lang, hint: PosHint = ""): Promise<WordDetails> {
    const term = bareTerm(rawTerm);
    const { records, pos } = await this.chosenEntries(term, lang, hint);
    const out: WordDetails = { ...this.infoFrom(records, pos), pos, plural: "", femForm: "", audioUrl: "", lemma: "" };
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
      for (const form of record.forms) {
        const tags = new Set(form.tags);
        if (tags.has("obsolete") || tags.has("rare") || form.form === term) continue;
        if (!out.plural && tags.has("plural") && !tags.has("feminine")) out.plural = form.form;
        if (!out.femForm && tags.has("feminine") && !tags.has("plural")) out.femForm = form.form;
      }
    }
    return out;
  }

  async ipa(term: string, lang: Lang): Promise<string> {
    return (await this.wordInfo(term, lang)).ipa;
  }

  /** Everything the lookup UI needs: source info + candidate meanings. */
  async lookup(word: string, mode: Mode): Promise<LookupResult> {
    const { source: src } = MODE_LANGS[mode];
    const meanings = await this.meanings(word, mode);
    const source = await this.wordInfo(word, src);
    return { word, source, meanings };
  }
}

let singleton: Kaikki | null = null;

export function getKaikki(): Kaikki {
  singleton ??= new Kaikki();
  return singleton;
}
