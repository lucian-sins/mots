import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { filterAllowlist, filterUsers } from "../src/lib/admin-filter";
import { matchesCard, normalizeForSearch } from "../src/lib/card-search";
import { ClassRepo } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { foldForSearch, foldIncludes, matchesAnyFolded } from "../src/lib/fold";
import { entryUrl, Kaikki, parseWiktionaryTitles, wiktionarySearchUrls } from "../src/lib/kaikki";
import { GroupRepo } from "../src/lib/groups";
import { TeacherRepo } from "../src/lib/teacher";

describe("foldForSearch", () => {
  it.each([
    ["école", "ecole"],
    ["ÉCOLE", "ecole"],
    ["Ecole", "ecole"],
    ["Gómez", "gomez"],
    ["niño", "nino"],
    ["garçon", "garcon"],
    ["cœur", "coeur"],
    ["Œuvre", "oeuvre"],
    ["Ægir", "aegir"],
    ["Straße", "strasse"],
    ["l’école", "l'ecole"],
    ["  la   ville  ", "la ville"],
    ["", ""],
  ])("%j → %j", (input, expected) => {
    expect(foldForSearch(input)).toBe(expected);
  });

  it("makes ligature and accent spellings meet", () => {
    expect(foldForSearch("coeur")).toBe(foldForSearch("cœur"));
    expect(foldForSearch("oeuvre")).toBe(foldForSearch("œuvre"));
    expect(foldIncludes("Gómez García", "garcia")).toBe(true);
    expect(foldIncludes("abc", "")).toBe(true);
    expect(matchesAnyFolded([null, undefined, "Zoë"], "ZOE")).toBe(true);
    expect(matchesAnyFolded(["x"], "y")).toBe(false);
  });
});

describe("card search is unchanged", () => {
  it("still drops articles and forgives accents", () => {
    expect(normalizeForSearch("L’École")).toBe("ecole");
    expect(normalizeForSearch("la maison")).toBe("maison");
    expect(normalizeForSearch("El  Niño")).toBe("nino");
    expect(matchesCard({ text: "le cœur", answer: "el corazón" }, "COEUR")).toBe(true);
    expect(matchesCard({ text: "l'école", answer: "la escuela" }, "ecole")).toBe(true);
    expect(matchesCard({ text: "chat", answer: "gato" }, "")).toBe(true);
    expect(matchesCard({ text: "chat", answer: "gato" }, "perro")).toBe(false);
  });
});

describe("admin filters", () => {
  const users = [
    { email: "ana@x.com", displayName: "Ana", fullName: "Ana Gómez" },
    { email: "bob@x.com", displayName: "", fullName: "" },
    { email: "zoe@x.com", displayName: "Zoë", fullName: "" },
  ];
  it("finds users ignoring case and accents", () => {
    expect(filterUsers(users, "gomez").map((u) => u.email)).toEqual(["ana@x.com"]);
    expect(filterUsers(users, "GÓMEZ").map((u) => u.email)).toEqual(["ana@x.com"]);
    expect(filterUsers(users, "zoe").map((u) => u.email)).toEqual(["zoe@x.com"]);
    expect(filterUsers(users, "BOB").map((u) => u.email)).toEqual(["bob@x.com"]);
    expect(filterUsers(users, "  ")).toHaveLength(3);
  });
  it("filters the allowlist by email or who added it", () => {
    const items = [
      { email: "a@x.com", addedBy: "José@x.com" },
      { email: "B@x.com", addedBy: "admin@x.com" },
    ];
    expect(filterAllowlist(items, "jose").map((i) => i.email)).toEqual(["a@x.com"]);
    expect(filterAllowlist(items, "b@X").map((i) => i.email)).toEqual(["B@x.com"]);
  });
});

