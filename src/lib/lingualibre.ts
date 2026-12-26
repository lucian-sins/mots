/**
 * Native recordings from Lingua Libre, found on Wikimedia Commons.
 *
 * Files are named "LL-Q150 (fra)-<speaker>-<word>.wav" (French) and
 * "LL-Q1321 (spa)-<speaker>-<word>.wav" (Spanish). The Commons API (server side only,
 * results cached in the `cache` table) lists them; the playback URL is the file's
 * upload.wikimedia.org URL, the only origin the CSP allows for audio.
 *
 * Requests are polite: a generic User-Agent, one search per spelling variant, a pause
 * between calls and every answer (also "nothing found") cached.
 */

import { cacheGet, cacheSet } from "./cache";
import { BRITISH_SPEAKERS, saysInEnglish } from "./english-sounds";
import { BRAZILIAN_SPEAKERS } from "./portuguese-sounds";
import { singleFlight } from "./single-flight";
import type { Lang } from "./lang";

export interface LinguaLibreFile {
  qid: string;
  iso: string;
  speaker: string;
  word: string;
  ext: string;
}

export interface Recording {
  /** https://upload.wikimedia.org/… */
  url: string;
  /** "Speaker · CC BY-SA 4.0", or "". */
  credit: string;
}

const LL: Record<Lang, { qid: string; iso: string }> = {
  fr: { qid: "Q150", iso: "fra" },
  es: { qid: "Q1321", iso: "spa" },
  en: { qid: "Q1860", iso: "eng" },
  pt: { qid: "Q5146", iso: "por" },
};
/** Of languages that are said by people from everywhere, the voices a learner here should hear. */
const VOICES: Partial<Record<Lang, readonly string[]>> = { en: BRITISH_SPEAKERS, pt: BRAZILIAN_SPEAKERS };
const ARTICLES: Record<Lang, RegExp> = {
  fr: /^(?:le|la|les|un|une|des) /i,
  es: /^(?:el|la|los|las|un|una|unos|unas) /i,
  en: /^(?:the|an|a) /i,
  pt: /^(?:os?|as?|uma?|uns|umas) /i,
};

const API = "https://commons.wikimedia.org/w/api.php";
const ORIGIN = "https://upload.wikimedia.org/";
const HIT_TTL = 30 * 86_400;
const MISS_TTL = 3 * 86_400;
const SPEAKERS_TTL = 60 * 86_400;
const PAUSE_MS = 400;

/** "LL-Q150 (fra)-Speaker-word.wav" (with or without "File:") → its parts, or null. The speaker ends at the first "-". */
export function parseLinguaLibreName(title: string): LinguaLibreFile | null {
  const name = title.replace(/^File:/i, "").replace(/_/g, " ");
  const m = /^LL-(Q\d+) \(([a-z]{2,3})\)-(.+?)-(.+)\.(wav|ogg|oga|mp3|flac|opus|webm)$/i.exec(name);
  if (!m) return null;
  return { qid: m[1], iso: m[2].toLowerCase(), speaker: m[3], word: m[4], ext: m[5].toLowerCase() };
}

function tidy(text: string): string {
  return text.normalize("NFC").replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
}

/** 2: the same word, 1: same but for case; 0: another word, also when only the accents differ (marche is not marché). */
export function wordMatch(fileWord: string, word: string): 0 | 1 | 2 {
  const a = tidy(fileWord);
  const b = tidy(word);
  if (!a || !b) return 0;
  if (a === b) return 2;
  return a.toLowerCase() === b.toLowerCase() ? 1 : 0;
}

/** Is a form said exactly like its base word? In French the -s and -x of a plural are silent, and so is an -e after a vowel: gants, amie. */
export function soundsLike(word: string, base: string, lang: Lang): boolean {
  if (lang !== "fr" || /^(?:œuf|bœuf|os)$/i.test(base)) return false;
  const endings = /[éiu]$/i.test(base) ? ["s", "x", "e", "es"] : ["s", "x"];
  return endings.some((ending) => tidy(word).toLowerCase() === tidy(base).toLowerCase() + ending);
}

