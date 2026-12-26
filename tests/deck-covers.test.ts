import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { h } from "preact";
import { render } from "preact-render-to-string";
import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { DeckCard } from "../src/components/DeckCard";
import { DeckTile } from "../src/components/DeckTile";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { translateMessage } from "../src/i18n";
import { ensureSchema } from "../src/lib/db";
import {
  COVER_KEYS,
  COVER_NAMES,
  RANDOM_COVER,
  badgeSrc,
  COVER_HEIGHT,
  COVER_WIDTH,
  coverSrc,
  coverSrcSmall,
  isCoverKey,
  paperSrc,
  parseCoverChoice,
  pickLeastUsedCover,
  scenesOf,
} from "../src/lib/deck-covers";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { LEARNT_LANGS } from "../src/lib/lang";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const NOW = new Date("2026-12-22T10:00:00.000Z");

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [email, NOW.toISOString()],
    });
  }
  return { client, decks: new DeckRepo(client), groups: new GroupRepo(client) };
}

/** What a French deck can get. */
const FRENCH = scenesOf("fr");
const LAST = FRENCH[FRENCH.length - 1];

const make = (decks: DeckRepo, name: string, extra: { cover?: string } = {}, user = ANA) =>
  decks.createDeck(user, { name, mode: "esfr", articleMode: "definite", ...extra });

/** A fixed random source: returns the given values in turn (then 0). */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++] ?? 0;
};

describe("cover assets", () => {
  it("has eleven scenes for every language and five for each one, each with a badge, a printed paper and a name", () => {
    const shared = scenesOf("fr").filter((key) => scenesOf("en").includes(key));
    expect(shared).toHaveLength(11);
    const own = LEARNT_LANGS.map((lang) => scenesOf(lang).filter((key) => !shared.includes(key)));
    for (const keys of own) expect(keys).toHaveLength(5);
    expect(new Set([...shared, ...own.flat()]).size).toBe(11 + 5 * LEARNT_LANGS.length);
    expect(new Set(COVER_KEYS).size).toBe(COVER_KEYS.length);
    for (const key of COVER_KEYS) {
      for (const [src, max] of [[coverSrc(key), 200_000], [coverSrcSmall(key), 80_000], [badgeSrc(key), 60_000], [paperSrc(key), 20_000]] as const) {
        const file = new URL(`../public${src}`, import.meta.url);
        expect(existsSync(file), src).toBe(true);
        expect(statSync(file).size, src).toBeLessThan(max);
      }
      expect(COVER_NAMES[key].trim(), key).not.toBe("");
    }
  });

  it("has 16:10 scenes in two sizes and badges as squares with transparent corners", async () => {
    for (const key of COVER_KEYS) {
      const scene = sharp(fileURLToPath(new URL(`../public${coverSrc(key)}`, import.meta.url)));
      const meta = await scene.metadata();
      expect([meta.width, meta.height], key).toEqual([COVER_WIDTH, COVER_HEIGHT]);
      const small = await sharp(fileURLToPath(new URL(`../public${coverSrcSmall(key)}`, import.meta.url))).metadata();
      expect([small.width, small.height], key).toEqual([640, 400]);
      const badge = sharp(fileURLToPath(new URL(`../public${badgeSrc(key)}`, import.meta.url)));
      const bm = await badge.metadata();
      expect(bm.width, key).toBe(bm.height);
      expect(bm.hasAlpha, key).toBe(true);
      const { data, info } = await badge.raw().toBuffer({ resolveWithObject: true });
      const alphaAt = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];
      expect(alphaAt(0, 0), key).toBe(0);
      expect(alphaAt(info.width - 1, info.height - 1), key).toBe(0);
      expect(alphaAt(info.width >> 1, info.height >> 1), key).toBe(255);
    }
  });
});

