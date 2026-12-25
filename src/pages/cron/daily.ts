import type { APIRoute } from "astro";
import { json } from "../../lib/api";
import { nightlyCopy } from "../../lib/backup";
import { bumpCounter } from "../../lib/cache";
import { sendDailyReminders } from "../../lib/notify";
import { reportProblem } from "../../lib/problems";

export const prerender = false;

/**
 * GET /cron/daily, called by Vercel every hour (vercel.json: one entry per hour, each once a day, which is
 * what the free plan allows). It has no session, so it lives outside /api. Anybody may call it: it says
 * nothing, sends only what is due, once per person and day, makes one copy of the database a night, and
 * works at most once every ten minutes. With CRON_SECRET set in the project, only Vercel can.
 */
export const GET: APIRoute = async ({ request }) => {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Forbidden." }, 403);
  if ((await bumpCounter(`cron:daily:${Math.floor(Date.now() / 600_000)}`, 1200)) === 1) {
    // One failing does not stop the other.
    for (const job of await Promise.allSettled([sendDailyReminders(), nightlyCopy()])) {
      if (job.status === "rejected") await reportProblem({ source: "server", place: "GET /cron/daily", error: job.reason });
    }
  }
  return json({ ok: true });
};