/** Does this recording say another word? être on sont, guante on guantes: cards had these when nothing else was found. */
export function saysAnother(url: string, word: string, lang: Lang): boolean {
  let name = url.split("/").pop() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep the raw name
  }
  const said = parseLinguaLibreName(name.replace(/(\.(?:wav|ogg|oga|mp3|flac|opus|webm))+$/i, "$1"))?.word;
  if (said === undefined) return false;
  // English ones may be in the other spelling, or tell which of two words they say: colour, use2.
  return lang === "en" ? !saysInEnglish(url, word) : wordMatch(said, word) === 0 && !soundsLike(word, said, lang);
}

export interface LinguaLibreHints {
  lemma?: string;
  /** The word is no headword of its own, so it may be a plural. */
  guessSingular?: boolean;
}

/** Spelling variants to try, in order, before giving up on a word. */
export function wordVariants(word: string, lang: Lang, hints: LinguaLibreHints = {}): string[] {
  const out: string[] = [];
  const add = (value: string | undefined) => {
    const v = tidy(value ?? "");
    if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
  };
  const bare = tidy(word);
  add(bare);
  add(bare.toLowerCase());
  // Only an article comes off: accord is not d'accord.
  const noElision = bare.replace(/^l'(?=\S)/i, "");
  add(noElision);
  add(noElision.toLowerCase());
  const noArticle = noElision.replace(ARTICLES[lang], "");
  add(noArticle.toLowerCase());
  // The recording of the base word is only right where it sounds the same: gant for gants, but never être for sont.
  // Without a base word the singular is guessed only when the caller knows the word is no headword of its own
  // (otherwise "mais" would become "mai").
  const form = noArticle.toLowerCase();
  const singular = hints.guessSingular && form.length > 3 && /[sx]$/.test(form) ? form.slice(0, -1) : "";
  for (const base of [hints.lemma, singular]) if (base && soundsLike(form, base, lang)) add(base);
  return out;
}

/** Retry window for words without a recording. */
export const RETRY_DAYS = 7;

/** May a card without a recording be looked up again? Once per RETRY_DAYS; `before` (a timestamp) overrides the window for "search now". */
export function shouldRetryAudio(checkedAt: string, now: Date = new Date(), before?: string): boolean {
  if (!checkedAt) return true;
  const checked = Date.parse(checkedAt);
  if (Number.isNaN(checked)) return true;
  const limit = before ? Math.min(Date.parse(before) || 0, now.getTime()) : now.getTime() - RETRY_DAYS * 86_400_000;
  return checked < limit;
}

interface Candidate {
  title: string;
  speaker: string;
  score: number;
  url: string;
  credit: string;
}

/**
 * Pick the best file for `word`: an exact word match first (exact spelling, then case), in English a British voice (in
 * Portuguese only those of Brazil), then the speaker with the most recordings (`speakerCounts`), then the name.
 */
export function pickCandidate(
  files: { title: string; url: string; license?: string }[],
  word: string,
  lang: Lang,
  speakerCounts: Record<string, number> = {},
): Recording | null {
  const own = LL[lang];
  const candidates: Candidate[] = [];
  for (const file of files) {
    const parsed = parseLinguaLibreName(file.title);
    if (!parsed || parsed.iso !== own.iso || parsed.qid.toUpperCase() !== own.qid) continue;
    if (lang === "pt" && !BRAZILIAN_SPEAKERS.includes(parsed.speaker)) continue;
    const score = wordMatch(parsed.word, word);
    if (!score) continue;
    const url = safeUrl(file.url);
    if (!url) continue;
    candidates.push({
      title: file.title,
      speaker: parsed.speaker,
      score,
      url,
      credit: [parsed.speaker, file.license].filter(Boolean).join(" · "),
    });
  }
  const voices = VOICES[lang] ?? [];
  const ours = ({ speaker }: Candidate) => Number(voices.includes(speaker));
  const place = ({ speaker }: Candidate) => (lang === "pt" ? voices.indexOf(speaker) : 0);
  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      ours(b) - ours(a) ||
      place(a) - place(b) ||
      (speakerCounts[b.speaker] ?? 0) - (speakerCounts[a.speaker] ?? 0) ||
      a.title.localeCompare(b.title),
  );
  const best = candidates[0];
  return best ? { url: best.url, credit: best.credit } : null;
}

