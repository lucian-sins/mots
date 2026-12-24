import { afterEach, describe, expect, it, vi } from "vitest";
import { FX_DEFAULTS, FX_KEY, adoptAccountSounds, comboTier, parseFx, particleVectors, readFx, resolveMotion, writeFx } from "../src/lib/motion";
import { comboPitch, comboSemitones, soundWanted, volumeGain } from "../src/lib/sfx";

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
  it("defaults to everything on and full animations", () => {
    expect(FX_DEFAULTS).toEqual({ sounds: true, ui: true, volume: 70, voice: true, haptics: true, motion: "full", articles: "practice" });
    expect(readFx(memoryStore())).toEqual(FX_DEFAULTS);
    expect(readFx(null)).toEqual(FX_DEFAULTS);
  });
  it("falls back to the defaults on garbage", () => {
    expect(parseFx("not json")).toEqual(FX_DEFAULTS);
    expect(parseFx('{"sounds":"yes","motion":"wild","volume":"loud","voice":1}')).toEqual(FX_DEFAULTS);
    expect(parseFx('{"volume":-3}').volume).toBe(70);
    expect(parseFx('{"volume":250}').volume).toBe(70);
  });
  it("round-trips and merges a patch", () => {
    const store = memoryStore();
    expect(writeFx({ sounds: false }, store)).toEqual({ ...FX_DEFAULTS, sounds: false });
    expect(writeFx({ motion: "reduced", volume: 0 }, store)).toEqual({ ...FX_DEFAULTS, sounds: false, motion: "reduced", volume: 0 });
    expect(readFx(store)).toEqual({ ...FX_DEFAULTS, sounds: false, motion: "reduced", volume: 0 });
  });
  it("asks for articles unless that was turned off since it is the default", () => {
    // Every change of another setting used to store the old default with it.
    expect(parseFx('{"v":2,"articles":"show"}').articles).toBe("practice");
    expect(parseFx('{"v":2,"articles":"hide"}').articles).toBe("hide");
    const store = memoryStore();
    writeFx({ articles: "show" }, store);
    writeFx({ volume: 20 }, store);
    expect(readFx(store)).toMatchObject({ articles: "show", volume: 20 });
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
    expect(writeFx({ sounds: false }, broken)).toEqual({ ...FX_DEFAULTS, sounds: false });
  });
});

describe("one sound switch instead of two", () => {
  const off = false;
  it("sounds switched off in the account stay off on a device that never chose", () => {
    expect(parseFx(null, off)).toMatchObject({ sounds: false, ui: false });
    // Changing another setting used to store sounds:true as well: that was never a choice.
    expect(parseFx('{"sounds":true,"motion":"reduced","articles":"hide"}', off)).toMatchObject({ sounds: false, ui: false, motion: "reduced", articles: "hide" });
  });
  it("sounds switched off on the device stay off, and the new interface sounds start off with them", () => {
    expect(parseFx('{"sounds":false,"motion":"full"}')).toMatchObject({ sounds: false, ui: false });
  });
  it("once this device has saved the merged settings, only they count", () => {
    expect(parseFx('{"v":2,"sounds":true,"ui":false}', off)).toMatchObject({ sounds: true, ui: false });
  });
  describe("what the first page says", () => {
    afterEach(() => vi.unstubAllGlobals());
    const page = (sounds?: string) => vi.stubGlobal("document", { body: { dataset: { sounds } }, documentElement: { dataset: {} } });

    it("the account's switch is kept on the device, for the pages that do not mention it", () => {
      const store = memoryStore();
      page("off");
      adoptAccountSounds(store);
      page();
      expect(readFx(store)).toMatchObject({ sounds: false, ui: false });
    });
    it("sounds switched on again on this device stay on, whatever the account said", () => {
      const store = memoryStore();
      page("off");
      adoptAccountSounds(store);
      writeFx({ sounds: true, ui: true }, store);
      adoptAccountSounds(store);
      expect(readFx(store)).toMatchObject({ sounds: true, ui: true });
    });
    it("writes nothing for everybody else", () => {
      const store = memoryStore();
      page();
      adoptAccountSounds(store);
      expect(store.getItem(FX_KEY)).toBeNull();
    });
  });
  it("game and interface sounds are separate, and volume 0 silences both", () => {
    const fx = { ...FX_DEFAULTS, sounds: false };
    expect(soundWanted("shuffle", fx)).toBe(false);
    expect(soundWanted("tap", fx)).toBe(true);
    expect(soundWanted("tap", { ...FX_DEFAULTS, volume: 0 })).toBe(false);
    expect(soundWanted("correct", { ...FX_DEFAULTS, ui: false })).toBe(true);
  });
  it("the volume slider is as designed at its default and never explodes", () => {
    expect(volumeGain(FX_DEFAULTS.volume)).toBe(1);
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(100)).toBeLessThan(1.8);
    expect(volumeGain(35)).toBeLessThan(0.4);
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
