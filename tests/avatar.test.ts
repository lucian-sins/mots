import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import AvatarSvg from "../src/components/AvatarSvg";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import {
  ACCENT_COLORS,
  avatarFor,
  BACKGROUNDS,
  BODIES,
  BROWS,
  EARRINGS,
  EYES,
  FACIALS,
  GLASSES,
  MOUTHS,
  NECKS,
  TOPS,
  EXTRAS,
  HAIR_COLORS,
  HAIRS,
  HEADS,
  defaultAvatar,
  facialsFor,
  hairsFor,
  parseAvatar,
  switchBody,
  randomAvatar,
  serializeAvatar,
  SKINS,
} from "../src/lib/avatar";
import { avatarLayers, stubble, paletteOf } from "../src/lib/avatar-parts";
import { renderAvatarSvg } from "../src/lib/avatar-render";

const VALID = JSON.stringify({
  v: 1, body: "f", skin: 2, hair: "bob", hairColor: 2, eyes: "dot", brows: "soft", mouth: "smile",
  facial: "none", extras: ["blush"], glasses: "none", earrings: "none", head: "beret", neck: "none",
  top: "stripes", topColor: 1, accColor: 0, bg: 0,
});

describe("parseAvatar", () => {
  it("round-trips a valid avatar", () => {
    const config = parseAvatar(VALID);
    expect(config.hair).toBe("bob");
    expect(config.head).toBe("beret");
    expect(serializeAvatar(config)).toBe(VALID);
    expect(parseAvatar(serializeAvatar(config))).toEqual(config);
  });

  it("never throws and gives the default for garbage, oversized or wrong-version input", () => {
    const def = defaultAvatar("f");
    const bad: unknown[] = [
      null, undefined, "", "   ", "{", "null", "[]", "42", '"x"', '{"v":2}', '{"v":"1"}', "{}",
      "data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASo=", "javascript:alert(1)",
      `{"v":1,"pad":"${"x".repeat(600)}"}`, 12, {}, true,
    ];
    for (const raw of bad) expect(parseAvatar(raw as string)).toEqual(def);
  });

  it("falls back field by field and drops unknown keys", () => {
    const config = parseAvatar(
      JSON.stringify({
        v: 1, body: "m", skin: 99, hair: "dreadlocks", hairColor: "2", eyes: "wink", brows: 3, mouth: null,
        facial: "beard", extras: ["blush", "blush", "wings", 4, "freckles"], glasses: "round", earrings: {},
        head: "cap", neck: [], top: "hoodie", topColor: -1, accColor: 1.5, bg: 7, evil: "<script>", __proto__: { x: 1 },
      }),
    );
    const d = defaultAvatar("m");
    expect(config).toMatchObject({
      body: "m", skin: d.skin, hair: d.hair, hairColor: d.hairColor, eyes: "wink", brows: d.brows,
      mouth: d.mouth, facial: "beard", glasses: "round", earrings: d.earrings, head: "cap", neck: d.neck,
      top: "hoodie", topColor: d.topColor, accColor: d.accColor, bg: 7,
    });
    expect(config.extras).toEqual(["freckles", "blush"]);
    expect(Object.keys(config)).not.toContain("evil");
    expect(serializeAvatar(config)).not.toContain("script");
    expect(parseAvatar(serializeAvatar(config))).toEqual(config);
  });

  it("serialises compactly with a stable key order", () => {
    const text = serializeAvatar(defaultAvatar("m"));
    expect(text.length).toBeLessThan(300);
    expect(text.startsWith('{"v":1,"body":"m","skin":')).toBe(true);
    expect(serializeAvatar(parseAvatar(text))).toBe(text);
  });
});

describe("avatarFor / legacy values", () => {
  it("uses a stored v1 avatar", () => {
    expect(avatarFor(VALID, "ana@example.com")).toEqual(parseAvatar(VALID));
  });

  it("gives photos and empty values a valid, seed-dependent avatar", () => {
    const photo = "data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASo=";
    for (const raw of [photo, "", undefined, "junk"]) {
      const config = avatarFor(raw, "ana@example.com");
      expect(parseAvatar(serializeAvatar(config))).toEqual(config);
      expect(config).toEqual(avatarFor(raw, "ana@example.com"));
    }
    const looks = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((s) => serializeAvatar(avatarFor("", s))));
    expect(looks.size).toBeGreaterThan(5);
  });
});