describe("cover validation", () => {
  it("knows the keys and nothing else", () => {
    for (const key of COVER_KEYS) expect(isCoverKey(key)).toBe(true);
    for (const bad of ["", "random", "Cafe-Matinal", "cafe", "../x", null, undefined, 3]) expect(isCoverKey(bad)).toBe(false);
  });

  it("reads what a client posts: blank = nothing chosen, random, a key, or an error", () => {
    expect(parseCoverChoice(undefined)).toEqual({ ok: true, value: "" });
    expect(parseCoverChoice(null)).toEqual({ ok: true, value: "" });
    expect(parseCoverChoice("  ")).toEqual({ ok: true, value: "" });
    expect(parseCoverChoice("random")).toEqual({ ok: true, value: RANDOM_COVER });
    expect(parseCoverChoice(" train ")).toEqual({ ok: true, value: "train" });
    expect(parseCoverChoice("nope")).toEqual({ ok: false });
    expect(parseCoverChoice(5)).toEqual({ ok: false });
    expect(parseCoverChoice({})).toEqual({ ok: false });
  });

  it("translates the error for Spanish screens", () => {
    expect(translateMessage("Unknown cover.", "es")).toBe("Portada desconocida.");
    expect(translateMessage("Unknown cover.", "en")).toBe("Unknown cover.");
  });
});

describe("least-used random pick", () => {
  it("picks among all of them when nothing is in use, by the injected random number", () => {
    expect(pickLeastUsedCover([], seq(0))).toBe(FRENCH[0]);
    expect(pickLeastUsedCover([], seq(0.999))).toBe(LAST);
    expect(pickLeastUsedCover([], seq(0.5))).toBe(FRENCH[8]);
  });

  it("never gives a deck the scenes of another language", () => {
    const got = (lang: "fr" | "en") => new Set(Array.from({ length: 40 }, (_, i) => pickLeastUsedCover([], seq(i / 40), lang)));
    expect([...got("fr")].sort()).toEqual([...scenesOf("fr")].sort());
    expect([...got("en")].sort()).toEqual([...scenesOf("en")].sort());
    expect(got("en").has("london")).toBe(true);
    expect(got("en").has("montmartre")).toBe(false);
    expect(got("fr").has("london")).toBe(false);
    expect(got("fr").has("rio")).toBe(false);
  });

  it("only picks from the least-used covers", () => {
    const inUse = ["cafe-matinal", "cafe-matinal", "train", "jardin"];
    // never used: the thirteen others
    const pool = FRENCH.filter((key) => !inUse.includes(key));
    expect(pool).toHaveLength(13);
    for (const r of [0, 0.2, 0.4, 0.6, 0.8, 0.999]) expect(pool).toContain(pickLeastUsedCover(inUse, seq(r)));
    expect(pickLeastUsedCover(inUse, seq(0))).toBe(pool[0]);
    expect(pickLeastUsedCover(inUse, seq(0.999))).toBe(pool[12]);
  });

  it("starts the second round once every cover has been used once", () => {
    const once = [...FRENCH];
    expect(pickLeastUsedCover(once, seq(0))).toBe(FRENCH[0]);
    const twiceExceptTwo = [...FRENCH, ...FRENCH.filter((key) => key !== "marche" && key !== "atelier")];
    const pool = new Set([0, 0.4, 0.6, 0.999].map((r) => pickLeastUsedCover(twiceExceptTwo, seq(r))));
    expect([...pool].sort()).toEqual(["atelier", "marche"]);
  });

  it("ignores blank and unknown values, and a random number of exactly 1 stays in range", () => {
    expect(pickLeastUsedCover(["", "nope", "cafe-matinal"], seq(0))).toBe("bibliotheque");
    expect(pickLeastUsedCover([], seq(1))).toBe(LAST);
  });

  it("gives as many decks as there are covers a different one each, whatever the random numbers are", () => {
    const rng = Math.random;
    const used: string[] = [];
    for (let i = 0; i < FRENCH.length; i++) used.push(pickLeastUsedCover(used, rng));
    expect(new Set(used).size).toBe(FRENCH.length);
  });
});

