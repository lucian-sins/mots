/**
 * The past and the participle of an English verb that is not in our word list (which has all the usual irregular ones):
 * only where the rule leaves no doubt, so that no game ever asks for a form that may be wrong.
 */

import type { VerbForms } from "./grammar";

/** Irregular verbs that are not in the list. The ones made with a short word before another verb: undergo, rewrite. */
const IRREGULAR = new Set(
  `abide arise awake backslide bear beget behold bereave beseech beset bestride bet betake bid bide bind bleed breed browbeat bust cast cleave cling clothe cost
  creep crossbreed deal dig dwell earn eat feed flee fling forbear forbid forecast foresee forgo forsake frostbite geld gild gird grind hamstring hang hew
  hit inbreed inlay input interbreed interweave kneel knit lade lead lean leap learn light mow partake pen plead proofread quit reeve rend rid ring rive
  saw seek sew shear shed shine shoe shoot shrink shrive slay sling slink slit smell smite sneak sow speed spell spill spin spit spoil spring
  stave stick sting stink strew stride string strive sunburn swear sweat sweep swell swing telecast thrive thrust tread typeset wake waylay weave wed weep
  wend wet whet win wind wring`.split(/\s+/),
);
const OF_IRREGULAR =
  /(?:be|bear|bend|blow|break|bring|build|burn|burst|buy|cast|catch|choose|come|cut|do|draw|dream|drink|drive|eat|fall|feed|feel|fight|find|fly|freeze|get|give|go|grind|grow|hang|have|hear|hide|hold|hurt|keep|know|lay|lead|learn|leave|lend|let|lie|light|lose|make|mean|meet|pay|put|read|ride|ring|rise|run|say|see|sell|send|set|shake|show|shut|sing|sink|sit|sleep|slide|speak|spend|spin|split|spread|spring|stand|steal|stick|strike|string|swear|sweep|swim|swing|take|teach|tear|tell|think|throw|understand|wake|wear|weave|wind|write)$/;
/** The short words before them. Preview, relay and outline are regular all the same. */
const SHORT_WORD = /^(?:be|fore|inter|mis|out|over|pre|re|un|under|up|with)/;

const syllables = (word: string) => (word.replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length;

/** Turn, tumble dry, sparkle: turned, tumble dried, sparkled. Null when it may be irregular, or double its last letter. */
export function regularVerb(verb: string): VerbForms | null {
  const word = verb.trim();
  if (!/^\p{Ll}{3,}$/u.test(word) || !/^[a-z]+$/.test(word)) return null;
  const rest = word.replace(SHORT_WORD, "");
  if (IRREGULAR.has(word) || (rest !== word && (IRREGULAR.has(rest) || OF_IRREGULAR.test(rest)))) return null;
  let form = "";
  if (/[^aeiou]y$/.test(word)) form = `${word.slice(0, -1)}ied`;
  else if (/[^i]e$/.test(word)) form = `${word}d`;
  // Two consonants, or two vowels and a consonant, or a vowel and y or w: nothing is doubled.
  else if (/[^aeiou][^aeiouy]$|[aeiou]{2}[^aeiouyl]$|[aeou]y$|[aeo]w$|[aeiou]x$/.test(word)) form = `${word}ed`;
  else if (syllables(word) === 1 && /[^aeiou][aeiou][bdgklmnprt]$/.test(word)) form = `${word}${word.at(-1)}ed`;
  return form ? { past: [form], participle: [form], otherPast: [], otherParticiple: [] } : null;
}