describe("randomAvatar", () => {
  it("is deterministic per seed and always valid", () => {
    for (let i = 0; i < 300; i++) {
      const seed = `user${i}@example.com`;
      const config = randomAvatar(seed);
      expect(randomAvatar(seed)).toEqual(config);
      const text = serializeAvatar(config);
      expect(serializeAvatar(parseAvatar(text))).toBe(text);
      expect(parseAvatar(text)).toEqual(config);
    }
  });

  it("differs between seeds and works without one", () => {
    expect(serializeAvatar(randomAvatar("a"))).not.toBe(serializeAvatar(randomAvatar("b")));
    const config = randomAvatar();
    expect(parseAvatar(serializeAvatar(config))).toEqual(config);
  });
});

describe("renderAvatarSvg", () => {
  const config = parseAvatar(VALID);

  it("is self-contained, accessible and escapes the title", () => {
    const svg = renderAvatarSvg(config, { size: 40, title: `<b>"Ana" & 'Co'</b>` });
    expect(svg).toContain('role="img"');
    expect(svg).toContain('viewBox="-70 -70 140 140"');
    expect(svg).toContain('width="40"');
    expect(svg).not.toMatch(/<script/i);
    expect(svg).not.toMatch(/http|\/\/|javascript|<image|<use|<foreignObject|\son\w+=/i);
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("&lt;b&gt;&quot;Ana&quot; &amp; &#39;Co&#39;&lt;/b&gt;");
    expect([...svg.matchAll(/url\(([^)]*)\)/g)].every((m) => m[1].startsWith("#"))).toBe(true);
  });

  it("uses a distinct clipPath id for every call", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const svg = renderAvatarSvg(config, { size: 24 });
      const id = /<clipPath id="([^"]+)"/.exec(svg)?.[1];
      expect(id).toBeTruthy();
      expect(svg).toContain(`url(#${id})`);
      ids.add(id!);
    }
    expect(ids.size).toBe(5);
  });

  it("escapes attribute values from a hostile id prefix", () => {
    const svg = renderAvatarSvg(config, { size: 24, idPrefix: '"><script>x</script>' });
    expect(svg).not.toMatch(/<script/i);
  });

  it("draws every option combination without throwing", () => {
    for (const hair of HAIRS) {
      for (const head of HEADS) {
        const svg = renderAvatarSvg({ ...config, hair: hair.key, head: head.key }, { size: 32 });
        expect(svg.startsWith("<svg")).toBe(true);
        expect(svg.endsWith("</svg>")).toBe(true);
      }
    }
    expect(SKINS).toHaveLength(8);
    expect(HAIR_COLORS).toHaveLength(10);
    expect(ACCENT_COLORS).toHaveLength(8);
    expect(BACKGROUNDS).toHaveLength(8);
    expect(EXTRAS).toHaveLength(2);
  });

  it("follows the per-hairstyle headwear rules", () => {
    const fringe = "M-31,-12 Q-31,-44";
    const has = (c: typeof config, d: string) => avatarLayers(c).some((n) => String(n.attrs.d).startsWith(d));
    const base = { ...config, hair: "short" as const };
    expect(has({ ...base, head: "none" }, fringe)).toBe(true);
    expect(has({ ...base, head: "beret" }, fringe)).toBe(true);
    expect(has({ ...base, head: "headphones" }, fringe)).toBe(true);
    expect(has({ ...base, head: "cap" }, fringe)).toBe(false);
    const knot = (c: typeof config) => avatarLayers(c).some((n) => n.tag === "circle" && n.attrs.cy === -52 && n.attrs.r === 11);
    expect(knot({ ...config, hair: "bun", head: "none" })).toBe(true);
    expect(knot({ ...config, hair: "bun", head: "beret" })).toBe(false);
    for (const hair of HAIRS) {
      for (const head of ["cap", "beanie"] as const) {
        const hairLayers = (hc: typeof config) => avatarLayers(hc).filter((n) => n.attrs.fill === HAIR_COLORS[hc.hairColor].hex);
        const withHat = hairLayers({ ...config, hair: hair.key, head }).length;
        const bare = hairLayers({ ...config, hair: hair.key, head: "none" }).length;
        if (hair.key === "none" || hair.key === "buzz") expect(withHat <= bare).toBe(true);
        else expect(withHat).toBeGreaterThan(0);
      }
    }
  });

});

