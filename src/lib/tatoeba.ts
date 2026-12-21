/**
 * Example sentences from Tatoeba (human-written, CC BY 2.0 FR).
 * We look for a short French sentence containing the word that has a
 * Spanish or English translation (the `es` field holds the other language). Results (including misses) are cached for 30 days.
 */

import { cacheGet, cacheSet } from "./cache";
import { singleFlight } from "./single-flight";

export interface Example {
  fr: string;
  es: string;
  source: "tatoeba" | "ai";
  url?: string;
}

/** Tatoeba language codes of the non-French side. */
const TATOEBA_ISO = { es: "spa", en: "eng" } as const;
export type OtherLang = keyof typeof TATOEBA_ISO;

const API = "https://tatoeba.org/eng/api_v0/search";
const TTL = 30 * 86_400;

type Fetcher = (url: string) => Promise<unknown>;

const httpFetcher: Fetcher = async (url) => {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mots vocabulary app (https://github.com/lucian-sins/mots)" },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return null;
  return response.json();
};

function words(text: string): number {
  return text.trim().split(/\s+/).length;
}

export function normalizeForMatch(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[’]/g, "'");
}

/** Does `sentence` contain `word` as a whole word (or after an elided article)? */
export function containsWord(sentence: string, word: string): boolean {
  const target = normalizeForMatch(word.trim());
  if (!target) return false;
  const tokens = normalizeForMatch(sentence)
    .split(/[^\p{L}'-]+/u)
    .flatMap((token) => [token, token.replace(/^[a-z]+'/, "")]);
  return tokens.includes(target);
}

/** Pick the best example from a Tatoeba search response. */
export function pickExample(data: unknown, word: string, otherIso: string = "spa"): Example | null {
  const results = (data as { results?: unknown[] } | null)?.results;
  if (!Array.isArray(results)) return null;
  const candidates: Example[] = [];
  for (const raw of results) {
    const result = raw as { id?: number; text?: string; translations?: unknown[] };
    if (typeof result.text !== "string" || !containsWord(result.text, word)) continue;
    const flat = (Array.isArray(result.translations) ? result.translations : []).flat() as {
      text?: string;
      lang?: string;
    }[];
    const translated = flat.find((t) => t && t.lang === otherIso && typeof t.text === "string");
    if (!translated?.text) continue;
    if (words(result.text) > 14) continue;
    candidates.push({
      fr: result.text,
      es: translated.text,
      source: "tatoeba",
      url: result.id ? `https://tatoeba.org/sentences/show/${result.id}` : undefined,
    });
  }
  candidates.sort((a, b) => Math.abs(words(a.fr) - 7) - Math.abs(words(b.fr) - 7));
  return candidates[0] ?? null;
}

export async function findExample(
  frenchWord: string,
  fetcher: Fetcher = httpFetcher,
  other: OtherLang = "es",
): Promise<Example | null> {
  const iso = TATOEBA_ISO[other];
  const word = frenchWord.trim();
  if (!word || word.includes(" ")) return null;
  const key = other === "es" ? `tatoeba1:${normalizeForMatch(word)}` : `tatoeba1:${iso}:${normalizeForMatch(word)}`;
  const cached = await cacheGet<{ example: Example | null }>(key);
  if (cached) return cached.example;
  return singleFlight(flights, key, () => fetchExample(key, word, iso, fetcher));
}

const flights = new Map<string, Promise<Example | null>>();

async function fetchExample(key: string, word: string, iso: string, fetcher: Fetcher): Promise<Example | null> {
  const params = new URLSearchParams({
    from: "fra",
    to: iso,
    query: `=${word}`,
    trans_filter: "limit",
    trans_to: iso,
    sort: "relevance",
  });
  let example: Example | null = null;
  try {
    example = pickExample(await fetcher(`${API}?${params}`), word, iso);
  } catch {
    return null; // network problems are not cached
  }
  await cacheSet(key, { example }, TTL);
  return example;
}
