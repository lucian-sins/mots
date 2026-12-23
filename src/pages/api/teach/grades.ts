import type { APIRoute } from "astro";
import { getDict } from "../../../i18n";
import { errorResponse } from "../../../lib/api";
import { limitRoute } from "../../../lib/request-limit";
import { gradesCsv } from "../../../lib/teacher-tools";

export const prerender = false;

/** GET /api/teach/grades?class=ID: the class's results as a file for Excel. */
export const GET: APIRoute = async ({ locals, url }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "teach-grades", 20);
  if (limited) return limited;
  const spanish = locals.locale === "es";
  const result = await gradesCsv(email, url.searchParams.get("class") ?? "", getDict(locals.locale).teach.grades, spanish ? ";" : ",");
  if (!result.ok) return errorResponse(result.error, result.status);
  const name = result.value.className.normalize("NFD").replace(/[^\w -]/g, "").trim().replace(/\s+/g, "-") || "class";
  return new Response(result.value.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
};