/** The URL without its tracking query, only when it points at upload.wikimedia.org. */
export function safeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !url.href.startsWith(ORIGIN)) return "";
    url.search = "";
    url.hash = "";
    return url.href;
  } catch {
    return "";
  }
}

type Fetcher = (url: string) => Promise<unknown>;

/** After HTTP 429/5xx from Commons nobody asks again until this time (ms since epoch). */
let blockedUntil = 0;

/** Test hook. */
export function resetCommonsBackoff(): void {
  blockedUntil = 0;
}

export const commonsFetcher: Fetcher = async (url) => {
  if (Date.now() < blockedUntil) throw new Error("Commons asked us to slow down");
  const response = await fetch(url, {
    headers: { "User-Agent": "mots/0.1 (vocabulary study app; reads Lingua Libre file names)", Accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (response.status === 429 || response.status >= 500) {
    const wait = Number(response.headers.get("retry-after"));
    blockedUntil = Date.now() + (Number.isFinite(wait) && wait > 0 ? Math.min(wait, 3600) : 300) * 1000;
    throw new Error(`HTTP ${response.status}`);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

interface ApiPage {
  title?: string;
  imageinfo?: { url?: string; extmetadata?: { LicenseShortName?: { value?: string } } }[];
}

/** One Commons search for the recordings of a word. Throws when the API is busy or unreachable. */
async function searchFiles(word: string, lang: Lang, fetcher: Fetcher): Promise<{ title: string; url: string; license?: string }[]> {
  const own = LL[lang];
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `intitle:"LL-${own.qid} (${own.iso})" intitle:"${word.replace(/"/g, " ")}"`,
    gsrlimit: "50",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiextmetadatafilter: "LicenseShortName",
    format: "json",
    formatversion: "2",
  });
  const data = (await fetcher(`${API}?${params.toString()}`)) as { error?: unknown; query?: { pages?: ApiPage[] } } | null;
  if (!data || data.error) throw new Error("Commons search unavailable");
  const files: { title: string; url: string; license?: string }[] = [];
  for (const page of data.query?.pages ?? []) {
    const info = page.imageinfo?.[0];
    if (page.title && info?.url) files.push({ title: page.title, url: info.url, license: info.extmetadata?.LicenseShortName?.value });
  }
  return files;
}

/**
 * The search ranks long titles ("chat noir", "chat de gouttière") among the plain word, so a
 * miss is double-checked by asking for the exact file name of the busiest speakers.
 */
async function probeSpeakers(word: string, lang: Lang, speakers: readonly string[], fetcher: Fetcher) {
  const own = LL[lang];
  const names = speakers.map((speaker) => `File:LL-${own.qid} (${own.iso})-${speaker}-${word}.wav`);
  if (names.length === 0) return [];
  const params = new URLSearchParams({
    action: "query",
    titles: names.join("|"),
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiextmetadatafilter: "LicenseShortName",
    format: "json",
    formatversion: "2",
  });
  const data = (await fetcher(`${API}?${params.toString()}`)) as { error?: unknown; query?: { pages?: ApiPage[] } } | null;
  if (!data || data.error) throw new Error("Commons lookup unavailable");
  const files: { title: string; url: string; license?: string }[] = [];
  for (const page of data.query?.pages ?? []) {
    const info = page.imageinfo?.[0];
    if (page.title && info?.url) files.push({ title: page.title, url: info.url, license: info.extmetadata?.LicenseShortName?.value });
  }
  return files;
}

/** How many of the busiest speakers are tried by exact file name after a search miss. */
const PROBE_SPEAKERS = 40;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface LinguaLibreOptions {
  fetcher?: Fetcher;
  pauseMs?: number;
  /** Cache hooks (the `cache` table by default). */
  get?: <T>(key: string) => Promise<T | null>;
  set?: (key: string, value: unknown, ttl: number) => Promise<void>;
}

/**
 * A Lingua Libre recording of `word` (trying the spelling variants in order), or null.
 * Misses are cached for a few days. When the API fails for every variant it throws, so the
 * word is not counted as "looked up" and is tried again soon.
 */
export function findLinguaLibre(
  word: string,
  lang: Lang,
  hints: LinguaLibreHints = {},
  options: LinguaLibreOptions = {},
): Promise<Recording | null> {
  // The same word asked twice at once (two cards, two tabs) is searched once. Calls with their own
  // fetcher or cache hooks (tests) never share a run.
  if (options.fetcher || options.get || options.set) return searchLinguaLibre(word, lang, hints, options);
  const key = `${lang}:${word.toLowerCase()}:${JSON.stringify(hints)}`;
  return singleFlight(flights, key, () => searchLinguaLibre(word, lang, hints, options));
}

const flights = new Map<string, Promise<Recording | null>>();

async function searchLinguaLibre(
  word: string,
  lang: Lang,
  hints: LinguaLibreHints,
  options: LinguaLibreOptions,
): Promise<Recording | null> {
  const fetcher = options.fetcher ?? commonsFetcher;
  const get = options.get ?? cacheGet;
  const set = options.set ?? cacheSet;
  const pause = options.pauseMs ?? PAUSE_MS;
  const iso = LL[lang].iso;
  const counts = (await get<Record<string, number>>(`ll:speakers:${iso}`).catch(() => null)) ?? {};
  let failed = 0;
  let answered = 0;
  for (const variant of wordVariants(word, lang, hints)) {
    // Of English, the ones kept before were from anywhere.
    const key = `${lang === "en" ? "ll2" : "ll"}:${iso}:${variant.toLowerCase()}`;
    const cached = await get<Recording | { none: true }>(key).catch(() => null);
    if (cached && "url" in cached && !saysAnother(cached.url, variant, lang)) return cached;
    if (cached && "none" in cached) {
      answered++;
      continue;
    }
    let files: Awaited<ReturnType<typeof searchFiles>>;
    try {
      const voices = VOICES[lang];
      if (voices) {
        // English is said by people from everywhere: first those with a British voice are asked, by the name of the file.
        const here = pickCandidate(await probeSpeakers(variant, lang, voices, fetcher), variant, lang);
        if (here || lang === "pt") {
          await set(key, here ?? { none: true }, here ? HIT_TTL : MISS_TTL).catch(() => undefined);
          answered++;
          if (here) return here;
        }
        if (pause) await sleep(pause);
        if (lang === "pt") continue;
      }
      files = await searchFiles(variant, lang, fetcher);
    } catch {
      failed++;
      continue;
    }
    // Remember who records a lot, to prefer them next time.
    for (const file of files) {
      const parsed = parseLinguaLibreName(file.title);
      if (parsed) counts[parsed.speaker] = (counts[parsed.speaker] ?? 0) + 1;
    }
    answered++;
    let found = pickCandidate(files, variant, lang, counts);
    let confirmed = true;
    if (!found) {
      const top = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, PROBE_SPEAKERS)
        .map(([speaker]) => speaker);
      try {
        if (pause) await sleep(pause);
        found = pickCandidate(await probeSpeakers(variant.toLowerCase(), lang, top, fetcher), variant, lang, counts);
      } catch {
        confirmed = false; // the search answered, the second chance did not: do not remember a miss
      }
    }
    if (found || confirmed) await set(key, found ?? { none: true }, found ? HIT_TTL : MISS_TTL).catch(() => undefined);
    if (found) {
      await set(`ll:speakers:${iso}`, counts, SPEAKERS_TTL).catch(() => undefined);
      return found;
    }
    if (pause) await sleep(pause);
  }
  await set(`ll:speakers:${iso}`, counts, SPEAKERS_TTL).catch(() => undefined);
  // Every search failed (busy API, offline): not a miss, so the caller must not count it as one.
  if (failed > 0 && answered === 0) throw new Error("Commons search unavailable");
  return null;
}
