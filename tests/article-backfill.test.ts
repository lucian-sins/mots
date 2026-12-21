import { describe, expect, it } from "vitest";
import { buildEnrichment, type Enricher } from "../src/lib/enrich";

const enricher = (pos: string, gender: "" | "m" | "f", hints: string[] = []): Enricher => ({
  kaikki: {
    details: async (_w: string, _l: string, hint: string) => {
      hints.push(hint);
      return { gender, ipa: "", pos, plural: "", femForm: "", audioUrl: "", lemma: "" };
    },
  },
  example: async () => null,
  ai: async () => null,
} as never);

const card = (extra: Record<string, unknown>) =>
  ({ text: "x", answer: "y", sourceGender: "", targetGender: "", pos: "", exampleFr: "e", audioUrlEs: "a", ...extra }) as never;

describe("article backfill for old cards without pos", () => {
  it("dans: pos prep clears the stale French gender", async () => {
    const hints: string[] = [];
    const patch = await buildEnrichment(card({ text: "dans", answer: "en", sourceGender: "m" }), { mode: "fres" }, enricher("prep", "m", hints));
    expect(patch.pos).toBe("prep");
    expect(patch.sourceGender).toBe("");
    // the stale French gender is not used as a noun hint
    expect(hints[0]).not.toBe("noun");
  });

  it("chat: a noun keeps its gender", async () => {
    const patch = await buildEnrichment(card({ text: "chat", answer: "gato", sourceGender: "m" }), { mode: "fres" }, enricher("noun", "m"));
    expect(patch).toMatchObject({ pos: "noun", sourceGender: "m" });
  });

  it("a card with a pos keeps the user's gender", async () => {
    const patch = await buildEnrichment(card({ text: "chat", answer: "gato", pos: "noun", sourceGender: "f" }), { mode: "fres" }, enricher("noun", "m"));
    expect(patch.sourceGender).not.toBe("");
    const verb = await buildEnrichment(card({ text: "chat", answer: "gato", pos: "noun", sourceGender: "f" }), { mode: "fres" }, enricher("prep", "m"));
    expect(verb.sourceGender).toBe("m");
  });
});
