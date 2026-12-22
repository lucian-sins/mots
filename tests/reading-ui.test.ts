import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import {
  DEFAULT_READING_FOCUS,
  DEFAULT_READING_LEVEL,
  READING_FOCI,
  READING_LEVELS,
  isReadingFocus,
  isReadingLevel,
  pickDefaultDeck,
  readingFocusHint,
  readingFocusLabel,
  readingFocusOptions,
  splitHighlighted,
  type ReadingDeckOption,
} from "../src/lib/reading-ui";

const known = (form: string) => ({ form, known: true });
const unknown = (form: string) => ({ form, known: false });
const deck = (id: string, knownWords: number, eligible = true): ReadingDeckOption => ({
  id,
  name: id,
  emoji: "📚",
  color: "sage",
  studied: knownWords,
  known: knownWords,
  eligible,
});

describe("splitHighlighted", () => {
  it("matches whole words only, case-insensitively", () => {
    expect(splitHighlighted("Mon ami arrive avec ses amis.", [known("ami")])).toEqual([
      { text: "Mon ", kind: "plain" },
      { text: "ami", kind: "known" },
      { text: " arrive avec ses amis.", kind: "plain" },
    ]);
    expect(splitHighlighted("Ami, AMI et Amie.", [known("ami")])).toEqual([
      { text: "Ami", kind: "known" },
      { text: ", ", kind: "plain" },
      { text: "AMI", kind: "known" },
      { text: " et Amie.", kind: "plain" },
    ]);
  });

  it("matches accented forms as whole words without stripping accents", () => {
    expect(splitHighlighted("Mon élève travaille. Une ÉLÈVE aussi.", [known("élève")])).toEqual([
      { text: "Mon ", kind: "plain" },
      { text: "élève", kind: "known" },
      { text: " travaille. Une ", kind: "plain" },
      { text: "ÉLÈVE", kind: "known" },
      { text: " aussi.", kind: "plain" },
    ]);
    expect(splitHighlighted("Un eleve sans accent.", [known("élève")])).toEqual([
      { text: "Un eleve sans accent.", kind: "plain" },
    ]);
    expect(splitHighlighted("Déjà vu, déjà dit.", [known("déjà")])).toEqual([
      { text: "Déjà", kind: "known" },
      { text: " vu, ", kind: "plain" },
      { text: "déjà", kind: "known" },
      { text: " dit.", kind: "plain" },
    ]);
  });

  it("handles elided words such as l'ami with straight or curly apostrophes", () => {
    expect(splitHighlighted("l'ami arrive", [known("ami")])).toEqual([
      { text: "l'", kind: "plain" },
      { text: "ami", kind: "known" },
      { text: " arrive", kind: "plain" },
    ]);
    expect(splitHighlighted("l’ami arrive", [known("ami")])).toEqual([
      { text: "l’", kind: "plain" },
      { text: "ami", kind: "known" },
      { text: " arrive", kind: "plain" },
    ]);
    expect(splitHighlighted("l’ami arrive", [unknown("l'ami")])).toEqual([
      { text: "l’ami", kind: "unknown" },
      { text: " arrive", kind: "plain" },
    ]);
  });

  it("keeps the earlier, then longest match when forms overlap", () => {
    expect(splitHighlighted("l'ami arrive", [known("ami"), unknown("l'ami")])).toEqual([
      { text: "l'ami", kind: "unknown" },
      { text: " arrive", kind: "plain" },
    ]);
    expect(splitHighlighted("l'ami arrive", [unknown("l'ami"), known("ami")])).toEqual([
      { text: "l'ami", kind: "unknown" },
      { text: " arrive", kind: "plain" },
    ]);
    expect(splitHighlighted("c'est bien", [known("est"), unknown("c'est")])).toEqual([
      { text: "c'est", kind: "unknown" },
      { text: " bien", kind: "plain" },
    ]);
  });

  it("keeps known and unknown deck words distinguishable and ignores blank forms", () => {
    expect(
      splitHighlighted("Le chat de la maison", [known("chat"), unknown("maison"), { form: " ", known: true }]),
    ).toEqual([
      { text: "Le ", kind: "plain" },
      { text: "chat", kind: "known" },
      { text: " de la ", kind: "plain" },
      { text: "maison", kind: "unknown" },
    ]);
  });

  it("returns plain text when nothing matches, including empty input", () => {
    expect(splitHighlighted("Le chien dort.", [known("chat")])).toEqual([
      { text: "Le chien dort.", kind: "plain" },
    ]);
    expect(splitHighlighted("", [known("chat")])).toEqual([]);
    expect(splitHighlighted("Rien ici.", [])).toEqual([{ text: "Rien ici.", kind: "plain" }]);
  });
});

