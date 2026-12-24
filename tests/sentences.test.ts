import { beforeEach, describe, expect, it, vi } from "vitest";

const cache = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../src/lib/cache", () => ({ cacheGet: async (key: string) => cache.get(key) ?? null, cacheSet: async (key: string, value: unknown) => void cache.set(key, value) }));

const { askNobody, candidatesIn, findExample, readyExamples } = await import("../src/lib/tatoeba");
type Row = [french: string, ...spanish: string[]];

/** An answer of Tatoeba; each row a French sentence and its translations. */
const found = (...rows: Row[]) => ({ data: rows.map(([text, ...said], index) => ({ id: index + 1, text, translations: said.map((one) => ({ text: one, lang: "spa", is_direct: true })) })) });
const about = (meaning: string, forms: string[] = []) => ({ other: "es" as const, meanings: [meaning], forms: async () => forms });
const search = (...rows: Row[]) => vi.fn(async () => found(...rows));

beforeEach(() => cache.clear());

describe("sentences that come with the app", () => {
  it("go with the meaning on the card", async () => {
    const lawyer = await findExample("avocat", about("abogado"), askNobody);
    const fruit = await findExample("avocat", about("aguacate"), askNobody);
    expect(lawyer?.es).toMatch(/abogad/i);
    expect(fruit?.es).toMatch(/aguacate/i);
    expect(lawyer?.url).toMatch(/^https:\/\/tatoeba\.org\/sentences\/show\/\d+$/);
    expect(lawyer).not.toHaveProperty("meaning");
  });

  it("are there for the second translation when the first has none, and for expressions", async () => {
    expect((await findExample("chat", { other: "es", meanings: ["zzyzx", "gato"] }, askNobody))?.es).toMatch(/gato/i);
    expect((await findExample("parce que", about("porque"), askNobody))?.fr).toMatch(/parce qu/i);
    expect((await findExample("s’habiller", about("vestirse"), askNobody))?.es).toMatch(/vestirse/i);
    expect((await findExample("un peu", { other: "en", meanings: ["a little"] }, askNobody))?.es).toMatch(/a little/i);
  });
});

