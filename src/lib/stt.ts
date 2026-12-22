/**
 * Speech-to-text with Pronunciation Assessment (Azure AI Speech, short-audio REST). Server only.
 *
 * Why: webkitSpeechRecognition is unreliable on iPhone home-screen web apps. The browser records
 * 16 kHz mono WAV (see wav.ts), POSTs it here, and gets back what was said plus pronunciation
 * scores. The audio is held in memory for the one call to Azure and never stored or logged.
 *
 * Same key as the neural voice (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION). Without them, or over
 * the monthly seconds cap, or with the admin voice switch off, the route answers 404 and the
 * client uses the browser recognizer as before.
 *
 * Environment (names only): AZURE_STT_MONTHLY_SECONDS, optional, default 14400 (4 h) because the
 * free F0 tier includes 5 hours of speech-to-text per month.
 */

import type { Client } from "@libsql/client";
import { BodyTooLargeError, readCappedBytes } from "./api";
import { getAppSettings } from "./app-settings";
import { ensureSchema, getDb } from "./db";
import { rateKey } from "./schema";
import { ASSESS_MAX_SECONDS, type AssessResult } from "./speech-assess";
import { getStore, type AuthStore } from "./store";
import { isTtsConfigured, TtsError, type TtsDeps } from "./tts";
import { normaliseSpoken } from "./spoken";
import { wavSeconds } from "./wav";

export const STT_MAX_BYTES = 500_000;
export const STT_TIMEOUT_MS = 10_000;
export const STT_WINDOW_MS = 10 * 60 * 1000;
export const STT_MAX_PER_WINDOW = 40;
export const DEFAULT_STT_MONTHLY_SECONDS = 14_400;
const MAX_STT_MONTHLY_SECONDS = 17_000;
const MAX_REFERENCE_CHARS = 100;

type Env = Record<string, string | undefined>;

export function sttMonthlyCap(env: Env = process.env): number {
  const n = Number(env.AZURE_STT_MONTHLY_SECONDS);
  return Number.isInteger(n) && n >= 0 && n <= MAX_STT_MONTHLY_SECONDS ? n : DEFAULT_STT_MONTHLY_SECONDS;
}

function usageKey(nowMs: number): string {
  return `stt_secs:${new Date(nowMs).toISOString().slice(0, 7)}`;
}

export async function getSttUsage(client: Client, nowMs: number = Date.now()): Promise<number> {
  await ensureSchema(client);
  const result = await client.execute({ sql: "SELECT value FROM app_settings WHERE key = ?", args: [usageKey(nowMs)] });
  const used = Number(result.rows[0]?.value ?? 0);
  return Number.isFinite(used) && used > 0 ? used : 0;
}

async function addSttUsage(client: Client, seconds: number, nowMs: number): Promise<void> {
  await ensureSchema(client);
  await client.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, 'system')
          ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + ? AS TEXT),
            updated_at = excluded.updated_at`,
    args: [usageKey(nowMs), String(seconds), new Date(nowMs).toISOString(), seconds],
  });
}

let capLoggedFor = "";
function logCapOnce(nowMs: number): void {
  const month = new Date(nowMs).toISOString().slice(0, 7);
  if (capLoggedFor === month) return;
  capLoggedFor = month;
  console.warn("stt: monthly seconds cap reached, the browser recognizer takes over until next month");
}

/** The French text to compare with: cleaned like the voice text, one form, short. "" when nothing is left. */
export function referenceText(raw: string): string {
  return (normaliseSpoken(raw.slice(0, 400), "fr")[0] ?? "").slice(0, MAX_REFERENCE_CHARS);
}

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : null;

/** Azure's detailed JSON → our result. Anything not recognised is an empty result, not an error. */
export function parseAssessment(body: unknown): AssessResult {
  const empty: AssessResult = { text: "", alternatives: [], accuracy: null, fluency: null, completeness: null, words: [] };
  if (!body || typeof body !== "object") return empty;
  const data = body as Record<string, unknown>;
  if (data.RecognitionStatus !== "Success") return empty;
  const best = Array.isArray(data.NBest) ? (data.NBest[0] as Record<string, unknown> | undefined) : undefined;
  if (!best) return empty;
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");
  const text = str(best.Display) || str(data.DisplayText);
  const words = (Array.isArray(best.Words) ? best.Words : []).slice(0, 20).map((w: Record<string, unknown>) => ({
    word: str(w.Word),
    accuracy: num(w.AccuracyScore) ?? 0,
    error: str(w.ErrorType) || "None",
  }));
  return {
    text,
    alternatives: [str(best.Lexical)].filter((a) => a && a !== text),
    accuracy: num(best.AccuracyScore),
    fluency: num(best.FluencyScore),
    completeness: num(best.CompletenessScore),
    words,
  };
}

export interface SttDeps extends TtsDeps {}

/** One call to Azure. The audio and the key stay in this function. */
export async function assessAudio(wav: Uint8Array, reference: string, deps: SttDeps = {}): Promise<AssessResult> {
  const env = deps.env ?? process.env;
  if (!isTtsConfigured(env)) throw new TtsError("not-configured", "Voice service is not configured.");
  const doFetch = deps.fetch ?? ((input: string, init: RequestInit) => fetch(input, init));
  const region = (env.AZURE_SPEECH_REGION ?? "").trim().toLowerCase();
  const url = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=fr-FR&format=detailed`;
  const assessment = Buffer.from(
    JSON.stringify({ ReferenceText: reference, GradingSystem: "HundredMark", Granularity: "Word", Dimension: "Comprehensive", EnableMiscue: true }),
  ).toString("base64");
  let response: Response;
  try {
    response = await doFetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": (env.AZURE_SPEECH_KEY ?? "").trim(),
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        Accept: "application/json",
        "Pronunciation-Assessment": assessment,
        "User-Agent": "mots-stt",
      },
      body: wav as BodyInit,
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
    });
  } catch {
    throw new TtsError("upstream", "Voice service did not answer.");
  }
  if (!response.ok) throw new TtsError("upstream", `Voice service error (HTTP ${response.status}).`, response.status);
  try {
    return parseAssessment(await response.json());
  } catch {
    throw new TtsError("upstream", "Voice service sent an unreadable answer.");
  }
}

