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
  MAX_AVATAR_CHARS,
  isAvatarJson,
  type AvatarConfig,
} from "../src/lib/avatar";
import { avatarLayers, stubble, paletteOf, type SvgNode } from "../src/lib/avatar-parts";
import { renderAvatarSvg } from "../src/lib/avatar-render";

const VALID = JSON.stringify({
  v: 1, body: "f", skin: 2, hair: "bob", hairColor: 2, eyes: "dot", brows: "soft", mouth: "smile",
  facial: "none", extras: ["blush"], glasses: "none", earrings: "none", head: "beret", neck: "none",
  top: "stripes", topColor: 1, accColor: 0, bg: 0,
});

/** Tag + path data + geometry attributes, in order, with ids stripped. */
function shapes(markup: string): string[] {
  return [...markup.matchAll(/<(\w+)([^>]*?)\/?>/g)].map(([, tag, attrs]) =>
    `${tag}${attrs.replace(/\s(id|clip-path)="[^"]*"/g, "").replace(/\s+/g, " ").trim()}`,
  );
}

/** The drawing layers with the head/body groups unwrapped, so tests can look at single shapes. */
function flat(nodes: SvgNode[]): SvgNode[] {
  return nodes.flatMap((n) => (n.tag === "g" ? flat((n.children ?? []).filter((c): c is SvgNode => typeof c !== "string")) : [n]));
}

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
    expect(EXTRAS).toHaveLength(4);
  });

  it("follows the per-hairstyle headwear rules", () => {
    const fringe = "M-31,-12 Q-31,-44";
    const has = (c: typeof config, d: string) => flat(avatarLayers(c)).some((n) => String(n.attrs.d).startsWith(d));
    const base = { ...config, hair: "short" as const };
    expect(has({ ...base, head: "none" }, fringe)).toBe(true);
    expect(has({ ...base, head: "beret" }, fringe)).toBe(true);
    expect(has({ ...base, head: "headphones" }, fringe)).toBe(true);
    expect(has({ ...base, head: "cap" }, fringe)).toBe(false);
    const knot = (c: typeof config) => flat(avatarLayers(c)).some((n) => n.tag === "circle" && n.attrs.cy === -52 && n.attrs.r === 11);
    expect(knot({ ...config, hair: "bun", head: "none" })).toBe(true);
    expect(knot({ ...config, hair: "bun", head: "beret" })).toBe(false);
    for (const hair of HAIRS) {
      for (const head of ["cap", "beanie", "bucket", "bandana"] as const) {
        const hairLayers = (hc: typeof config) => flat(avatarLayers(hc)).filter((n) => n.attrs.fill === HAIR_COLORS[hc.hairColor].hex);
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

// ---------------------------------------------------------------------------
// Polish pass: more options, same stored format

/** Every key that was valid before the polish pass: stored configs reference these. */
const LEGACY = {
  hairM: ["none", "short", "buzz", "wavy", "curly-short", "side-swept", "middle-part", "pompadour", "crop", "mullet", "quiff", "man-bun", "shoulder", "afro"],
  hairF: ["bob", "long", "long-curly", "ponytail", "bun", "pixie", "braids", "lob-bangs", "curtain-bangs", "high-ponytail", "space-buns", "wavy-long", "half-up", "afro"],
  eyes: ["dot", "happy", "wink", "big"],
  brows: ["none", "soft", "bold"],
  mouth: ["smile", "grin", "neutral", "surprised"],
  facial: ["none", "stubble", "moustache", "beard"],
  extras: ["freckles", "blush"],
  glasses: ["none", "round", "square"],
  earrings: ["none", "hoops", "studs"],
  head: ["none", "beret", "cap", "beanie", "headphones"],
  neck: ["none", "scarf", "bowtie"],
  top: ["tshirt", "stripes", "hoodie", "shirt"],
};
const NEW_KEYS = {
  hairM: ["textured-crop", "fade", "slick-back", "undercut", "curtains", "shag", "locs", "twists", "box-braids"],
  hairF: ["french-bob", "sleek-long", "chignon", "pigtails", "curtains", "shag", "locs", "twists", "box-braids"],
  eyes: ["almond", "lashes", "sleepy", "closed"],
  brows: ["arched", "thick", "thin"],
  mouth: ["soft", "smirk", "laugh"],
  extras: ["mole", "nose-stud"],
  glasses: ["cat-eye", "shades"],
  earrings: ["drops"],
  head: ["bucket", "bandana", "headband"],
  neck: ["necklace", "pearls"],
  top: ["turtleneck", "sweater", "blazer", "denim", "overalls"],
};

describe("polish pass: stored configs and new options", () => {
  const raw = (body: "f" | "m", o: object) => JSON.stringify({ ...JSON.parse(VALID), body, ...o });

  it("still parses every key that was valid before", () => {
    for (const [body, hairs] of [["m", LEGACY.hairM], ["f", LEGACY.hairF]] as const) {
      for (const hair of hairs) expect(parseAvatar(raw(body, { hair })).hair, `${body} ${hair}`).toBe(hair);
    }
    const fields: [string, string[], keyof AvatarConfig][] = [
      ["eyes", LEGACY.eyes, "eyes"], ["brows", LEGACY.brows, "brows"], ["mouth", LEGACY.mouth, "mouth"],
      ["glasses", LEGACY.glasses, "glasses"], ["earrings", LEGACY.earrings, "earrings"], ["head", LEGACY.head, "head"],
      ["neck", LEGACY.neck, "neck"], ["top", LEGACY.top, "top"],
    ];
    for (const [field, keys, prop] of fields) {
      for (const key of keys) expect(parseAvatar(raw("m", { [field]: key }))[prop], `${field} ${key}`).toBe(key);
    }
    for (const facial of LEGACY.facial) expect(parseAvatar(raw("m", { facial })).facial).toBe(facial);
    expect(parseAvatar(raw("f", { extras: LEGACY.extras })).extras).toEqual(["freckles", "blush"]);
  });

  it("accepts every new key", () => {
    for (const [body, hairs] of [["m", NEW_KEYS.hairM], ["f", NEW_KEYS.hairF]] as const) {
      for (const hair of hairs) expect(parseAvatar(raw(body, { hair })).hair, `${body} ${hair}`).toBe(hair);
    }
    expect(parseAvatar(raw("f", { hair: "pigtails" })).hair).toBe("pigtails");
    // Body-specific styles still repair for the other body.
    expect(parseAvatar(raw("m", { hair: "pigtails" })).hair).toBe("short");
    expect(parseAvatar(raw("f", { hair: "fade" })).hair).toBe("bob");
    const fields: [string, string[], keyof AvatarConfig][] = [
      ["eyes", NEW_KEYS.eyes, "eyes"], ["brows", NEW_KEYS.brows, "brows"], ["mouth", NEW_KEYS.mouth, "mouth"],
      ["glasses", NEW_KEYS.glasses, "glasses"], ["earrings", NEW_KEYS.earrings, "earrings"], ["head", NEW_KEYS.head, "head"],
      ["neck", NEW_KEYS.neck, "neck"], ["top", NEW_KEYS.top, "top"],
    ];
    for (const [field, keys, prop] of fields) {
      for (const key of keys) expect(parseAvatar(raw("f", { [field]: key }))[prop], `${field} ${key}`).toBe(key);
    }
    expect(parseAvatar(raw("f", { extras: ["nose-stud", "mole", "blush"] })).extras).toEqual(["blush", "mole", "nose-stud"]);
  });

  it("has at least 8 new hairstyles and keeps the two bodies balanced", () => {
    const old = new Set([...LEGACY.hairM, ...LEGACY.hairF]);
    expect(HAIRS.filter((h) => !old.has(h.key)).length).toBeGreaterThanOrEqual(8);
    expect(hairsFor("m")).toHaveLength(hairsFor("f").length);
    for (const key of ["locs", "twists", "box-braids", "afro"]) {
      expect(HAIRS.find((h) => h.key === key)?.bodies).toEqual(["f", "m"]);
    }
  });

  it("draws every new option, and the string output matches the Preact output", () => {
    const check = (c: AvatarConfig) => {
      const server = renderAvatarSvg(c, { size: 40, title: "Ana", className: "avatar" });
      const client = render(h(AvatarSvg, { config: c, size: 40, title: "Ana", class: "avatar" }));
      expect(shapes(client)).toEqual(shapes(server));
      expect(server).not.toMatch(/<script|<image|<use|<foreignObject|javascript|http|\son\w+=/i);
      expect(server).not.toMatch(/NaN|undefined/);
      expect([...server.matchAll(/url\(([^)]*)\)/g)].every((m) => m[1].startsWith("#"))).toBe(true);
    };
    for (const [body, hairs] of [["m", NEW_KEYS.hairM], ["f", NEW_KEYS.hairF]] as const) {
      for (const hair of hairs) {
        check({ ...defaultAvatar(body), hair: hair as AvatarConfig["hair"] });
        check({ ...defaultAvatar(body), hair: hair as AvatarConfig["hair"], head: "beret" });
        check({ ...defaultAvatar(body), hair: hair as AvatarConfig["hair"], head: "bucket" });
      }
    }
    const base = defaultAvatar("f");
    for (const eyes of NEW_KEYS.eyes) check({ ...base, eyes: eyes as AvatarConfig["eyes"] });
    for (const brows of NEW_KEYS.brows) check({ ...base, brows: brows as AvatarConfig["brows"] });
    for (const mouth of NEW_KEYS.mouth) {
      check({ ...base, mouth: mouth as AvatarConfig["mouth"] });
      check({ ...defaultAvatar("m"), mouth: mouth as AvatarConfig["mouth"], facial: "beard" });
    }
    for (const g of NEW_KEYS.glasses) check({ ...base, glasses: g as AvatarConfig["glasses"] });
    for (const e of NEW_KEYS.earrings) check({ ...base, earrings: e as AvatarConfig["earrings"] });
    for (const x of NEW_KEYS.head) for (const hair of HAIRS) check({ ...base, hair: hair.key, head: x as AvatarConfig["head"] });
    for (const n of NEW_KEYS.neck) check({ ...base, neck: n as AvatarConfig["neck"] });
    for (const t of NEW_KEYS.top) for (const n of NECKS) check({ ...base, top: t as AvatarConfig["top"], neck: n.key });
    check({ ...base, extras: ["freckles", "blush", "mole", "nose-stud"] });
  });

  it("draws every table entry on a plain face (nothing is empty)", () => {
    const empty = (c: AvatarConfig) => flat(avatarLayers(c)).length;
    const base = defaultAvatar("f");
    for (const t of TOPS) expect(empty({ ...base, top: t.key })).toBeGreaterThan(10);
    for (const e of EYES) expect(empty({ ...base, eyes: e.key })).toBeGreaterThan(10);
    const noBrows = flat(avatarLayers({ ...base, brows: "none" })).length;
    for (const b of BROWS.slice(1)) expect(flat(avatarLayers({ ...base, brows: b.key })).length).toBeGreaterThan(noBrows);
    const neckNone = flat(avatarLayers({ ...base, neck: "none" })).length;
    for (const n of NECKS.slice(1)) expect(flat(avatarLayers({ ...base, neck: n.key })).length).toBeGreaterThan(neckNone);
  });

  it("random avatars are valid for 500 seeds, use the new options and combine sensibly", () => {
    const seen: Record<string, Set<string>> = {};
    const mark = (field: string, key: string) => (seen[field] ??= new Set()).add(key);
    for (let i = 0; i < 1500; i++) {
      const c = randomAvatar(`polish-${i}`);
      const text = serializeAvatar(c);
      expect(text.length).toBeLessThanOrEqual(MAX_AVATAR_CHARS);
      expect(parseAvatar(text)).toEqual(c);
      if (i < 500) expect(hairsFor(c.body).some((x) => x.key === c.hair)).toBe(true);
      // Neckwear fits the top.
      if (c.top === "turtleneck") expect(c.neck).toBe("none");
      if (c.neck === "bowtie") expect(["shirt", "blazer"]).toContain(c.top);
      // Accessories stay visible against the top.
      expect(c.accColor).not.toBe(c.topColor);
      mark("hair", `${c.body}:${c.hair}`);
      for (const f of ["eyes", "brows", "mouth", "glasses", "earrings", "head", "neck", "top"] as const) mark(f, c[f]);
      for (const e of c.extras) mark("extras", e);
    }
    for (const key of NEW_KEYS.hairM) expect(seen.hair.has(`m:${key}`), `m:${key}`).toBe(true);
    for (const key of NEW_KEYS.hairF) expect(seen.hair.has(`f:${key}`), `f:${key}`).toBe(true);
    for (const field of ["eyes", "brows", "mouth", "extras", "glasses", "earrings", "head", "neck", "top"] as const) {
      for (const key of NEW_KEYS[field]) expect(seen[field].has(key), `${field}:${key}`).toBe(true);
    }
  });

  it("the largest possible config still fits in MAX_AVATAR_CHARS", () => {
    const biggest: AvatarConfig = {
      v: 1, body: "m", skin: 7, hair: "textured-crop", hairColor: 9, eyes: "surprised" as never, brows: "arched", mouth: "surprised",
      facial: "moustache", extras: ["freckles", "blush", "mole", "nose-stud"], glasses: "cat-eye", earrings: "drops",
      head: "headphones", neck: "necklace", top: "turtleneck", topColor: 7, accColor: 7, bg: 7,
    };
    biggest.eyes = "lashes";
    const text = serializeAvatar(biggest);
    expect(text.length).toBeLessThanOrEqual(MAX_AVATAR_CHARS);
    expect(isAvatarJson(text)).toBe(true);
    expect(parseAvatar(text)).toEqual(biggest);
  });
});
