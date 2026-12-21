/** POST JSON to a /api/teach route. Never throws: the caller shows `error`. */
export async function postTeacher<T>(
  path: string,
  body: unknown,
  networkError: string,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) return { ok: false, error: typeof data.error === "string" ? data.error : networkError };
    return { ok: true, data };
  } catch {
    return { ok: false, error: networkError };
  }
}
