/**
 * Server neural voice (Azure AI Speech, REST). Server only: it reads the key from the environment.
 *
 * The audio for a text is generated once, stored in the `audio_cache` table and served from our
 * own origin (`GET /api/audio`), so the CSP does not change and the service worker can keep it.
 * Without AZURE_SPEECH_KEY / AZURE_SPEECH_REGION nothing here does anything: the route answers
 * 404 and the client falls back to the browser voice, exactly as before.
 *
 * Environment:
 *   AZURE_SPEECH_KEY, AZURE_SPEECH_REGION          required (e.g. "westeurope")
 *   AZURE_TTS_VOICE_FR, AZURE_TTS_VOICE_ES,
 *   AZURE_TTS_VOICE_EN, AZURE_TTS_VOICE_PT         optional (fr-FR-DeniseNeural, es-ES-ElviraNeural, en-GB-SoniaNeural,
 *                                                  pt-BR-FranciscaNeural)
 *
 * The key is never logged, never put in an error message and never sent anywhere but Azure.
 */

import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";
import { addTtsUsage, getAppSettings, getTtsUsage } from "./app-settings";
import { ensureSchema, getDb } from "./db";
import { rateKey } from "./schema";
import { getStore, type AuthStore } from "./store";
import { MAX_SERVER_TTS_CHARS, normaliseSpoken, spokenText, type SpeechLang } from "./spoken";

export type { SpeechLang } from "./spoken";

export const TTS_LANGS: readonly SpeechLang[] = ["fr", "es", "en", "pt"];
export const TTS_TIMEOUT_MS = 8000;
/** At most this many NEW syntheses per user per window; cache hits are free. */
export const TTS_WINDOW_MS = 10 * 60 * 1000;
export const TTS_MAX_NEW_PER_WINDOW = 60;
/** Raw text accepted by the route before it is even normalised. */
export const TTS_MAX_RAW_CHARS = 1000;
/** A sane upper bound for one short MP3 from Azure. */
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

export const TTS_OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3";
export const TTS_MIME = "audio/mpeg";

const LOCALE: Record<SpeechLang, string> = { fr: "fr-FR", es: "es-ES", en: "en-GB", pt: "pt-BR" };
const DEFAULT_VOICE: Record<SpeechLang, string> = {
  fr: "fr-FR-DeniseNeural",
  es: "es-ES-ElviraNeural",
  en: "en-GB-SoniaNeural",
  pt: "pt-BR-FranciscaNeural",
};
const VOICE_ENV: Record<SpeechLang, string> = {
  fr: "AZURE_TTS_VOICE_FR",
  es: "AZURE_TTS_VOICE_ES",
  en: "AZURE_TTS_VOICE_EN",
  pt: "AZURE_TTS_VOICE_PT",
};

type Env = Record<string, string | undefined>;
type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export type TtsErrorCode = "not-configured" | "bad-lang" | "nothing-to-say" | "too-long" | "rate-limited" | "quota" | "upstream";

export class TtsError extends Error {
  constructor(
    readonly code: TtsErrorCode,
    message: string,
    /** HTTP status Azure answered, when it did. Safe to log. */
    readonly upstreamStatus?: number,
  ) {
    super(message);
    this.name = "TtsError";
  }
}

export interface TtsDeps {
  env?: Env;
  fetch?: FetchLike;
  client?: Client;
  store?: AuthStore;
  now?: () => number;
}

export function isTtsLang(value: unknown): value is SpeechLang {
  return TTS_LANGS.includes(value as SpeechLang);
}

function region(env: Env): string {
  const value = (env.AZURE_SPEECH_REGION ?? "").trim();
  // The region becomes part of a host name: letters, digits and dashes only.
  return /^[a-z0-9-]{2,40}$/i.test(value) ? value.toLowerCase() : "";
}

