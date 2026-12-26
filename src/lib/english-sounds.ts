/**
 * How an English word sounds, for people who learn it: its British pronunciation in one style, that of the learner's
 * dictionaries (/ɡəʊ/, /ɪmˈbærəst/), and its recordings, British voices first. The dictionary has both from everywhere
 * (Scotland, Canada, the West Midlands) and each in the style of the person who wrote it.
 * It stays on the server.
 */

import { british } from "./english";

export interface EnglishSounds {
  /** "/ɡəʊ/"; the American one where the page has no other, and "" when it has none. */
  ipa: string;
  /** The recordings that say the word, the best one first. */
  audio: string[];
}

const MAX_RECORDINGS = 3;

const VOWEL = "aɪə|aʊə|eɪ|aɪ|ɔɪ|aʊ|əʊ|oʊ|ɪə|eə|ʊə|iː|uː|ɑː|ɔː|ɜː|[iɪeæʌɒʊəɑɔuɚɝo]";
const FIRST_VOWEL = new RegExp(`^(?:${VOWEL})`);
const SHORT = "iɪeæʌɒʊəaɑɔɜu";
const syllables = (ipa: string) => (ipa.match(new RegExp(VOWEL, "g")) ?? []).length;

/** The signs of an accent somewhere else, or of another time. */
const ELSEWHERE =
  /Midlands|Scotland|Scots|Scottish|Wales|Welsh|Cockney|North|Ireland|Irish|Yorkshire|Lancashire|Manchester|Liverpool|Geordie|Estuary|Multicultural|India|Pakistan|Australia|Zealand|Africa|Canad|Singapore|Philippines|Jamaica|onservative|obsolete|archaic|dated|dialect|nonstandard|proscribed|Black|Southern-US|Southern-American|New-York|Boston|Texas|Hong|Malaysia|Nigeria|Newfoundland|Appalach|Early|Middle|uncommon|rare|merger|split|London|Tyneside|Bristol|Norfolk|Pittsburgh|Philadelphia|Inland|Great-Lakes|MLE|SSB|South-Asia/;
/** Said in Britain just like in these: "Canada, General American, Received Pronunciation". */
const ALSO_THERE = /General-Australian|SSB|Received-Pronunciation|UK.*US/;
const NOT_USUAL = /Scotland|Ireland|North|Midlands|Wales|merger|split|dated|obsolete|archaic|dialect|rare|uncommon|nonstandard|proscribed|onservative/;
const BRITISH = /Received-Pronunciation|UK|British|England/;
const AMERICAN = /General-American|US|America/;
/** Said that way only between other words, or by few people. */
const WEAK = /weak|unstressed|fast|obsolete|archaic|historical|before|dialect|now|formerly|rare|emphatic|nonstandard|proscribed|merger|split|without|non-/i;

