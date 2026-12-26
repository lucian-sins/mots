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
 * the card's (Portuguese only with one of Brazil). Without one, nothing is spoken and the result is
 * "no-voice": the default voice is never used for another language.
 *
 * A recording or a server clip is played by word-clip.ts (fetched ahead, trimmed, never cut dead)
 * and, where that is not possible, by a plain <audio> element.
 */

import { clipsAudible, duckEffects } from "./audio-engine";
import { playWord, preloadWords, wordEndsAt } from "./word-clip";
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
  /** Earliest moment for the first sound (performance.now() ms), e.g. after the chime of an answer. */
  at?: number;
  /** Nobody asked for it (the word after an answer): a word that is almost over may finish first. */
  auto?: boolean;
  /** Runs when the voice can be heard. */
  onStart?: () => void;
}

/** What `play` and `speakText` take besides the text. */
export type SpeakOptions = Pick<SpeakRequest, "at" | "auto" | "onStart">;

/** Fired on window when no voice exists for a language (once per session per language). */
export const NO_VOICE_EVENT = "mots:no-voice";

const PAUSE_BETWEEN_PARTS_MS = 350;
const VOICE_WAIT_MS = 5000;
/** Browsers swallow the first syllable of a text spoken right after cancel(). */
const AFTER_CANCEL_MS = 60;
/** The word before may finish if it ends within this time; then a breath, then the next one. */
const FINISH_MS = 900;
const BREATH_MS = 140;

const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());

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
  // Portugal sounds quite different from what the cards teach.
  pt: /^(?:pt|por)(?:[-_](?:br|bra))?$/,
};
const EXACT_REGION: Record<SpeechLang, RegExp> = {
  fr: /^(?:fr|fra)[-_](?:fr|fra)$/,
  es: /^(?:es|spa)[-_](?:es|esp)$/,
  en: /^(?:en|eng)[-_](?:gb|gbr)$/,
  pt: /^(?:pt|por)[-_](?:br|bra)$/,
};
/** Where British English is not installed. */
const AMERICAN = /^(?:en|eng)[-_](?:us|usa)$/;
const NETWORK_NAME = /natural|online|google|premium|enhanced/i;

/**
 * Best voice for a language, or undefined. fr-FR / es-ES / en-GB / pt-BR first, then neural or network
 * voices (Natural, Online, Google, Premium, Enhanced), then local ones.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: SpeechLang): V | undefined {
  const code = (v: V) => (v.lang ?? "").toLowerCase();
  const score = (v: V) =>
    Number(EXACT_REGION[lang].test(code(v))) * 8 + Number(AMERICAN.test(code(v))) * 4 + Number(NETWORK_NAME.test(v.name ?? "")) * 2 + Number(!!v.localService);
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
  req: Required<Pick<SpeakRequest, "lang" | "kind" | "rate">> & { src: string; text: string } & SpeakOptions,
  parts: string[],
) => Outcome | Promise<Outcome>;

let current: { stop(): void } | null = null;
let generation = 0;

/** Run at the requested moment: right here (inside the click) when it is now or already past. */
function atMoment(at: number | undefined, run: () => void): void {
  const wait = (at ?? 0) - now();
  if (wait > 8) setTimeout(run, wait);
  else run();
}

interface FileOptions {
  at?: number;
  onStart?: () => void;
  /** Runs when the file could not be played. */
  onFail?: () => void;
}

/**
 * Play one audio file. Resolves "played" when it ended or was stopped by the next request,
 * "skip" when it could not start (the next source takes over).
 */
function playFile(src: string, options: FileOptions = {}): Outcome | Promise<Outcome> {
  if (!clipsAudible()) return typeof Audio === "undefined" ? "skip" : playElement(src, options);
  const mine = generation;
  const word = playWord(src, { at: options.at, onStart: options.onStart });
  current = word;
  return word.done.then((result) => {
    if (result === "played" || mine !== generation) return "played";
    // Not loaded or not decodable here: the plain element may still manage.
    return typeof Audio === "undefined" ? "skip" : playElement(src, options);
  });
}

