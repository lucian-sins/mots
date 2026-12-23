import { existsSync, readFileSync, statSync } from "node:fs";
import { createClient } from "@libsql/client";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { DeckTile } from "../src/components/DeckTile";
import { IconPicker } from "../src/components/IconPicker";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { ClassRepo } from "../src/lib/classes";
import { normalizeDeckIdentity } from "../src/lib/deck-colors";
import { ensureSchema } from "../src/lib/db";
import { emojiPrefix, resolveIcon } from "../src/lib/deck-icons";
import { GroupRepo } from "../src/lib/groups";
import { ICON_SET_KEYS, iconSetValue, sanitizeGroupIcon } from "../src/lib/icon-set";

const T = "teacher@x.com";

async function repos() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  await client.execute({
    sql: "INSERT INTO users (email, password_hash, role, created_at, teacher, display_name) VALUES (?, 'x', 'member', ?, 1, 't')",
    args: [T, new Date().toISOString()],
  });
  const groups = new GroupRepo(client);
  return { client, groups, classes: new ClassRepo(client, groups) };
}

const classInput = { name: "A", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 0 };

describe("illustrated icon set", () => {
  it("has 16 icons with a webp asset and a label in both languages", () => {
    expect(ICON_SET_KEYS).toHaveLength(16);
    for (const key of ICON_SET_KEYS) {
      const file = new URL(`../public/icons/set/${key}.webp`, import.meta.url);
      expect(existsSync(file), key).toBe(true);
      expect(statSync(file).size, key).toBeLessThan(12_000);
      expect(en.deckUi.iconSet.names[key].trim(), key).not.toBe("");
      expect(es.deckUi.iconSet.names[key].trim(), key).not.toBe("");
    }
  });

  it("resolves img: to an image, icon: to line art, text to emoji, junk to nothing", () => {
    expect(resolveIcon("img:globe")).toEqual({ kind: "image", key: "globe", src: "/icons/set/globe.webp?v=2" });
    expect(resolveIcon("icon:globe")?.kind).toBe("line");
    expect(resolveIcon("🇫🇷")).toEqual({ kind: "emoji", text: "🇫🇷" });
    expect(resolveIcon("img:nope")).toBeNull();
    expect(resolveIcon("icon:nope")).toBeNull();
    expect(resolveIcon("")).toBeNull();
    expect(emojiPrefix("img:map")).toBe("");
    expect(emojiPrefix("🎓")).toBe("🎓 ");
  });

  it("renders a tile with an <img>, and the old forms as before", () => {
    const image = render(h(DeckTile, { deck: { id: "a", name: "A", emoji: "img:beret" }, size: 48 }));
    expect(image).toContain('src="/icons/set/beret.webp?v=2"');
    expect(image).toMatch(/ alt(="")?[ \/>]/);
    expect(render(h(DeckTile, { deck: { id: "a", name: "A", emoji: "icon:book" }, size: 48 }))).toContain("<svg");
    expect(render(h(DeckTile, { deck: { id: "a", name: "A", emoji: "🥐" }, size: 48 }))).toContain("🥐");
    expect(render(h(DeckTile, { deck: { id: "a", name: "Zeta", emoji: "img:nope" }, size: 48 }))).toContain(">Z<");
  });

  it("picker: radio group of 16, one checked, roving tabindex", () => {
    const html = render(h(IconPicker, { value: "img:books", onChange: () => {}, labels: en.deckUi.iconSet }));
    expect(html.match(/role="radio"/g)).toHaveLength(16);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Stack of books"');
  });

  it("is allowed by the CSP (img-src 'self')", () => {
    expect(readFileSync(new URL("../src/middleware.ts", import.meta.url), "utf8")).toContain("img-src 'self'");
  });
});

describe("icon validation", () => {
  it("decks accept img:<key> and reject unknown keys", () => {
    expect(normalizeDeckIdentity({ emoji: "img:cafe" })).toEqual({ value: { emoji: "img:cafe" }, error: null });
    expect(normalizeDeckIdentity({ emoji: "img:nope" }).error).toBe("emoji");
    expect(normalizeDeckIdentity({ emoji: "icon:book" }).error).toBeNull();
  });

  it("sanitizeGroupIcon keeps img:<key> whole, cuts legacy emoji at 2 code points as before, drops unknown prefixes", () => {
    expect(sanitizeGroupIcon("img:book-open")).toBe("img:book-open");
    expect(sanitizeGroupIcon("img:nope")).toBe("");
    expect(sanitizeGroupIcon("icon:book")).toBe("");
    expect(sanitizeGroupIcon("🇫🇷🇪🇸🇮🇹")).toBe("🇫🇷");
    expect(sanitizeGroupIcon(42)).toBe("");
  });

  it("groups: default bubbles, picked icon kept, unknown rejected, rename changes it", async () => {
    const { groups } = await repos();
    const plain = await groups.createGroup(T, { name: "G" });
    expect(plain.ok && plain.value.emoji).toBe("img:bubbles");
    const picked = await groups.createGroup(T, { name: "H", emoji: iconSetValue("headphones") });
    if (!picked.ok) throw new Error("create");
    expect(picked.value.emoji).toBe("img:headphones");
    expect((await groups.createGroup(T, { name: "X", emoji: "img:nope" })).ok).toBe(false);
    expect((await groups.renameGroup(T, picked.value.id, "H", "img:nope")).ok).toBe(false);
    expect((await groups.renameGroup(T, picked.value.id, "H", "img:map")).ok).toBe(true);
    expect((await groups.getGroup(T, picked.value.id))?.emoji).toBe("img:map");
    expect((await groups.renameGroup(T, picked.value.id, "H2")).ok).toBe(true);
    expect((await groups.getGroup(T, picked.value.id))?.emoji).toBe("img:map");
  });

  it("classes: default books, picked icon kept, legacy emoji still fine, unknown rejected", async () => {
    const { classes, client } = await repos();
    const emojiOf = async (id: string) => String((await client.execute({ sql: "SELECT emoji FROM groups WHERE id = ?", args: [id] })).rows[0].emoji);
    const a = await classes.createClass(T, classInput);
    if (!a.ok) throw new Error("create");
    expect(await emojiOf(a.value.id)).toBe("img:books");
    const b = await classes.createClass(T, { ...classInput, emoji: "img:glasses" });
    if (!b.ok) throw new Error("create");
    expect(await emojiOf(b.value.id)).toBe("img:glasses");
    const c = await classes.createClass(T, { ...classInput, emoji: "🎓" });
    if (!c.ok) throw new Error("create");
    expect(await emojiOf(c.value.id)).toBe("🎓");
    expect((await classes.createClass(T, { ...classInput, emoji: "img:nope" })).ok).toBe(false);
    expect((await classes.updateClass(T, a.value.id, { emoji: "img:sparkles" })).ok).toBe(true);
    expect(await emojiOf(a.value.id)).toBe("img:sparkles");
    expect((await classes.updateClass(T, a.value.id, { emoji: "icon:book" })).ok).toBe(false);
  });
});

describe("icon errors in Spanish", () => {
  it("translates the unknown icon error", async () => {
    const { translateMessage } = await import("../src/i18n");
    expect(translateMessage("Unknown icon.", "es")).toBe("Icono desconocido.");
  });
});
