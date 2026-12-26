import { readFileSync, readdirSync } from "node:fs";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import FxPrefs from "../src/components/FxPrefs";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { SOUNDS } from "../src/lib/sound-synth";

const src = new URL("../src/", import.meta.url);
const files = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((name) => name.replaceAll("\\", "/"))
  .filter((name) => /\.(astro|tsx?|css)$/.test(name));
const read = (name: string) => readFileSync(new URL(name, src), "utf8");

describe("a press has its sound", () => {
  beforeAll(() => vi.stubGlobal("document", { addEventListener() {} }));
  afterAll(() => vi.unstubAllGlobals());

  it("every rule names a sound that exists, and the last one is for everything else", async () => {
    const { PRESS_SOUNDS } = await import("../src/scripts/press");
    for (const [selector, sound] of PRESS_SOUNDS) if (sound) expect(SOUNDS, selector).toHaveProperty(sound);
    expect(PRESS_SOUNDS.at(-1)).toEqual(["*", "soft"]);
    expect(PRESS_SOUNDS.filter(([selector]) => selector === "*")).toHaveLength(1);
  });

  it("rows that are being picked come first: the button inside a row must not sound like a button", async () => {
    const { PRESS_SOUNDS } = await import("../src/scripts/press");
    expect(PRESS_SOUNDS[0][0]).toContain('[role="option"] *');
    expect(PRESS_SOUNDS[0][1]).toBe("select");
  });

  it("every data-sound in the pages is the name of a sound, or silence", () => {
    const named = files.flatMap((name) => [...read(name).matchAll(/data-sound="([^"$<]*)"/g)].map(([, sound]) => ({ name, sound })));
    expect(named.length).toBeGreaterThan(0);
    for (const { name, sound } of named) if (sound && !/[.…]/.test(sound)) expect(SOUNDS, `${name}: ${sound}`).toHaveProperty(sound);
  });
});

describe("the switches of sound, vibration and movement", () => {
  it.each([["es", es], ["en", en]] as const)("%s: every line has its name, its explanation and its control", (_, dict) => {
    const html = renderToString(h(FxPrefs, { labels: dict.settings, articles: true }));
    // Vibration only shows on phones that have it, once the browser has said so.
    expect(html.match(/role="switch"/g)).toHaveLength(3);
    expect(html.match(/role="radiogroup"/g)).toHaveLength(2);
    expect(html).toContain('type="range"');
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
    const wanted = [...html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)].map(([, id]) => id);
    expect(wanted).toHaveLength(10);
    for (const id of wanted) expect(ids).toContain(id);
    for (const key of ["fxSounds", "fxUi", "fxVolume", "fxVoice", "fxMotion", "fxArticles"] as const) expect(html).toContain(dict.settings[key]);
    // The colours of le and la are nothing for somebody who only learns English.
    const english = renderToString(h(FxPrefs, { labels: dict.settings, articles: false }));
    expect(english).not.toContain(dict.settings.fxArticles);
    expect(english.match(/role="switch"/g)).toHaveLength(3);
  });

  it("a switch that is on is drawn on, also with its text between the box and the track", () => {
    expect(read("styles/global.css")).toMatch(/\.toggle input:checked ~ \.toggle-track\s*\{/);
  });

  it("nothing vibrates past the switch: only lib/sfx.ts asks the phone to", () => {
    expect(files.filter((name) => read(name).includes("navigator.vibrate"))).toEqual(["lib/sfx.ts"]);
  });
});