/** True when both the key and a valid region are set. */
export function isTtsConfigured(env: Env = process.env): boolean {
  return (env.AZURE_SPEECH_KEY ?? "").trim() !== "" && region(env) !== "";
}

export function voiceFor(lang: SpeechLang, env: Env = process.env): string {
  const custom = (env[VOICE_ENV[lang]] ?? "").trim();
  return custom || DEFAULT_VOICE[lang];
}

export function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSsml(text: string, lang: SpeechLang, voice: string): string {
  const locale = LOCALE[lang];
  return (
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${locale}'>` +
    `<voice xml:lang='${locale}' name='${xmlEscape(voice)}'>${xmlEscape(text)}</voice>` +
    `</speak>`
  );
}

/** sha256 of `lang|voice|normalised text`: the primary key of `audio_cache`. */
export function audioHash(lang: SpeechLang, voice: string, text: string): string {
  return createHash("sha256").update(`${lang}|${voice}|${text}`).digest("hex");
}

export interface PreparedText {
  lang: SpeechLang;
  voice: string;
  /** The normalised text that is spoken and cached. */
  text: string;
  hash: string;
}

/**
 * Normalise with the same function the browser uses (`normaliseSpoken`), so the cache key does
 * not depend on who asks. Throws TtsError for an unsupported language, nothing speakable, or
 * more than 300 characters.
 */
export function prepareText(
  raw: string,
  lang: string,
  kind: "word" | "sentence" = "word",
  env: Env = process.env,
): PreparedText {
  if (!isTtsLang(lang)) throw new TtsError("bad-lang", "Unsupported language.");
  if (raw.length > TTS_MAX_RAW_CHARS) throw new TtsError("too-long", "Text is too long.");
  const sentence = kind === "sentence";
  const text = spokenText(normaliseSpoken(raw, lang, { sentence }), sentence);
  if (!text) throw new TtsError("nothing-to-say", "Nothing to say.");
  if (text.length > MAX_SERVER_TTS_CHARS) throw new TtsError("too-long", "Text is too long.");
  const voice = voiceFor(lang, env);
  return { lang, voice, text, hash: audioHash(lang, voice, text) };
}

/** Call Azure for already-prepared text. Returns MP3 bytes. */
async function synthesizePrepared(prepared: PreparedText, deps: TtsDeps): Promise<Uint8Array> {
  const env = deps.env ?? process.env;
  if (!isTtsConfigured(env)) throw new TtsError("not-configured", "Voice service is not configured.");
  const doFetch: FetchLike = deps.fetch ?? ((input, init) => fetch(input, init));
  const url = `https://${region(env)}.tts.speech.microsoft.com/cognitiveservices/v1`;

  let response: Response;
  try {
    response = await doFetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": (env.AZURE_SPEECH_KEY ?? "").trim(),
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": TTS_OUTPUT_FORMAT,
        "User-Agent": "mots-tts",
      },
      body: buildSsml(prepared.text, prepared.lang, prepared.voice),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });
  } catch {
    // Network failure or timeout. The original error is dropped: it could carry the request headers.
    throw new TtsError("upstream", "Voice service did not answer.");
  }
  if (!response.ok) {
    throw new TtsError("upstream", `Voice service error (HTTP ${response.status}).`, response.status);
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    throw new TtsError("upstream", "Voice service sent an unreadable answer.");
  }
  if (bytes.length === 0 || bytes.length > MAX_AUDIO_BYTES) {
    throw new TtsError("upstream", "Voice service sent an unexpected answer.");
  }
  return bytes;
}

/** Azure neural voice for `text`: normalised like the client does, MP3 bytes. */
export async function synthesize(
  text: string,
  lang: string,
  options: { kind?: "word" | "sentence" } & TtsDeps = {},
): Promise<Uint8Array> {
  const prepared = prepareText(text, lang, options.kind ?? "word", options.env ?? process.env);
  return synthesizePrepared(prepared, options);
}

function toBytes(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return null;
}