/** The same with an <audio> element: old iPhones, and whatever Web Audio cannot decode. */
function playElement(src: string, { at, onStart, onFail }: FileOptions): Promise<Outcome> {
  return new Promise<Outcome>((resolve) => {
    const fail = (): Outcome => {
      onFail?.();
      return "skip";
    };
    try {
      const audio = new Audio(src);
      const mine = { stop: () => audio.pause() };
      current = mine;
      let started = false;
      audio.onplaying = () => {
        if (!started) onStart?.();
        started = true;
      };
      audio.onended = () => resolve("played");
      // Stopped by the next request: whoever waits for us is done.
      audio.onpause = () => {
        if (current !== mine) resolve("played");
      };
      audio.onerror = () => resolve(started ? "played" : fail());
      atMoment(at, () => {
        if (current !== mine) return resolve("played");
        // A rejected play() (autoplay policy, bad file) falls through to the next source.
        audio.play().catch(() => resolve(current === mine ? fail() : "played"));
      });
    } catch {
      resolve(fail());
    }
  });
}

/** A native recording says one bare word, or the expression it is named after: never without its article. */
const recordingSource: Source = (req) => (recordingServes(req) ? playFile(req.src, req) : "skip");

/** Last resort when no voice exists: the recording of the headword, even without its article. */
const looseRecordingSource: Source = (req) =>
  recordingExists(req) && req.src.startsWith(RECORDING_ORIGIN) ? playFile(req.src, req) : "skip";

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
 * The server neural voice, started right here, inside the click (gesture-safe). Any failure
 * (404 not configured, 429, 502, offline) goes to the next source.
 */
const serverSource: Source = (req, parts) => {
  if (serverVoice === "off" || req.lang !== "fr") return "skip";
  const url = serverVoiceUrl(req, parts);
  if (!url) return "skip";
  return playFile(url, {
    at: req.at,
    onStart: req.onStart,
    // A 404 means "not configured": find out once, so the next clicks skip this source at once.
    onFail: () => {
      if (serverVoice === "unknown") probeServerVoice();
    },
  });
};

