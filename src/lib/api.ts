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

/** Largest request body any API route reads, unless it asks for a different limit. */
export const MAX_BODY_BYTES = 1_000_000;

/** Thrown when a request body is bigger than allowed; the middleware answers 413. */
export class BodyTooLargeError extends Error {
  constructor(readonly limit: number) {
    super("Request body too large.");
    this.name = "BodyTooLargeError";
  }
}

/**
 * The raw body, refusing more than `limit` bytes: first by Content-Length, then while
 * streaming (the header can be missing or wrong), so nothing bigger is ever buffered.
 */
export async function readCappedBytes(request: Request, limit: number = MAX_BODY_BYTES): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) throw new BodyTooLargeError(limit);
  if (!request.body) return new Uint8Array(new ArrayBuffer(0));
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => undefined);
      throw new BodyTooLargeError(limit);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Parse a JSON or HTML-form request body (at most `maxBytes`, 1 MB by default; a bigger
 * one throws BodyTooLargeError → 413). Multipart forms (file uploads) are
 * not used: the import island reads files client-side and posts JSON.
 */
export async function readBody(request: Request, maxBytes: number = MAX_BODY_BYTES): Promise<ParsedBody> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  const isJson = contentType.includes("application/json");
  const isForm = contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data");
  if (!isJson && !isForm) return { isJson: false, data: {} };
  const bytes = await readCappedBytes(request, maxBytes);
  if (isJson) {
    try {
      const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return { isJson: true, data: value as Record<string, unknown> };
      }
    } catch {
      // fall through to empty object
    }
    return { isJson: true, data: {} };
  }
  try {
    const form = await new Response(bytes, { headers: { "content-type": contentType } }).formData();
    const data: Record<string, unknown> = {};
    for (const [key, value] of form.entries()) {
      data[key] = typeof value === "string" ? value : "";
    }
    return { isJson: false, data };
  } catch {
    return { isJson: false, data: {} };
  }
}

/** A form POST read with the body-size cap (page routes use this instead of `request.formData()`). */
export async function readFormData(request: Request, maxBytes: number = 100_000): Promise<FormData> {
  const contentType = request.headers.get("content-type") ?? "";
  const bytes = await readCappedBytes(request, maxBytes);
  try {
    return await new Response(bytes, { headers: { "content-type": contentType } }).formData();
  } catch {
    return new FormData();
  }
}

export function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}