/** Syntheses running right now, by cache key: a second request for the same text waits for the first. */
const inFlight = new Map<string, Promise<AudioResult>>();

/** The month for which the "cap reached" line was already logged (once per month per server instance). */
let quotaLoggedFor = "";
function logQuotaOnce(nowMs: number): void {
  const month = new Date(nowMs).toISOString().slice(0, 7);
  if (quotaLoggedFor === month) return;
  quotaLoggedFor = month;
  console.warn("tts: monthly character cap reached, the browser voice takes over until next month");
}

/** Is there budget left this month (setting and usage)? Used by the probe so the client skips Azure at once. */
export async function hasTtsBudget(client: Client, nowMs: number = Date.now()): Promise<boolean> {
  const settings = await getAppSettings(client, nowMs);
  return (await getTtsUsage(client, nowMs)) < settings.ttsMonthlyChars;
}

export interface AudioResult {
  bytes: Uint8Array;
  mime: string;
  hash: string;
  /** True when it came from the database (no call to Azure). */
  cached: boolean;
}

/**
 * Cache lookup, then synthesis, then insert. `beforeSynthesis` runs only on a cache miss, right
 * before the call to Azure (the route uses it for the per-user rate limit); it may throw.
 */
export async function getOrCreateAudio(
  text: string,
  lang: string,
  options: { kind?: "word" | "sentence"; beforeSynthesis?: () => Promise<void> } & TtsDeps = {},
): Promise<AudioResult> {
  const env = options.env ?? process.env;
  const prepared = prepareText(text, lang, options.kind ?? "word", env);
  const client = options.client ?? getDb();
  await ensureSchema(client);

  const found = await client.execute({ sql: "SELECT mime, bytes FROM audio_cache WHERE hash = ?", args: [prepared.hash] });
  const row = found.rows[0];
  const stored = row ? toBytes(row.bytes) : null;
  if (row && stored && stored.length > 0) {
    return { bytes: stored, mime: String(row.mime), hash: prepared.hash, cached: true };
  }

  // The same text is already being made (a double click, two users): wait for it, no new slot, no new call.
  const running = inFlight.get(prepared.hash);
  if (running) {
    try {
      return await running;
    } catch (error) {
      // The first caller hit THEIR rate limit: that says nothing about this user, who tries for themselves.
      if (error instanceof TtsError && error.code === "rate-limited") return getOrCreateAudio(text, lang, options);
      throw error;
    }
  }

  // Registered before the first await, so a second request in the same moment finds it.
  const job = (async () => {
    await options.beforeSynthesis?.();
    return createAudio(prepared, client, options);
  })();
  inFlight.set(prepared.hash, job);
  try {
    return await job;
  } finally {
    inFlight.delete(prepared.hash);
  }
}