/** Strict browser voice: only ever speaks with an installed voice that matches the language. */
const browserVoiceSource: Source = (req, parts) => {
  const synth = synthesis();
  if (!synth) return "no-voice";
  const run = (): Outcome | Promise<Outcome> => {
    const voice = pickVoice(voiceCache, req.lang);
    if (!voice) return "no-voice";
    return speakParts(synth, voice, parts, req);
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

/**
 * What the device voice is saying and when that is over. (Held here also because Chrome forgets an
 * utterance nobody holds, and its "end" never comes.)
 */
let uttering: { utterance: SpeechSynthesisUtterance; of: number; over: Promise<void> } | null = null;

const rest = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function speakParts(
  synth: SpeechSynthesis,
  voice: SpeechSynthesisVoice,
  parts: string[],
  { rate, at, auto, onStart }: { rate: number } & SpeakOptions,
): Promise<Outcome> {
  let unduck: () => void = () => undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const mine = generation;
  return new Promise<Outcome>((resolve) => {
    try {
      let index = 0;
      const next = () => {
        if (mine !== generation) return resolve("played");
        const utterance = new SpeechSynthesisUtterance(parts[index]);
        let ended: () => void = () => undefined;
        uttering = { utterance, of: mine, over: new Promise((resolve) => (ended = resolve)) };
        utterance.voice = voice;
        utterance.lang = voice.lang;
        utterance.rate = rate;
        utterance.onstart = () => {
          if (index > 0 || mine !== generation) return;
          unduck = duckEffects();
          onStart?.();
        };
        utterance.onend = () => {
          ended();
          clearTimeout(watchdog);
          index += 1;
          if (index < parts.length) setTimeout(next, PAUSE_BETWEEN_PARTS_MS);
          else resolve("played");
        };
        utterance.onerror = (event) => {
          ended();
          const error = (event as SpeechSynthesisErrorEvent).error;
          if (error === "canceled" || error === "interrupted") resolve("played");
          else if (error === "language-unavailable" || error === "voice-unavailable") resolve("no-voice");
          else resolve("blocked");
        };
        synth.speak(utterance);
        // Some engines never report the end: whoever waits is let go after a generous time.
        clearTimeout(watchdog);
        watchdog = setTimeout(() => resolve("played"), 6000 + (parts[index].length * 160) / rate);
      };
      /** Whoever still speaks is stopped, and then a moment of rest: spoken straight after cancel(), the first syllable is lost. */
      const begin = () => {
        if (mine !== generation) return resolve("played");
        const busy = synth.speaking || synth.pending;
        if (busy) synth.cancel();
        atMoment(Math.max(at ?? 0, busy ? now() + AFTER_CANCEL_MS : 0), next);
      };
      // Moving on does not cut a word: it may finish, within reason, and the next one waits its turn.
      if (auto && uttering && synth.speaking) void Promise.race([uttering.over.then(() => rest(BREATH_MS)), rest(FINISH_MS)]).then(begin);
      else begin();
    } catch {
      resolve("blocked");
    }
  }).finally(() => {
    clearTimeout(watchdog);
    unduck();
    if (uttering?.of === mine) uttering = null;
  });
}

/**
 * iPhones and iPads let a page talk by itself (the word after an answer) only once it has spoken
 * inside a tap. An empty text counts and says nothing; its "end" tells that it was accepted.
 */
export function openVoice(): void {
  const synth = synthesis();
  // Only they have navigator.standalone; other browsers need nothing of the kind.
  if (!synth || !("standalone" in navigator)) return;
  const types = ["click", "touchend", "keydown"] as const;
  const open = () => {
    if (synth.speaking || synth.pending) return;
    const silence = new SpeechSynthesisUtterance("");
    silence.onend = () => types.forEach((type) => window.removeEventListener(type, open, true));
    synth.speak(silence);
  };
  for (const type of types) window.addEventListener(type, open, { capture: true, passive: true });
}

/** Stop whatever is being said (leaving a page, closing a reading). */
export function stopSpeaking(): void {
  generation += 1;
  current?.stop();
  current = null;
  const synth = synthesis();
  if (uttering && synth && (synth.speaking || synth.pending)) synth.cancel();
}

/** Fetch what will be said next, so that it starts at once. Only what `speak` would play from a file. */
export function prepare(requests: readonly SpeakRequest[]): void {
  preloadWords(
    requests.map((request) => {
      const kind = request.kind ?? "word";
      const choice = voiceSource(request, { azure: serverVoice === "on" });
      if (choice === "recording") return request.src ?? "";
      if (choice !== "azure") return "";
      const parts = normaliseSpoken(request.text, request.lang, { sentence: kind === "sentence" });
      return parts.length > 0 ? serverVoiceUrl({ text: request.text, lang: request.lang, kind }, parts) : "";
    }),
  );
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
  let at = request.at;
  const left = wordEndsAt() - now();
  // Moving on does not cut a word that is nearly done: the next one waits its turn.
  if (request.auto && current && left > 0 && left < FINISH_MS) at = Math.max(at ?? 0, wordEndsAt() + BREATH_MS);
  else current?.stop();
  current = null;

  const req = { lang: request.lang, kind, rate: request.rate ?? 0.92, src: request.src ?? "", text: request.text, at, auto: request.auto, onStart: request.onStart };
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
export function speakText(
  text: string,
  lang: SpeechLang,
  rate = 0.92,
  kind: "word" | "sentence" = "word",
  options: SpeakOptions = {},
): Promise<SpeakResult> {
  return speak({ text, lang, rate, kind, ...options });
}

/** Play the recording of a word; falls back to a checked browser voice. */
export function play(
  src: string,
  fallbackText: string,
  lang: SpeechLang,
  kind: "word" | "sentence" = "word",
  options: SpeakOptions = {},
): Promise<SpeakResult> {
  return speak({ text: fallbackText, lang, src, kind, ...options });
}

// Start loading the voice list as soon as the page runs, so the first click can speak synchronously.
// Also find out (once per session) whether the server has a neural voice, so that without one
// the very first click already goes straight to the browser voice.
if (typeof window !== "undefined") {
  primeVoices();
  openVoice();
  // Signed-out pages play nothing and would only get a 401.
  if (typeof document === "undefined" || document.body?.dataset?.uid) probeServerVoice();
}
