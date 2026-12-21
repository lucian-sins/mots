/**
 * TSV parsing for deck imports.
 *
 * Accepted formats:
 *
 * Simple (no header required; header `text<TAB>answer...` is skipped):
 *   text <TAB> answer [<TAB> source gender [<TAB> target gender [<TAB> IPA]]
 *
 * Legacy Mots CLI format (header `text<TAB>type<TAB>mode<TAB>translation`):
 *   rows must have the same mode as the deck and a filled translation; they
 *   are imported as text -> translation (no gender/IPA).
 *
 * Blank lines are ignored. Bad lines are reported with their line number and
 * the rest of the file is still imported.
 */

import { type Gender, type Mode, isMode, parseGender } from "./lang";

export interface ImportRow {
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
}

export interface ImportIssue {
  line: number;
  reason: string;
}

export interface ImportParseResult {
  rows: ImportRow[];
  errors: ImportIssue[];
}

/** NFC-normalize, strip and collapse internal whitespace. */
export function normalizeCell(value: string): string {
  return value.normalize("NFC").split(/\s+/).filter(Boolean).join(" ");
}

/** Empty cells drop trailing empty columns beyond maxColumns. */
function trimTrailing(cells: string[], maxColumns: number): string[] {
  const result = [...cells];
  while (result.length > maxColumns && result[result.length - 1].trim() === "") result.pop();
  return result;
}

/** Serialize cards as TSV (used by the deck export endpoint). */
export function cardsToTsv(
  cards: Array<{
    text: string;
    answer: string;
    sourceGender?: string;
    targetGender?: string;
    ipa?: string;
  }>,
): string {
  const clean = (value: string | undefined) =>
    (value ?? "").replace(/[\t\r\n]+/g, " ").trim();
  const lines = ["text\tanswer\tsource gender\ttarget gender\tIPA"];
  for (const card of cards) {
    lines.push(
      [
        clean(card.text),
        clean(card.answer),
        clean(card.sourceGender),
        clean(card.targetGender),
        clean(card.ipa),
      ].join("\t"),
    );
  }
  return lines.join("\n") + "\n";
}

export function parseDeckTsv(content: string, deckMode: Mode): ImportParseResult {
  const rows: ImportRow[] = [];
  const errors: ImportIssue[] = [];

  const lines = content.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const firstIndex = lines.findIndex((line) => line.trim() !== "");
  if (firstIndex === -1) {
    return { rows: [], errors: [{ line: 1, reason: "file is empty" }] };
  }

  const firstCells = lines[firstIndex].split("\t").map((c) => normalizeCell(c).toLowerCase());
  let format: "simple" | "legacy" = "simple";
  let start = firstIndex;

  if (firstCells[0] === "text") {
    if (firstCells[1] === "answer") {
      format = "simple";
      start = firstIndex + 1;
    } else if (firstCells[1] === "type" && firstCells[2] === "mode") {
      format = "legacy";
      start = firstIndex + 1;
    } else {
      return {
        rows: [],
        errors: [
          {
            line: firstIndex + 1,
            reason:
              "invalid header: expected 'text<TAB>answer' or 'text<TAB>type<TAB>mode<TAB>translation'",
          },
        ],
      };
    }
  }

  const seen = new Map<string, number>();

  for (let i = start; i < lines.length; i++) {
    const lineNo = i + 1;
    const raw = lines[i];
    if (!raw.trim()) continue;

    let text = "";
    let answer = "";
    let sourceGender: Gender = "";
    let targetGender: Gender = "";
    let ipa = "";

    if (format === "simple") {
      const cells = trimTrailing(raw.split("\t"), 5);
      if (cells.length < 2 || cells.length > 5) {
        errors.push({
          line: lineNo,
          reason: `expected 2 to 5 columns (text, answer, source gender, target gender, IPA), found ${cells.length}`,
        });
        continue;
      }
      text = normalizeCell(cells[0] ?? "");
      answer = normalizeCell(cells[1] ?? "");
      if (!text) {
        errors.push({ line: lineNo, reason: "text is empty" });
        continue;
      }
      if (!answer) {
        errors.push({ line: lineNo, reason: "answer is empty" });
        continue;
      }
      if (text.length > 200) {
        errors.push({ line: lineNo, reason: "text is too long (max 200 characters)" });
        continue;
      }
      if (answer.length > 200) {
        errors.push({ line: lineNo, reason: "answer is too long (max 200 characters)" });
        continue;
      }
      const sg = parseGender(cells[2] ?? "");
      const tg = parseGender(cells[3] ?? "");
      if (sg === null || tg === null) {
        errors.push({
          line: lineNo,
          reason: "invalid gender (use m, f, or leave it empty)",
        });
        continue;
      }
      sourceGender = sg;
      targetGender = tg;
      ipa = normalizeCell(cells[4] ?? "").slice(0, 160);
    } else {
      const cells = trimTrailing(raw.split("\t"), 4);
      if (cells.length < 3 || cells.length > 4) {
        errors.push({
          line: lineNo,
          reason: `expected 3 or 4 tab-separated columns, found ${cells.length}`,
        });
        continue;
      }
      text = normalizeCell(cells[0] ?? "");
      const type = normalizeCell(cells[1] ?? "").toLowerCase();
      const mode = normalizeCell(cells[2] ?? "").toLowerCase();
      answer = normalizeCell(cells[3] ?? "");
      const problems: string[] = [];
      if (!text) problems.push("text is empty");
      if (text.length > 200) problems.push("text is too long (max 200 characters)");
      if (type !== "w" && type !== "p") problems.push(`invalid type '${type}' (use 'w' or 'p')`);
      if (!isMode(mode)) {
        problems.push(`invalid mode '${mode}' (use 'esfr', 'fres', 'enfr' or 'fren')`);
      } else if (mode !== deckMode) {
        problems.push(`row is for mode '${mode}', but this deck is '${deckMode}'`);
      }
      if (!answer) problems.push("translation is empty (fill the translation column)");
      if (answer.length > 200) problems.push("answer is too long (max 200 characters)");
      if (problems.length > 0) {
        errors.push({ line: lineNo, reason: problems.join("; ") });
        continue;
      }
    }

    const key = `${text.toLowerCase()}\n${answer.toLowerCase()}`;
    const duplicateOf = seen.get(key);
    if (duplicateOf !== undefined) {
      errors.push({ line: lineNo, reason: `duplicate of line ${duplicateOf} (ignored)` });
      continue;
    }
    seen.set(key, lineNo);
    rows.push({ text, answer, sourceGender, targetGender, ipa });
  }

  return { rows, errors };
}
