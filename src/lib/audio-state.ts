/**
 * What an audio button will really do, so its icon never promises more:
 *   recording: a native recording from upload.wikimedia.org plays;
 *   device:    no recording, but this device has a voice for the language;
 *   none:      neither, tapping only explains that there is no voice.
 */

import { normaliseSpoken, type SpeechLang } from "./spoken";
import { RECORDING_ORIGIN, recordingExists, voiceSource } from "./voice-source";

export { RECORDING_ORIGIN };

export type AudioState = "recording" | "device" | "none";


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

/** Mirrors the playback chain in speech.ts: routing in voice-source.ts: a recording serves one bare word, or the expression it is named after. */
export function audioState({ src = "", text, lang, kind = "word", hasVoice }: AudioStateInput): AudioState {
  const parts = normaliseSpoken(text, lang, { sentence: kind === "sentence" });
  if (parts.length === 0) return "none";
  const item = { text, lang, kind, src };
  if (voiceSource(item, { azure: false }) === "recording") return "recording";
  if (hasVoice) return "device";
  // No voice at all: the recording of the bare word (without its article) still beats silence.
  return recordingExists(item) ? "recording" : "none";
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