describe("teacher searchUsers folds accents and case", () => {
  async function setup() {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const now = new Date("2026-12-20T10:00:00.000Z").toISOString();
    const rows: [string, number, string, string, string, string | null][] = [
      ["tea@x.com", 1, "Tea", "", "", null],
      ["g1@x.com", 0, "Gaby", "Luis", "Gómez", null],
      ["g2@x.com", 0, "Marta", "Marta", "García", null],
      ["g3@x.com", 0, "Blocked Gómez", "Blo", "Gómez", now],
    ];
    for (const [email, teacher, display, first, last, blocked] of rows) {
      await client.execute({
        sql: "INSERT INTO users (email, password_hash, role, created_at, teacher, display_name, first_name, last_name, blocked_at) VALUES (?, 'x', 'member', ?, ?, ?, ?, ?, ?)",
        args: [email, now, teacher, display, first, last, blocked],
      });
    }
    const groups = new GroupRepo(client);
    return new ClassRepo(client, groups, new TeacherRepo(client));
  }

  it("finds Gómez with gomez and García with GARCIA, hides blocked", async () => {
    const classes = await setup();
    const gomez = await classes.searchUsers("tea@x.com", "gomez");
    expect(gomez.ok && gomez.value.map((u) => u.email)).toEqual(["g1@x.com"]);
    const garcia = await classes.searchUsers("tea@x.com", "GARCIA");
    expect(garcia.ok && garcia.value.map((u) => u.email)).toEqual(["g2@x.com"]);
    const full = await classes.searchUsers("tea@x.com", "luis gomez");
    expect(full.ok && full.value.map((u) => u.email)).toEqual(["g1@x.com"]);
    const short = await classes.searchUsers("tea@x.com", "g");
    expect(short).toMatchObject({ ok: false, status: 400 });
  });
});

// -- word lookup fallback ------------------------------------------------------

function record(word: string, pos = "noun") {
  return JSON.stringify({ word, pos, senses: [{ glosses: [`gloss of ${word}`] }] });
}

function searchBody(titles: string[]) {
  return JSON.stringify({ query: { search: titles.map((title) => ({ ns: 0, title })) } });
}

function lookupSetup(entries: string[], search: Record<string, string[]>) {
  const calls: string[] = [];
  const map = new Map<string, string>();
  for (const word of entries) {
    map.set(entryUrl("fr", "fr", word), record(word));
    map.set(entryUrl("es", "fr", word), record(word));
  }
  for (const [query, titles] of Object.entries(search)) {
    map.set(wiktionarySearchUrls("fr", query)[0], searchBody(titles));
    map.set(wiktionarySearchUrls("fr", query)[1], JSON.stringify([query, titles]));
  }
  const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => {
    calls.push(url);
    return map.get(url) ?? null;
  });
  return { kaikki, calls, isSearch: (url: string) => url.includes("wiktionary.org/w/api.php") };
}

