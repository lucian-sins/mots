import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { inlineScriptHashes, rememberedScripts } from "../src/lib/csp-hashes";

const sha = (body: string) => createHash("sha256").update(body).digest("base64");

describe("inline script hashes for the CSP (#25)", () => {
  const page = `<html><head><script>console.log("a")</script><script src="/x.js"></script><script type="module">import "/y.js"</script><script>   </script></head></html>`;

  it("lists exactly the hashes of the inline scripts, as before", async () => {
    expect((await inlineScriptHashes(page)).sort()).toEqual([sha('console.log("a")'), sha('import "/y.js"')].sort());
  });

  it("gives the same answer when the scripts were seen before, and differs when they changed", async () => {
    const first = await inlineScriptHashes(page);
    const before = rememberedScripts();
    expect(await inlineScriptHashes(page)).toEqual(first);
    expect(rememberedScripts()).toBe(before);
    expect(await inlineScriptHashes(page.replace('"a"', '"b"'))).not.toEqual(first);
    // Only what is in this page is allowed: another page does not inherit remembered scripts.
    expect(await inlineScriptHashes("<p>no scripts</p>")).toEqual([]);
  });

  it("stays bounded when every page has its own script", async () => {
    for (let i = 0; i < 700; i++) await inlineScriptHashes(`<script>var n=${i}</script>`);
    expect(rememberedScripts()).toBeLessThanOrEqual(500);
  });
});
