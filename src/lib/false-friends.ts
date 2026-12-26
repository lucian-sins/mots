/** The warning of a word that the learner takes for another one: embarrassed is not embarazada, and esquisito not exquisito. */

import { FALSE_FRIENDS, FALSE_FRIENDS_FR_EN, FALSE_FRIENDS_FR_ES, FALSE_FRIENDS_PT_EN, FALSE_FRIENDS_PT_ES } from "../data/false-friends";
import { asBritish } from "./english";
import type { LearntLang, OwnLang } from "./lang";
import { brazilian } from "./portuguese";

/** By the language being learnt and the learner's own. (For French the AI may know more.) */
const LISTS: Partial<Record<LearntLang, Partial<Record<OwnLang, string>>>> = {
  fr: { es: FALSE_FRIENDS_FR_ES, en: FALSE_FRIENDS_FR_EN },
  en: { es: FALSE_FRIENDS },
  pt: { es: FALSE_FRIENDS_PT_ES, en: FALSE_FRIENDS_PT_EN },
};
const notes = new Map<string, Map<string, string>>();

function sentence(look: string, said: string, own: OwnLang): string {
  if (look.startsWith("=")) return look.slice(1);
  const [, word, meaning = ""] = /^([^(]+?)( \(.+\))?$/.exec(look)!;
  const answers = said.split("/");
  return own === "es"
    ? `No es «${word}»${meaning}. Eso se dice ${answers.map((one) => `«${one}»`).join(" o ")}.`
    : `It is not “${word}”${meaning}. That is ${answers.map((one) => `“${one}”`).join(" or ")}.`;
}

/** "No es «embarazada». Eso se dice «pregnant»." for embarrassed, in the learner's own language; "" for a word that fools nobody. */
export function falseFriend(word: string, learnt: LearntLang, own: OwnLang): string {
  const list = LISTS[learnt]?.[own];
  if (!list) return "";
  let known = notes.get(learnt + own);
  if (!known) {
    known = new Map(
      list
        .trim()
        .split("\n")
        .map((line) => {
          const [one = "", look = "", said = ""] = line.trim().split("|");
          return [one, sentence(look, said, own)];
        }),
    );
    notes.set(learnt + own, known);
  }
  const asked = word.trim().toLowerCase();
  return known.get(learnt === "en" ? asBritish(asked) : learnt === "pt" ? brazilian(asked) : asked) ?? "";
}
