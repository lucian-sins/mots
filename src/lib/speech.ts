/**
 * Pronunciation in the browser. The rule: audio never plays in a language that was not checked.
 *
 * This is the one entry point that decides, per play, what says a text. The decision is
 * `voiceSource()` (voice-source.ts, the rules are documented there): a native Wikimedia
 * recording for one bare word, the server neural voice (generated once, cached by /api/audio,
 * only when configured and within budget) for everything else in French, the browser voice
 * otherwise. `chainFor()` turns that choice into a list of sources tried in order. Each source
 * either plays ("played"), has nothing to offer ("skip": try the next one) or reports why
 * nothing can be played.
 *
 * The browser voice is strict: it only speaks with an installed voice whose language is
 * the card's (French, Spanish or English). Without one, nothing is spoken and the result is
 * "no-voice": the default voice is never used for another language.
 */

import { MAX_SERVER_TTS_CHARS, normaliseSpoken, spokenText, type SpeechLang } from "./spoken";
import { RECORDING_ORIGIN, recordingExists, recordingServes, voiceSource } from "./voice-source";

export { normaliseSpoken } from "./spoken";
export type { SpeechLang } from "./spoken";

/** played: sound started. no-voice: no voice for the language here. nothing-to-say: no speakable text.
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
  en: /^(?:en|eng)(?:[-_]|$)/,
};
const EXACT_REGION: Record<SpeechLang, RegExp> = {
  fr: /^(?:fr|fra)[-_](?:fr|fra)$/,
  es: /^(?:es|spa)[-_](?:es|esp)$/,
  en: /^(?:en|eng)[-_](?:gb|us|gbr|usa)$/,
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
const voiceListeners = new Set<() => void>();

/** Run `listener` whenever the list of voices (or the server voice) changes; returns the unsubscribe function. */
export function onVoicesChange(listener: () => void): () => void {
  voiceListeners.add(listener);
  return () => void voiceListeners.delete(listener);
}

/** Is there anything that can say `lang` here: an installed voice, or the server voice when it is on? */
export function hasVoice(lang: SpeechLang): boolean {
  primeVoices();
  return !!pickVoice(voiceCache, lang) || (lang === "fr" && serverVoice === "on");
}

/** Say (every time, unlike the once-per-session notice after a failed play) that there is no voice for `lang`. */
export function notifyNoVoice(lang: SpeechLang): void {
  try {
    window.dispatchEvent(new CustomEvent(NO_VOICE_EVENT, { detail: { lang } }));
  } catch {
    // best-effort
  }
}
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
    if (now.length) {
      // Tell listeners only when the list really changed: they call hasVoice(), which calls this again.
      const changed = now.length !== voiceCache.length || now.some((v, i) => v.voiceURI !== voiceCache[i]?.voiceURI || v.lang !== voiceCache[i]?.lang);
      voiceCache = now;
      if (changed) for (const listener of voiceListeners) listener();
    }
  } catch {
    // best-effort
  }
  return voiceCache;
}

/** Resolves as soon as a voice for `lang` is available, or after `ms` (the cache keeps refreshing afterwards). */
function waitForVoices(ms: number, lang: SpeechLang): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const voices = primeVoices();
      if (pickVoice(voices, lang) || Date.now() - started >= ms) resolve(voices);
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
export type Source = (
  req: Required<Pick<SpeakRequest, "lang" | "kind" | "rate">> & { src: string; text: string },
  parts: string[],
) => Outcome | Promise<Outcome>;

let current: HTMLAudioElement | null = null;
let generation = 0;

/**
 * Play one audio file. Resolves "played" when it ended or was stopped by the next request,
 * "skip" when it could not start (the next source takes over). `onFail` runs on that failure.
 */
function playFile(src: string, onFail?: () => void): Promise<Outcome> {
  return new Promise<Outcome>((resolve) => {
    const fail = (): Outcome => {
      onFail?.();
      return "skip";
    };
    try {
      const audio = new Audio(src);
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
      audio.onerror = () => resolve(started ? "played" : fail());
      // A rejected play() (autoplay policy, bad file) falls through to the next source.
      audio.play().catch(() => resolve(current === audio ? fail() : "played"));
    } catch {
      resolve(fail());
    }
  });
}

/** A native recording says one bare word: no article, no second word. */
const recordingSource: Source = (req) => {
  if (typeof Audio === "undefined" || !recordingServes(req)) return "skip";
  return playFile(req.src);
};

/** Last resort when no voice exists: the recording of the headword, even without its article. */
const looseRecordingSource: Source = (req) => {
  if (typeof Audio === "undefined" || !recordingExists(req) || !req.src.startsWith(RECORDING_ORIGIN)) return "skip";
  return playFile(req.src);
};

// ---------------------------------------------------------------------------
// Server neural voice (/api/audio)
// ---------------------------------------------------------------------------

const AUDIO_ENDPOINT = "/api/audio";
const SERVER_STATE_KEY = "mots:server-voice";

