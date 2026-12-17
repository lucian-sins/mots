import type { APIRoute } from "astro";

export const prerender = false;

/** Health probe for Amplify monitoring. */
export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({ ok: true, service: "frenki-web", time: new Date().toISOString() }),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
