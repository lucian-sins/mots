/**
 * Recorded words, played whole and on time.
 *
 * A recording used to be opened at the moment it had to sound: it started when the network allowed
 * (0.05 to 1 s later), after up to 0.3 s of silence of its own, at whatever level the volunteer
 * recorded it (25 dB apart), and it was cut dead by whatever came next. Here a recording is
 * fetched ahead, decoded once, trimmed to the voice with soft ends and brought to one level, and
 * when it has to make room it fades out.
 *
 * Recordings come only from upload.wikimedia.org and neural clips from this server (/api/audio);
 * nothing else is ever fetched (the CSP allows nothing else either).
 */

import { type Playing, audioRate, audioReady, clipsAudible, duckEffects, playBuffer, speakAloud, wakeAudio } from "./audio-engine";
import { RECORDING_ORIGIN } from "./voice-source";

// ---------------------------------------------------------------------------
// Where the voice is (pure, unit-tested)
// ---------------------------------------------------------------------------

export interface Cut {
  /** Seconds. */
  from: number;
  to: number;
  /** Linear gain that brings the voice to the common level. */
  gain: number;
}

/** Level of the voice (RMS while it speaks), its highest peak, and the most a quiet clip is raised. */
const VOICE_DB = -19;
const PEAK_DB = -1.5;
const MAX_BOOST_DB = 18;
const MAX_CUT_DB = 16;
/** Kept before the first and after the last audible sound: soft consonants live there. */
const LEAD_S = 0.045;
const TAIL_S = 0.14;
/** Less silence than this at the start is not worth cutting. */
const WORTH_S = 0.06;

const db = (x: number) => 20 * Math.log10(x + 1e-7);

/** Find the voice in a recording: where to start, where to end and how loud to play it. */
export function trimWord(samples: Float32Array, rate: number): Cut {
  const seconds = samples.length / rate;
  const hop = Math.max(1, Math.round(rate * 0.005));
  const size = hop * 2;
  const frames: number[] = [];
  let peak = 0;
  for (let start = 0; start + hop <= samples.length; start += hop) {
    let sum = 0;
    const end = Math.min(samples.length, start + size);
    for (let i = start; i < end; i++) {
      const x = samples[i];
      sum += x * x;
      if (x > peak) peak = x;
      else if (-x > peak) peak = -x;
    }
    frames.push(db(Math.sqrt(sum / (end - start))));
  }
  const whole: Cut = { from: 0, to: seconds, gain: 1 };
  if (frames.length < 6 || peak < 0.001) return whole;
  const sorted = [...frames].sort((a, b) => a - b);
  const loud = sorted[Math.floor(sorted.length * 0.97)];
  const floor = sorted[Math.floor(sorted.length * 0.08)];
  // 34 dB under the vowels still catches an "f" or an "s"; the noise of the room stays outside.
  const threshold = Math.min(loud - 14, Math.max(loud - 34, floor + 9));
  const voiced = (i: number) => frames[i] > threshold;
  let first = frames.findIndex((_, i) => voiced(i) && voiced(Math.min(frames.length - 1, i + 1)));
  let last = frames.length - 1;
  while (last > 0 && !(voiced(last) && voiced(last - 1))) last -= 1;
  if (first < 0 || last <= first) return whole;
  // A click of the microphone well before the word is not the word.
  const gap = Math.round(0.12 / (hop / rate));
  for (let i = first; i < Math.min(last, first + Math.round(0.35 / (hop / rate))); i++) {
    if (voiced(i)) continue;
    let end = i;
    while (end < last && !voiced(end)) end += 1;
    if (end - i >= gap && i - first <= Math.round(0.04 / (hop / rate))) first = end;
    i = end;
  }
  let power = 0;
  let count = 0;
  for (let i = first; i <= last; i++) {
    if (frames[i] < loud - 20) continue;
    power += 10 ** (frames[i] / 10);
    count += 1;
  }
  const level = 10 * Math.log10(power / Math.max(1, count) + 1e-12);
  const boost = Math.min(MAX_BOOST_DB, PEAK_DB - db(peak), Math.max(-MAX_CUT_DB, VOICE_DB - level));
  const from = (first * hop) / rate - LEAD_S;
  return {
    from: from < WORTH_S ? 0 : from,
    to: Math.min(seconds, (last * hop + size) / rate + TAIL_S),
    gain: 10 ** (boost / 20),
  };
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export interface Clip extends Cut {
  buffer: AudioBuffer;
}

const MAX_CLIPS = 60;
const MAX_BYTES = 3_000_000;
const RETRY_MS = 20_000;
const clips = new Map<string, Promise<Clip | null>>();

/** Only the two places the app may read audio from. */
const allowed = (url: string) => url.startsWith(RECORDING_ORIGIN) || url.startsWith("/api/audio?");

async function decode(url: string, urgent: boolean): Promise<Clip | null> {
  const remote = url.startsWith(RECORDING_ORIGIN);
  const response = await fetch(url, {
    credentials: remote ? "omit" : "same-origin",
    mode: remote ? "cors" : "same-origin",
    priority: urgent ? "high" : "low",
  } as RequestInit);
  if (!response.ok || Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
  const data = await response.arrayBuffer();
  if (data.byteLength === 0 || data.byteLength > MAX_BYTES) return null;
  // An offline context decodes before the first tap, when a real one may not exist yet.
  const buffer = await new OfflineAudioContext(1, 1, audioRate()).decodeAudioData(data);
  if (buffer.duration < 0.03) return null;
  let mix = buffer.getChannelData(0);
  if (buffer.numberOfChannels > 1) {
    const right = buffer.getChannelData(1);
    mix = mix.map((x, i) => (x + right[i]) / 2);
  }
  return { buffer, ...trimWord(mix, buffer.sampleRate) };
}

/** The clip of a recording, fetched and prepared once. Null when it cannot be used. */
export function loadWord(url: string, urgent = true): Promise<Clip | null> {
  if (!allowed(url) || !clipsAudible()) return Promise.resolve(null);
  const known = clips.get(url);
  if (known) {
    // Most recently used last: the oldest one goes when there are too many.
    clips.delete(url);
    clips.set(url, known);
    return known;
  }
  const loading = decode(url, urgent)
    .catch(() => null)
    .then((clip) => {
      // A failure may be the network: forget it after a while so the next try is a real one.
      if (!clip) setTimeout(() => clips.get(url) === loading && clips.delete(url), RETRY_MS);
      return clip;
    });
  clips.set(url, loading);
  if (clips.size > MAX_CLIPS) clips.delete(clips.keys().next().value as string);
  return loading;
}

/** Have these recordings ready: nothing to wait for when the word is due. */
export function preloadWords(urls: readonly string[]): void {
  for (const url of urls) if (url) void loadWord(url, false);
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

export interface WordPlay {
  /** "played": it sounded (or was stopped). "failed": not available here, try another voice. */
  done: Promise<"played" | "failed">;
  stop(fadeMs?: number): void;
}

const within = <T>(promise: Promise<T>, ms: number, otherwise: T): Promise<T> =>
  Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(otherwise), ms))]);

