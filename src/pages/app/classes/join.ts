import type { APIRoute } from "astro";
import { readBody, seeOther } from "../../../lib/api";
import { normalizeClassCode } from "../../../lib/class-ui";
import { getDict } from "../../../i18n";

export const prerender = false;

/**
 * No-JS handler for the "Join a class" form. Validates the code, forwards the
 * Builder's JSON contract POST /api/classes/join with the session cookie, and
 * redirects to the class page (or back with ?error=).
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const t = getDict(locals.locale);
  const email = locals.user?.email;
  if (!email) return seeOther("/login");

  const { data } = await readBody(request);
  const code = normalizeClassCode(data.code);
  if (!code) return seeOther(`/app/classes?error=${encodeURIComponent(t.classes.invalidCode)}#join`);

  let response: Response;
  try {
    response = await fetch(new URL("/api/classes/join", request.url), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Cookie: request.headers.get("cookie") ?? "",
      },
      body: JSON.stringify({ code }),
    });
  } catch {
    return seeOther(`/app/classes?error=${encodeURIComponent(t.common.networkError)}#join`);
  }

  const body = (await response.json().catch(() => null)) as
    | { ok?: boolean; classId?: unknown; error?: unknown }
    | null;
  const classId = typeof body?.classId === "string" ? body.classId : "";
  if (response.ok && body?.ok && classId) {
    return seeOther(`/app/groups/${encodeURIComponent(classId)}?notice=class-joined`);
  }
  const error = typeof body?.error === "string" && body.error ? body.error : t.classes.joinFailed;
  return seeOther(`/app/classes?error=${encodeURIComponent(error)}#join`);
};
