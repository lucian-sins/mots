/**
 * Pronunciation in the browser. The rule: audio never plays in a language that was not checked.
 *
 * A request goes through a list of sources, tried in order (see SOURCES): a native
 * Wikimedia recording for a single word, then a French/Spanish browser voice. Each source
 * either plays ("played"), has nothing to offer ("skip": try the next one) or reports why
 * nothing can be played. Adding a source (e.g. a server neural voice) is one line in SOURCES.
 *
 * The browser voice is strict: it only speaks with an installed voice whose language is
 * French/Spanish. Without one, nothing is spoken and the result is "no-voice": the default
 * (English) voice is never used.
 */

import { normaliseSpoken, type SpeechLang } from "./spoken";

export { normaliseSpoken } from "./spoken";
export type { SpeechLang } from "./spoken";

/** played: sound started. no-voice: no French/Spanish voice here. nothing-to-say: no speakable text.
 *  blocked: the browser refused to play (no user gesture) or the engine failed. */
export type SpeakResult = "played" | "no-voice" | "nothing-to-say" | "blocked";

export interface SpeakRequest {
  text: string;
  lang: SpeechLang;
  /** Wikimedia recording of the word, if the card has one. */
  src?: string;
  /** A word card speaks every alternative ("le", then "la"); a sentence is spoken in order. */
  kind?: "word" | "sentence";
  rate?: number;
}

/** Fired on window when no voice exists for a language (once per session per language). */
export const NO_VOICE_EVENT = "mots:no-voice";

const RECORDING_ORIGIN = "https://upload.wikimedia.org/";
const PAUSE_BETWEEN_PARTS_MS = 350;
const VOICE_WAIT_MS = 5000;

// ---------------------------------------------------------------------------
// Voices
// ---------------------------------------------------------------------------

interface VoiceLike {
  lang: string;
  name?: string;
  localService?: boolean;
}

const LANG_CODE: Record<SpeechLang, RegExp> = {
  // fr, fr-FR, fr_FR, fra, fra-FRA, fre
  fr: /^(?:fr|fra|fre)(?:[-_]|$)/,
  es: /^(?:es|spa)(?:[-_]|$)/,
};
const EXACT_REGION: Record<SpeechLang, RegExp> = {
  fr: /^(?:fr|fra)[-_](?:fr|fra)$/,
  es: /^(?:es|spa)[-_](?:es|esp)$/,
};
const NETWORK_NAME = /natural|online|google|premium|enhanced/i;

/**
 * Best voice for a language, or undefined. fr-FR / es-ES first, then neural or network
 * voices (Natural, Online, Google, Premium, Enhanced), then local ones.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: SpeechLang): V | undefined {
  const code = (v: V) => (v.lang ?? "").toLowerCase();
  const score = (v: V) =>
    Number(EXACT_REGION[lang].test(code(v))) * 4 + Number(NETWORK_NAME.test(v.name ?? "")) * 2 + Number(!!v.localService);
  return voices
    .filter((v) => LANG_CODE[lang].test(code(v)))
    .map((v, i) => ({ v, i, s: score(v) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)[0]?.v;
}

let voiceCache: SpeechSynthesisVoice[] = [];
let watching = false;

function synthesis(): SpeechSynthesis | null {
  try {
    return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  } catch {
    return null;
  }
}

/**
 * Load the voice list once and keep it fresh. Browsers fill the list asynchronously
 * (Chrome, Android, iOS), so the cache follows `voiceschanged` for as long as the page lives.
 */
export function primeVoices(): SpeechSynthesisVoice[] {
  const synth = synthesis();
  if (!synth) return voiceCache;
  try {
    if (!watching) {
      watching = true;
      synth.addEventListener?.("voiceschanged", () => primeVoices());
    }
    const now = synth.getVoices();
    if (now.length) voiceCache = now;
  } catch {
    // best-effort
  }
  return voiceCache;
}

/** Resolves as soon as the list has voices, or after `ms` (the cache keeps refreshing afterwards). */
function waitForVoices(ms: number): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const voices = primeVoices();
      if (voices.length || Date.now() - started >= ms) resolve(voices);
      else setTimeout(tick, 150);
    };
    tick();
  });
}

// ---------------------------------------------------------------------------
// Notice when nothing can be said
// ---------------------------------------------------------------------------

const announced = new Set<SpeechLang>();

