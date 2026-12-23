import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as { redirects: unknown[] };

// Without the host condition the new address would redirect to itself for ever.
const has = [{ type: "host", value: "mots-sigma.vercel.app" }];

describe("the old address", () => {
  it("sends every page to the same page on the new one, and only from the old host", () => {
    expect(config.redirects).toEqual([
      // On Vercel "/:path*" does not match the bare home page, so it has its own rule.
      { source: "/", has, destination: "https://mesmots.app/", permanent: false },
      { source: "/:path*", has, destination: "https://mesmots.app/:path*", permanent: false },
    ]);
  });
});