/** This long before it begins a word is announced (audio-engine.ts): not with the chime of the answer, which the phone might swallow. */
const ANNOUNCE_MS = 150;

let endsAt = 0;

/** When the word that is being said ends (performance.now() milliseconds; 0 or the past: none). */
export const wordEndsAt = (): number => endsAt;

/**
 * Say a recording. `at` is the earliest moment for its first sound and `patience` how long to wait
 * for the network before giving up. Call it inside the tap: that is what allows sound on phones.
 */
export function playWord(url: string, options: { at?: number; patience?: number; onStart?: () => void } = {}): WordPlay {
  let stopped = false;
  let playing: Playing | null = null;
  let drop: () => void = () => undefined;
  const dropped = new Promise<void>((resolve) => (drop = resolve));
  let unduck: () => void = () => undefined;
  let announced = false;
  const announce = () => {
    announced = true;
    speakAloud(true);
  };
  let announcing: ReturnType<typeof setTimeout> | undefined;
  wakeAudio();
  const early = (options.at ?? 0) - performance.now() - ANNOUNCE_MS;
  if (early > 0) announcing = setTimeout(announce, early);
  else announce();
  const run = async (): Promise<"played" | "failed"> => {
    const ready = await Promise.race([Promise.all([within(loadWord(url), options.patience ?? 4000, null), audioReady(900)]), dropped]);
    if (stopped || !ready) return "played";
    const [clip, awake] = ready;
    if (!clip || !awake) return "failed";
    const at = Math.max(options.at ?? 0, performance.now());
    const seconds = clip.to - clip.from;
    playing = playBuffer(clip.buffer, {
      bus: "voice",
      at,
      from: clip.from,
      to: clip.to,
      gain: clip.gain,
      // A recording that starts on the voice itself only gets enough of a fade to avoid a click.
      fadeIn: clip.from > 0 ? 0.012 : 0.003,
      fadeOut: 0.07,
      onStart: () => {
        if (stopped) return;
        unduck = duckEffects();
        options.onStart?.();
      },
    });
    endsAt = at + seconds * 1000;
    return (await playing.done) || stopped ? "played" : "failed";
  };
  const done = run().finally(() => {
    unduck();
    clearTimeout(announcing);
    if (announced) speakAloud(false);
  });
  return {
    done,
    stop(fadeMs = 80) {
      if (stopped) return;
      stopped = true;
      drop();
      endsAt = Math.min(endsAt, performance.now() + fadeMs);
      playing?.stop(fadeMs);
    },
  };
}