describe("decks and covers", () => {
  it("gives the covers a deck list lacks, least-used first, on the first load only", async () => {
    const { client, decks } = await setup();
    const have = await make(decks, "Has", { cover: "train" });
    const old = [];
    for (let i = 0; i < 4; i++) old.push(await make(decks, "Old" + i));
    const archived = await make(decks, "Gone");
    await decks.setArchived(ANA, archived.id, true);
    await make(decks, "Ben's", {}, BEN);
    const list = await decks.listDecks(ANA, { rng: seq(0) });
    const covers = list.map((d) => d.cover);
    expect(covers.every(isCoverKey)).toBe(true);
    // Five decks (the one with a cover plus four without), five different covers.
    expect(new Set(covers).size).toBe(covers.length);
    expect(list.find((d) => d.id === have.id)?.cover).toBe("train");
    // Stored, so a second load changes nothing and writes nothing.
    const writes: string[] = [];
    const run = client.execute.bind(client);
    client.execute = ((stmt: unknown) => {
      writes.push(typeof stmt === "string" ? stmt : (stmt as { sql: string }).sql);
      return run(stmt as never);
    }) as typeof client.execute;
    const again = await decks.listDecks(ANA);
    expect(again.map((d) => d.cover).sort()).toEqual([...covers].sort());
    expect(writes.filter((sql) => /^\s*UPDATE/i.test(sql))).toEqual([]);
    // Another owner's deck without a cover is not touched by Ana's list.
    const ben = await client.execute({ sql: "SELECT cover FROM decks WHERE user_id = ?", args: [BEN] });
    expect(ben.rows[0].cover).toBe("");
  });

  it("covers lacking in a list including archived decks are filled too", async () => {
    const { decks } = await setup();
    const archived = await make(decks, "Gone");
    await decks.setArchived(ANA, archived.id, true);
    const list = await decks.listDecks(ANA, { includeArchived: true });
    expect(list.every((d) => isCoverKey(d.cover))).toBe(true);
  });

  it("a new deck starts with no cover, and stores and returns the one it is given", async () => {
    const { decks } = await setup();
    const plain = await make(decks, "Legacy");
    expect(plain.cover).toBe("");
    const chosen = await make(decks, "Café", { cover: "cafe-matinal" });
    expect(chosen.cover).toBe("cafe-matinal");
    expect((await decks.getDeck(ANA, chosen.id))?.cover).toBe("cafe-matinal");
    const [first] = (await decks.listDecks(ANA)).filter((d) => d.id === chosen.id);
    expect(first.cover).toBe("cafe-matinal");
    expect((await decks.listStudyDecks(ANA)).find((d) => d.id === chosen.id)?.cover).toBe("cafe-matinal");
    // An unknown key is dropped, not stored.
    expect((await make(decks, "Odd", { cover: "../etc" })).cover).toBe("");
  });

  it("random picks the covers the user's own non-archived decks use least", async () => {
    const { decks } = await setup();
    const seen: string[] = [];
    for (let i = 0; i < FRENCH.length; i++) seen.push((await decks.createDeck(ANA, { name: `D${i}`, mode: "esfr", articleMode: "definite", cover: RANDOM_COVER }, seq(0.3 + i / 100))).cover);
    expect(new Set(seen).size).toBe(FRENCH.length);
    // The next deck starts over; the one after it picks something else.
    const next = await decks.createDeck(ANA, { name: "Next", mode: "esfr", articleMode: "definite", cover: RANDOM_COVER }, seq(0));
    expect(next.cover).toBe(COVER_KEYS[0]);
    const after = await decks.createDeck(ANA, { name: "After", mode: "esfr", articleMode: "definite", cover: RANDOM_COVER }, seq(0));
    expect(after.cover).toBe(COVER_KEYS[1]);
  });

  it("archived decks, legacy decks and other people's decks do not count", async () => {
    const { decks } = await setup();
    const a = await make(decks, "A", { cover: "cafe-matinal" });
    await make(decks, "B", { cover: "bibliotheque" }, BEN); // someone else's
    await make(decks, "Old"); // no cover
    await decks.setArchived(ANA, a.id, true);
    // Nothing in use for Ana: the first cover comes up again, even though Ana has an archived one.
    expect(await decks.pickCover(ANA, "esfr", seq(0))).toBe("cafe-matinal");
    await decks.setArchived(ANA, a.id, false);
    expect(await decks.pickCover(ANA, "esfr", seq(0))).toBe("bibliotheque");
  });

  it("random on edit does not count the deck itself", async () => {
    const { decks } = await setup();
    const deck = await make(decks, "A", { cover: "train" });
    expect(await decks.pickCover(ANA, "esfr", seq(0.999), deck.id)).toBe(LAST);
    for (let i = 0; i < 8; i++) await decks.updateDeck(ANA, deck.id, { cover: RANDOM_COVER });
    expect(isCoverKey((await decks.getDeck(ANA, deck.id))?.cover)).toBe(true);
  });

  it("updates the cover for the owner only, ignores unknown keys and keeps it when absent", async () => {
    const { decks, groups } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await make(decks, "Shared", { cover: "jardin" });
    await groups.shareDeck(ANA, deck.id, group.value.id, "edit");

    await decks.updateDeck(ANA, deck.id, { cover: "train" });
    expect((await decks.getDeck(ANA, deck.id))?.cover).toBe("train");
    await decks.updateDeck(ANA, deck.id, { name: "Renamed" });
    expect((await decks.getDeck(ANA, deck.id))?.cover).toBe("train");
    await decks.updateDeck(ANA, deck.id, { cover: "nope" });
    expect((await decks.getDeck(ANA, deck.id))?.cover).toBe("train");
    await decks.updateDeck(BEN, deck.id, { cover: "marche", newPerDay: 3 });
    expect((await decks.getDeck(BEN, deck.id))?.cover).toBe("train");
  });

  it("copying or sharing a deck keeps its cover; shared and group lists carry it", async () => {
    const { decks, groups } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await make(decks, "Original", { cover: "bouquinistes" });
    await groups.shareDeck(ANA, deck.id, group.value.id, "view");

    expect((await decks.duplicateDeck(ANA, deck.id))?.cover).toBe("bouquinistes");
    // Ben copies Ana's deck: the copy has the same cover but belongs to Ben.
    const copy = await decks.duplicateDeck(BEN, deck.id);
    expect(copy).toMatchObject({ cover: "bouquinistes", userId: BEN });
    expect((await decks.listSharedDecks(BEN))[0].cover).toBe("bouquinistes");
    expect((await groups.listGroupDecks(BEN, group.value.id))[0].cover).toBe("bouquinistes");
    // A deck without a cover stays without one when copied.
    const legacy = await make(decks, "Legacy");
    expect((await decks.duplicateDeck(ANA, legacy.id))?.cover).toBe("");
  });

  it("adds the column to a database that predates covers", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const info = await client.execute("SELECT name, dflt_value, \"notnull\" FROM pragma_table_info('decks') WHERE name = 'cover'");
    expect(info.rows[0]).toMatchObject({ name: "cover", notnull: 1 });
    expect(String(info.rows[0].dflt_value)).toBe("''");
    // A deck row inserted the old way reads as "no cover".
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [ANA, NOW.toISOString()],
    });
    await client.execute({
      sql: "INSERT INTO decks (id, user_id, name, mode, created_at, updated_at) VALUES ('d1', ?, 'Old', 'esfr', ?, ?)",
      args: [ANA, NOW.toISOString(), NOW.toISOString()],
    });
    expect((await new DeckRepo(client).getDeck(ANA, "d1"))?.cover).toBe("");
  });
});