describe("accent-insensitive word lookup", () => {
  it("parses titles from list=search and opensearch answers", () => {
    expect(parseWiktionaryTitles(searchBody(["a", "b"]))).toEqual(["a", "b"]);
    expect(parseWiktionaryTitles(JSON.stringify(["q", ["x", "y"], [], []]))).toEqual(["x", "y"]);
    expect(parseWiktionaryTitles("not json")).toEqual([]);
  });

  it("resolves ecole → école and keeps the typed word in correctedFrom", async () => {
    const { kaikki } = lookupSetup(["école"], { ecole: ["Ecole", "école", "École", "écolé", "école normale"] });
    const result = await kaikki.lookup("ecole", "fres");
    expect(result.word).toBe("école");
    expect(result.correctedFrom).toBe("ecole");
    expect(result.suggestions).toBeUndefined();
    expect(result.meanings.length).toBeGreaterThan(0);
  });

  it("lowercases a capitalized or upper-case query first, without the fallback", async () => {
    const { kaikki, calls, isSearch } = lookupSetup(["école", "chat"], {});
    const upper = await kaikki.lookup("ÉCOLE", "fres");
    expect(upper.word).toBe("école");
    expect(upper.correctedFrom).toBe("ÉCOLE");
    const capital = await kaikki.lookup("Chat", "fres");
    expect(capital.word).toBe("chat");
    expect(capital.meanings.length).toBeGreaterThan(0);
    expect(calls.some(isSearch)).toBe(false);
  });

  it("sends a typographic variant to the proper spelling (coeur → cœur, oeuvre → œuvre)", async () => {
    const variant = (word: string, of: string) =>
      JSON.stringify({ word, pos: "typographic variant", senses: [{ glosses: ["Variante de " + of], alt_of: [{ word: of }] }] });
    const map = new Map<string, string>([
      [entryUrl("fr", "fr", "coeur"), variant("coeur", "cœur")],
      [entryUrl("es", "fr", "cœur"), record("cœur")],
      [entryUrl("fr", "fr", "oeuvre"), variant("oeuvre", "œuvre")],
      [entryUrl("es", "fr", "œuvre"), record("œuvre")],
    ]);
    const calls: string[] = [];
    const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => {
      calls.push(url);
      return map.get(url) ?? null;
    });
    const coeur = await kaikki.lookup("Coeur", "fres");
    expect(coeur).toMatchObject({ word: "cœur", correctedFrom: "Coeur" });
    expect(coeur.meanings.length).toBeGreaterThan(0);
    expect(await kaikki.lookup("oeuvre", "fres")).toMatchObject({ word: "œuvre", correctedFrom: "oeuvre" });
    expect(calls.some((u) => u.includes("/w/api.php"))).toBe(false);
  });

  it("finds cœur from COEUR via folding", async () => {
    const { kaikki } = lookupSetup(["cœur"], { coeur: ["coeur", "cœur", "coeurs"] });
    const result = await kaikki.lookup("COEUR", "fres");
    expect(result.word).toBe("cœur");
    expect(result.correctedFrom).toBe("COEUR");
  });

  it("returns several suggestions for an ambiguous fold and does not pick one", async () => {
    const { kaikki } = lookupSetup(["pâte", "pâté"], { pate: ["pate", "Pate", "pâte", "pâté", "paté", "pâte sablée"] });
    const result = await kaikki.lookup("pate", "fres");
    expect(result.suggestions).toEqual(["pâte", "pâté"]);
    expect(result.word).toBe("pate");
    expect(result.meanings).toEqual([]);
    // clicking one runs the lookup for it
    const picked = await kaikki.lookup("pâté", "fres");
    expect(picked.word).toBe("pâté");
    expect(picked.meanings.length).toBeGreaterThan(0);
  });

  it("does not call the search when the exact form hits", async () => {
    const { kaikki, calls, isSearch } = lookupSetup(["école"], {});
    const result = await kaikki.lookup("école", "fres");
    expect(result.word).toBe("école");
    expect(calls.some(isSearch)).toBe(false);
  });

  it("caches the suggestions and survives a failing search", async () => {
    const { kaikki, calls, isSearch } = lookupSetup(["école"], { ecole: ["école"] });
    await kaikki.lookup("ecole", "fres");
    const searches = calls.filter(isSearch).length;
    await kaikki.lookup("ecole", "fres");
    expect(calls.filter(isSearch).length).toBe(searches);

    const broken = new Kaikki(createClient({ url: ":memory:" }), async (url) => {
      if (url.includes("/w/api.php")) throw new Error("down");
      return null;
    });
    const none = await broken.lookup("zzzz", "fres");
    expect(none.meanings).toEqual([]);
    expect(none.word).toBe("zzzz");
  });

  it("looks Spanish words up in the Spanish edition (nino → niño)", async () => {
    const map = new Map<string, string>();
    map.set(entryUrl("fr", "es", "niño"), record("niño").replace("gloss of niño", "Enfant."));
    map.set(wiktionarySearchUrls("es", "nino")[1], JSON.stringify(["nino", ["Ninoska", "nina", "niño", "ninfa"]]));
    const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => map.get(url) ?? null);
    const result = await kaikki.lookup("nino", "esfr");
    expect(result.word).toBe("niño");
    expect(result.correctedFrom).toBe("nino");
  });
});
