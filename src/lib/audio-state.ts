/**
 * What an audio button will really do, so its icon never promises more:
 *   recording: a native recording from upload.wikimedia.org plays;
 *   device:    no recording, but this device has a voice for the language;
 *   none:      neither, tapping only explains that there is no voice.
 */

import { normaliseSpoken, type SpeechLang } from "./spoken";

export type AudioState = "recording" | "device" | "none";

export const RECORDING_ORIGIN = "https://upload.wikimedia.org/";

export interface AudioStateInput {
  /** The card's recording URL, "" when it has none. */
  src?: string;
  /** The text that would be spoken without a recording. */
  text: string;
  lang: SpeechLang;
  kind?: "word" | "sentence";
  /** A voice for `lang` exists here (device voice, or the server voice when it is on). */
  hasVoice: boolean;
}

/** Mirrors the playback chain in speech.ts: a recording only serves a single spoken word. */
export function audioState({ src = "", text, lang, kind = "word", hasVoice }: AudioStateInput): AudioState {
  const parts = normaliseSpoken(text, lang, { sentence: kind === "sentence" });
  if (parts.length === 0) return "none";
  if (kind === "word" && parts.length === 1 && src.startsWith(RECORDING_ORIGIN)) return "recording";
  return hasVoice ? "device" : "none";
}

export interface AudioLabels {
  recording: string;
  device: string;
  none: string;
}

/** Tooltip and aria text for a state, with the word when given: "Grabación nativa: chat". */
export function audioLabel(state: AudioState, labels: AudioLabels, word = ""): string {
  const base = labels[state === "recording" ? "recording" : state === "device" ? "device" : "none"];
  return word ? `${base}: ${word}` : base;
}