describe("hairstyles and accessories", () => {
  const base = defaultAvatar("m");
  it("has the same number of hairstyles for each body", () => {
    expect(hairsFor("m")).toHaveLength(hairsFor("f").length);
    expect(hairsFor("m").length).toBeGreaterThanOrEqual(13);
  });
  it("renders every hair x headwear x glasses x earrings x neck x facial without throwing", () => {
    for (const body of ["m", "f"] as const) {
      for (const hair of hairsFor(body)) {
        for (const head of HEADS) {
          const c = { ...defaultAvatar(body), hair: hair.key, head: head.key };
          expect(renderAvatarSvg(c, { size: 32 }).startsWith("<svg")).toBe(true);
        }
      }
    }
    for (const g of GLASSES) for (const e of EARRINGS) for (const n of NECKS) for (const f of FACIALS) {
      const c = { ...base, glasses: g.key, earrings: e.key, neck: n.key, facial: f.key };
      expect(renderAvatarSvg(c, { size: 32 })).toContain("</svg>");
    }
  });
  it("keeps every hairstyle key through parse and serialize", () => {
    for (const body of ["m", "f"] as const) {
      for (const hair of hairsFor(body)) {
        const c = { ...defaultAvatar(body), hair: hair.key };
        expect(parseAvatar(serializeAvatar(c))).toEqual(c);
      }
    }
  });
});

describe("Preact and server output match", () => {
  /** Tag + path data + geometry attributes, in order, with ids stripped. */
  function shapes(markup: string): string[] {
    return [...markup.matchAll(/<(\w+)([^>]*?)\/?>/g)].map(([, tag, attrs]) =>
      `${tag}${attrs.replace(/\s(id|clip-path)="[^"]*"/g, "").replace(/\s+/g, " ").trim()}`,
    );
  }

  it("renders the same shapes for many avatars", () => {
    for (let i = 0; i < 40; i++) {
      const config = randomAvatar(`s${i}`);
      const server = renderAvatarSvg(config, { size: 30, title: "Ana", className: "avatar" });
      const client = render(h(AvatarSvg, { config, size: 30, title: "Ana", class: "avatar" }));
      expect(shapes(client)).toEqual(shapes(server));
      expect(client).toContain("<title>Ana</title>");
    }
  });
});

describe("avatar editor labels", () => {
  const sections = [
    ["skins", SKINS], ["hairColors", HAIR_COLORS], ["accents", ACCENT_COLORS], ["backgrounds", BACKGROUNDS],
  ] as const;
  const tables = [
    ["hair", HAIRS], ["eyes", EYES], ["brows", BROWS], ["mouths", MOUTHS], ["facials", FACIALS],
    ["extras", EXTRAS], ["glasses", GLASSES], ["earrings", EARRINGS], ["heads", HEADS],
    ["necks", NECKS], ["tops", TOPS], ["body", BODIES],
  ] as const;

  for (const [locale, dict] of [["es", es], ["en", en]] as const) {
    it(`labels every colour and option in ${locale}`, () => {
      const labels = dict.avatar as unknown as Record<string, Record<string, string>>;
      for (const [section, items] of sections) {
        for (const item of items) expect(labels[section][item.nameKey], `${section}.${item.nameKey}`).toBeTruthy();
      }
      for (const [section, items] of tables) {
        for (const item of items) expect(labels[section][item.key], `${section}.${item.key}`).toBeTruthy();
      }
    });
  }
});

