/**
 * Real first and last name (users.first_name / last_name). Private: shown only to admins and to teachers
 * with powers in a group the person belongs to (as `fullName`); everyone else sees the nickname only.
 */

export const NAME_MAX = 40;

export const NAME_ERRORS = {
  required: "Enter your first and last name.",
  length: `First and last name must be 1–${NAME_MAX} characters.`,
  chars: "Names can only use letters, spaces, hyphens and apostrophes.",
} as const;

const NAME_CHARS = /^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u;

/** Normalised name (NFC, inner whitespace collapsed) or the error message. Control characters are refused. */
export function realNameProblem(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(raw)) return { ok: false, error: NAME_ERRORS.chars };
  const name = raw.normalize("NFC").replace(/ +/g, " ").trim();
  const length = [...name].length;
  if (length < 1 || length > NAME_MAX) return { ok: false, error: NAME_ERRORS.length };
  if (!NAME_CHARS.test(name)) return { ok: false, error: NAME_ERRORS.chars };
  return { ok: true, name };
}

/** "First Last", or "" when either part is missing. */
export function fullNameOf(first: unknown, last: unknown): string {
  const f = String(first ?? "").trim();
  const l = String(last ?? "").trim();
  return f && l ? `${f} ${l}` : f || l;
}

/** True when the user has no real name yet (UI shows a prompt; the app stays usable). */
export function needsRealName(user: { firstName?: string; lastName?: string } | null | undefined): boolean {
  return !user || !(user.firstName ?? "").trim() || !(user.lastName ?? "").trim();
}
