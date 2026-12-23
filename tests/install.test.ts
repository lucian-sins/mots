import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { installWay } from "../src/lib/install";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const CHROME = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
const FIREFOX = "Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0";
const way = (userAgent: string, over = {}) => installWay({ userAgent, touchPoints: 5, standalone: false, canPrompt: false, ...over });

describe("how the app can be installed", () => {
  it("uses the browser's own window when there is one", () => {
    expect(way(CHROME, { canPrompt: true })).toBe("prompt");
    expect(way(CHROME)).toBe("none"); // installed already
  });
  it("explains it on iPhone, on an iPad that says it is a Mac, and in Firefox for Android", () => {
    expect(way(IPHONE)).toBe("ios");
    expect(way(MAC)).toBe("ios");
    expect(way(MAC, { touchPoints: 0 })).toBe("none");
    expect(way(FIREFOX)).toBe("menu");
  });
  it("offers nothing inside the installed app", () => {
    for (const ua of [IPHONE, CHROME, FIREFOX]) expect(way(ua, { standalone: true, canPrompt: true })).toBe("none");
  });
  it("has a manifest whose icons exist", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as { display: string; start_url: string; icons: { src: string; sizes: string }[] };
    expect(manifest).toMatchObject({ display: "standalone", start_url: "/app" });
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    for (const icon of manifest.icons) expect(readFileSync(`public${icon.src}`).length).toBeGreaterThan(0);
  });
});
