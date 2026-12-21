/**
 * Hashes of the inline scripts in an HTML response, for its `script-src`.
 *
 * Astro hydrates islands with small inline scripts. A plain `script-src 'self'` blocks them (and with
 * them every interactive component), so the policy allows exactly the inline scripts present in the
 * page, by SHA-256. The same scripts (the island bootstrap, page scripts) appear on every page, so each
 * distinct script body is hashed once per process and remembered; a response still lists exactly the
 * hashes of the scripts in that response.
 */

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;

const digests = new Map<string, string>();
const MAX_REMEMBERED = 500;

async function digestOf(body: string): Promise<string> {
  const known = digests.get(body);
  if (known) return known;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  // Bodies that differ per page (embedded data) must not grow the map without bound.
  if (digests.size >= MAX_REMEMBERED) digests.clear();
  digests.set(body, hash);
  return hash;
}

export async function inlineScriptHashes(html: string): Promise<string[]> {
  const hashes = new Set<string>();
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    const body = match[1] ?? "";
    if (!body.trim()) continue;
    hashes.add(await digestOf(body));
  }
  return [...hashes];
}

/** For tests. */
export const rememberedScripts = (): number => digests.size;
