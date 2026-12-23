import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface Redirect {
  source: string;
  destination: string;
  permanent: boolean;
  has?: { type: string; value: string }[];
}

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as { redirects: Redirect[] };

describe("the old address", () => {
  it("sends every page to the same page on the new one, and only from the old host", () => {
    expect(config.redirects).toEqual([
      {
        source: "/:path*",
        // Without the host condition the new address would redirect to itself for ever.
        has: [{ type: "host", value: "mots-sigma.vercel.app" }],
        destination: "https://mesmots.app/:path*",
        permanent: false,
      },
    ]);
  });
});
