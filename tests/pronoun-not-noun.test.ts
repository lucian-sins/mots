import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { Kaikki, entryUrl, pickPos } from "../src/lib/kaikki";

const rec = (...pos: string[]) => pos.map((p) => ({ pos: p }));

describe("elle stays a pronoun", () => {
  it("a noun hint never overrides a word that is first a pronoun or preposition", () => {
    expect(pickPos(rec("pron", "noun"), "noun")).toBe("pron");
    expect(pickPos(rec("prep", "noun"), "noun")).toBe("prep");
    // Open classes still follow the hint: le parler, le devoir.
    expect(pickPos(rec("verb", "noun"), "noun")).toBe("noun");
  });

  it("the letter-name noun (elle = L) is ignored, so no gender and no article", async () => {
    const fr = [
      { word: "elle", pos: "pron", tags: ["feminine"], senses: [{ glosses: ["Pronom clitique de la troisième personne du singulier féminin sujet."] }] },
      { word: "elle", pos: "noun", tags: ["feminine", "masculine"], senses: [{ glosses: ["Lettre latine L, l."] }] },
    ];
    const en = [
      { word: "elle", pos: "pron", tags: [], senses: [{ glosses: ["she"] }] },
      { word: "elle", pos: "noun", tags: [], senses: [{ glosses: ["The name of the Latin script letter L/l."] }] },
    ];
    const pages: Record<string, string> = {
      [entryUrl("fr", "fr", "elle")]: fr.map((r) => JSON.stringify(r)).join("\n"),
      [entryUrl("en", "fr", "elle")]: en.map((r) => JSON.stringify(r)).join("\n"),
    };
    const k = new Kaikki(createClient({ url: ":memory:" }), async (url) => pages[url] ?? null);
    // A stale feminine gender on the card hints "noun": it must still be the pronoun.
    const info = await k.details("elle", "fr", "noun", "en");
    expect(info.pos).toBe("pron");
    expect(info.gender).toBe("");
  });
});
