import type { APIRoute } from "astro";
import { copyStatus } from "../../lib/backup";

export const prerender = false;

const REMEMBER_MS = 30_000;
let last: { at: number; database: boolean; copy: "ok" | "late" | "none" | "off" } | null = null;

/**
 * Health probe for uptime monitoring (.github/workflows/uptime.yml), open to anybody.
 * 200 while the app and its database answer, 503 when the database does not.
 * `copy`: is there a recent copy of the database (lib/backup.ts)? "late" = none for two nights.
 */
export const GET: APIRoute = async () => {
  if (!last || Date.now() - last.at > REMEMBER_MS) {
    const status = await Promise.race([copyStatus(), new Promise<null>((resolve) => setTimeout(resolve, 5000, null))]).catch(() => null);
    last = {
      at: Date.now(),
      database: status !== null,
      copy: !status?.on ? "off" : status.late ? "late" : status.last ? "ok" : "none",
    };
  }
  return new Response(
    JSON.stringify({ ok: last.database, service: "mots", time: new Date().toISOString(), database: last.database, copy: last.copy }),
    {
      status: last.database ? 200 : 503,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
};
