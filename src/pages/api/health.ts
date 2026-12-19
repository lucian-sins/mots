import type { APIRoute } from "astro";

export const prerender = false;

/** Health probe for uptime monitoring. */
export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({ ok: true, service: "mots", time: new Date().toISOString() }),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
