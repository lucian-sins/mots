import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getLiveGames } from "../../../lib/live-game";

export const prerender = false;

/** GET /api/live/ID: the game as this person may see it. GET /api/live/open: the open game of their classes. */
export const GET: APIRoute = async ({ locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const games = getLiveGames();
  if (params.id === "open") return json({ ok: true, id: (await games.openFor(email))?.id ?? "" });
  const state = await games.state(email, params.id ?? "");
  return state.ok ? json(state.value) : errorResponse(state.error, state.status);
};

/**
 * POST /api/live/ID (JSON). Students: { op: "join" }, { op: "answer", q, choice }.
 * The host: { op: "next" | "reveal" | "end", q }. Answers with the new state.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const id = params.id ?? "";
  const games = getLiveGames();
  const { data } = await readBody(request);
  const op = str(data.op);
  const result =
    op === "join"
      ? await games.join(email, id)
      : op === "answer"
        ? await games.answer(email, id, data.q, data.choice)
        : op === "next" || op === "reveal" || op === "end"
          ? await games.move(email, id, op, data.q)
          : null;
  if (!result) return errorResponse("Unknown operation.", 400);
  if (!result.ok) return errorResponse(result.error, result.status);
  const state = await games.state(email, id);
  return state.ok ? json(state.value) : errorResponse(state.error, state.status);
};
