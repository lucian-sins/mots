import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../../lib/api";
import { getChat } from "../../../../lib/chat";

export const prerender = false;

/** GET /api/groups/[id]/messages?after=<iso> → { messages } (polled while the chat is open) */
export const GET: APIRoute = async ({ locals, params, url }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const result = await getChat().list(email, params.id ?? "", url.searchParams.get("after") ?? "");
  if (!result.ok) return errorResponse(result.error, result.status);
  return json({ messages: result.value });
};

/** POST /api/groups/[id]/messages { body } or { op: "delete", messageId } */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const chat = getChat();
  if (str(data.op) === "delete") {
    const result = await chat.remove(email, params.id ?? "", str(data.messageId));
    if (!result.ok) return errorResponse(result.error, result.status);
    return json({ ok: true });
  }
  const result = await chat.post(email, params.id ?? "", str(data.body));
  if (!result.ok) return errorResponse(result.error, result.status);
  return json({ message: result.value });
};
