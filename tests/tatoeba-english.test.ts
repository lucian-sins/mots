import { describe, expect, it, vi } from "vitest";

// findExample caches results; keep the test off any database.
vi.mock("../src/lib/cache", () => ({ cacheGet: async () => null, cacheSet: async () => {} }));

const { findExample } = await import("../src/lib/tatoeba");

// A word without a sentence of its own in the app (src/data/examples-es.ts), so Tatoeba is asked.
const response = {
  data: [
    {
      id: 7,
      text: "Le flétan dort sur le canapé.",
      translations: [{ text: "El fletán duerme en el sofá.", lang: "spa", is_direct: true }, { text: "The halibut sleeps on the sofa.", lang: "eng", is_direct: false }],
    },
  ],
};
const spanish = { other: "es", meanings: ["fletán"] } as const;

describe("findExample end to end", () => {
  it("asks Tatoeba for English and keeps the English translation", async () => {
    const urls: string[] = [];
    const example = await findExample("flétan", { other: "en", meanings: ["halibut"] }, async (url: string) => {
      urls.push(url);
      return response;
    });
    expect(new URL(urls[0]!).searchParams.get("trans:lang")).toBe("eng");
    expect(example).toEqual({ fr: "Le flétan dort sur le canapé.", es: "The halibut sleeps on the sofa.", source: "tatoeba", url: "https://tatoeba.org/sentences/show/7" });
  });

  it("still returns the Spanish translation for Spanish decks", async () => {
    const example = await findExample("flétan", spanish, async () => response);
    expect(example?.es).toBe("El fletán duerme en el sofá.");
  });
});

describe("findExample single flight (#24)", () => {
  it("asks Tatoeba once when the same word is requested twice at the same time", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 5));
      return response;
    };
    const [a, b] = await Promise.all([findExample("flétan", spanish, fetcher), findExample("flétan", spanish, fetcher)]);
    expect(calls).toBe(1);
    expect(a).toEqual(b);
    expect(a?.fr).toBe("Le flétan dort sur le canapé.");
  });
});