/** One sign for each sound, without the marks that tell how exactly it is made. */
function plain(raw: string): string {
  return raw
    .trim()
    .replace(/^[/[]|[/\]]$/g, "")
    .normalize("NFD")
    .replace(/[\u0361\u035c\u032f\u0330\u032c\u0325\u032a\u02b0\u031a\u031e\u031d\u0308\u0306\u031f\u0320\u02b7\u02de\u0303\u0301\u0300]/g, "")
    .normalize("NFC")
    .replace(/[.\u2010\u203f-]/g, "")
    .replace(/\s*[~,/].*$/, "")
    .replace(/\((?:ɹ|r|j|h|t|p|d|k|ɡ|g|ʔ|ː|u|w)\)/g, "")
    .replace(/\((ə|ɪ|ʊ|i|n|l|m)\)/g, "$1")
    .replace(/[()]/g, "")
    .replace(/ɹ/g, "r").replace(/ɫ/g, "l").replace(/g/g, "ɡ").replace(/ʤ/g, "dʒ").replace(/ʧ/g, "tʃ").replace(/ɾ/g, "t").replace(/ʍ/g, "w").replace(/'/g, "ˈ")
    .replace(/n\u0329/g, "ən").replace(/l\u0329/g, "əl").replace(/m\u0329/g, "əm").replace(/ŋ\u0329/g, "ŋ").replace(/əə(?=[nlm])/g, "ə")
    .replace(/ɨ|ᵻ/g, "ɪ").replace(/ᵿ/g, "ʊ").replace(/ɪj/g, "iː").replace(/uːw|ʊw|uw/g, "uː").replace(/[eɛ]j/g, "eɪ").replace(/[aɑ]ː?j/g, "aɪ").replace(/[oɔ]j|oɪ/g, "ɔɪ").replace(/[aæɑ]w/g, "aʊ").replace(/əw/g, "əʊ")
    .replace(/ː+/g, "ː")
    .replace(/\s+/g, " ")
    .trim();
}

/** Without a stress ɪə is iə and ʊə is uə, and a last iː is i: happy, actual. */
function weakVowels(ipa: string): string {
  let stressed = syllables(ipa) === 1;
  let out = "";
  for (let at = 0; at < ipa.length; ) {
    const vowel = FIRST_VOWEL.exec(ipa.slice(at))?.[0] ?? "";
    if (!vowel) {
      if (ipa[at] === "ˈ" || ipa[at] === "ˌ") stressed = true;
      out += ipa[at++];
      continue;
    }
    at += vowel.length;
    const weak = vowel === "ɪə" ? "iə" : vowel === "ʊə" ? "uə" : vowel === "iː" && at >= ipa.length ? "i" : vowel;
    out += stressed ? vowel : weak;
    stressed = false;
  }
  return out;
}

/** In the style of the learner's dictionaries. */
function inOurStyle(raw: string, word: string): string {
  let ipa = plain(raw)
    .replace(/ɚ/g, "ə").replace(/ɝ/g, "ɜː").replace(/ː+/g, "ː")
    .replace(/ɛə|ɛː|eː/g, "eə").replace(/ɛ/g, "e").replace(/əː/g, "ɜː").replace(/ɜ(?!ː)/g, "ɜː").replace(/ʌɪ/g, "aɪ").replace(/ɑɪ/g, "aɪ").replace(/ɑʊ|æʊ/g, "aʊ").replace(/ɪː/g, "ɪə").replace(/oː/g, "ɔː")
    .replace(/a(?![ɪʊː])/g, "æ").replace(/aː/g, "ɑː").replace(/ɑ(?!ː)/g, "ɑː").replace(/ɔ(?![ɪː])/g, "ɒ").replace(/ʉ/g, "u").replace(/ɵ/g, "ʊ").replace(/ɐ/g, "ʌ").replace(/x/g, "k")
    // happy, piano, actual: short and weak
    .replace(/iː?(?=[əɪʊæeɒa])/g, "i").replace(/uː?(?=[əɪæeɒa])/g, "u").replace(/i(?![ːəɪʊæeɒa])/g, "iː").replace(/u(?![ːəɪæeɒa])/g, "uː");
  ipa = weakVowels(ipa);
  if (syllables(ipa) === 1) ipa = ipa.replace(/[ˈˌ]/g, "");
  const main = ipa.indexOf("ˈ") + 1; // no second stress behind the main one: ˈbɔɪfrend
  if (main > 0) ipa = ipa.slice(0, main) + ipa.slice(main).replace(/ˌ/g, "");
  // Duty, Tuesday, student keep their j.
  if (/[td](?:u|ew|eu)/i.test(word)) ipa = ipa.replace(/([ˈˌs])tʃ(uː|ʊə)/g, "$1tj$2").replace(/([ˈˌ])dʒ(uː|ʊə)/g, "$1dj$2");
  return ipa;
}

const SIGNS = /^(?:[ˈˌpbtdkɡfvθðszʃʒhmnŋlrwj ]|aɪ|aʊ|eɪ|ɔɪ|əʊ|ɪə|eə|ʊə|iː|uː|ɑː|ɔː|ɜː|[iuɪeæʌɒʊə])+$/;
/** Can it be British? An r is only said before a vowel, and a word of two syllables has a stress. */
const isBritish = (ipa: string) =>
  SIGNS.test(ipa) && !/r(?![iɪeæʌɒʊəaɑɔɜuˈˌj])/.test(ipa) && (syllables(ipa) < 2 || ipa.includes("ˈ"));
/** Nobody writes a British one like this: lɑt, ɡoʊ, ˈmɪrɚ, kɑrd. */
const looksAmerican = (raw: string) => /[ɚɝ]|oʊ|ɑ(?![ːɪʊ])|ɔ(?![ːɪ])|r(?![iɪeɛæʌɒʊəaɑɔɜouˈˌj])/.test(plain(raw));

/** An American one stays what it is, with the signs we have in common: ˈbɝdən, ˈkɑmən. */
const inAmerica = (raw: string) => plain(raw).replace(/ɛ/g, "e").replace(/(ˈ.*)ˌ/g, "$1");

/** The last touch: endings the dictionary writes in two ways. */
function finished(ipa: string, word: string): string {
  let text = ipa
    .replace(new RegExp(`uːw(?![${SHORT}])`, "g"), "uː")
    .replace(new RegExp(`iː(?=[ˈˌ][${SHORT}])`, "g"), "i")
    .replace(new RegExp(`([ˈˌ][^ˈˌ${SHORT}]*)i(?=[əɪ])`, "g"), "$1iː")
    .replace(new RegExp(`([ˈˌ][^ˈˌ${SHORT}]*)u(?=[əɪ])`, "g"), "$1uː");
  if (/(?:less|ness)$/.test(word)) text = text.replace(/([ln])ɪs$/, "$1əs");
  if (/ity$/.test(word)) text = text.replace(/ɪti$/, "əti");
  if (/ible$/.test(word)) text = text.replace(/ɪbəl$/, "əbəl");
  if (/ibly$/.test(word)) text = text.replace(/ɪbli$/, "əbli");
  text = text.replace(/([^ˈˌ ])jʊ(?!ə)/g, "$1ju"); // ˈɒkjupaɪd
  return !text.includes("ˈ") && !text.includes(" ") && (syllables(text) > 1 || /[aɔ][ɪʊ]ə/.test(text)) ? `ˈ${text}` : text;
}

interface Sound {
  ipa: string;
  tags: string;
  note: string;
  url: string;
}

/** The best pronunciation of an entry. */
function bestIpa(sounds: readonly Sound[], word: string): string {
  let best = { text: "", score: -Infinity };
  for (const [at, { ipa, tags, note }] of sounds.filter((sound) => sound.ipa).entries()) {
    const here = BRITISH.test(tags);
    if (ELSEWHERE.test(tags) && !(here && ALSO_THERE.test(tags) && !NOT_USUAL.test(tags))) continue;
    const there = !here && AMERICAN.test(tags);
    const ours = inOurStyle(ipa, word);
    const asIs = !here && looksAmerican(ipa);
    const right = !asIs && isBritish(ours);
    const text = asIs ? inAmerica(ipa) : finished(ours, word);
    const partial = /^[/[]?-|-[/\]]?$/.test(ipa); // "/-tʃuː-/"
    const score = (here ? 10 : there ? 0 : 6) - (right || there ? 0 : 6) - (ipa.startsWith("[") ? 4 : 0) - (WEAK.test(note) ? 5 : 0) - (partial ? 8 : 0) - at * 0.01;
    if (text && !partial && score > best.score) best = { text, score };
  }
  return best.text && `/${best.text}/`;
}

/** People with a British voice who recorded many words for Lingua Libre. */
export const BRITISH_SPEAKERS: readonly string[] = ["Vealhurl", "Back ache", "Soundguys", "I learned some phrases", "Tesco250", "Mélange a trois", "Berrely", "Xavier hillier"];

const KINDS = "noun|verb|adjective|adj|adverb|adv";
/** What tells apart the recordings of a word that is said in two ways: suspect (verb), use-noun, upset-verb-adj. */
const WHICH_ONE = new RegExp(`(?:[ ,(-]+(?:${KINDS})\\d?\\)?)+$`, "i");
/** From some of the collections: "En-us-ne-curry", "EN-AU ck1 globe". */
const COLLECTION = /^(?:ck1|inlandnorth|ncalif|ne(?:-1)?)[- ](?=\S)/i;

export interface NamedRecording {
  /** What it says, as its name tells: "go", "to go". */
  says: string;
  /** The kinds of word the name gives (use-noun), as the dictionary calls them. */
  kinds: string[];
  /** Undefined when the name does not tell where the voice is from. */
  british?: boolean;
}

/** What the name of a recording tells: "En-uk-to go.ogg", "LL-Q1860 (eng)-Vealhurl-use2.wav". */
export function nameOfRecording(url: string): NamedRecording {
  let name = url.split("/").pop() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep the raw name
  }
  name = name.replace(/(?:\.(?:mp3|ogg|oga|wav|flac|opus|webm))+$/i, "").replace(/_/g, " ");
  const [, speaker = "", recorded = ""] = /^LL-Q\d+ \(\w+\)-(.+?)-(.+)$/.exec(name) ?? [];
  const [, place = "", word = ""] = /^en-(?:([a-z]{2})[- ])?(.+)$/i.exec(name) ?? [];
  const whole = recorded || word.replace(COLLECTION, "") || name;
  const kinds = [...(WHICH_ONE.exec(whole)?.[0].matchAll(new RegExp(KINDS, "gi")) ?? [])].map(([kind]) => kind.toLowerCase().replace("adjective", "adj").replace("adverb", "adv"));
  const british = speaker ? BRITISH_SPEAKERS.includes(speaker) || undefined : place ? /^(?:uk|gb)$/i.test(place) : undefined;
  return { says: whole.replace(WHICH_ONE, "").replace(/(?<=\p{L})\d$/u, "").trim(), kinds, ...(british === undefined ? {} : { british }) };
}

