/**
 * Drawn avatars: config model, option tables, validation and random generation.
 * Stored in `users.avatar` as compact JSON (v1). Anything else renders as a
 * random avatar derived from the user id (see `avatarFor`).
 *
 * Adding an item = one new entry in the relevant table (and, for a new look,
 * a case in `avatar-parts.ts`). Palette `nameKey`s map to i18n labels later.
 */

export interface Swatch {
  hex: string;
  nameKey: string;
}

export const SKINS: readonly Swatch[] = [
  { hex: "#F5D6C0", nameKey: "skin1" },
  { hex: "#F2D3BC", nameKey: "skin2" },
  { hex: "#E8B892", nameKey: "skin3" },
  { hex: "#D9A07A", nameKey: "skin4" },
  { hex: "#C68B5E", nameKey: "skin5" },
  { hex: "#A66E4A", nameKey: "skin6" },
  { hex: "#8D5A3B", nameKey: "skin7" },
  { hex: "#5B3A29", nameKey: "skin8" },
];

/** First 7 are natural; the last 3 are the "fun" colours. */
export const HAIR_COLORS: readonly Swatch[] = [
  { hex: "#1F1A17", nameKey: "black" },
  { hex: "#3B2A20", nameKey: "darkBrown" },
  { hex: "#6B3F25", nameKey: "brown" },
  { hex: "#B4472A", nameKey: "auburn" },
  { hex: "#D8B25A", nameKey: "blond" },
  { hex: "#E9E1C8", nameKey: "platinum" },
  { hex: "#9A9A9A", nameKey: "grey" },
  { hex: "#4A6FA5", nameKey: "blue" },
  { hex: "#D97BA6", nameKey: "pink" },
  { hex: "#5F8F6B", nameKey: "green" },
];
export const NATURAL_HAIR_COLORS = 7;

export const ACCENT_COLORS: readonly Swatch[] = [
  { hex: "#C4553D", nameKey: "terracotta" },
  { hex: "#2E4A6B", nameKey: "navy" },
  { hex: "#3F7F74", nameKey: "teal" },
  { hex: "#6E5A9E", nameKey: "violet" },
  { hex: "#5F7A61", nameKey: "sage" },
  { hex: "#4A4E57", nameKey: "slate" },
  { hex: "#8E3B46", nameKey: "wine" },
  { hex: "#E9C46A", nameKey: "mustard" },
];

export const BACKGROUNDS: readonly Swatch[] = [
  { hex: "#F6E3D3", nameKey: "peach" },
  { hex: "#DCEBE6", nameKey: "mint" },
  { hex: "#E7E1F2", nameKey: "lilac" },
  { hex: "#E3ECDD", nameKey: "sage" },
  { hex: "#F4E6C8", nameKey: "sand" },
  { hex: "#E2E8F1", nameKey: "sky" },
  { hex: "#F3DDE4", nameKey: "rose" },
  { hex: "#E6E6E6", nameKey: "grey" },
];

export const BODIES = [{ key: "f" }, { key: "m" }] as const;

/**
 * `bodies`: which looks may use the item (hairstyles and facial hair are split by body).
 * `hidesEars`: hair covers the ears.
 * Headwear rules per hairstyle: a beret keeps the front hair (except a `knot` on top); cap and beanie
 * hide the top of the front hair, leaving `sides` (temple locks below the brim) visible.
 * Headphones hide nothing. Hair-back always stays visible.
 */