function jsonResponse(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function takeSlot(store: AuthStore, userId: string, nowMs: number): Promise<boolean> {
  const start = Math.floor(nowMs / STT_WINDOW_MS) * STT_WINDOW_MS;
  const key = `stt-assess|${rateKey(userId, start)}`;
  const used = await store.incrementLoginAttempts(key, Math.ceil((start + STT_WINDOW_MS) / 1000) + 60);
  return used <= STT_MAX_PER_WINDOW;
}

/**
 * The route's logic.
 *   GET  ?probe=1                 -> 204 usable, 404 not configured / switched off / over the cap
 *   POST ?ref=<french text>  body = 16 kHz mono 16-bit WAV (≤ 500 KB, ≤ 6 s)
 *        -> 200 { text, alternatives, accuracy, fluency, completeness, words }
 * 400 bad audio or reference, 404 unavailable, 413 too big, 429 rate limit or cap, 502 Azure failed.
 */
export async function handleAssessRequest(request: Request, userId: string, deps: SttDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const client = deps.client ?? getDb();
  const nowMs = deps.now?.() ?? Date.now();
  const unavailable = () => jsonResponse({ error: "Voice service is not configured." }, 404);
  if (!isTtsConfigured(env)) return unavailable();
  if (!(await getAppSettings(client, nowMs)).ttsEnabled) return unavailable();
  const cap = sttMonthlyCap(env);
  const used = await getSttUsage(client, nowMs);

  const url = new URL(request.url);
  if (request.method === "GET") {
    if (!url.searchParams.get("probe")) return jsonResponse({ error: "Use POST." }, 405);
    return used < cap ? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }) : unavailable();
  }

  const reference = referenceText(url.searchParams.get("ref") ?? "");
  if (!reference) return jsonResponse({ error: "Nothing to compare with." }, 400);
  let wav: Uint8Array;
  try {
    wav = await readCappedBytes(request, STT_MAX_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return jsonResponse({ error: "Recording is too long." }, 413);
    return jsonResponse({ error: "Could not read the recording." }, 400);
  }
  const seconds = wavSeconds(wav);
  if (seconds === null || seconds > ASSESS_MAX_SECONDS) return jsonResponse({ error: "Unsupported recording." }, 400);
  const billed = Math.max(1, Math.ceil(seconds));
  if (used + billed > cap) {
    logCapOnce(nowMs);
    return jsonResponse({ error: "The monthly voice limit has been reached." }, 429);
  }
  if (!(await takeSlot(deps.store ?? getStore(), userId, nowMs))) {
    return jsonResponse({ error: "Too many recordings. Try again in a few minutes." }, 429);
  }
  try {
    const result = await assessAudio(wav, reference, deps);
    await addSttUsage(client, billed, nowMs);
    return jsonResponse(result, 200);
  } catch (error) {
    if (error instanceof TtsError) {
      if (error.code === "upstream") console.error("stt upstream failure", error.upstreamStatus ?? "no-status");
      return jsonResponse({ error: error.message }, error.code === "not-configured" ? 404 : 502);
    }
    console.error("assess route failed", error instanceof Error ? error.name : "unknown");
    return jsonResponse({ error: "Voice failed unexpectedly." }, 500);
  }
}