/** The letters of a word as the British write it: colour for color. */
const letters = (text: string) => british(text.toLowerCase()).replace(/[^\p{L}\p{M}]+/gu, "");

/** How good a recording is for a word of this kind; 0 when it does not say it. */
function rate({ url, tags }: Sound, word: string, pos: string): number {
  const { says, kinds, british: from } = nameOfRecording(url);
  if (kinds.length > 0 && !kinds.includes(pos)) return 0;
  const [, before = "", said = says] = /^(to|an?|the) (.+)$/i.exec(says) ?? [];
  const [exact, withArticle] = [letters(says) === letters(word), letters(said) === letters(word)];
  const more = says.toLowerCase().startsWith(`${word.toLowerCase()}-`); // lead-guide, wind-turn: the one of these two
  if (!exact && !withArticle && !more) return 0;
  const elsewhere = ELSEWHERE.test(tags);
  const here = from ?? BRITISH.test(tags);
  if (exact) return elsewhere ? 1 : here ? 10 : from === undefined && !AMERICAN.test(tags) ? 6 : 5;
  if (!withArticle) return elsewhere ? 0 : 3;
  if (!here || elsewhere) return 1;
  return before.toLowerCase() === "to" ? (pos === "verb" ? 8 : 0) : pos === "noun" ? 4 : 0;
}

