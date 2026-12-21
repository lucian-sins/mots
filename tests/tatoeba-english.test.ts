import { describe, expect, it, vi } from "vitest";

// findExample caches results; keep the test off any database.
vi.mock("../src/lib/cache", () => ({ cacheGet: async () => null, cacheSet: async () => {} }));

const { findExample } = await import("../src/lib/tatoeba");

const response = {
  results: [
    {
      id: 7,
      text: "Le chat dort sur le canapé.",
      translations: [[{ text: "El gato duerme en el sofá.", lang: "spa" }], [{ text: "The cat sleeps on the sofa.", lang: "eng" }]],
    },
  ],
};

describe("findExample end to end", () => {
  it("asks Tatoeba for English and keeps the English translation", async () => {
    const urls: string[] = [];
    const example = await findExample("chat", async (url: string) => {
      urls.push(url);
      return response;
    }, "en");
    expect(urls[0]).toContain("trans_to=eng");
    expect(example).toMatchObject({ fr: "Le chat dort sur le canapé.", es: "The cat sleeps on the sofa." });
  });

  it("still returns the Spanish translation for Spanish decks", async () => {
    const example = await findExample("chat", async () => response, "es");
    expect(example?.es).toBe("El gato duerme en el sofá.");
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
    const [a, b] = await Promise.all([findExample("souris", fetcher, "es"), findExample("souris", fetcher, "es")]);
    expect(calls).toBe(1);
    expect(a).toEqual(b);
  });
});
