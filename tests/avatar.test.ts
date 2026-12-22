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
import {
  avatarLayers,
  ears,
  earrings,
  eyes,
  FACE,
  hairFront,
  head,
  headwear,
  mouth,
  moustache,
  nose,
  paletteOf,
  stubble,
  type SvgNode,
} from "../src/lib/avatar-parts";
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
    const base = { ...config, hair: "short" as const, head: "none" as const };
    const has = (c: typeof config, d: unknown) => flat(avatarLayers(c)).some((n) => n.attrs.d === d);
    const fringe = hairFront(base, paletteOf(base)).find((n) => n.attrs.fill === HAIR_COLORS[base.hairColor].hex)?.attrs.d;
    expect(fringe).toBeTruthy();
    expect(has({ ...base, head: "none" }, fringe)).toBe(true);
    expect(has({ ...base, head: "beret" }, fringe)).toBe(true);
    expect(has({ ...base, head: "headphones" }, fringe)).toBe(true);
    expect(has({ ...base, head: "cap" }, fringe)).toBe(false);
    const knot = (c: typeof config) => flat(avatarLayers(c)).some((n) => n.tag === "circle" && Number(n.attrs.cy) < -45 && n.attrs.fill === HAIR_COLORS[c.hairColor].hex);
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

// ---------------------------------------------------------------------------
// Drawing geometry (head space): features keep their distance on the face grid

type Point = [number, number];

/** Points along a path (absolute and relative M L H V Q C A Z; arcs by their end points). */
function trace(d: string): Point[] {
  const out: Point[] = [];
  let [x, y, x0, y0] = [0, 0, 0, 0];
  for (const [, cmd, args] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = (args.match(/-?(?:\d+\.\d+|\.\d+|\d+)/g) ?? []).map(Number);
    const k = cmd.toUpperCase();
    const size = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, A: 7, Z: 0 }[k];
    if (size === undefined) throw new Error(`unexpected path command ${cmd}`);
    if (size === 0) [x, y] = [x0, y0];
    for (let i = 0; size > 0 && i + size <= n.length; i += size) {
      const [ox, oy] = cmd === k ? [0, 0] : [x, y];
      const a = n.slice(i, i + size);
      const end: Point = k === "H" ? [a[0] + ox, y] : k === "V" ? [x, a[0] + oy] : [a[size - 2] + ox, a[size - 1] + oy];
      const pts: Point[] = [[x, y]];
      if (k === "Q" || k === "C") for (let j = 0; j < size - 2; j += 2) pts.push([a[j] + ox, a[j + 1] + oy]);
      pts.push(end);
      for (let step = k === "M" ? 12 : 0; step <= 12; step++) {
        // De Casteljau: works for lines, quadratics and cubics alike.
        let level = pts;
        while (level.length > 1) level = level.slice(1).map((p, j) => [0, 1].map((c) => level[j][c] + (p[c] - level[j][c]) * (step / 12)) as Point);
        out.push(level[0]);
      }
      [x, y] = end;
      if (k === "M") [x0, y0] = end;
    }
  }
  return out;
}

/** Outline points of the nodes, with `translate(0,n)` groups applied. */
function outline(nodes: SvgNode[], dy = 0): Point[] {
  return nodes.flatMap((n): Point[] => {
    const a = n.attrs;
    const shift = dy + Number(/^translate\(0,(-?[\d.]+)\)$/.exec(String(a.transform ?? ""))?.[1] ?? 0);
    if (n.tag === "g") return outline((n.children ?? []).filter((c): c is SvgNode => typeof c !== "string"), shift);
    let points: Point[];
    if (n.tag === "path") points = trace(String(a.d));
    else if (n.tag === "rect") points = [[Number(a.x), Number(a.y)], [Number(a.x) + Number(a.width), Number(a.y) + Number(a.height)]];
    else {
      const [rx, ry] = [Number(a.rx ?? a.r), Number(a.ry ?? a.r)];
      points = Array.from({ length: 24 }, (_, i) => [Number(a.cx) + rx * Math.cos((i * Math.PI) / 12), Number(a.cy) + ry * Math.sin((i * Math.PI) / 12)]);
    }
    return points.map(([x, y]) => [x, y + shift]);
  });
}
function box(nodes: SvgNode[]) {
  const all = nodes.map((n) => {
    const pts = outline([n]);
    const pad = n.attrs.stroke ? Number(n.attrs["stroke-width"]) / 2 : 0;
    const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
    return { left: Math.min(...xs) - pad, right: Math.max(...xs) + pad, top: Math.min(...ys) - pad, bottom: Math.max(...ys) + pad };
  });
  return {
    left: Math.min(...all.map((b) => b.left)),
    right: Math.max(...all.map((b) => b.right)),
    top: Math.min(...all.map((b) => b.top)),
    bottom: Math.max(...all.map((b) => b.bottom)),
  };
}

