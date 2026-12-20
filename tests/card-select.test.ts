import { describe, expect, it } from "vitest";
import { allowedCardActions, moveTargets } from "../src/lib/card-actions";
import { PendingDeletes } from "../src/lib/undo-delete";

describe("undo-delete timer logic", () => {
  it("hides staged ids and shows them again on undo, so nothing is sent", () => {
    const p = new PendingDeletes();
    const token = p.stage(["a", "b", "b"]);
    expect([...p.hidden()].sort()).toEqual(["a", "b"]);
    expect(p.undo(token)).toEqual(["a", "b"]);
    expect(p.hidden().size).toBe(0);
    expect(p.take(token)).toEqual([]);
  });

  it("hands the ids over exactly once when the time is up", () => {
    const p = new PendingDeletes();
    const token = p.stage(["a", "b"]);
    expect(p.take(token)).toEqual(["a", "b"]);
    expect(p.take(token)).toEqual([]);
    expect(p.takeAll()).toEqual([]);
  });

  it("keeps batches apart: undoing one leaves the other waiting", () => {
    const p = new PendingDeletes();
    const first = p.stage(["a"]);
    const second = p.stage(["b", "c"]);
    p.undo(first);
    expect([...p.hidden()].sort()).toEqual(["b", "c"]);
    expect(p.take(second)).toEqual(["b", "c"]);
  });

  it("flushes everything on page close, once", () => {
    const p = new PendingDeletes();
    const first = p.stage(["a"]);
    p.stage(["b"]);
    expect(p.takeAll().sort()).toEqual(["a", "b"]);
    expect(p.take(first)).toEqual([]);
    expect(p.hidden().size).toBe(0);
  });
});

describe("card selection permissions", () => {
  it("owners and editors get every action, destructive ones included", () => {
    expect(allowedCardActions(true)).toEqual(["move", "copy", "export", "delete", "reset"]);
  });

  it("viewers of a shared deck may only copy and export", () => {
    expect(allowedCardActions(false)).toEqual(["copy", "export"]);
  });

  it("move/copy targets are other decks with the same direction", () => {
    const decks = [
      { id: "1", mode: "esfr" },
      { id: "2", mode: "esfr" },
      { id: "3", mode: "fres" },
    ];
    expect(moveTargets(decks, { id: "1", mode: "esfr" }).map((d) => d.id)).toEqual(["2"]);
  });
});
