import { describe, expect, it } from "vitest";
import { cardsToTsv, parseDeckTsv } from "../src/lib/tsv";

describe("parseDeckTsv — simple format", () => {
  it("parses rows without a header, with optional columns", () => {
    const result = parseDeckTsv(
      "gato\tchat\tm\tm\t[ɡato]\nhola\tsalut\ncasa\tmaison\t\tf\n",
      "esfr",
    );
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      { text: "gato", answer: "chat", sourceGender: "m", targetGender: "m", ipa: "[ɡato]" },
      { text: "hola", answer: "salut", sourceGender: "", targetGender: "", ipa: "" },
      { text: "casa", answer: "maison", sourceGender: "", targetGender: "f", ipa: "" },
    ]);
  });

  it("skips a simple header and accepts gender synonyms", () => {
    const result = parseDeckTsv(
      "Text\tAnswer\tSource gender\tTarget gender\tIPA\nperro\tchien\tmasculine\tmasc\t\n",
      "esfr",
    );
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      { text: "perro", answer: "chien", sourceGender: "m", targetGender: "m", ipa: "" },
    ]);
  });

  it("handles BOM, CRLF and blank lines; reports line numbers", () => {
    const content = "\uFEFFgato\tchat\r\n\r\n\tmissing text\r\nbadline\r\ncasa;maison\r\n";
    const result = parseDeckTsv(content, "esfr");
    expect(result.rows.map((r) => r.text)).toEqual(["gato"]);
    expect(result.errors.map((e) => e.line)).toEqual([3, 4, 5]);
  });

  it("rejects invalid genders, empty answers, too many columns", () => {
    const result = parseDeckTsv(
      "gato\tchat\tx\ncasa\t\nperro\tchien\tm\tf\t[ipa]\textra\n",
      "esfr",
    );
    expect(result.rows).toEqual([]);
    expect(result.errors).toHaveLength(3);
    expect(result.errors[0].reason).toContain("gender");
    expect(result.errors[1].reason).toContain("answer is empty");
    expect(result.errors[2].reason).toContain("2 to 5 columns");
  });

  it("normalizes whitespace and Unicode and reports duplicates", () => {
    const decomposed = "cafe\u0301";
    const result = parseDeckTsv(
      `  hola   amigo \t  salut   mon ami \n${decomposed}\tcafé\ncafe\u0301\tcafé\n`,
      "esfr",
    );
    expect(result.rows).toEqual([
      { text: "hola amigo", answer: "salut mon ami", sourceGender: "", targetGender: "", ipa: "" },
      { text: "café", answer: "café", sourceGender: "", targetGender: "", ipa: "" },
    ]);
    expect(result.errors).toEqual([{ line: 3, reason: "duplicate of line 2 (ignored)" }]);
  });

  it("rejects text and answer cells longer than 200 characters", () => {
    const long = "a".repeat(201);
    const result = parseDeckTsv(
      `${long}\tchat\ngato\t${long}\n${"b".repeat(200)}\t${"c".repeat(200)}\n`,
      "esfr",
    );
    expect(result.rows).toEqual([
      { text: "b".repeat(200), answer: "c".repeat(200), sourceGender: "", targetGender: "", ipa: "" },
    ]);
    expect(result.errors.map((e) => e.line)).toEqual([1, 2]);
    expect(result.errors[0].reason).toContain("text is too long");
    expect(result.errors[1].reason).toContain("answer is too long");
  });

  it("empty file", () => {
    expect(parseDeckTsv("  \n\n", "esfr")).toEqual({
      rows: [],
      errors: [{ line: 1, reason: "file is empty" }],
    });
  });
});

describe("parseDeckTsv — legacy Mots CLI format", () => {
  const header = "text\ttype\tmode\ttranslation\n";

  it("maps translation to answer when the mode matches the deck", () => {
    const result = parseDeckTsv(
      header + "hasta luego\tw\tesfr\thasta pronto\nhola\tw\tesfr\t\nbonjour\tw\tfres\tsalut\n",
      "esfr",
    );
    expect(result.rows).toEqual([
      { text: "hasta luego", answer: "hasta pronto", sourceGender: "", targetGender: "", ipa: "" },
    ]);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].reason).toContain("translation is empty");
    expect(result.errors[1].reason).toContain("for mode 'fres'");
  });

  it("reports invalid type/mode and empty text together", () => {
    const result = parseDeckTsv(header + "\tx\txx\tfoo\n", "esfr");
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].reason).toContain("text is empty");
    expect(result.errors[0].reason).toContain("invalid type 'x'");
    expect(result.errors[0].reason).toContain("invalid mode 'xx'");
  });

  it("rejects oversized text and translation cells", () => {
    const long = "a".repeat(201);
    const result = parseDeckTsv(
      header + `${long}\tw\tesfr\tsalut\nhola\tw\tesfr\t${long}\n`,
      "esfr",
    );
    expect(result.rows).toEqual([]);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].reason).toContain("text is too long");
    expect(result.errors[1].reason).toContain("answer is too long");
  });

  it("rejects an unrecognized header", () => {
    const result = parseDeckTsv("text\tword\tkind\tmode\n", "esfr");
    expect(result.rows).toEqual([]);
    expect(result.errors[0].reason).toContain("invalid header");
  });
});

describe("cardsToTsv", () => {
  it("exports a header and rows that parse back to the same cards", () => {
    const cards = [
      { text: "gato", answer: "chat", sourceGender: "m", targetGender: "m", ipa: "[ɡato]" },
      { text: "casa", answer: "maison", sourceGender: "f", targetGender: "f", ipa: "" },
    ];
    const tsv = cardsToTsv(cards);
    expect(tsv.split("\n")[0]).toBe("text\tanswer\tsource gender\ttarget gender\tIPA");
    const parsed = parseDeckTsv(tsv, "esfr");
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toEqual(cards);
  });

  it("sanitizes tabs and newlines in cells", () => {
    const tsv = cardsToTsv([{ text: "a\tb", answer: "c\nd", sourceGender: "", targetGender: "", ipa: "" }]);
    expect(tsv.split("\n")[1]).toBe("a b\tc d\t\t\t");
  });
});