async function createAudio(prepared: PreparedText, client: Client, options: TtsDeps): Promise<AudioResult> {
  // A flight that just finished may have stored it while this request was looking.
  const found = await client.execute({ sql: "SELECT mime, bytes FROM audio_cache WHERE hash = ?", args: [prepared.hash] });
  const stored = found.rows[0] ? toBytes(found.rows[0].bytes) : null;
  if (found.rows[0] && stored && stored.length > 0) {
    return { bytes: stored, mime: String(found.rows[0].mime), hash: prepared.hash, cached: true };
  }
  // Monthly cap (admin setting): only NEW clips count, cache hits above are free. The counter is
  // read before and incremented after the call, so a burst may overshoot by a few clips; the
  // default 450k leaves 50k of margin under Azure's 500k free tier.
  const nowMs = options.now?.() ?? Date.now();
  const settings = await getAppSettings(client, nowMs);
  if ((await getTtsUsage(client, nowMs)) + prepared.text.length > settings.ttsMonthlyChars) {
    logQuotaOnce(nowMs);
    throw new TtsError("quota", "The monthly voice limit has been reached.");
  }
  const bytes = await synthesizePrepared(prepared, options);
  await addTtsUsage(client, prepared.text.length, nowMs);
  await client.execute({
    sql: `INSERT OR REPLACE INTO audio_cache (hash, lang, voice, text, mime, bytes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [prepared.hash, prepared.lang, prepared.voice, prepared.text, TTS_MIME, bytes, new Date().toISOString()],
  });
  return { bytes, mime: TTS_MIME, hash: prepared.hash, cached: false };
}

// ---------------------------------------------------------------------------
// Per-user rate limit (new syntheses only)
// ---------------------------------------------------------------------------

/**
 * Fixed 10-minute window per user, counted in the same shared counter table as the login
 * limiter (through the AuthStore), under a key that cannot collide with a login key.
 * Returns false when the user has used all their new syntheses for this window.
 */
export async function takeSynthesisSlot(store: AuthStore, userId: string, nowMs: number = Date.now()): Promise<boolean> {
  const start = Math.floor(nowMs / TTS_WINDOW_MS) * TTS_WINDOW_MS;
  const key = `tts-audio|${rateKey(userId, start)}`;
  // Take the slot first with one atomic increment, then compare: parallel requests cannot all pass a stale read.
  const used = await store.incrementLoginAttempts(key, Math.ceil((start + TTS_WINDOW_MS) / 1000) + 60);
  return used <= TTS_MAX_NEW_PER_WINDOW;
}

// ---------------------------------------------------------------------------
// GET /api/audio
// ---------------------------------------------------------------------------

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * The route's logic, kept out of the Astro file so it can be tested without a server.
 *   ?probe=1                      -> 204 when a voice is configured, 404 when not (no synthesis)
 *   ?lang=fr|es&text=…&kind=…     -> audio/mpeg, immutable
 * 400 bad language / nothing to say, 404 not configured, 413 too long, 429 rate limit, 502 Azure failed.
 */
export async function handleAudioRequest(params: URLSearchParams, userId: string, deps: TtsDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  if (!isTtsConfigured(env)) return jsonError("Voice service is not configured.", 404);
  // Switched off by an admin: same answer as "not configured", so the client uses the browser voice.
  if (!(await getAppSettings(deps.client ?? getDb(), deps.now?.())).ttsEnabled) {
    return jsonError("Voice service is not configured.", 404);
  }
  if (params.get("probe")) {
    // "Not configured" and "cap reached" look the same to the client: it uses the browser voice.
    if (!(await hasTtsBudget(deps.client ?? getDb(), deps.now?.()))) return jsonError("Voice service is not configured.", 404);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }

  const lang = params.get("lang") ?? "";
  // Only French is worth the free tier; the others use recordings or the browser voice.
  if (isTtsLang(lang) && lang !== "fr") return jsonError("The neural voice is only used for French.", 400);
  const kind = params.get("kind") === "sentence" ? "sentence" : "word";
  try {
    const store = deps.store ?? getStore();
    const audio = await getOrCreateAudio(params.get("text") ?? "", lang, {
      ...deps,
      kind,
      beforeSynthesis: async () => {
        if (!(await takeSynthesisSlot(store, userId, deps.now?.()))) {
          throw new TtsError("rate-limited", "Too many new voice clips. Try again in a few minutes.");
        }
      },
    });
    return new Response(audio.bytes as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": audio.mime,
        "Content-Length": String(audio.bytes.length),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    if (error instanceof TtsError) {
      if (error.code === "upstream") console.error("tts upstream failure", error.upstreamStatus ?? "no-status");
      const status = {
        "not-configured": 404,
        "bad-lang": 400,
        "nothing-to-say": 400,
        "too-long": 413,
        "rate-limited": 429,
        quota: 429,
        upstream: 502,
      }[error.code];
      return jsonError(error.message, status);
    }
    console.error("audio route failed", error instanceof Error ? error.name : "unknown");
    return jsonError("Voice failed unexpectedly.", 500);
  }
}
