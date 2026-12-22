/** Which chat messages get a spelling check, and the shape of the check request (shared by browser and server). */

import { chatLanguage } from "./french";

export const SPELL_MAX_TEXTS = 50;
export const SPELL_MAX_CHARS = 2000;

export interface SpellCandidate {
  id: string;
  userId: string;
  body: string;
  kind: "text" | "word" | "challenge";
}

/**
 * The messages to send for checking: ordinary text messages the chat treats as French (the language
 * guess, with "unsure → French"), not yet checked or waiting for an answer. Never the /reto command,
 * system posts, or messages in Spanish or English. At most `limit`, in order.
 */
export function messagesToCheck(messages: readonly SpellCandidate[], known: { has(id: string): boolean }, limit = SPELL_MAX_TEXTS): SpellCandidate[] {
  const out: SpellCandidate[] = [];
  for (const m of messages) {
    if (out.length >= limit) break;
    if (m.kind !== "text" || m.userId === "mots" || known.has(m.id)) continue;
    if (!m.body.trim() || m.body.length > SPELL_MAX_CHARS || /^\s*\/reto\b/i.test(m.body)) continue;
    if (chatLanguage(m.body) !== "fr") continue;
    out.push(m);
  }
  return out;
}

export type ParsedSpellRequest = { ok: true; texts: string[] } | { ok: false; error: string };

/** Validate the body of POST /api/chat/spell: { texts: string[] } with at most 50 texts of 2000 characters. */
export function parseSpellTexts(data: Record<string, unknown>): ParsedSpellRequest {
  const texts = data.texts;
  if (!Array.isArray(texts)) return { ok: false, error: "Send a list of texts." };
  if (texts.length > SPELL_MAX_TEXTS) return { ok: false, error: `At most ${SPELL_MAX_TEXTS} texts at a time.` };
  if (!texts.every((t): t is string => typeof t === "string")) return { ok: false, error: "Every text must be a string." };
  if (texts.some((t) => t.length > SPELL_MAX_CHARS)) return { ok: false, error: `Each text must be at most ${SPELL_MAX_CHARS} characters.` };
  return { ok: true, texts };
}
