/**
 * Optional AI helpers (free tiers). Gemini is used when GEMINI_API_KEY is set,
 * Groq (OpenAI-compatible) when GROQ_API_KEY is set. Without keys every
 * function returns null and the app relies on Wiktionary and Tatoeba.
 *
 * Only words are ever sent — never names, emails or chat messages.
 */

import { bumpCounter, cacheGet, cacheSet } from "./cache";
import { LANG_NAMES } from "./lang";

export interface WordEnrichment {
  gender: "" | "m" | "f";
  femForm: string;
  plural: string;
  pos: string;
  exampleFr: string;
  exampleEs: string;
  falseFriend: boolean;
  note: string;
}

export interface Reading {
  title: string;
  sentences: { fr: string; es: string }[];
}

type Json = Record<string, unknown>;

/** An env key, or "" when unset or still a "replace-me" placeholder in Vercel. */
export function envKey(name: "GEMINI_API_KEY" | "GROQ_API_KEY"): string {
  const value = process.env[name]?.trim() ?? "";
  return /^replace/i.test(value) ? "" : value;
}

export function aiAvailable(): boolean {
  return Boolean(envKey("GEMINI_API_KEY") || envKey("GROQ_API_KEY"));
}

/** Per-user daily cap for on-demand AI actions ("another sentence", readings). */
export const AI_DAILY_LIMIT_PER_USER = 25;

export async function underDailyLimit(userId: string): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const count = await bumpCounter(`ai-count:${userId}:${day}`, 2 * 86_400);
  return count <= AI_DAILY_LIMIT_PER_USER;
}

function extractJson(text: string): Json | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Json;
  } catch {
    return null;
  }
}

/** Log why a provider refused: status and the provider's short error text (never the key or the prompt). */
async function logAiFailure(provider: string, model: string, response: Response, started: number): Promise<void> {
  let detail = "";
  try {
    const body = (await response.json()) as { error?: { status?: string; message?: string } };
    detail = `${body.error?.status ?? ""} ${body.error?.message ?? ""}`.trim().slice(0, 200);
  } catch {
    detail = "";
  }
  const took = started ? ` after ${Date.now() - started} ms` : "";
  console.warn(`ai: ${provider} ${model} answered HTTP ${response.status}${took}${detail ? `: ${detail}` : ""}`);
}

/** How long to wait for Gemini: Flash models reason before answering, and a reading is long. */
export const GEMINI_TIMEOUT_MS = 40_000;
/** A small reasoning budget keeps Flash fast; models that refuse the setting are asked again without it. */
export const GEMINI_THINKING_BUDGET = 512;

export function geminiBody(prompt: string, withThinking: boolean): string {
  return JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.4,
      ...(withThinking ? { thinkingConfig: { thinkingBudget: GEMINI_THINKING_BUDGET } } : {}),
    },
  });
}

/**
 * Gemini first while it works, Groq otherwise. When Gemini answers 429 (quota or prepaid credit used up)
 * or 403 (billing/permission), it is skipped for GEMINI_PAUSE_S so requests go straight to Groq
 * instead of waiting on a failing call each time; it is tried again after the pause.
 */
export const GEMINI_PAUSE_S = 60 * 60;
const GEMINI_PAUSE_KEY = "ai:gemini-paused";

async function pauseGemini(status: number): Promise<void> {
  console.warn(`ai: gemini paused for ${GEMINI_PAUSE_S / 60} min after HTTP ${status}; using Groq`);
  await cacheSet(GEMINI_PAUSE_KEY, { status }, GEMINI_PAUSE_S).catch(() => undefined);
}

async function geminiPaused(): Promise<boolean> {
  return (await cacheGet(GEMINI_PAUSE_KEY).catch(() => null)) !== null;
}

async function gemini(prompt: string): Promise<Json | null> {
  const key = envKey("GEMINI_API_KEY");
  if (!key) return null;
  if (await geminiPaused()) return null;
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const started = Date.now();
  const call = (withThinking: boolean) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: geminiBody(prompt, withThinking),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    });
  let response = await call(true);
  if (response.status === 400) {
    // Most likely the model does not accept the thinking setting: say why, then ask plainly.
    await logAiFailure("gemini", model, response, started);
    response = await call(false);
  }
  if (!response.ok) {
    await logAiFailure("gemini", model, response, started);
    if (response.status === 429 || response.status === 403) await pauseGemini(response.status);
    return null;
  }
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  };
  // Thought summaries (if a model sends them) are not the answer.
  const text =
    data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("") ?? "";
  const parsed = extractJson(text);
  if (!parsed) console.warn(`ai: gemini ${model} answered without usable JSON after ${Date.now() - started} ms (${text.length} chars)`);
  else console.info(`ai: gemini ${model} answered in ${Date.now() - started} ms`);
  return parsed;
}

/** Groq's current production model (the Llama ones were shut down on 2026-08-16); GROQ_MODEL overrides. */
export const GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b";

