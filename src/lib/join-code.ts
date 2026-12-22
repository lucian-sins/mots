/**
 * Class join codes: 8 characters from an alphabet without look-alikes (no 0/O/1/I/L), shown as
 * XXXX-XXXX. Pure helpers, no database.
 */

export const JOIN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 8;
/** Cookie that carries the code from the join page through sign-in / registration. */
export const JOIN_COOKIE = "join_code";
export const JOIN_COOKIE_MAX_AGE_S = 60 * 60;

/** A fresh random code (rejection sampling, so every character is equally likely). */
export function generateJoinCode(): string {
  const limit = 256 - (256 % JOIN_ALPHABET.length);
  let out = "";
  while (out.length < JOIN_CODE_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    for (const byte of bytes) {
      if (byte >= limit) continue;
      out += JOIN_ALPHABET[byte % JOIN_ALPHABET.length];
      if (out.length === JOIN_CODE_LENGTH) break;
    }
  }
  return out;
}

/** The canonical code (upper case, no dash or spaces) or null when it cannot be a code. */
export function parseJoinCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  if (code.length !== JOIN_CODE_LENGTH) return null;
  for (const ch of code) if (!JOIN_ALPHABET.includes(ch)) return null;
  return code;
}

/** XXXX-XXXX for display. */
export function formatJoinCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
