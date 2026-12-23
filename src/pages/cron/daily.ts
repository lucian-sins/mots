import type { APIRoute } from "astro";
import { json } from "../../lib/api";
import { bumpCounter } from "../../lib/cache";
import { sendDailyReminders } from "../../lib/notify";

export const prerender = false;

/**
 * GET /cron/daily, called by Vercel every hour (vercel.json: one entry per hour, each once a day, which is
 * what the free plan allows). It has no session, so it lives outside /api. Anybody may call it: it says
 * nothing, sends only what is due, once per person and day, and works at most once every ten minutes.
 * With CRON_SECRET set in the project, only Vercel can.
 */
export const GET: APIRoute = async ({ request }) => {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Forbidden." }, 403);
  if ((await bumpCounter(`cron:daily:${Math.floor(Date.now() / 600_000)}`, 1200)) === 1) await sendDailyReminders();
  return json({ ok: true });
};
