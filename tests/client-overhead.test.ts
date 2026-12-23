import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { outermost } from "../src/lib/dom-batch";

class FakeNode {
  children: FakeNode[] = [];
  constructor(readonly name: string) {}
  add(child: FakeNode) {
    this.children.push(child);
    return child;
  }
  contains(other: FakeNode): boolean {
    return this === other || this.children.some((c) => c.contains(other));
  }
}

describe("client overhead (#30)", () => {
  it("scans only the outermost added nodes", () => {
    const list = new FakeNode("list");
    const row = list.add(new FakeNode("row"));
    const button = row.add(new FakeNode("button"));
    const other = new FakeNode("other");
    expect(outermost([button, row, other, list]).map((n) => n.name)).toEqual(["other", "list"]);
    expect(outermost([])).toEqual([]);
    expect(outermost([button]).map((n) => n.name)).toEqual(["button"]);
  });

  it("batches the audio observer per frame instead of scanning every added node", () => {
    const source = readFileSync(new URL("../src/scripts/audio-buttons.ts", import.meta.url), "utf8");
    expect(source).toContain("requestAnimationFrame(flush)");
    expect(source).toContain("outermost(pending)");
  });

  it("re-enables the AI example button after an error answer", () => {
    const source = readFileSync(new URL("../src/scripts/global.ts", import.meta.url), "utf8");
    const failed = source.slice(source.indexOf("if (!response.ok)"), source.indexOf("// The card on screen shows its new sentence"));
    expect(failed).toContain("button.disabled = false");
    expect(failed.length).toBeLessThan(600);
  });

  it("fetches a page when its link is pressed, not when the pointer passes over it", () => {
    const config = readFileSync(new URL("../astro.config.mjs", import.meta.url), "utf8");
    expect(config).toMatch(/prefetch:\s*false/);
    const mover = readFileSync(new URL("../src/scripts/pages.ts", import.meta.url), "utf8");
    expect(mover).toContain('"pointerdown"');
    expect(mover).not.toMatch(/"(mouse|pointer)(over|enter|move)"/);
  });
});

describe("answers carry their own idempotency key (#9)", () => {
  it("sends one from the games and from the classic review", () => {
    for (const file of ["../src/components/play/Round.tsx", "../src/components/StudySession.tsx"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      const call = source.slice(source.indexOf('fetch("/api/study/review"'));
      expect(call.slice(0, 400), file).toContain('"Idempotency-Key"');
    }
  });
});