export function groqBody(prompt: string, model: string, lightReasoning: boolean): string {
  return JSON.stringify({
    model,
    temperature: 0.4,
    response_format: { type: "json_object" },
    // gpt-oss models reason first; "low" keeps answers fast. Models without the setting get a plain retry.
    ...(lightReasoning ? { reasoning_effort: "low" } : {}),
    messages: [{ role: "user", content: prompt }],
  });
}

async function groq(prompt: string): Promise<Json | null> {
  const key = envKey("GROQ_API_KEY");
  if (!key) return null;
  const model = process.env.GROQ_MODEL?.trim() || GROQ_DEFAULT_MODEL;
  const started = Date.now();
  const call = (lightReasoning: boolean) =>
    fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: groqBody(prompt, model, lightReasoning),
      signal: AbortSignal.timeout(30_000),
    });
  let response = await call(true);
  if (response.status === 400) {
    await logAiFailure("groq", model, response, started);
    response = await call(false);
  }
  if (!response.ok) {
    await logAiFailure("groq", model, response, started);
    return null;
  }
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const parsed = extractJson(data.choices?.[0]?.message?.content ?? "");
  if (parsed) console.info(`ai: groq ${model} answered in ${Date.now() - started} ms`);
  else console.warn(`ai: groq ${model} answered without usable JSON after ${Date.now() - started} ms`);
  return parsed;
}

async function ask(prompt: string): Promise<Json | null> {
  try {
    return (await gemini(prompt)) ?? (await groq(prompt));
  } catch (error) {
    console.warn(`ai: request failed (${error instanceof Error ? error.name : "error"})`);
    try {
      return await groq(prompt);
    } catch {
      return null;
    }
  }
}

const str = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** The deck's other language: Spanish (the stored default) or English. */
export type OtherLang = "es" | "en";

export function wordPrompt(fr: string, es: string, other: OtherLang = "es"): string {
  const L = LANG_NAMES[other];
  return [
    `You help ${L} speakers learn French vocabulary.`,
    `French word or phrase: "${fr}". ${L} meaning: "${es}".`,
    "Answer ONLY with JSON with these keys:",
    '{"gender":"m"|"f"|"" (French grammatical gender, "" if not a noun),',
    '"fem_form": feminine form if it is an adjective or person noun with one, else "",',
    '"plural": French plural if irregular or useful, else "",',
    '"pos": "noun"|"verb"|"adj"|"adv"|"phrase"|"other",',
    '"example_fr": one natural French sentence of at most 12 words, level A2-B1, that contains the word exactly and, for nouns, shows its article (le/la/un/une),',
    `"example_es": its ${L} translation,`,
    `"false_friend": true only if the French word looks like a ${L} word with a different meaning,`,
    `"note": if false_friend, one short ${L} sentence explaining the trap, else ""}`,
  ].join("\n");
}

/** Fill grammar gaps and an example sentence for one word. */
export async function enrichWithAi(fr: string, es: string, other: OtherLang = "es"): Promise<WordEnrichment | null> {
  const json = await ask(wordPrompt(fr, es, other));
  if (!json) return null;
  const gender = json.gender === "m" || json.gender === "f" ? json.gender : "";
  return {
    gender,
    femForm: str(json.fem_form, 80),
    plural: str(json.plural, 80),
    pos: str(json.pos, 20),
    exampleFr: str(json.example_fr, 200),
    exampleEs: str(json.example_es, 200),
    falseFriend: json.false_friend === true,
    note: str(json.note, 200),
  };
}

/** A short graded reading that reuses words the learner already knows. */
export async function generateReading(known: string[], fresh: string[], other: OtherLang = "es"): Promise<Reading | null> {
  const L = LANG_NAMES[other];
  const prompt = [
    `Write a short, simple French text (5 to 7 sentences, A2 level) for ${other === "en" ? "an" : "a"} ${L} speaker.`,
    `Use as many of these known words as natural: ${known.slice(0, 40).join(", ")}.`,
    fresh.length ? `Also introduce these new words once each: ${fresh.slice(0, 2).join(", ")}.` : "",
    `Answer ONLY with JSON: {"title": "short French title", "sentences": [{"fr": "...", "es": "${L} translation"}]}`,
  ].join("\n");
  const json = await ask(prompt);
  if (!json || !Array.isArray(json.sentences)) {
    if (json) console.warn(`ai: reading JSON without a sentences list (keys: ${Object.keys(json).slice(0, 6).join(", ")})`);
    return null;
  }
  const sentences = (json.sentences as unknown[])
    .map((s) => s as Json)
    .map((s) => ({ fr: str(s.fr, 300), es: str(s.es, 300) }))
    .filter((s) => s.fr && s.es)
    .slice(0, 10);
  if (sentences.length === 0) return null;
  return { title: str(json.title, 80) || "Lecture", sentences };
}
