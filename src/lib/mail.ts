/**
 * Outgoing email. Resend's REST API through plain fetch (no dependency); the rest of the app only
 * knows `mailConfigured()` and `sendMail()`, so the provider can be swapped here.
 * Never log recipients' links, bodies or tokens.
 */

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 8_000;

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

/** Send one email. Resolves true when the provider accepted it; never throws, never logs content. */
export async function sendMail(message: MailMessage, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const key = envValue("RESEND_API_KEY");
  const from = envValue("MAIL_FROM");
  if (!key || !from) return false;
  try {
    const response = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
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
