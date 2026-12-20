/**
 * Light conjugation for the "Conjugación" game: présent and passé composé of
 * regular -er/-ir/-re verbs and the 20 most common irregular verbs.
 */

export type Person = 0 | 1 | 2 | 3 | 4 | 5; // je, tu, il/elle, nous, vous, ils/elles
export type Tense = "present" | "passe";

export const PRONOUNS = ["je", "tu", "il/elle", "nous", "vous", "ils/elles"];

const IRREGULAR_PRESENT: Record<string, string[]> = {
  être: ["suis", "es", "est", "sommes", "êtes", "sont"],
  avoir: ["ai", "as", "a", "avons", "avez", "ont"],
  aller: ["vais", "vas", "va", "allons", "allez", "vont"],
  faire: ["fais", "fais", "fait", "faisons", "faites", "font"],
  pouvoir: ["peux", "peux", "peut", "pouvons", "pouvez", "peuvent"],
  vouloir: ["veux", "veux", "veut", "voulons", "voulez", "veulent"],
  venir: ["viens", "viens", "vient", "venons", "venez", "viennent"],
  prendre: ["prends", "prends", "prend", "prenons", "prenez", "prennent"],
  dire: ["dis", "dis", "dit", "disons", "dites", "disent"],
  voir: ["vois", "vois", "voit", "voyons", "voyez", "voient"],
  savoir: ["sais", "sais", "sait", "savons", "savez", "savent"],
  devoir: ["dois", "dois", "doit", "devons", "devez", "doivent"],
  mettre: ["mets", "mets", "met", "mettons", "mettez", "mettent"],
  partir: ["pars", "pars", "part", "partons", "partez", "partent"],
  sortir: ["sors", "sors", "sort", "sortons", "sortez", "sortent"],
  dormir: ["dors", "dors", "dort", "dormons", "dormez", "dorment"],
  lire: ["lis", "lis", "lit", "lisons", "lisez", "lisent"],
  écrire: ["écris", "écris", "écrit", "écrivons", "écrivez", "écrivent"],
  boire: ["bois", "bois", "boit", "buvons", "buvez", "boivent"],
  connaître: ["connais", "connais", "connaît", "connaissons", "connaissez", "connaissent"],
  manger: ["mange", "manges", "mange", "mangeons", "mangez", "mangent"],
  commencer: ["commence", "commences", "commence", "commençons", "commencez", "commencent"],
  naître: ["nais", "nais", "naît", "naissons", "naissez", "naissent"],
  mourir: ["meurs", "meurs", "meurt", "mourons", "mourez", "meurent"],
  devenir: ["deviens", "deviens", "devient", "devenons", "devenez", "deviennent"],
  revenir: ["reviens", "reviens", "revient", "revenons", "revenez", "reviennent"],
};

const PARTICIPLES: Record<string, string> = {
  être: "été", avoir: "eu", aller: "allé", faire: "fait", pouvoir: "pu", vouloir: "voulu",
  venir: "venu", prendre: "pris", dire: "dit", voir: "vu", savoir: "su", devoir: "dû",
  mettre: "mis", partir: "parti", sortir: "sorti", dormir: "dormi", lire: "lu", écrire: "écrit",
  boire: "bu", connaître: "connu", manger: "mangé", commencer: "commencé",
  arriver: "arrivé", entrer: "entré", rentrer: "rentré", rester: "resté", tomber: "tombé",
  naître: "né", mourir: "mort", monter: "monté", descendre: "descendu", passer: "passé",
  retourner: "retourné", devenir: "devenu", revenir: "revenu",
};

/** Verbs conjugated with être in the passé composé (DR MRS VANDERTRAMP). */
const ETRE_VERBS = new Set([
  "aller", "venir", "partir", "sortir", "arriver", "entrer", "rentrer", "rester", "tomber", "naître",
  "mourir", "monter", "descendre", "passer", "retourner", "devenir", "revenir",
]);

const AVOIR = IRREGULAR_PRESENT.avoir;
const ETRE = IRREGULAR_PRESENT.être;

export function isConjugable(verb: string): boolean {
  const v = verb.trim().toLowerCase();
  if (v.includes(" ")) return false;
  return v in IRREGULAR_PRESENT || /^[a-zéèêëîïôûç]+(er|ir|re)$/.test(v);
}

export function present(verb: string, person: Person): string | null {
  const v = verb.trim().toLowerCase();
  if (v in IRREGULAR_PRESENT) return IRREGULAR_PRESENT[v][person];
  if (v.endsWith("er")) {
    const stem = v.slice(0, -2);
    return stem + ["e", "es", "e", "ons", "ez", "ent"][person];
  }
  if (v.endsWith("ir")) {
    const stem = v.slice(0, -2);
    return stem + ["is", "is", "it", "issons", "issez", "issent"][person];
  }
  if (v.endsWith("re")) {
    const stem = v.slice(0, -2);
    return stem + ["s", "s", "", "ons", "ez", "ent"][person];
  }
  return null;
}

export function participle(verb: string): string | null {
  const v = verb.trim().toLowerCase();
  if (v in PARTICIPLES) return PARTICIPLES[v];
  if (v.endsWith("er")) return v.slice(0, -2) + "é";
  if (v.endsWith("ir")) return v.slice(0, -2) + "i";
  if (v.endsWith("re")) return v.slice(0, -2) + "u";
  return null;
}

export function passeCompose(verb: string, person: Person): string | null {
  const v = verb.trim().toLowerCase();
  const p = participle(v);
  if (!p) return null;
  if (ETRE_VERBS.has(v)) {
    const agreed = person >= 3 ? `${p}s` : p;
    return `${ETRE[person]} ${agreed}`;
  }
  return `${AVOIR[person]} ${p}`;
}

/** "je" becomes "j'" before a vowel or mute h. */
export function withPronoun(person: Person, form: string): string {
  if (person === 0 && /^[aeiouyhéèêâîôû]/i.test(form)) return `j'${form}`;
  return `${PRONOUNS[person]} ${form}`;
}

export function conjugate(verb: string, tense: Tense, person: Person): string | null {
  return tense === "present" ? present(verb, person) : passeCompose(verb, person);
}
