import type { APIRoute } from "astro";
import { exportAccount } from "../../../lib/account";
import { errorResponse } from "../../../lib/api";
import { getDb } from "../../../lib/db";
import { limitRoute } from "../../../lib/request-limit";

export const prerender = false;

/** GET /api/account/export: everything Mots keeps about the signed-in person, as one JSON download. */
export const GET: APIRoute = async ({ locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "account-export", 5);
  if (limited) return limited;
  const now = new Date();
  const parts = exportAccount(getDb(), email, now);
  const encoder = new TextEncoder();
  // Sent as it is read: a long history is larger than one buffered response may be.
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await parts.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    async cancel() {
      await parts.return(undefined);
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mots-${now.toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
};
