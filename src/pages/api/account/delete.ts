import type { APIRoute } from "astro";
import { deleteAccount } from "../../../lib/account";
import { errorResponse, readBody } from "../../../lib/api";
import { SESSION_COOKIE } from "../../../lib/config";
import { getDb } from "../../../lib/db";
import { failed } from "../../../lib/forms";
import { getStore } from "../../../lib/store";

export const prerender = false;

/** POST /api/account/delete  { current } (form or JSON): deletes the signed-in person's account for good. */
export const POST: APIRoute = async ({ request, locals, cookies }) => {
  const user = locals.user;
  if (!user) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const outcome = await deleteAccount(getDb(), getStore(), {
    email: user.email,
    current: typeof data.current === "string" ? data.current : "",
    superuser: user.isSuperuser === true,
  });
  if (!outcome.ok) return failed(isJson, "/app/profile", outcome.error, outcome.status);
  cookies.delete(SESSION_COOKIE, { path: "/" });
  // As at sign-out: nothing of theirs stays on the device (see src/pages/logout.ts).
  return new Response(null, {
    status: 303,
    headers: { Location: "/login?deleted=1", "Clear-Site-Data": '"cache", "storage"' },
  });
};