export const HAIRS = [
  { key: "none", hidesEars: false, sides: false, knot: false, bodies: ["m"] },
  { key: "short", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "buzz", hidesEars: false, sides: false, knot: false, bodies: ["m"] },
  { key: "wavy", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "curly-short", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "side-swept", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "middle-part", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "pompadour", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "crop", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "mullet", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "quiff", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "man-bun", hidesEars: false, sides: true, knot: true, bodies: ["m"] },
  { key: "shoulder", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "bob", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "long", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "long-curly", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "ponytail", hidesEars: false, sides: true, knot: false, bodies: ["f"] },
  { key: "bun", hidesEars: false, sides: true, knot: true, bodies: ["f"] },
  { key: "pixie", hidesEars: false, sides: true, knot: false, bodies: ["f"] },
  { key: "braids", hidesEars: false, sides: true, knot: false, bodies: ["f"] },
  { key: "lob-bangs", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "curtain-bangs", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "high-ponytail", hidesEars: false, sides: true, knot: false, bodies: ["f"] },
  { key: "space-buns", hidesEars: false, sides: true, knot: true, bodies: ["f"] },
  { key: "wavy-long", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "half-up", hidesEars: true, sides: true, knot: true, bodies: ["f"] },
  { key: "afro", hidesEars: true, sides: true, knot: false, bodies: ["f", "m"] },
  // Added in the polish pass (appended: stored configs reference keys, never positions).
  { key: "textured-crop", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "fade", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "slick-back", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "undercut", hidesEars: false, sides: true, knot: false, bodies: ["m"] },
  { key: "french-bob", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "sleek-long", hidesEars: true, sides: true, knot: false, bodies: ["f"] },
  { key: "chignon", hidesEars: false, sides: true, knot: false, bodies: ["f"] },
  { key: "pigtails", hidesEars: false, sides: true, knot: false, bodies: ["f"] },
  { key: "curtains", hidesEars: true, sides: true, knot: false, bodies: ["f", "m"] },
  { key: "shag", hidesEars: true, sides: true, knot: false, bodies: ["f", "m"] },
  { key: "locs", hidesEars: false, sides: true, knot: false, bodies: ["f", "m"] },
  { key: "twists", hidesEars: false, sides: true, knot: false, bodies: ["f", "m"] },
  { key: "box-braids", hidesEars: true, sides: true, knot: false, bodies: ["f", "m"] },
] as const;

export const EYES = [
  { key: "dot" },
  { key: "happy" },
  { key: "wink" },
  { key: "big" },
  { key: "almond" },
  { key: "lashes" },
  { key: "sleepy" },
  { key: "closed" },
] as const;
export const BROWS = [
  { key: "none" },
  { key: "soft" },
  { key: "bold" },
  { key: "arched" },
  { key: "thick" },
  { key: "thin" },
] as const;
export const MOUTHS = [
  { key: "smile" },
  { key: "grin" },
  { key: "neutral" },
  { key: "surprised" },
  { key: "soft" },
  { key: "smirk" },
  { key: "laugh" },
] as const;
export const FACIALS = [
  { key: "none", bodies: ["f", "m"] },
  { key: "stubble", bodies: ["m"] },
  { key: "moustache", bodies: ["m"] },
  { key: "beard", bodies: ["m"] },
] as const;
export const EXTRAS = [{ key: "freckles" }, { key: "blush" }, { key: "mole" }, { key: "nose-stud" }] as const;
export const GLASSES = [
  { key: "none" },
  { key: "round" },
  { key: "square" },
  { key: "cat-eye" },
  { key: "shades" },
] as const;
export const EARRINGS = [{ key: "none" }, { key: "hoops" }, { key: "studs" }, { key: "drops" }] as const;
export const HEADS = [
  { key: "none" },
  { key: "beret" },
  { key: "cap" },
  { key: "beanie" },
  { key: "headphones" },
  { key: "bucket" },
  { key: "bandana" },
  { key: "headband" },
] as const;
export const NECKS = [
  { key: "none" },
  { key: "scarf" },
  { key: "bowtie" },
  { key: "necklace" },
  { key: "pearls" },
] as const;
export const TOPS = [
  { key: "tshirt" },
  { key: "stripes" },
  { key: "hoodie" },
  { key: "shirt" },
  { key: "turtleneck" },
  { key: "sweater" },
  { key: "blazer" },
  { key: "denim" },
  { key: "overalls" },
] as const;

type Key<T extends readonly { key: string }[]> = T[number]["key"];
export type BodyKey = Key<typeof BODIES>;
export type HairKey = Key<typeof HAIRS>;
export type EyesKey = Key<typeof EYES>;
export type BrowsKey = Key<typeof BROWS>;
export type MouthKey = Key<typeof MOUTHS>;
export type FacialKey = Key<typeof FACIALS>;
export type ExtraKey = Key<typeof EXTRAS>;
export type GlassesKey = Key<typeof GLASSES>;
export type EarringsKey = Key<typeof EARRINGS>;
export type HeadKey = Key<typeof HEADS>;
export type NeckKey = Key<typeof NECKS>;
export type TopKey = Key<typeof TOPS>;