/** "off": the server answered 404 (no voice configured), remembered for the session. */
let serverVoice: "unknown" | "on" | "off" = "unknown";
let probing = false;

try {
  if (typeof window !== "undefined") {
    const saved = window.sessionStorage.getItem(SERVER_STATE_KEY);
    if (saved === "on" || saved === "off") serverVoice = saved;
  }
} catch {
  // sessionStorage can be unavailable: the state then lasts for this page only
}

function rememberServerVoice(state: "on" | "off"): void {
  serverVoice = state;
  for (const listener of voiceListeners) listener();
  try {
    window.sessionStorage.setItem(SERVER_STATE_KEY, state);
  } catch {
    // best-effort
  }
}

/**
 * Ask the server, without synthesising anything, whether it has a voice. 204 = yes, 404 = no.
 * Anything else (signed out, offline, server error) leaves the state unknown to be asked again.
 */
function probeServerVoice(): void {
  if (probing || serverVoice !== "unknown" || typeof fetch === "undefined" || typeof window === "undefined") return;
  probing = true;
  fetch(`${AUDIO_ENDPOINT}?probe=1`, { credentials: "same-origin" })
    .then((response) => {
      if (response.status === 204) rememberServerVoice("on");
      else if (response.status === 404) rememberServerVoice("off");
    })
    .catch(() => undefined)
    .finally(() => {
      probing = false;
    });
}

/** Test hook: set or forget what the session knows about the server voice. */
export function setServerVoiceState(state: "unknown" | "on" | "off"): void {
  serverVoice = state;
  probing = false;
}

/** URL of the cached neural voice for a request, or "" when it is not worth asking. */
export function serverVoiceUrl(req: { text: string; lang: SpeechLang; kind: "word" | "sentence" }, parts: string[]): string {
  const text = spokenText(parts, req.kind === "sentence");
  if (!text || text.length > MAX_SERVER_TTS_CHARS) return "";
  const query = new URLSearchParams({ lang: req.lang, kind: req.kind, text: req.text });
  return `${AUDIO_ENDPOINT}?${query.toString()}`;
}

/**
 * The server neural voice. `new Audio(url)` and `play()` run right here, inside the click
 * (gesture-safe). Any failure (404 not configured, 429, 502, offline) goes to the next source.
 */
const serverSource: Source = (req, parts) => {
  if (serverVoice === "off" || req.lang !== "fr" || typeof Audio === "undefined") return "skip";
  const url = serverVoiceUrl(req, parts);
  if (!url) return "skip";
  return playFile(url, () => {
    // A 404 means "not configured": find out once, so the next clicks skip this source at once.
    if (serverVoice === "unknown") probeServerVoice();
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
  // A matching voice already loaded: speak() runs right here, inside the user's click (iOS needs that).
  if (pickVoice(voiceCache, req.lang)) return run();
  // Other languages may be loaded first; wait for this language's voice to arrive.
  return waitForVoices(VOICE_WAIT_MS, req.lang).then(run);
};

/**
 * The sources to try, best first, for `voiceSource`'s choice. Azure is never a fallback for a
 * word that has a recording, and the browser voice always backs it up.
 */
export function chainFor(req: Pick<SpeakRequest, "text" | "lang" | "src" | "kind">): Source[] {
  const choice = voiceSource(req, { azure: serverVoice !== "off" });
  if (choice === "recording") return [recordingSource, browserVoiceSource];
  if (choice === "azure") return [serverSource, browserVoiceSource, looseRecordingSource];
  return [browserVoiceSource, looseRecordingSource];
}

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

  const req = { lang: request.lang, kind, rate: request.rate ?? 0.92, src: request.src ?? "", text: request.text };
  const finish = (result: Outcome): SpeakResult => {
    // Every source passed: nothing playable and nobody to say it.
    const final: SpeakResult = result === "skip" ? "no-voice" : result;
    if (final === "no-voice") announceNoVoice(request.lang);
    return final;
  };
  const sources = chainFor(req);
  // "no-voice" from the browser only ends the chain when nothing comes after it.
  const goOn = (outcome: Outcome, n: number) => outcome === "skip" || (outcome === "no-voice" && n + 1 < sources.length);
  const run = (i: number): SpeakResult | Promise<SpeakResult> => {
    for (let n = i; n < sources.length; n++) {
      let outcome: Outcome | Promise<Outcome>;
      try {
        outcome = sources[n](req, parts);
      } catch {
        outcome = "skip";
      }
      if (outcome instanceof Promise) {
        const at = n;
        return outcome.then((r) => (goOn(r, at) ? run(at + 1) : finish(r)));
      }
      if (!goOn(outcome, n)) return finish(outcome);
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
// Also find out (once per session) whether the server has a neural voice, so that without one
// the very first click already goes straight to the browser voice.
if (typeof window !== "undefined") {
  primeVoices();
  // Signed-out pages play nothing and would only get a 401.
  if (typeof document === "undefined" || document.body?.dataset?.uid) probeServerVoice();
}
