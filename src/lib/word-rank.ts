/**
 * How common a word is in everyday speech: its place among the 20,000 most frequent words of film subtitles. When
 * the dictionary lists several translations, this tells the usual one from the rare one (argent: dinero, not plata),
 * and which word was meant when its accents were left out (ca: ça).
 * The lists (src/data/word-ranks.ts, built by scripts/build-word-ranks.mjs) stay on the server.
 */

import { gunzipSync } from "node:zlib";
import packed from "../data/word-ranks";
import { foldForSearch } from "./fold";
import type { Lang } from "./lang";

interface List {
  ranks: Map<string, number>;
  /** The words with the same letters when accents do not count, the most frequent first. */
  sameLetters: Map<string, string[]>;
}

const lists = new Map<Lang, List>();

function listOf(lang: Lang): List {
  let list = lists.get(lang);
  if (!list) {
    const words = gunzipSync(Buffer.from(packed[lang], "base64")).toString("utf8").split("\n");
    list = { ranks: new Map(words.map((entry, index) => [entry, index + 1])), sameLetters: new Map() };
    for (const word of words) {
      const key = foldForSearch(word);
      const same = list.sameLetters.get(key);
      if (same) same.push(word);
      else list.sameLetters.set(key, [word]);
    }
    lists.set(lang, list);
  }
  return list;
}

const plain = (word: string) => word.normalize("NFC").toLowerCase().replace(/’/g, "'");
const letters = (word: string) => [...plain(word).replace(/œ/g, "oe").replace(/æ/g, "ae")];

/** 1 for the most frequent word of the language; 0 for a word (or an expression) that is not in the list. */
export function wordRank(word: string, lang: Lang): number {
  return listOf(lang).ranks.get(plain(word)) ?? 0;
}

/** The words with the same letters, whatever their accents, the most frequent first: dejeuner → déjeuner, déjeuné is not. */
export const sameLetters = (word: string, lang: Lang): string[] => listOf(lang).sameLetters.get(foldForSearch(word)) ?? [];

/**
 * The more frequent words this one may be when accents were left out, the most frequent first: ca → ça, coté → côté,
 * ano → año. An accent that was typed counts: donné is never donne.
 */
export function withAccents(word: string, lang: Lang): string[] {
  const typed = letters(word);
  const rank = wordRank(word, lang) || Infinity;
  return sameLetters(word, lang).filter((other) => {
    if (other === plain(word) || wordRank(other, lang) > rank) return false;
    const full = letters(other);
    return full.length === typed.length && typed.every((letter, index) => letter === full[index] || letter === foldForSearch(full[index]!));
  });
}
