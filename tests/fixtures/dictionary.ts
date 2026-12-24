/** A small dictionary for tests: "edition:language:word" → the entries of that page. Any other page does not exist. */
import { createClient } from "@libsql/client";
import { Kaikki, entryUrl } from "../../src/lib/kaikki";
import type { Lang } from "../../src/lib/lang";

const GENDERS: Record<string, string[]> = { m: ["masculine"], f: ["feminine"], mf: ["masculine", "feminine"] };

/** `kind` is the part of speech, with the gender of a noun ("noun f"); `said` the table of translations. */
export function entry(word: string, kind: string, glosses: string[], said: Partial<Record<Lang, string[]>> = {}, extra: object = {}) {
  const [pos, gender = ""] = kind.split(" ");
  return {
    word,
    pos,
    tags: GENDERS[gender] ?? [],
    senses: glosses.map((gloss) => ({ glosses: [gloss] })),
    translations: Object.entries(said).flatMap(([lang_code, words]) => words.map((one) => ({ lang_code, word: one }))),
    ...extra,
  };
}

/** An entry that only says which word it is a form of. */
export const formOf = (word: string, base: string, gloss: string, pos = "verb") => ({ word, pos, tags: ["form-of"], senses: [{ glosses: [gloss], form_of: [{ word: base }] }] });

export const plural = (form: string) => ({ forms: [{ form, tags: ["plural"] }] });

export function dictionary(entries: Record<string, object[]>, down: (page: string) => boolean = () => false) {
  const pages = new Map(
    Object.entries(entries).map(([key, records]) => {
      const [edition, lang, word] = key.split(":") as [Lang, Lang, string];
      return [entryUrl(edition, lang, word), records.map((record) => JSON.stringify(record)).join("\n")];
    }),
  );
  const client = createClient({ url: ":memory:" });
  const asked: string[] = [];
  const kaikki = new Kaikki(client, async (url) => {
    asked.push(decodeURIComponent(url));
    if (down(decodeURIComponent(url))) throw new Error("offline");
    return pages.get(url) ?? null;
  });
  return { kaikki, client, asked };
}