describe("renderAvatarSvg crop and decorative", () => {
  it("keeps the default viewBox, and supports a crop and decorative mode", () => {
    const c = defaultAvatar("f");
    expect(renderAvatarSvg(c, { size: 40, title: "Ana" })).toContain('viewBox="-70 -70 140 140"');
    const thumb = renderAvatarSvg(c, { size: 40, title: "Ana", viewBox: "-52 -70 104 104", decorative: true });
    expect(thumb).toContain('viewBox="-52 -70 104 104"');
    expect(thumb).toContain('aria-hidden="true"');
    expect(thumb).not.toContain("<title>");
    expect(thumb).not.toContain('role="img"');
  });
});

describe("body-specific options", () => {
  const hairOk = (c: ReturnType<typeof parseAvatar>) => hairsFor(c.body).some((h) => h.key === c.hair);
  const raw = (o: object) => JSON.stringify({ ...JSON.parse(VALID), ...o });

  it("random avatars are valid for their body", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const c = randomAvatar(`seed-${i}`);
      expect(hairOk(c), `${c.body} ${c.hair}`).toBe(true);
      if (c.body === "f") expect(c.facial).toBe("none");
      expect(facialsFor(c.body).some((f) => f.key === c.facial)).toBe(true);
      seen.add(`${c.body}:${c.hair}`);
      const forced = randomAvatar(`seed-${i}`, "m");
      expect(forced.body).toBe("m");
      expect(hairOk(forced)).toBe(true);
    }
    expect(seen.has("f:pixie") && seen.has("f:braids") && seen.has("m:buzz")).toBe(true);
    for (const body of ["f", "m"] as const) {
      const d = defaultAvatar(body);
      expect(hairOk(d)).toBe(true);
      expect(parseAvatar(serializeAvatar(d))).toEqual(d);
    }
  });

  it("parseAvatar repairs body-invalid combinations", () => {
    expect(parseAvatar(raw({ body: "f", facial: "beard" })).facial).toBe("none");
    expect(parseAvatar(raw({ body: "f", hair: "buzz" })).hair).toBe("bob");
    expect(parseAvatar(raw({ body: "m", hair: "bob" })).hair).toBe("short");
    expect(parseAvatar(raw({ body: "m", hair: "afro", facial: "stubble" }))).toMatchObject({ hair: "afro", facial: "stubble" });
    expect(parseAvatar(raw({ body: "f", hair: "pixie" })).hair).toBe("pixie");
  });

  it("switching body keeps shared choices and maps the rest", () => {
    const f = { ...defaultAvatar("f"), hair: "braids" as const, glasses: "round" as const, skin: 5 };
    const m = switchBody(f, "m");
    expect(m).toMatchObject({ body: "m", hair: "short", glasses: "round", skin: 5, facial: "none" });
    const bearded = { ...defaultAvatar("m"), hair: "buzz" as const, facial: "beard" as const, head: "cap" as const };
    expect(switchBody(bearded, "f")).toMatchObject({ body: "f", hair: "bob", facial: "none", head: "cap" });
    expect(switchBody({ ...bearded, hair: "afro" }, "f").hair).toBe("afro");
    expect(switchBody(f, "f")).toEqual(f);
  });

  it("draws stubble as a soft flat shape, not dots", () => {
    const c = { ...defaultAvatar("m"), facial: "stubble" as const };
    const nodes = stubble(c, paletteOf(c));
    expect(nodes.length).toBeGreaterThan(0);
    for (const n of nodes) {
      if (n.tag === "circle") expect(Number(n.attrs.r)).toBeGreaterThanOrEqual(1.5);
      expect(String(n.attrs.d ?? "")).not.toMatch(/h\.\d/);
      expect(Number(n.attrs.opacity)).toBeLessThanOrEqual(0.5);
    }
    expect(nodes.filter((n) => n.tag === "circle")).toHaveLength(0);
    expect(stubble({ ...c, facial: "none" }, paletteOf(c))).toEqual([]);
  });
});
