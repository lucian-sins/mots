/**
 * Endings that usually reveal the gender of a French noun, with the common
 * exceptions. Shown after a gender mistake ("-tion → feminine").
 */

export interface GenderHint {
  ending: string;
  gender: "m" | "f";
  exceptions: string[];
}

export const GENDER_HINTS: GenderHint[] = [
  { ending: "tion", gender: "f", exceptions: ["bastion"] },
  { ending: "sion", gender: "f", exceptions: [] },
  { ending: "té", gender: "f", exceptions: ["été", "côté", "comité", "pâté", "traité", "député"] },
  { ending: "ette", gender: "f", exceptions: ["squelette"] },
  { ending: "ance", gender: "f", exceptions: [] },
  { ending: "ence", gender: "f", exceptions: ["silence"] },
  { ending: "ure", gender: "f", exceptions: ["murmure", "mercure"] },
  { ending: "ie", gender: "f", exceptions: ["génie", "incendie", "parapluie", "foie"] },
  { ending: "ade", gender: "f", exceptions: ["stade", "grade"] },
  { ending: "ise", gender: "f", exceptions: [] },
  { ending: "eur", gender: "f", exceptions: ["bonheur", "malheur", "honneur", "moteur", "ordinateur", "professeur", "chanteur", "acteur"] },
  { ending: "ment", gender: "m", exceptions: ["jument"] },
  { ending: "age", gender: "m", exceptions: ["plage", "page", "image", "cage", "nage", "rage", "page"] },
  { ending: "eau", gender: "m", exceptions: ["eau", "peau"] },
  { ending: "isme", gender: "m", exceptions: [] },
  { ending: "oir", gender: "m", exceptions: [] },
  { ending: "et", gender: "m", exceptions: [] },
  { ending: "al", gender: "m", exceptions: [] },
  { ending: "ier", gender: "m", exceptions: [] },
  { ending: "on", gender: "m", exceptions: ["maison", "chanson", "leçon", "façon", "boisson", "raison", "saison", "prison", "liaison"] },
];

/** The hint that applies to `word`, and whether the word is one of its exceptions. */
export function genderHint(word: string): (GenderHint & { isException: boolean }) | null {
  const w = word.trim().toLowerCase();
  const hint = [...GENDER_HINTS]
    .sort((a, b) => b.ending.length - a.ending.length)
    .find((h) => w.endsWith(h.ending) && w.length > h.ending.length);
  if (!hint) return null;
  return { ...hint, isException: hint.exceptions.includes(w) };
}