describe("face geometry", () => {
  const faces = (["f", "m"] as const).flatMap((body) =>
    MOUTHS.flatMap((m) => FACIALS.map((f): AvatarConfig => ({ ...defaultAvatar(body), mouth: m.key, facial: f.key }))),
  );

  it("lays the features out on a classic grid", () => {
    const face = box(head(defaultAvatar("f"), paletteOf(defaultAvatar("f"))));
    const middle = (face.top + face.bottom) / 2;
    expect(FACE.eyeY).toBeGreaterThan(middle);
    expect(FACE.eyeY - middle).toBeLessThan(5);
    expect(Math.abs(FACE.noseTip - (FACE.eyeY + FACE.chin) / 2)).toBeLessThan(4);
    expect((FACE.mouthY - FACE.noseTip) / (FACE.chin - FACE.noseTip)).toBeCloseTo(1 / 3, 1);
  });

  it("keeps every mouth clear of the nose, above the chin and narrower than the eyes", () => {
    for (const c of faces) {
      const p = paletteOf(c);
      const label = `${c.body} ${c.mouth} ${c.facial}`;
      const m = box(mouth(c, p));
      const n = box(nose(c, p));
      expect(n.bottom, label).toBeLessThanOrEqual(FACE.noseTip + 0.1);
      expect(m.top, label).toBeGreaterThanOrEqual(FACE.noseTip + FACE.philtrum);
      expect(m.top - n.bottom, label).toBeGreaterThanOrEqual(FACE.philtrum - 0.1);
      expect(m.bottom, label).toBeLessThanOrEqual(FACE.chin - 0.5);
      expect(m.right, label).toBeLessThanOrEqual(FACE.eyeX);
      expect(m.left, label).toBeGreaterThanOrEqual(-FACE.eyeX);
    }
  });

  it("leaves every mouth visible with every facial hair", () => {
    for (const c of faces) {
      const p = paletteOf(c);
      // The mouth is painted over beards and stubble; a moustache only touches its upper edge.
      const layers = flat(avatarLayers(c)).map((n) => n.attrs.d);
      const at = (nodes: SvgNode[]) => layers.indexOf(nodes[0].attrs.d);
      if (c.facial === "stubble") expect(at(mouth(c, p))).toBeGreaterThan(at(stubble(c, p)));
      if (c.facial === "moustache") {
        const lowest = Math.max(...outline(moustache(c, p)).filter(([x]) => Math.abs(x) < 1).map(([, y]) => y));
        expect(box(mouth(c, p)).bottom - lowest, `${c.body} ${c.mouth}`).toBeGreaterThan(2);
      }
    }
  });

  it("hangs earrings from the ear lobes, on both sides, with any hairstyle", () => {
    for (const hair of HAIRS) {
      for (const e of EARRINGS.slice(1)) {
        const c: AvatarConfig = { ...defaultAvatar(hair.bodies[0]), hair: hair.key, earrings: e.key };
        const p = paletteOf(c);
        const label = `${hair.key} ${e.key}`;
        const nodes = earrings(c, p);
        const skin = nodes.filter((n) => n.attrs.fill === p.skin);
        const jewel = box(nodes.filter((n) => n.attrs.fill !== p.skin));
        // Nothing floats: the jewel starts at the lobe and hangs down from it.
        expect(jewel.top, label).toBeLessThan(FACE.lobeY);
        expect(jewel.top, label).toBeGreaterThan(FACE.lobeY - 3);
        expect(jewel.bottom, label).toBeGreaterThan(FACE.lobeY);
        expect(jewel.left, label).toBeCloseTo(-jewel.right, 1);
        expect(nodes.some((n) => n.tag === "circle" && Math.abs(Number(n.attrs.cx)) === FACE.lobeX && n.attrs.cy === FACE.lobeY), label).toBe(true);
        // The lobe itself: part of the ear, or peeking out below hair that covers it.
        const lobe = box(hair.hidesEars ? skin : ears(c, p));
        expect(lobe.right, label).toBeGreaterThan(FACE.lobeX);
        expect(lobe.top, label).toBeLessThan(FACE.lobeY);
        expect(lobe.bottom, label).toBeGreaterThan(FACE.lobeY);
      }
    }
  });

  it("keeps ears between the eye line and just below the nose", () => {
    const c = { ...defaultAvatar("m") };
    const e = box(ears(c, paletteOf(c)));
    expect(e.top).toBeGreaterThan(FACE.eyeY - 6);
    expect(e.bottom).toBeLessThan(FACE.noseTip + 2.5);
  });

  it("never lets a hat cover the eyes", () => {
    for (const hair of HAIRS) {
      for (const hat of ["beret", "cap", "beanie", "bucket", "bandana"] as const) {
        const c: AvatarConfig = { ...defaultAvatar(hair.bodies[0]), hair: hair.key, head: hat, eyes: "big" };
        const p = paletteOf(c);
        const low = Math.max(...outline(headwear(c, p)).filter(([x]) => Math.abs(x) < 17).map(([, y]) => y));
        expect(low, `${hair.key} ${hat}`).toBeLessThan(box(eyes(c, p)).top);
      }
    }
  });

  it("draws f and m faces differently (jaw, lips)", () => {
    const f = { ...defaultAvatar("f"), hair: "afro" as const };
    const m = { ...f, body: "m" as const };
    const p = paletteOf(f);
    const jaw = (c: AvatarConfig) => Math.max(...outline(head(c, p)).filter(([, y]) => y > 14).map(([x]) => x));
    expect(jaw(m)).toBeGreaterThan(jaw(f));
    expect(mouth(f, p).some((n) => n.attrs.fill === p.lip)).toBe(true);
    expect(mouth(m, p).some((n) => n.attrs.fill === p.lip)).toBe(false);
  });

  it("stays small", () => {
    const sizes = Array.from({ length: 1000 }, (_, i) => renderAvatarSvg(randomAvatar(`size-${i}`), { size: 40 }).length);
    expect(sizes.reduce((a, b) => a + b) / sizes.length).toBeLessThan(6000);
    expect(Math.max(...sizes)).toBeLessThan(9500);
  });
});
