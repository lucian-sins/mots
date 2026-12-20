/** The admin paste box: parse pasted text into emails. Pure, so the island and the API share it. */

import { isEmail, normalizeEmail } from "./validate";

/** At most this many items per admin API call. */
export const MAX_ADMIN_ITEMS = 200;

export interface ParsedEmails {
  /** Valid, lowercase, first occurrence only. */
  valid: string[];
  invalid: { value: string; reason: "format" | "long" }[];
  /** Valid addresses that appeared again (not repeated in `valid`). */
  duplicates: string[];
}

/** Split pasted text on commas, semicolons, spaces and newlines; `<a@b.c>` brackets are dropped. */
export function parseEmailList(text: string): ParsedEmails {
  const result: ParsedEmails = { valid: [], invalid: [], duplicates: [] };
  const seen = new Set<string>();
  for (const part of text.split(/[\s,;]+/)) {
    const token = part.replace(/^[<"'(]+|[>"')]+$/g, "");
    if (!token) continue;
    const email = normalizeEmail(token);
    if (isEmail(email)) {
      if (seen.has(email)) {
        if (!result.duplicates.includes(email)) result.duplicates.push(email);
      } else {
        seen.add(email);
        result.valid.push(email);
      }
    } else {
      result.invalid.push({ value: token, reason: email.length > 254 ? "long" : "format" });
    }
  }
  return result;
}
