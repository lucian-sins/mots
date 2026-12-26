/**
 * The "Conjugación" game: a verb, a person and a tense of everyday life (the present, or the past people talk in).
 * The forms come from french-verbs.ts and portuguese-verbs.ts; English verbs are asked for their past and participle
 * instead (grammar.ts).
 */

import { frenchVerb, goesWithBoth, goesWithEtre, otherPresent } from "./french-verbs";
import type { LearntLang } from "./lang";
import { isPortugueseVerb, portugueseForms } from "./portuguese-verbs";

export type Person = 0 | 1 | 2 | 3 | 4 | 5; // je, tu, il/elle, nous, vous, ils/elles
/** "passe": passé composé in French, pretérito perfeito in Portuguese. */
export type Tense = "present" | "passe";
export const TENSES: readonly Tense[] = ["present", "passe"];
export const PERSONS: readonly Person[] = [0, 1, 2, 3, 4, 5];

/** What the game needs to know of a language. */
export interface Verbs {
  pronouns: readonly string[];
  isConjugable(verb: string): boolean;
  /** The form to learn; null when it is no verb, or one without this form. */
  conjugate(verb: string, tense: Tense, person: Person): string | null;
  /** The form as it is said: j'ai, il/elle a. */
  withPronoun(person: Person, form: string): string;
  /** Right as well: je paye, je suis allée. */
  others(verb: string, tense: Tense, person: Person): string[];
}

export const PRONOUNS = ["je", "tu", "il/elle", "nous", "vous", "ils/elles"];
const AVOIR = frenchVerb("avoir")!.present;
const ETRE = frenchVerb("être")!.present;

export const isConjugable = (verb: string): boolean => frenchVerb(verb) !== null;

export function conjugate(verb: string, tense: Tense, person: Person): string | null {
  const forms = frenchVerb(verb);
  if (!forms) return null;
  if (tense === "present") return forms.present[person];
  return goesWithEtre(verb) ? `${ETRE[person]} ${forms.participle}${person >= 3 ? "s" : ""}` : `${AVOIR[person]} ${forms.participle}`;
}

/** "je" becomes "j'" before a vowel or mute h. */
export function withPronoun(person: Person, form: string): string {
  if (person === 0 && /^[aeiouyhéèêâîôû]/i.test(form)) return `j'${form}`;
  return `${PRONOUNS[person]} ${form}`;
}

/** Elle est allée, vous êtes allé: whoever says it decides. */
function otherFrench(verb: string, tense: Tense, person: Person): string[] {
  if (tense === "present") return otherPresent(verb, person);
  const participle = frenchVerb(verb)?.participle;
  if (!participle || !goesWithEtre(verb)) return [];
  const endings = person < 3 ? ["e"] : person === 4 ? ["", "e", "es"] : ["es"];
  return [...endings.map((ending) => `${ETRE[person]} ${participle}${ending}`), ...(goesWithBoth(verb) ? [`${AVOIR[person]} ${participle}`] : [])];
}

const FRENCH: Verbs = { pronouns: PRONOUNS, isConjugable, conjugate, withPronoun, others: otherFrench };

const PORTUGUESE_PRONOUNS = ["eu", "você", "ele/ela", "nós", "vocês", "eles/elas"];
/** Você has the form of ele. */
const PORTUGUESE_FORM = [0, 1, 1, 2, 3, 3] as const;
const portuguese = (verb: string, tense: Tense, person: Person) => portugueseForms(verb, tense)?.[PORTUGUESE_FORM[person]] ?? null;
const PORTUGUESE: Verbs = {
  pronouns: PORTUGUESE_PRONOUNS,
  isConjugable: isPortugueseVerb,
  conjugate: portuguese,
  withPronoun: (person, form) => `${PORTUGUESE_PRONOUNS[person]} ${form}`,
  // Portugal writes falámos.
  others: (verb, tense, person) => (tense === "passe" && person === 3 && verb.trim().endsWith("ar") ? [portuguese(verb, tense, person)?.replace(/amos$/, "ámos") ?? ""].filter(Boolean) : []),
};

export const verbsOf = (lang: LearntLang): Verbs => (lang === "pt" ? PORTUGUESE : FRENCH);

/** Everything that is right for one question, with its pronoun or without: va, il/elle va, il va, elle va. */
export function rightForms(verbs: Verbs, verb: string, tense: Tense, person: Person): string[] {
  const main = verbs.conjugate(verb, tense, person);
  if (!main) return [];
  return [main, ...verbs.others(verb, tense, person)].flatMap((form) => {
    const full = verbs.withPronoun(person, form);
    const either = /^(\p{L}+)\/(\p{L}+) (.+)$/u.exec(full);
    return either ? [form, full, `${either[1]} ${either[3]}`, `${either[2]} ${either[3]}`] : [form, full];
  });
}
