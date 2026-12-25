/**
 * Outgoing email. Resend's REST API through plain fetch (no dependency); the rest of the app only
 * knows `mailConfigured()` and `sendMail()`, so the provider can be swapped here.
 * Never log recipients' links, bodies or tokens.
 */

const RESEND_URL = "https://api.resend.com/emails";
const RESEND_BATCH_URL = "https://api.resend.com/emails/batch";
const SEND_TIMEOUT_MS = 8_000;
/** Most emails the provider takes in one call. */
export const MAIL_BATCH = 100;

/** An env value, or "" when unset or still a "replace-me" placeholder (same rule as envKey in ai.ts). */
function envValue(name: "RESEND_API_KEY" | "MAIL_FROM"): string {
  const value = process.env[name]?.trim() ?? "";
  return /^replace/i.test(value) ? "" : value;
}

/** True only when both the provider key and the sender address are set for real. */
export function mailConfigured(): boolean {
  return Boolean(envValue("RESEND_API_KEY") && envValue("MAIL_FROM"));
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** `"Marta Ruiz (Mots)" <professor@mesmots.app>`: another name and mailbox on the domain that MAIL_FROM is verified for. */
export function senderAs(name: string, mailbox: string): string {
  const domain = /@([a-z0-9.-]+)>?\s*$/i.exec(envValue("MAIL_FROM"))?.[1] ?? "";
  // Nothing that could end the quoted name or start another header.
  const clean = name.replace(/[\u0000-\u001f\u007f"\\<>@,;:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return domain ? `"${clean ? `${clean} (Mots)` : "Mots"}" <${mailbox}@${domain}>` : "";
}

/**
 * The same sender, one separate email per person, so nobody sees another address. All of them go in one
 * call, accepted or refused together; `idempotencyKey` makes a repeated call harmless for a day.
 */
export async function sendMailBatch(
  from: string,
  messages: readonly MailMessage[],
  options: { replyTo?: string; idempotencyKey: string },
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const key = envValue("RESEND_API_KEY");
  if (!key || !from || messages.length === 0 || messages.length > MAIL_BATCH) return false;
  try {
    const response = await fetchImpl(RESEND_BATCH_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": options.idempotencyKey },
      body: JSON.stringify(
        messages.map(({ to, subject, text, html }) => ({ from, to: [to], subject, text, html, ...(options.replyTo ? { reply_to: options.replyTo } : {}) })),
      ),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) console.warn(`mail: provider answered ${response.status}`);
    return response.ok;
  } catch {
    console.warn("mail: send failed");
    return false;
  }
}

/**
 * Send one email. Resolves true when the provider accepted it; never throws, never logs content.
 * With an `idempotencyKey`, the same call made again within a day sends nothing more.
 */
export async function sendMail(message: MailMessage, fetchImpl: typeof fetch = fetch, idempotencyKey = ""): Promise<boolean> {
  const key = envValue("RESEND_API_KEY");
  const from = envValue("MAIL_FROM");
  if (!key || !from) return false;
  try {
    const response = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) console.warn(`mail: provider answered ${response.status}`);
    return response.ok;
  } catch {
    console.warn("mail: send failed");
    return false;
  }
}
