import { describe, expect, it } from "vitest";
import { FX_DEFAULTS, FX_KEY, comboTier, parseFx, particleVectors, readFx, resolveMotion, writeFx } from "../src/lib/motion";
import { comboPitch, comboSemitones } from "../src/lib/sfx";

function memoryStore(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [[FX_KEY, initial]]);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe("combo pitch", () => {
  it("starts at the base chime at x3 and rises with every step", () => {
    expect(comboSemitones(3)).toBe(0);
    expect(comboPitch(3)).toBe(1);
    const steps = [3, 4, 5, 6, 7, 8].map(comboSemitones);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps).size).toBe(steps.length);
  });
  it("is capped at one octave", () => {
    expect(comboSemitones(8)).toBe(12);
    expect(comboSemitones(500)).toBe(12);
    expect(comboPitch(500)).toBe(2);
  });
  it("never goes below the base for small or odd values", () => {
    expect(comboPitch(0)).toBe(1);
    expect(comboPitch(-4)).toBe(1);
  });
});

describe("combo tiers", () => {
  it("pops bigger at x3, x5 and x10", () => {
    expect([0, 2, 3, 4, 5, 9, 10, 40].map(comboTier)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
});

describe("reduced motion decision", () => {
  it("the OS setting forces reduced whatever the choice", () => {
    expect(resolveMotion("full", true)).toBe("reduced");
    expect(resolveMotion("reduced", true)).toBe("reduced");
  });
  it("otherwise the user's choice applies", () => {
    expect(resolveMotion("full", false)).toBe("full");
    expect(resolveMotion("reduced", false)).toBe("reduced");
  });
});

describe("device effect settings", () => {
  it("defaults to sounds on and full animations", () => {
    expect(FX_DEFAULTS).toEqual({ sounds: true, motion: "full", articles: "show" });
    expect(readFx(memoryStore())).toEqual(FX_DEFAULTS);
    expect(readFx(null)).toEqual(FX_DEFAULTS);
  });
  it("falls back to the defaults on garbage", () => {
    expect(parseFx("not json")).toEqual(FX_DEFAULTS);
    expect(parseFx('{"sounds":"yes","motion":"wild"}')).toEqual(FX_DEFAULTS);
  });
  it("round-trips and merges a patch", () => {
    const store = memoryStore();
    expect(writeFx({ sounds: false }, store)).toEqual({ sounds: false, motion: "full", articles: "show" });
    expect(writeFx({ motion: "reduced" }, store)).toEqual({ sounds: false, motion: "reduced", articles: "show" });
    expect(readFx(store)).toEqual({ sounds: false, motion: "reduced", articles: "show" });
  });
  it("survives a storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    expect(readFx(broken)).toEqual(FX_DEFAULTS);
    expect(writeFx({ sounds: false }, broken)).toEqual({ sounds: false, motion: "full", articles: "show" });
  });
});

describe("burst layout", () => {
  it("gives the requested number of distinct small particles", () => {
    const dots = particleVectors(8);
    expect(dots).toHaveLength(8);
    expect(new Set(dots.map((d) => `${d.dx.toFixed(1)},${d.dy.toFixed(1)}`)).size).toBe(8);
    expect(dots.every((d) => d.size >= 10 && d.size <= 16)).toBe(true);
  });
});
