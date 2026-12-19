/** Small helpers shared by the JSON/form API routes. */

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function seeOther(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location } });
}

export function errorResponse(error: string, status: number): Response {
  return json({ error }, status);
}

export interface ParsedBody {
  isJson: boolean;
  data: Record<string, unknown>;
}

/**
 * Parse a JSON or HTML-form request body. Multipart forms (file uploads) are
 * not used: the import island reads files client-side and posts JSON.
 */
export async function readBody(request: Request): Promise<ParsedBody> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/json")) {
    try {
      const value: unknown = await request.json();
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return { isJson: true, data: value as Record<string, unknown> };
      }
    } catch {
      // fall through to empty object
    }
    return { isJson: true, data: {} };
  }
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    try {
      const form = await request.formData();
      const data: Record<string, unknown> = {};
      for (const [key, value] of form.entries()) {
        data[key] = typeof value === "string" ? value : "";
      }
      return { isJson: false, data };
    } catch {
      return { isJson: false, data: {} };
    }
  }
  return { isJson: false, data: {} };
}

export function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}
