/** Email validation (access-list emails are matched against the normalized form). */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trim and lowercase. Email addresses are stored and matched in this form. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.length > 3 && email.length <= 254 && EMAIL_RE.test(email);
}