export interface AvatarConfig {
  v: 1;
  body: BodyKey;
  skin: number;
  hair: HairKey;
  hairColor: number;
  eyes: EyesKey;
  brows: BrowsKey;
  mouth: MouthKey;
  facial: FacialKey;
  extras: ExtraKey[];
  glasses: GlassesKey;
  earrings: EarringsKey;
  head: HeadKey;
  neck: NeckKey;
  top: TopKey;
  topColor: number;
  accColor: number;
  bg: number;
}

export const MAX_AVATAR_CHARS = 500;

interface ByBody {
  key: string;
  bodies: readonly BodyKey[];
}
/** Entries of a body-split table that are allowed for `body`. */
export function forBody<T extends ByBody>(table: readonly T[], body: BodyKey): T[] {
  return table.filter((t) => t.bodies.includes(body));
}
export const hairsFor = (body: BodyKey) => forBody(HAIRS, body);
export const facialsFor = (body: BodyKey) => forBody(FACIALS, body);
const DEFAULT_HAIR: Record<BodyKey, HairKey> = { f: "bob", m: "short" };

/**
 * Change the look, keeping every shared choice. A hairstyle or facial hair the new
 * body can't have becomes its default hairstyle / none.
 */
export function switchBody(c: AvatarConfig, body: BodyKey): AvatarConfig {
  return {
    ...c,
    body,
    hair: hairsFor(body).some((h) => h.key === c.hair) ? c.hair : DEFAULT_HAIR[body],
    facial: facialsFor(body).some((f) => f.key === c.facial) ? c.facial : "none",
  };
}

export function defaultAvatar(body: BodyKey = "f"): AvatarConfig {
  const f = body === "f";
  return {
    v: 1,
    body,
    skin: 2,
    hair: DEFAULT_HAIR[body],
    hairColor: f ? 2 : 1,
    eyes: "dot",
    brows: "soft",
    mouth: "smile",
    facial: "none",
    extras: f ? ["blush"] : [],
    glasses: "none",
    earrings: "none",
    head: "none",
    neck: "none",
    top: f ? "stripes" : "tshirt",
    topColor: f ? 1 : 0,
    accColor: 0,
    bg: 0,
  };
}

// ---------------------------------------------------------------------------
// Seeded PRNG (FNV-1a hash → mulberry32)

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic per seed; without a seed it is random. Always a valid config. */
export function randomAvatar(seed?: string, forcedBody?: BodyKey): AvatarConfig {
  const rand = mulberry32(hashSeed(seed ?? `r${Math.random()}${Date.now()}`));
  const int = (n: number) => Math.floor(rand() * n);
  const pick = <T extends { key: string }>(table: readonly T[]) => table[int(table.length)].key as T["key"];
  const chance = (p: number) => rand() < p;

  // Body first, then only that body's options.
  const rolled: BodyKey = chance(0.5) ? "f" : "m";
  const body = forcedBody ?? rolled;
  const hair = pick(hairsFor(body));
  const facials = facialsFor(body).filter((f) => f.key !== "none");
  const facial: FacialKey = facials.length > 0 && chance(0.4) ? pick(facials) : "none";
  // Soft details are common; the small jewellery-like ones are rare.
  const extras: ExtraKey[] = EXTRAS.filter((e) => chance(e.key === "freckles" || e.key === "blush" ? 0.3 : 0.1)).map((e) => e.key);
  const top = pick(TOPS);
  // Neckwear has to make sense on the top: nothing over a turtleneck, a bow tie only with a collar.
  const neckPool = NECKS.slice(1).filter((n) => {
    if (top === "turtleneck") return false;
    if (n.key === "bowtie") return top === "shirt" || top === "blazer";
    return true;
  });
  const topColor = int(ACCENT_COLORS.length);
  // Accessories take a different colour from the top so they stay visible.
  const accColor = (topColor + 1 + int(ACCENT_COLORS.length - 1)) % ACCENT_COLORS.length;
  return {
    v: 1,
    body,
    skin: int(SKINS.length),
    hair,
    hairColor: chance(0.12) ? NATURAL_HAIR_COLORS + int(HAIR_COLORS.length - NATURAL_HAIR_COLORS) : int(NATURAL_HAIR_COLORS),
    eyes: pick(EYES),
    brows: chance(0.12) ? "none" : pick(BROWS.slice(1)),
    mouth: pick(MOUTHS),
    facial,
    extras,
    glasses: chance(0.25) ? pick(GLASSES.slice(1)) : "none",
    earrings: chance(0.3) ? pick(EARRINGS.slice(1)) : "none",
    head: chance(0.3) ? pick(HEADS.slice(1)) : "none",
    neck: neckPool.length > 0 && chance(0.2) ? pick(neckPool) : "none",
    top,
    topColor,
    accColor,
    bg: int(BACKGROUNDS.length),
  };
}

