import type { APIRoute } from "astro";
import { errorResponse, readBody, str } from "../../../lib/api";
import { done, failed } from "../../../lib/forms";
import { getReadings } from "../../../lib/readings";

export const prerender = false;

/**
 * POST /api/readings/[id]  { op: "save" | "unsave" | "delete" }  (form or JSON; session + origin checked
 * by the middleware). Only the learner's own readings; another id answers 404.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data, isJson } = await readBody(request);
  const id = String(params.id ?? "").slice(0, 64);
  const op = str(data.op);
  const readings = getReadings();
  if (op === "save" || op === "unsave") {
    const ok = await readings.setSaved(email, id, op === "save");
    return ok ? done(isJson, "/app/read", op === "save" ? "reading-saved" : "reading-unsaved") : failed(isJson, "/app/read", "Reading not found.", 404);
  }
  if (op === "delete") {
    const ok = await readings.remove(email, id);
    return ok ? done(isJson, "/app/read", "reading-deleted") : failed(isJson, "/app/read", "Reading not found.", 404);
  }
  return failed(isJson, "/app/read", "Unknown operation.", 400);
};