let repo: DeckRepo;
vi.mock("../src/lib/decks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/decks")>()),
  getDeckRepo: () => repo,
}));

describe("the deck API", () => {
  beforeAll(async () => {
    repo = (await setup()).decks;
  });

  async function create(body: Record<string, unknown>) {
    const { POST } = await import("../src/pages/api/decks/index");
    const request = new Request("http://localhost/api/decks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "X", mode: "esfr", ...body }) });
    return POST({ request, locals: { user: { email: ANA } } } as never) as Promise<Response>;
  }

  it("gives a cover to a new deck whether the client asks for random or sends none", async () => {
    const covers: string[] = [];
    for (const body of [{ cover: "random" }, {}, { cover: "" }, { cover: "random" }, {}, {}, { cover: "random" }, {}]) {
      const response = await create(body);
      expect(response.status).toBe(201);
      const { id } = (await response.json()) as { id: string };
      const deck = await repo.getDeck(ANA, id);
      expect(isCoverKey(deck?.cover)).toBe(true);
      covers.push(deck!.cover);
    }
    // Eight decks, eight different covers.
    expect(new Set(covers).size).toBe(8);
  });

  it("stores a chosen cover and refuses an unknown one with a translatable message", async () => {
    const ok = await create({ cover: "atelier" });
    const { id } = (await ok.json()) as { id: string };
    expect((await repo.getDeck(ANA, id))?.cover).toBe("atelier");

    const bad = await create({ cover: "castle" });
    expect(bad.status).toBe(400);
    const { error } = (await bad.json()) as { error: string };
    expect(error).toBe("Unknown cover.");
    expect(translateMessage(error, "es")).toBe("Portada desconocida.");
  });

  it("updates through /update: a key, random, blank (unchanged) and an unknown key (400)", async () => {
    const { POST } = await import("../src/pages/api/decks/[id]/update");
    const deck = await make(repo, "Edit", { cover: "jardin" });
    const send = (body: Record<string, unknown>) =>
      POST({
        request: new Request("http://localhost/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        locals: { user: { email: ANA } },
        params: { id: deck.id },
      } as never) as Promise<Response>;
    expect((await send({ cover: "train" })).status).toBe(200);
    expect((await repo.getDeck(ANA, deck.id))?.cover).toBe("train");
    expect((await send({ cover: "" })).status).toBe(200);
    expect((await repo.getDeck(ANA, deck.id))?.cover).toBe("train");
    expect((await send({ cover: "random" })).status).toBe(200);
    expect(isCoverKey((await repo.getDeck(ANA, deck.id))?.cover)).toBe(true);
    expect((await send({ cover: "nope" })).status).toBe(400);
  });
});

describe("rendering", () => {
  it("DeckTile uses the cover's badge, and the old tile without one", () => {
    const badge = render(h(DeckTile, { deck: { id: "a", name: "Café", emoji: "🥐", cover: "cafe-matinal" }, size: 48 }));
    expect(badge).toContain('src="/decks/badges/cafe-matinal.webp?v=2"');
    expect(badge).toMatch(/ alt(="")?[ \/>]/);
    expect(badge).toContain('width="48"');
    expect(badge).toContain('height="48"');
    expect(badge).toContain('loading="lazy"');
    expect(badge).toContain('decoding="async"');
    expect(badge).not.toContain("🥐");
    expect(badge).not.toContain("deck-tint");

    const legacy = render(h(DeckTile, { deck: { id: "a", name: "Café", emoji: "🥐" }, size: 48 }));
    expect(legacy).toContain("🥐");
    expect(legacy).not.toContain("/decks/badges/");
    // An empty or unknown cover falls back to the old tile.
    expect(render(h(DeckTile, { deck: { id: "a", name: "Café", emoji: "🥐", cover: "" }, size: 48 }))).toContain("🥐");
    expect(render(h(DeckTile, { deck: { id: "a", name: "Café", emoji: "🥐", cover: "nope" }, size: 48 }))).toContain("🥐");
    expect(render(h(DeckTile, { deck: { id: "a", name: "Café", cover: "nope" }, size: 48 }))).toContain("deck-tile-initial");
  });

  it("the deck card puts the name in the link, keeps the scene decorative and shows both counts", () => {
    const html = render(
      h(DeckCard, {
        deck: { id: "d1", name: "Café y conversación", emoji: "", color: "", cover: "cafe-matinal" },
        mode: "fres",
        count: "48 tarjetas",
        due: "2 pendientes",
        fresh: "8 nuevas",
        pinned: true,
        href: "/app/decks/d1",
      }),
    );
    expect(html).toContain('class="cover-card"');
    expect(html).toContain('href="/app/decks/d1"');
    expect(html).toContain("Café y conversación");
    expect(html).toMatch(/<span class="scene cover-card-scene" data-scene="cafe-matinal" aria-hidden="true">/);
    expect(html).toMatch(/<img class="scene-still" src="\/decks\/covers\/cafe-matinal-640\.webp\?v=2" srcset="\/decks\/covers\/cafe-matinal-640\.webp\?v=2 640w, \/decks\/covers\/cafe-matinal\.webp\?v=2 1280w"/);
    expect(html).toMatch(/alt(="")? width="1280" height="800" loading="lazy" decoding="async"/);
    expect(html).toContain("/decks/badges/cafe-matinal.webp");
    expect(html).toContain("48 tarjetas");
    expect(html).toContain("2 pendientes");
    expect(html).toContain("8 nuevas");
    expect(html).toContain('class="deck-tile-pin"');
    expect(html).not.toContain('class="deck-row"');
  });

  it("a deck without a cover keeps the compact row", () => {
    const html = render(
      h(DeckCard, {
        deck: { id: "d1", name: "Viejo", emoji: "🍷", color: "teal", cover: "" },
        mode: "esfr",
        count: "3 tarjetas",
        due: null,
        fresh: "3 nuevas",
        href: "/app/decks/d1",
      }),
    );
    expect(html).toContain('class="deck-row"');
    expect(html).toContain("deck-row-link");
    expect(html).toContain("🍷");
    expect(html).toContain("3 nuevas");
    expect(html).not.toContain("cover-card-scene");
  });

  it("without an href the card is a static header whose name is the page's h1", () => {
    const html = render(h(DeckCard, { deck: { id: "d1", name: "Mazo", cover: "train" }, mode: "esfr", count: "1 tarjeta", liveCount: true }));
    expect(html).toContain("<h1");
    expect(html).not.toContain("<a ");
    expect(html).toContain('data-deck-live="count"');
  });

});