/** Tell the page (once per session per language) that this device has no voice for `lang`. */
function announceNoVoice(lang: SpeechLang): void {
  if (typeof window === "undefined" || announced.has(lang)) return;
  announced.add(lang);
  try {
    const key = `mots:no-voice:${lang}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // sessionStorage can be unavailable: the in-memory set still limits it to once per page
  }
  try {
    window.dispatchEvent(new CustomEvent(NO_VOICE_EVENT, { detail: { lang } }));
  } catch {
    // best-effort
  }
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

type Outcome = SpeakResult | "skip";
type Source = (req: Required<Pick<SpeakRequest, "lang" | "kind" | "rate">> & { src: string }, parts: string[]) => Outcome | Promise<Outcome>;

let current: HTMLAudioElement | null = null;
let generation = 0;

/** A native recording says one word, so it only serves a single-part word. */
const recordingSource: Source = (req, parts) => {
  if (!req.src || req.kind !== "word" || parts.length !== 1 || typeof Audio === "undefined") return "skip";
  if (!req.src.startsWith(RECORDING_ORIGIN)) return "skip";
  return new Promise<Outcome>((resolve) => {
    try {
      const audio = new Audio(req.src);
      current = audio;
      let started = false;
      audio.onplaying = () => {
        started = true;
      };
      audio.onended = () => resolve("played");
      // Stopped by the next request: whoever waits for us is done.
      audio.onpause = () => {
        if (current !== audio) resolve("played");
      };
      audio.onerror = () => resolve(started ? "played" : "skip");
      // A rejected play() (autoplay policy, bad file) falls through to the next source.
      audio.play().catch(() => resolve(current === audio ? "skip" : "played"));
    } catch {
      resolve("skip");
    }
  });
};

/** Strict browser voice: only ever speaks with an installed voice that matches the language. */
const browserVoiceSource: Source = (req, parts) => {
  const synth = synthesis();
  if (!synth) return "no-voice";
  const run = (): Outcome | Promise<Outcome> => {
    const voice = pickVoice(voiceCache, req.lang);
    if (!voice) return "no-voice";
    return speakParts(synth, voice, parts, req.rate);
  };
  primeVoices();
  // Voices already loaded: speak() runs right here, inside the user's click (iOS needs that).
  if (voiceCache.length) return run();
  return waitForVoices(VOICE_WAIT_MS).then(run);
};

/** In order of preference. A server neural voice would go between the two. */
const SOURCES: Source[] = [recordingSource, browserVoiceSource];

function speakParts(synth: SpeechSynthesis, voice: SpeechSynthesisVoice, parts: string[], rate: number): Promise<Outcome> {
  return new Promise((resolve) => {
    const mine = generation;
    try {
      // cancel() only when something is playing or queued. Speaking right after it needs no
      // delay: the old utterance's end/error events are ignored through `generation`.
      if (synth.speaking || synth.pending) synth.cancel();
      let index = 0;
      const next = () => {
        if (mine !== generation) return resolve("played");
        const utterance = new SpeechSynthesisUtterance(parts[index]);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.rate = rate;
        utterance.onend = () => {
          index += 1;
          if (index < parts.length) setTimeout(next, PAUSE_BETWEEN_PARTS_MS);
          else resolve("played");
        };
        utterance.onerror = (event) => {
          const error = (event as SpeechSynthesisErrorEvent).error;
          if (error === "canceled" || error === "interrupted") resolve("played");
          else if (error === "language-unavailable" || error === "voice-unavailable") resolve("no-voice");
          else resolve("blocked");
        };
        synth.speak(utterance);
      };
      next();
    } catch {
      resolve("blocked");
    }
  });
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

/**
 * Say a word or a sentence. Call it from a click handler: with the voices already
 * loaded, speech starts synchronously in that click. Resolves when it has finished.
 */
export function speak(request: SpeakRequest): Promise<SpeakResult> {
  const kind = request.kind ?? "word";
  const parts = normaliseSpoken(request.text, request.lang, { sentence: kind === "sentence" });
  if (parts.length === 0) return Promise.resolve("nothing-to-say");

  generation += 1;
  current?.pause();
  current = null;

  const req = { lang: request.lang, kind, rate: request.rate ?? 0.92, src: request.src ?? "" };
  const finish = (result: Outcome): SpeakResult => {
    // Every source passed: nothing playable and nobody to say it.
    const final: SpeakResult = result === "skip" ? "no-voice" : result;
    if (final === "no-voice") announceNoVoice(request.lang);
    return final;
  };
  const run = (i: number): SpeakResult | Promise<SpeakResult> => {
    for (let n = i; n < SOURCES.length; n++) {
      let outcome: Outcome | Promise<Outcome>;
      try {
        outcome = SOURCES[n](req, parts);
      } catch {
        outcome = "skip";
      }
      if (outcome instanceof Promise) {
        const after = n + 1;
        return outcome.then((r) => (r === "skip" ? run(after) : finish(r)));
      }
      if (outcome !== "skip") return finish(outcome);
    }
    return finish("skip");
  };
  return Promise.resolve(run(0));
}

/** Speak text with the browser voice (no recording). */
export function speakText(text: string, lang: SpeechLang, rate = 0.92, kind: "word" | "sentence" = "word"): Promise<SpeakResult> {
  return speak({ text, lang, rate, kind });
}

/** Play the recording of a word; falls back to a checked browser voice. */
export function play(src: string, fallbackText: string, lang: SpeechLang, kind: "word" | "sentence" = "word"): Promise<SpeakResult> {
  return speak({ text: fallbackText, lang, src, kind });
}

// Start loading the voice list as soon as the page runs, so the first click can speak synchronously.
if (typeof window !== "undefined") primeVoices();