// ---------------------------------------------------------------------------
// Parsing and serialising

function oneOf<T extends { key: string }>(table: readonly T[], value: unknown, fallback: T["key"]): T["key"] {
  return typeof value === "string" && table.some((t) => t.key === value) ? (value as T["key"]) : fallback;
}

function index(max: number, value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < max ? value : fallback;
}

function parseObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_AVATAR_CHARS) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    const obj = data as Record<string, unknown>;
    return obj.v === 1 ? obj : null;
  } catch {
    return null;
  }
}

/** True when `raw` is a v1 JSON avatar object (individual fields may still be repaired). */
export function isAvatarJson(raw: string | null | undefined): boolean {
  return parseObject(raw) !== null;
}

/** Never throws: bad input gives the default avatar, bad fields fall back one by one. */
export function parseAvatar(raw: string | null | undefined): AvatarConfig {
  const obj = parseObject(raw);
  if (!obj) return defaultAvatar("f");
  const body: BodyKey = oneOf(BODIES, obj.body, "f");
  const d = defaultAvatar(body);
  const extras = Array.isArray(obj.extras)
    ? EXTRAS.filter((e) => (obj.extras as unknown[]).includes(e.key)).map((e) => e.key)
    : d.extras;
  return {
    v: 1,
    body,
    skin: index(SKINS.length, obj.skin, d.skin),
    hair: oneOf(hairsFor(body), obj.hair, d.hair),
    hairColor: index(HAIR_COLORS.length, obj.hairColor, d.hairColor),
    eyes: oneOf(EYES, obj.eyes, d.eyes),
    brows: oneOf(BROWS, obj.brows, d.brows),
    mouth: oneOf(MOUTHS, obj.mouth, d.mouth),
    facial: oneOf(facialsFor(body), obj.facial, d.facial),
    extras,
    glasses: oneOf(GLASSES, obj.glasses, d.glasses),
    earrings: oneOf(EARRINGS, obj.earrings, d.earrings),
    head: oneOf(HEADS, obj.head, d.head),
    neck: oneOf(NECKS, obj.neck, d.neck),
    top: oneOf(TOPS, obj.top, d.top),
    topColor: index(ACCENT_COLORS.length, obj.topColor, d.topColor),
    accColor: index(ACCENT_COLORS.length, obj.accColor, d.accColor),
    bg: index(BACKGROUNDS.length, obj.bg, d.bg),
  };
}

/** Compact JSON with a stable key order. */
export function serializeAvatar(c: AvatarConfig): string {
  return JSON.stringify({
    v: 1,
    body: c.body,
    skin: c.skin,
    hair: c.hair,
    hairColor: c.hairColor,
    eyes: c.eyes,
    brows: c.brows,
    mouth: c.mouth,
    facial: c.facial,
    extras: c.extras,
    glasses: c.glasses,
    earrings: c.earrings,
    head: c.head,
    neck: c.neck,
    top: c.top,
    topColor: c.topColor,
    accColor: c.accColor,
    bg: c.bg,
  });
}

/** The stored avatar if it is a v1 JSON object; otherwise a varied one derived from `seed`. */
export function avatarFor(raw: string | null | undefined, seed: string): AvatarConfig {
  return isAvatarJson(raw) ? parseAvatar(raw) : randomAvatar(seed);
}
