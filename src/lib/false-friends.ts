/** The warning of an English word that a Spanish speaker takes for another one: embarrassed is not embarazada. */

import { FALSE_FRIENDS } from "../data/false-friends";
import { asBritish } from "./english";

let notes: Map<string, string> | undefined;

function sentence(look: string, said: string): string {
  if (look.startsWith("=")) return look.slice(1);
  const [, word, meaning = ""] = /^([^(]+?)( \(.+\))?$/.exec(look)!;
  return `No es «${word}»${meaning}. Eso se dice ${said.split("/").map((one) => `«${one}»`).join(" o ")}.`;
}

/** "No es «embarazada». Eso se dice «pregnant»." for embarrassed; "" for a word that fools nobody. */
export function falseFriend(english: string): string {
  notes ??= new Map(
    FALSE_FRIENDS.trim()
      .split("\n")
      .map((line) => {
        const [word = "", look = "", said = ""] = line.split("|");
        return [word, sentence(look, said)];
      }),
  );
  return notes.get(asBritish(english.trim().toLowerCase())) ?? "";
}
