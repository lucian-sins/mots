import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../../lib/api";
import { parseBulkIds } from "../../../../lib/bulk";
import { getChat, toPublicMessage } from "../../../../lib/chat";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/** GET /api/groups/[id]/messages?after=<iso> → { messages } (polled while the chat is open) */
export const GET: APIRoute = async ({ locals, params, url }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  // The open chat polls every few seconds; 120 a minute leaves room for several tabs.
  const limited = await limitRoute(email, "chat-poll", 120);
  if (limited) return limited;
  const result = await getChat().list(email, params.id ?? "", url.searchParams.get("after") ?? "");
  if (!result.ok) return errorResponse(result.error, result.status);
  return json({ messages: result.value.map(toPublicMessage) });
};

/** POST /api/groups/[id]/messages { body } or { op: "delete", messageId } */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const chat = getChat();
  if (str(data.op) === "delete" && Array.isArray(data.messageIds)) {
    const parsed = parseBulkIds(data.messageIds);
    if (!parsed.ok) return errorResponse(parsed.error, parsed.status);
    const result = await chat.removeMany(email, params.id ?? "", parsed.ids);
    if (!result.ok) return errorResponse(result.error, result.status);
    return json(result.value);
  }
  if (str(data.op) === "delete") {
    const result = await chat.remove(email, params.id ?? "", str(data.messageId));
    if (!result.ok) return errorResponse(result.error, result.status);
    return json({ ok: true });
  }
  const result = await chat.post(email, params.id ?? "", str(data.body));
  if (!result.ok) return errorResponse(result.error, result.status);
  return json({ message: toPublicMessage(result.value) });
};
