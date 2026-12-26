import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Table } from "../src/components/play/table";
import { stopSpeaking } from "../src/lib/speech";
import { DEAL_LAND_MS } from "../src/lib/timeline";

vi.mock("../src/lib/speech", async (original) => ({ ...(await original<typeof import("../src/lib/speech")>()), stopSpeaking: vi.fn() }));

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

/** "obrigado" was heard over "de nada": the word of an answer is planned a moment ahead, and nobody called it off. */
describe("a card takes its word with it", () => {
  beforeEach(() => void vi.mocked(stopSpeaking).mockClear());

  it.each([
    ["the next one comes", (table: Table) => table.next(0)],
    ["it goes back into the pile, to be asked again", (table: Table) => table.next(0, true)],
    ["an earlier one is looked at", (table: Table) => table.back(0)],
    ["the way forward again", (table: Table) => table.on(0, true)],
  ])("%s", (_, move) => {
    move(new Table());
    expect(stopSpeaking).toHaveBeenCalledTimes(1);
    // It is gone by the time the next card lies on the pile.
    expect(vi.mocked(stopSpeaking).mock.calls[0][0]).toBeLessThanOrEqual(DEAL_LAND_MS);
  });

  it("a card that is only turned over keeps it", () => {
    new Table().turn(0);
    expect(stopSpeaking).not.toHaveBeenCalled();
  });

  it("no game goes on to another card but over the table", () => {
    const round = read("src/components/play/Round.tsx");
    const classic = read("src/components/StudySession.tsx");
    for (const code of [round, classic]) {
      const moves = [...code.matchAll(/setIndex\((?!0\))/g)].map((found) => code.slice(Math.max(0, (found.index ?? 0) - 900), found.index));
      expect(moves.length).toBeGreaterThan(0);
      for (const before of moves) expect(before).toContain("table.next(");
    }
  });

  it("nor does the live game leave the last answer to the next question, or a page its word to the next page", () => {
    expect(read("src/components/teacher/LiveHost.tsx")).toContain("return () => stopSpeaking();");
    expect(read("src/scripts/global.ts")).toContain('document.addEventListener("astro:before-swap", () => stopSpeaking());');
  });
});
