import { describe, expect, it } from "vitest";
import { render } from "preact-render-to-string";
import { h } from "preact";
import { Flag } from "../src/components/Flag";
import {
  DEFAULT_FLAG_SIZE,
  FLAG_LANGS,
  FLAG_SIZES,
  NATIVE_NAMES,
  flagA11y,
  flagClass,
  flagSize,
  flagSymbolId,
} from "../src/lib/flag";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

describe("flag helpers", () => {
  it("has one sprite symbol per language", () => {
    expect(FLAG_LANGS.map(flagSymbolId)).toEqual(["flag-fr", "flag-es", "flag-en", "flag-pt"]);
  });

  it("snaps sizes to the allowed set and defaults to 20", () => {
    expect(flagSize(undefined)).toBe(DEFAULT_FLAG_SIZE);
    expect(flagSize(Number.NaN)).toBe(DEFAULT_FLAG_SIZE);
    for (const size of FLAG_SIZES) expect(flagSize(size)).toBe(size);
    expect(flagSize(23)).toBe(24);
    expect(flagSize(500)).toBe(64);
    expect(flagSize(1)).toBe(16);
    expect(flagClass(40, "x")).toBe("flag flag-40 x");
  });

  it("is decorative by default and labelled only when given a name", () => {
    expect(flagA11y()).toEqual({ "aria-hidden": "true" });
    expect(flagA11y("  ")).toEqual({ "aria-hidden": "true" });
    expect(flagA11y("Español")).toEqual({ role: "img", "aria-label": "Español" });
  });

  it("names every flag in both UI languages, and the switch in its own language", () => {
    for (const lang of FLAG_LANGS) {
      expect(es.ui.flags[lang].length).toBeGreaterThan(1);
      expect(en.ui.flags[lang].length).toBeGreaterThan(1);
      expect(NATIVE_NAMES[lang].length).toBeGreaterThan(1);
    }
    expect(es.ui.flags.en).toBe("Inglés");
    expect(en.ui.flags.fr).toBe("French");
    // The switch button's visible text is the code; its name must contain it (WCAG label in name).
    for (const lang of ["es", "en"] as const) {
      expect(NATIVE_NAMES[lang].toLowerCase()).toContain(lang);
    }
  });
});

describe("<Flag> markup", () => {
  it("references the shared sprite and hides itself next to a label", () => {
    for (const lang of FLAG_LANGS) {
      const html = render(h(Flag, { lang }));
      expect(html).toContain(`href="#flag-${lang}"`);
      expect(html).toContain('aria-hidden="true"');
      expect(html).not.toContain("role=");
      expect(html).not.toContain("aria-label");
      // The artwork itself is never inlined: one source, no clipPath ids to collide.
      expect(html).not.toContain("clipPath");
      expect(html).not.toContain("<rect");
    }
  });

  it("is an image with a label when it stands alone", () => {
    const html = render(h(Flag, { lang: "fr", size: 40, name: es.ui.flags.fr }));
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Francés"');
    expect(html).toContain("flag-40");
    // Only the inner <svg> is hidden; the wrapper is the image.
    expect(html.startsWith('<span class="flag flag-40" role="img"')).toBe(true);
  });
});