describe("reading focus labels", () => {
  it("lists the contract foci and levels with A2 / mix defaults", () => {
    expect(READING_FOCI).toEqual([
      "present",
      "passe-compose",
      "imparfait",
      "futur",
      "conditionnel",
      "imperatif",
      "mix",
    ]);
    expect(READING_LEVELS).toEqual(["A1", "A2", "B1"]);
    expect(DEFAULT_READING_FOCUS).toBe("mix");
    expect(DEFAULT_READING_LEVEL).toBe("A2");
    expect(isReadingFocus("passe-compose")).toBe(true);
    expect(isReadingFocus("subjonctif")).toBe(false);
    expect(isReadingLevel("B1")).toBe(true);
    expect(isReadingLevel("C1")).toBe(false);
  });

  it("returns friendly Spanish and English labels with a hint each", () => {
    expect(readingFocusLabel(es, "present")).toBe("Presente");
    expect(readingFocusLabel(es, "passe-compose")).toBe("Passé composé");
    expect(readingFocusLabel(es, "futur")).toBe("Futuro");
    expect(readingFocusLabel(es, "mix")).toBe("Mezcla");
    expect(readingFocusLabel(en, "present")).toBe("Present");
    expect(readingFocusLabel(en, "futur")).toBe("Future");
    expect(readingFocusLabel(en, "conditionnel")).toBe("Conditional");
    expect(readingFocusLabel(en, "mix")).toBe("Mix");

    for (const [dict, locale] of [
      [es, "es"],
      [en, "en"],
    ] as const) {
      const options = readingFocusOptions(dict);
      expect(options.map((option) => option.id)).toEqual([...READING_FOCI]);
      for (const option of options) {
        expect(option.label.trim(), locale).not.toBe("");
        expect(option.hint.trim(), locale).not.toBe("");
        expect(option.hint).not.toContain("\n");
        expect(readingFocusHint(dict, option.id)).toBe(option.hint);
      }
      const hints = new Set(options.map((option) => option.hint));
      expect(hints.size, locale).toBe(READING_FOCI.length);
    }
  });
});

describe("pickDefaultDeck", () => {
  it("preselects the eligible deck with the most known words", () => {
    expect(pickDefaultDeck([deck("a", 2), deck("b", 7), deck("c", 4)])).toBe("b");
  });

  it("skips ineligible decks even when they have more known words", () => {
    expect(pickDefaultDeck([deck("big", 20, false), deck("ok", 3), deck("better", 6)])).toBe("better");
  });

  it("returns the first eligible deck on ties, and nothing when none is eligible", () => {
    expect(pickDefaultDeck([deck("a", 5), deck("b", 5)])).toBe("a");
    expect(pickDefaultDeck([deck("a", 9, false), deck("b", 4, false)])).toBe("");
    expect(pickDefaultDeck([])).toBe("");
  });
});

describe("reading-ui constants match the server", () => {
  it("has the same foci, levels and minimum as lib/ai and lib/readings", async () => {
    const ai = await import("../src/lib/ai");
    const server = await import("../src/lib/readings");
    const ui = await import("../src/lib/reading-ui");
    expect([...ui.READING_FOCI].sort()).toEqual([...ai.READING_FOCI].sort());
    expect([...ui.READING_LEVELS]).toEqual([...ai.READING_LEVELS]);
    expect(ui.MIN_READING_WORDS).toBe(server.MIN_STUDIED_WORDS);
  });
});

describe("readingsHref", () => {
  it("keeps a deck id so the readings page links back to that deck", async () => {
    const { readingsHref } = await import("../src/lib/reading-ui");
    expect(readingsHref("46a35158-32a1-4a27-8e37-c40888ab17ec")).toBe("/app/read?deck=46a35158-32a1-4a27-8e37-c40888ab17ec");
    expect(readingsHref(undefined)).toBe("/app/read");
    expect(readingsHref("")).toBe("/app/read");
    expect(readingsHref("../admin")).toBe("/app/read");
    expect(readingsHref("x?y=1#z")).toBe("/app/read");
    expect(readingsHref(42)).toBe("/app/read");
  });
});
