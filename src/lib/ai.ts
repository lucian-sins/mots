/**
 * Optional AI helpers (free tiers). Gemini is used when GEMINI_API_KEY is set,
 * Groq (OpenAI-compatible) when GROQ_API_KEY is set. Without keys every
 * function returns null and the app relies on Wiktionary and Tatoeba.
 *
 * Only words are ever sent — never names, emails or chat messages.
 */

import { bumpCounter, cacheGet, cacheSet } from "./cache";
import { foldForSearch } from "./fold";
import { LANG_NAMES, type LearntLang } from "./lang";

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

const BRAZILIAN = "Write the Portuguese of Brazil as people speak and write it today (você, a gente, estou fazendo), never that of Portugal.";

export function wordPrompt(fr: string, es: string, other: OtherLang = "es", learnt: LearntLang = "fr"): string {
  const L = LANG_NAMES[other];
  if (learnt === "en") {
    return [
      `You help ${L} speakers learn English vocabulary. Use British English.`,
      `English word or phrase: "${fr}". ${L} meaning: "${es}".`,
      "Answer ONLY with JSON with these keys:",
      '{"plural": English plural if it is a noun with an irregular one, else "",',
      '"pos": "noun"|"verb"|"adj"|"adv"|"phrase"|"other",',
      '"example_fr": one natural English sentence of at most 12 words, level A2-B1, that contains the word exactly,',
      `"example_es": its ${L} translation}`,
    ].join("\n");
  }
  if (learnt === "pt") {
    return [
      `You help ${L} speakers learn Brazilian Portuguese vocabulary. ${BRAZILIAN}`,
      `Portuguese word or phrase: "${fr}". ${L} meaning: "${es}".`,
      "Answer ONLY with JSON with these keys:",
      '{"gender":"m"|"f"|"" (Portuguese grammatical gender, "" if not a noun),',
      '"fem_form": feminine form if it is an adjective or person noun with one, else "",',
      '"plural": Portuguese plural if it is a noun, else "",',
      '"pos": "noun"|"verb"|"adj"|"adv"|"phrase"|"other",',
      '"example_fr": one natural Brazilian sentence of at most 12 words, level A2-B1, that contains the word exactly and, for nouns, shows its article (o/a/um/uma),',
      `"example_es": its ${L} translation}`,
    ].join("\n");
  }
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
export async function enrichWithAi(fr: string, es: string, other: OtherLang = "es", learnt: LearntLang = "fr"): Promise<WordEnrichment | null> {
  const json = await ask(wordPrompt(fr, es, other, learnt));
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

export const READING_FOCI = ["mix", "present", "passe-compose", "imparfait", "futur", "conditionnel", "imperatif"] as const;
export type ReadingFocus = (typeof READING_FOCI)[number];
export const READING_LEVELS = ["A1", "A2", "B1"] as const;
export type ReadingLevel = (typeof READING_LEVELS)[number];

const FOCUS_TEXT: Record<ReadingFocus, string> = {
  mix: "Use a natural mix of tenses (present, passé composé, imparfait, futur proche or futur simple).",
  present: "Write mainly in the présent de l'indicatif.",
  "passe-compose": "Write mainly in the passé composé (use the imparfait only where it is really needed for the scene).",
  imparfait: "Write mainly in the imparfait (describing habits and scenes in the past).",
  futur: "Write mainly in the futur simple.",
  conditionnel: "Write mainly in the conditionnel présent (wishes, polite requests, hypotheses with si + imparfait).",
  imperatif: "Write mainly with the impératif (instructions, advice, a recipe or a set of directions).",
};

/** The same choices for a text in English. */
const FOCUS_ENGLISH: Record<ReadingFocus, string> = {
  mix: "Use a natural mix of tenses (present simple and continuous, past simple, present perfect, going to or will).",
  present: "Write mainly in the present simple and the present continuous.",
  "passe-compose": "Write mainly in the past simple.",
  imparfait: "Write mainly with the past continuous and used to (describing habits and scenes in the past).",
  futur: "Write mainly about the future with will and going to.",
  conditionnel: "Write mainly with would and could (wishes, polite requests, hypotheses with if + past simple).",
  imperatif: "Write mainly with the imperative (instructions, advice, a recipe or a set of directions).",
};

/** …and in Portuguese. */
const FOCUS_PORTUGUESE: Record<ReadingFocus, string> = {
  mix: "Use a natural mix of tenses (presente, pretérito perfeito, pretérito imperfeito, ir + infinitive for the future).",
  present: "Write mainly in the presente do indicativo, and with estar + gerúndio for what is going on.",
  "passe-compose": "Write mainly in the pretérito perfeito (use the imperfeito only where it is really needed for the scene).",
  imparfait: "Write mainly in the pretérito imperfeito (describing habits and scenes in the past).",
  futur: "Write mainly about the future, with ir + infinitive (vou viajar) and now and then the futuro do presente.",
  conditionnel: "Write mainly in the futuro do pretérito (gostaria, seria: wishes, polite requests, hypotheses with se + imperfeito do subjuntivo).",
  imperatif: "Write mainly with the imperative that goes with você (instructions, advice, a recipe or a set of directions).",
};

/** What a text in each language has to be like. */
const TEXTS: Record<LearntLang, { name: string; focus: Record<ReadingFocus, string>; right: string; untitled: string }> = {
  fr: { name: "French", focus: FOCUS_TEXT, right: "French grammar, spelling, accents, agreement and elision must be perfect.", untitled: "Lecture" },
  en: { name: "English", focus: FOCUS_ENGLISH, right: "Write British English. Grammar, spelling and punctuation must be perfect.", untitled: "A short story" },
  pt: { name: "Portuguese", focus: FOCUS_PORTUGUESE, right: `${BRAZILIAN} Grammar, spelling, accents and agreement must be perfect.`, untitled: "Uma leitura" },
};

/** A deck word the model says it used: the base word as given and the form found in the text. */
export interface UsedWord {
  word: string;
  form: string;
}

export interface ReadingRequest {
  /** Deck words the learner has studied (bare words of the language being learnt). */
  known: string[];
  /** Deck words not studied yet, introduced once each. */
  fresh: string[];
  other?: OtherLang;
  learnt?: LearntLang;
  focus?: ReadingFocus;
  level?: ReadingLevel;
}

export interface GeneratedReading extends Reading {
  /** Already validated against the pool and the text (see `validateUsed`). */
  used: UsedWord[];
}

export function readingPrompt(req: ReadingRequest): string {
  const other = req.other ?? "es";
  const english = req.learnt === "en";
  const { name: text, focus: tenses, right } = TEXTS[req.learnt ?? "fr"];
  const level = req.level ?? "A2";
  const focus = req.focus ?? "mix";
  const L = LANG_NAMES[other];
  const known = req.known.slice(0, 40);
  const fresh = req.fresh.slice(0, 2);
  return [
    `Write a short ${text} text (5 to 7 sentences, level ${level} of the CEFR) for ${other === "en" ? "an" : "a"} ${L} speaker. Stick to the vocabulary and grammar of level ${level}.`,
    `Grammar focus: ${tenses[focus]}`,
    `Build the text around these words from the learner's deck: ${known.join(", ")}.`,
    english
      ? "Use as many of them as sound natural, in any form: conjugate verbs, put nouns in the plural when needed, and use articles freely."
      : "Use as many of them as sound natural, in any form: conjugate verbs, agree adjectives, put nouns in the plural when needed, and use articles freely.",
    fresh.length ? `Also introduce these new deck words once each: ${fresh.join(", ")}.` : "",
    right,
    `Answer ONLY with JSON: {"title": "short ${text} title", "sentences": [{"fr": "${text === "French" ? "..." : `the ${text} sentence`}", "es": "${L} translation"}], "used": [{"word": "the deck word exactly as given above", "form": "the form exactly as it appears in the ${text} text"}]}`,
    'List in "used" every deck word you used, once each.',
  ]
    .filter(Boolean)
    .join("\n");
}

/** True when `form` occurs in `text` as a whole word (folded); "l'ami" contains "ami". */
export function formInText(text: string, form: string): boolean {
  const f = foldForSearch(form);
  if (!f) return false;
  const escaped = f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(foldForSearch(text));
}

/**
 * Keep only entries whose `word` is in the pool (fold-insensitive) and whose `form` really occurs
 * in the text. `word` is replaced by the pool spelling. Anything else is dropped silently.
 */
export function validateUsed(raw: unknown, pool: string[], text: string): UsedWord[] {
  if (!Array.isArray(raw)) return [];
  const byFold = new Map(pool.map((w) => [foldForSearch(w), w]));
  const out: UsedWord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const entry = (item ?? {}) as Json;
    const word = byFold.get(foldForSearch(str(entry.word, 80)));
    const form = str(entry.form, 80);
    if (!word || !form || !formInText(text, form)) continue;
    const key = `${foldForSearch(word)}|${foldForSearch(form)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ word, form });
  }
  return out;
}

/** A short graded reading built from one deck's words (known first, a couple new). */
export async function generateReading(req: ReadingRequest): Promise<GeneratedReading | null> {
  const json = await ask(readingPrompt(req));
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
  const used = validateUsed(json.used, [...req.known, ...req.fresh], sentences.map((s) => s.fr).join(" "));
  return { title: str(json.title, 80) || TEXTS[req.learnt ?? "fr"].untitled, sentences, used };
}