describe("the search", () => {
  it("asks for short approved sentences with this very word", async () => {
    const urls: string[] = [];
    await findExample("Flétan", about("fletán"), async (url) => (urls.push(url), found()));
    const { origin, pathname, searchParams } = new URL(urls[0]!);
    expect(origin + pathname).toBe("https://api.tatoeba.org/v1/sentences");
    expect(Object.fromEntries(searchParams)).toMatchObject({ lang: "fra", q: "=flétan", "trans:lang": "spa", is_unapproved: "no", "trans:is_unapproved": "no" });
  });

  it("takes only a sentence that says the translation, in any of its forms", async () => {
    const pages = search(["Le flétan est un poisson.", "El halibut es un pez."], ["Il aime le flétan.", "A él le gustan los fletanes."]);
    expect(await findExample("flétan", about("fletán", ["fletanes"]), pages)).toEqual({ fr: "Il aime le flétan.", es: "A él le gustan los fletanes.", source: "tatoeba", url: "https://tatoeba.org/sentences/show/2" });
    // Only one question, whatever the meaning, and no sentence rather than a wrong one.
    expect(await findExample("flétan", about("rodaballo"), pages)).toBeNull();
    expect(pages).toHaveBeenCalledTimes(1);
  });

  it("knows a Spanish verb with its pronouns", async () => {
    const pages = search(["Elle veut le gribouiller.", "Ella quiere garabatearlo."]);
    expect((await findExample("gribouiller", about("garabatear"), pages))?.es).toBe("Ella quiere garabatearlo.");
  });

  it("prefers a few plain words in careful French", async () => {
    const best = async (...rows: Row[]) => (await findExample("flétan", about("fletán"), search(...rows)))?.fr;
    expect(await best(["Tom a mangé le flétan de Marie.", "Tom comió el fletán de María."], ["Nous mangeons du flétan ce soir.", "Comemos fletán esta noche."])).toBe("Nous mangeons du flétan ce soir.");
    cache.clear();
    expect(await best(["Le flétan est pas très cher.", "El fletán no es muy caro."], ["Le flétan n'est pas toujours très cher ici.", "El fletán no siempre es muy caro aquí."])).toBe("Le flétan n'est pas toujours très cher ici.");
  });

  it("wants the name itself, not a part of another one", async () => {
    const best = async (...rows: Row[]) => (await findExample("Salvador", about("El Salvador"), search(...rows)))?.fr;
    expect(await best(["Il aime Salvador Dali.", "Le gusta El Salvador Dalí."], ["Je vis à San Salvador.", "Vivo en El Salvador."])).toBeUndefined();
    cache.clear();
    expect(await best(["Il aime Salvador Dali.", "Le gusta El Salvador Dalí."], ["Au Salvador, il fait toujours assez chaud ici.", "En El Salvador siempre hace calor."])).toBe("Au Salvador, il fait toujours assez chaud ici.");
    cache.clear();
    expect(await best(["Le Salvador était en guerre alors.", "El Salvador estaba en guerra entonces."])).toBeUndefined();
  });

  it("writes the space before ? and ! that many leave out", () => {
    const written = (text: string) => candidatesIn(found([text, "¿Quieres fletán?"]), "flétan", "spa")[0]?.fr;
    expect([written("Veux-tu du flétan?"), written("Veux-tu du flétan ?"), written("Il y a du flétan !")]).toEqual(["Veux-tu du flétan\u00a0?", "Veux-tu du flétan\u00a0?", "Il y a du flétan\u00a0!"]);
  });

  it("leaves out what is no plain sentence, and what is nothing for a class", () => {
    const data = found(
      ["Flétan", "Fletán"], ["Il dit : « Le flétan ! »", "Dice: «¡El fletán!»"], ["Le flétan pèse 200 kilos.", "El fletán pesa 200 kilos."],
      ["J'ai tué le flétan.", "Maté el fletán."], ["Les flétans nagent.", "Los fletanes nadan."], ["Le flétan nage bien.", "El fletán nada bien.", "The halibut swims well."],
    );
    expect(candidatesIn(data, "flétan", "spa").map(({ fr }) => fr)).toEqual(["Le flétan nage bien."]);
  });

  it("puts direct translations before those by way of another sentence", () => {
    const data = { data: [{ id: 1, text: "Le flétan nage bien.", translations: [{ text: "El fletán nada muy bien.", lang: "spa", is_direct: false }, { text: "El fletán nada bien.", lang: "spa", is_direct: true }] }] };
    expect(candidatesIn(data, "flétan", "spa")[0]?.to).toEqual(["El fletán nada bien.", "El fletán nada muy bien."]);
  });

  it("does not remember that there was no answer", async () => {
    expect(await findExample("flétan", about("fletán"), askNobody)).toMatchObject({ fr: "", unanswered: true });
    expect(cache.size).toBe(0);
    expect((await findExample("flétan", about("fletán"), search(["Le flétan nage bien.", "El fletán nada bien."])))?.fr).toBe("Le flétan nage bien.");
  });

  it("does not search for expressions", async () => {
    const pages = search();
    expect(await findExample("mettre la charrue avant les bœufs", about("empezar la casa por el tejado"), pages)).toBeNull();
    expect(pages).not.toHaveBeenCalled();
  });
});

describe("the sentence a card has", () => {
  const pages = () => search(["Le flétan nage bien.", "El fletán nada bien."], ["Le flétan est un poisson.", "El halibut es un pez."]);

  it("stays when a person or the AI wrote it", async () => {
    expect(await findExample("flétan", { ...about("fletán"), now: { fr: "Mon flétan préféré.", es: "Mi pez." } }, pages())).toBeNull();
  });

  it("stays when it says the meaning, and changes when the app had chosen it for another one", async () => {
    const fetcher = pages();
    await findExample("flétan", about("fletán"), fetcher);
    expect(await findExample("flétan", { ...about("fletán"), now: { fr: "Le flétan nage bien.", es: "El fletán nada bien." } }, fetcher)).toBeNull();
    expect((await findExample("flétan", { ...about("fletán"), now: { fr: "Le flétan est un poisson.", es: "El halibut es un pez." } }, fetcher))?.fr).toBe("Le flétan nage bien.");
    // No sentence for this meaning: the wrong one goes.
    expect(await findExample("flétan", { ...about("rodaballo"), now: { fr: "Le flétan nage bien.", es: "El fletán nada bien." } }, fetcher)).toMatchObject({ fr: "", es: "" });
  });

  it("is one of the app when an earlier version had found it", async () => {
    cache.set("tatoeba1:avocat", { example: { fr: "L'avocat parle.", es: "El abogado habla.", source: "tatoeba" } });
    expect((await findExample("avocat", { ...about("aguacate"), now: { fr: "L'avocat parle.", es: "El abogado habla." } }, askNobody))?.es).toMatch(/aguacate/i);
  });
});

it("has the ready sentences of a word with either apostrophe and in capitals", () => {
  expect(readyExamples("S’HABILLER", "es")).toEqual(readyExamples("s'habiller", "es"));
  expect(readyExamples("zzyzx", "es")).toEqual([]);
});
