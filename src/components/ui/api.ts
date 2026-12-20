/** JSON helpers for the deck sheets (same-origin fetch; errors carry the API's message). */

export async function postJson<T = Record<string, unknown>>(
  url: string,
  body: unknown,
  fallback: string,
  /** Let the request outlive the page (the delayed delete flushed on `pagehide`). */
  keepalive = false,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive,
    });
  } catch {
    throw new Error(fallback);
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || fallback);
  return data;
}

/** Calls `open()` whenever an element with `data-open="<name>"` is clicked (buttons rendered by .astro pages). */
export function onOpenTrigger(name: string, open: () => void): () => void {
  const handler = (event: Event) => {
    const el = (event.target as HTMLElement | null)?.closest<HTMLElement>(`[data-open="${name}"]`);
    if (!el) return;
    event.preventDefault();
    open();
  };
  document.addEventListener("click", handler);
  return () => document.removeEventListener("click", handler);
}