const strings = (value: unknown) => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);

/** What an entry of the English dictionary has to read and to hear, from its record. */
export function englishSounds(record: Record<string, unknown>): EnglishSounds {
  const word = typeof record.word === "string" ? record.word : "";
  const pos = typeof record.pos === "string" ? record.pos : "";
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const sounds = (Array.isArray(record.sounds) ? record.sounds : []).map((raw): Sound => {
    const sound = (raw ?? {}) as Record<string, unknown>;
    return { ipa: text(sound.ipa), tags: strings(sound.tags).join(","), note: text(sound.note), url: text(sound.mp3_url) || text(sound.ogg_url) };
  });
  const rated = sounds
    .filter(({ url }) => url.startsWith("https://upload.wikimedia.org/"))
    .map((sound) => ({ url: sound.url, rate: rate(sound, word, pos) }))
    .filter((one) => one.rate > 0)
    .sort((a, b) => b.rate - a.rate);
  return { ipa: bestIpa(sounds, word), audio: [...new Set(rated.map(({ url }) => url))].slice(0, MAX_RECORDINGS) };
}

/** Does the name of this recording say the word, in either spelling and also with its article or its "to"? */
export function saysInEnglish(url: string, word: string): boolean {
  const { says } = nameOfRecording(url);
  return [says, says.replace(/^(?:to|an?|the) (?=\S)/i, "")].some((said) => letters(said) === letters(word));
}

/** Does this recording say exactly the word, with a British voice? Then there is no better one to look for. */
export function isBritishRecording(url: string, word: string): boolean {
  const { says, british } = nameOfRecording(url);
  return british === true && letters(says) === letters(word);
}

interface Entry {
  pos: string;
  british?: EnglishSounds;
}

/**
 * The recording for a word of one kind that is said like `ipa`, from the entries of its page. Close is said in two ways,
 * and so are use, live and record: a recording that stands with several entries belongs to the first of them, unless its
 * name tells which one it is. `usual` when the word is said as in the first entry: then it may also be looked for elsewhere.
 * `twoWays` when our own list says that the word is one of those.
 */
export function englishRecording(entries: readonly Entry[], pos: string, ipa: string, twoWays = false): { url: string; usual: boolean } {
  const said = entries.flatMap((entry) => (entry.british ? [{ pos: entry.pos, ...entry.british }] : []));
  // The stress is the one of a vowel: ɪkˈspɔːt is ɪksˈpɔːt.
  const key = (text: string) => text.replace(/[/ˌ]/g, "").replace(/iː|[ɪə]/g, "i").replace(new RegExp(`ˈ([^${SHORT}]*)`), "$1ˈ");
  const alike = (a: string, b: string) => a === "" || b === "" || key(a) === key(b);
  const kind = said.filter((entry) => entry.pos === pos);
  const [first] = [...kind, ...said];
  if (!first) return { url: "", usual: !twoWays };
  // Our own list may write it in another way than the page: then the way its kind is said, if that is one.
  const known = said.some((entry) => entry.ipa !== "" && alike(entry.ipa, ipa)) ? ipa : !twoWays || (kind.length > 0 ? kind : said).every((entry) => alike(entry.ipa, first.ipa)) ? first.ipa : null;
  if (known === null) return { url: "", usual: false };
  const own = [...kind, ...said].filter((entry) => alike(entry.ipa, known));
  const fits = (url: string) => {
    const { kinds } = nameOfRecording(url);
    return kinds.length > 0 ? kinds.includes(pos) : alike(said.find((entry) => entry.audio.includes(url))!.ipa, known);
  };
  return { url: own.flatMap((entry) => entry.audio).find(fits) ?? "", usual: !twoWays && alike(said[0]!.ipa, known) };
}
