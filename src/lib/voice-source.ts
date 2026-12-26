/**
 * Which voice says a text. One pure function, used by the browser (speech.ts, the audio button
 * icon) and documented here once.
 *
 * Goal: be as accurate as possible while spending as little Azure quota as possible.
 *
 *   recording  a native Wikimedia / Lingua Libre clip: exact for ONE bare word, or for the
 *              expression it is named after ("bonne nuit"), free.
 *   azure      the neural voice (cached forever on the server, so each text costs once).
 *   browser    the device's own voice: free, used when Azure is off or over budget.
 *
 * Rules, in order:
 *   1. Anything but French: never Azure. A recording of a single word if there is one, else the
 *      browser voice.
 *   2. French, exactly one bare word with a recording, or an expression with a recording of
 *      exactly these words: the recording. Azure is never asked.
 *   3. French, anything else (a word without recording, an article + noun with liaison or
 *      elision, "ils ont", a feminine or plural form, an example, a cloze sentence, a reading):
 *      Azure when it is configured and within budget, otherwise the browser voice.
 *
 * With several words a recording only counts when its file is named after all of them. "le chat"
 * or "l'homme" with the recording of "chat" would drop the article, so those go to Azure.
 */

import { normaliseSpoken, type SpeechLang } from "./spoken";

/** Recordings are only ever played from here (the CSP allows no other remote audio). */
export const RECORDING_ORIGIN = "https://upload.wikimedia.org/";

export type VoiceSource = "recording" | "azure" | "browser";

export interface VoiceItem {
  /** The text as displayed (what the learner reads). */
  text: string;
  lang: SpeechLang;
  kind?: "word" | "sentence";
  /** The card's recording URL ("" or undefined when it has none). */
  src?: string;
}

export interface VoiceAvailability {
  /** The server neural voice is configured, switched on and within its monthly budget. */
  azure: boolean;
}

/** Elided function words: "l'homme", "j'ai", "qu'il" are two words said as one, not a bare word. */
const ELISION = /^(?:l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu|quoiqu)['’]\p{L}/iu;

/** Is this one bare word (no article, pronoun, elision or second word)? */
export function isBareWord(part: string): boolean {
  const text = part.trim();
  if (!text || /[\s,;!?]/u.test(text)) return false;
  return !ELISION.test(text);
}

/** One spelling for comparing: "S’il vous plaît !" and "s'il_vous_plaît" are the same words. */
const sameWords = (text: string) => text.normalize("NFC").replace(/_/g, " ").replace(/’/g, "'").replace(/[\s.!?…]+$/, "").toLowerCase();

/** Is the recording's file named after exactly these words? "…-LoquaxFR-bonne_nuit.wav" says "bonne nuit". */
export function recordingSays(src: string, words: string): boolean {
  let file = src.slice(src.lastIndexOf("/") + 1);
  try {
    file = decodeURIComponent(file);
  } catch {
    // A stray "%" in the address: compared as it is.
  }
  return sameWords(file.replace(/(?:\.(?:wav|ogg|oga|opus|flac|webm|mp3))+$/i, "")).endsWith(`-${sameWords(words)}`);
}

/** A recording of the card's word can say this item exactly. */
export function recordingServes(item: VoiceItem): boolean {
  const src = item.src ?? "";
  if (!src.startsWith(RECORDING_ORIGIN) || (item.kind ?? "word") !== "word") return false;
  const parts = normaliseSpoken(item.text, item.lang);
  return parts.length === 1 && (isBareWord(parts[0]) || recordingSays(src, parts[0]));
}

/** A recording exists for a single-part word card, even if it would drop an article. Last resort only. */
export function recordingExists(item: VoiceItem): boolean {
  const src = item.src ?? "";
  if (!src.startsWith(RECORDING_ORIGIN) || (item.kind ?? "word") !== "word") return false;
  return normaliseSpoken(item.text, item.lang).length === 1;
}

export function voiceSource(item: VoiceItem, available: VoiceAvailability): VoiceSource {
  if (recordingServes(item)) return "recording";
  if (item.lang !== "fr") return "browser";
  return available.azure ? "azure" : "browser";
}
