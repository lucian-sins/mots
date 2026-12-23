import { describe, expect, it, vi } from "vitest";
import { type Frame, edgeSparks, fallFrames, flight, move, riffleFrames, timed } from "../src/lib/moves";
import {
  FLIP_LAND_MS,
  FLIP_TURN_MS,
  PICK_MS,
  PICK_WRONG_MS,
  SHUFFLE_CARDS,
  SHUFFLE_MS,
  SHUFFLE_SQUARE_MS,
  VERDICT_MS,
  shuffleLanding,
} from "../src/lib/timeline";

const times = (frames: readonly Frame[]) => frames.map((frame) => frame.ms);
const goesForward = (frames: readonly Frame[]) => times(frames).every((ms, i, all) => i === 0 || ms > all[i - 1]);

describe("the shuffle that is seen is the one that is heard", () => {
  it.each(Array.from({ length: SHUFFLE_CARDS }, (_, i) => i))("card %i lies on the pile from the moment of its tick", (i) => {
    const frames = riffleFrames(i, SHUFFLE_CARDS);
    expect(goesForward(frames)).toBe(true);
    const lands = frames.findIndex((frame) => frame.ms === shuffleLanding(i, SHUFFLE_CARDS));
    expect(lands).toBeGreaterThan(0);
    expect(frames[lands - 1].transform).not.toBe(frames[lands].transform);
    expect(frames[lands + 1].transform).toBe(frames[lands].transform);
    // Square when the deck is tapped on the table, and still from there on.
    const square = frames.find((frame) => frame.ms === SHUFFLE_SQUARE_MS);
    expect(square?.transform).toBe(frames[0].transform);
    expect(frames.at(-1)).toMatchObject({ ms: SHUFFLE_MS, transform: frames[0].transform });
  });

  it("says what an answer is worth while the new side of the card can be read, before it lies flat", () => {
    expect(VERDICT_MS).toBeGreaterThan(FLIP_TURN_MS);
    expect(VERDICT_MS).toBeLessThan(FLIP_LAND_MS);
    // A mistake is looked at longer than a right answer.
    expect(PICK_WRONG_MS).toBeGreaterThan(PICK_MS);
  });
});

describe("one clock", () => {
  it("a move starts at the moment it is given, and shows its first frame until then", () => {
    const animation = { startTime: null as number | null };
    const animate = vi.fn(() => animation);
    move({ animate } as unknown as Element, [{ ms: 0, opacity: 0 }, { ms: 50, opacity: 1 }, { ms: 200, opacity: 0.5 }], 1234);
    expect(animate).toHaveBeenCalledWith(
      [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0.5, offset: 1 }],
      expect.objectContaining({ duration: 200, fill: "backwards" }),
    );
    expect(animation.startTime).toBe(1234);
  });

  it("does nothing where there is nothing to move, or no way to", () => {
    expect(move(null, [{ ms: 0 }, { ms: 1 }], 0)).toBeNull();
    expect(move({} as Element, [{ ms: 0 }, { ms: 1 }], 0)).toBeNull();
    expect(timed([{ ms: 0 }, { ms: 80 }]).map((frame) => frame.offset)).toEqual([0, 1]);
  });
});

describe("sparks and paper", () => {
  it("sparks leave from the edge, on every side, and fly away from the text", () => {
    const [w, h] = [180, 260];
    const sparks = edgeSparks(24, 2 * w, 2 * h);
    const sides = new Set<string>();
    for (const { x, y, dx, dy } of sparks) {
      const [onSide, onEnd] = [Math.abs(Math.abs(x) - w) < 0.01, Math.abs(Math.abs(y) - h) < 0.01];
      expect(onSide || onEnd).toBe(true);
      expect(Math.abs(x)).toBeLessThanOrEqual(w + 0.01);
      expect(Math.abs(y)).toBeLessThanOrEqual(h + 0.01);
      if (onSide) expect(Math.sign(dx)).toBe(Math.sign(x));
      if (onEnd) expect(Math.sign(dy)).toBe(Math.sign(y));
      sides.add(onSide ? `x${Math.sign(x)}` : `y${Math.sign(y)}`);
    }
    expect(sides.size).toBe(4);
  });

  it("a spark appears small, is thrown and fades out", () => {
    const frames = flight({ dx: 80, dy: -40, spin: 90 }, 1, 800);
    expect(goesForward(frames)).toBe(true);
    expect(frames[0]).toMatchObject({ ms: 0, opacity: 1 });
    expect(String(frames[0].transform)).toContain("scale(0.40)");
    expect(frames.at(-1)).toMatchObject({ ms: 800, opacity: 0 });
    expect(String(frames.at(-1)?.transform)).toContain("+ 80.0px");
  });

  it("the paper rain starts above the screen and is gone below it", () => {
    for (let i = 0; i < 46; i++) {
      const frames = fallFrames(i, 844);
      const y = (frame: Frame) => Number(/translate\([^,]+, (-?[\d.]+)px\)/.exec(String(frame.transform))?.[1]);
      expect(goesForward(frames)).toBe(true);
      expect(y(frames[0])).toBe(-40);
      expect(y(frames[frames.length - 1])).toBeCloseTo(884, 0);
      expect(Math.max(...times(frames))).toBeLessThan(3500);
    }
  });
});
