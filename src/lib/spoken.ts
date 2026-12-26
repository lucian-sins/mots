/**
 * What to say out loud: pure text clean-up, no browser APIs.
 *
 * `normaliseSpoken` turns whatever is stored on a card ("le/la", "chien (fam.) — gato",
 * "et cetera…", "re·garder", "l&#39;eau", "🙂 bonjour") into the list of parts the
 * voice should speak, one utterance each. It never returns the raw text: if nothing
 * speakable remains the list is empty.
 */

export type SpeechLang = "fr" | "es" | "en" | "pt";

export interface NormaliseOptions {
  /**
   * An example sentence or a reading, not a word card. Sentences are spoken in
   * order: " ou " / " o " / ";" stay inside the sentence and nothing is dropped
   * for being in another language.
   */
  sentence?: boolean;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "'",
  lsquo: "'",
  hellip: "…",
  middot: "·",
  ndash: "–",
  mdash: "—",
  laquo: "«",
  raquo: "»",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return " ";
      try {
        return String.fromCodePoint(code);
      } catch {
        return " ";
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** Notes in brackets are not spoken, and neither is an unclosed "(" to the end. */
function stripBrackets(text: string): string {
  let out = text;
  let previous: string;
  do {
    previous = out;
    out = out.replace(/[([{][^()[\]{}]*[)\]}]/g, " ");
  } while (out !== previous);
  return out
    .replace(/[([{][\s\S]*$/, " ")
    .replace(/[)\]}]/g, " ");
}

/** Spoken form of abbreviations, per language. Matched as whole tokens, case-sensitive. */
const ABBREVIATIONS: Record<SpeechLang, Array<[string, string]>> = {
  fr: [
    ["MM\\.", "messieurs"],
    ["M\\.", "monsieur"],
    ["Mmes", "mesdames"],
    ["Mme", "madame"],
    ["Mlles", "mesdemoiselles"],
    ["Mlle", "mademoiselle"],
    ["Dr\\.?", "docteur"],
    ["Pr\\.", "professeur"],
    ["qqn", "quelqu'un"],
    ["qqch", "quelque chose"],
    ["qch", "quelque chose"],
    ["etc\\.?", "et cetera"],
    ["p\\. ?ex\\.", "par exemple"],
    ["ex\\.", "exemple"],
    ["c\\.-à-d\\.", "c'est-à-dire"],
    ["env\\.", "environ"],
    ["n°", "numéro"],
    ["s\\.v\\.p\\.", "s'il vous plaît"],
  ],
  es: [
    ["Sres\\.", "señores"],
    ["Sra\\.", "señora"],
    ["Srta\\.", "señorita"],
    ["Sr\\.", "señor"],
    ["Dra\\.", "doctora"],
    ["Dr\\.", "doctor"],
    ["Uds?\\.", "usted"],
    ["Vds?\\.", "usted"],
    ["etc\\.?", "etcétera"],
    ["p\\. ?ej\\.", "por ejemplo"],
    ["algn\\.", "alguien"],
    ["alg\\.", "algo"],
    ["pág\\.", "página"],
    ["n\\.[º°]", "número"],
    ["EE\\. ?UU\\.", "Estados Unidos"],
  ],
  en: [
    ["Mrs\\.?", "missus"],
    ["Mr\\.?", "mister"],
    ["Ms\\.?", "miss"],
    ["Dr\\.?", "doctor"],
    ["Prof\\.?", "professor"],
    ["St\\.", "saint"],
    ["vs\\.?", "versus"],
    ["etc\\.?", "et cetera"],
    ["e\\.g\\.", "for example"],
    ["i\\.e\\.", "that is"],
    ["sb", "somebody"],
    ["sth", "something"],
    ["approx\\.", "approximately"],
  ],
  pt: [
    ["Srs\\.", "senhores"],
    ["Sras\\.", "senhoras"],
    ["Sra\\.", "senhora"],
    ["Srta\\.", "senhorita"],
    ["Sr\\.", "senhor"],
    ["Dra\\.", "doutora"],
    ["Dr\\.", "doutor"],
    ["Profa\\.", "professora"],
    ["Prof\\.", "professor"],
    ["etc\\.?", "et cetera"],
    ["p\\. ?ex\\.", "por exemplo"],
    ["algm\\.", "alguém"],
    ["pág\\.", "página"],
    ["n\\.?[º°]", "número"],
    ["Av\\.", "avenida"],
  ],
};

const ABBREVIATION_RES: Record<SpeechLang, Array<[RegExp, string]>> = {
  fr: ABBREVIATIONS.fr.map(([pattern, spoken]) => [new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu"), spoken]),
  es: ABBREVIATIONS.es.map(([pattern, spoken]) => [new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu"), spoken]),
  en: ABBREVIATIONS.en.map(([pattern, spoken]) => [new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu"), spoken]),
  pt: ABBREVIATIONS.pt.map(([pattern, spoken]) => [new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu"), spoken]),
};

/** Dictionary labels ("fam.", "m.", "loc.") are notes, never words: they are dropped. */
const NOTE_LABELS =
  "fam|pop|vulg|litt|fig|péj|arg|fém|masc|adj|adv|loc|pl|sing|inv|tr|intr|pron|prép|conj|interj|subst|sust|coloq|despect|desus|prnl|m|f|v|n";
const NOTE_LABEL_RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${NOTE_LABELS})\\.(?![\\p{L}\\p{N}])`, "gu");

const ORDINALS_FR = ["", "premier", "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième", "dixième"];
const ORDINALS_ES_M = ["", "primero", "segundo", "tercero", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo"];
const ORDINALS_ES_F = ["", "primera", "segunda", "tercera", "cuarta", "quinta", "sexta", "séptima", "octava", "novena", "décima"];

const ORDINALS_PT_M = ["", "primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo", "oitavo", "nono", "décimo"];
const ORDINALS_PT_F = ["", "primeira", "segunda", "terceira", "quarta", "quinta", "sexta", "sétima", "oitava", "nona", "décima"];

const ORDINALS_EN = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

function expandOrdinals(text: string, lang: SpeechLang): string {
  if (lang === "en") {
    return text.replace(/(?<![\p{L}\p{N}])(\d{1,2})(?:st|nd|rd|th)(?![\p{L}\p{N}])/gu, (match, n: string) =>
      Number(n) >= 1 && Number(n) <= 10 ? ORDINALS_EN[Number(n)] : match,
    );
  }
  if (lang === "fr") {
    return text
      .replace(/(?<![\p{L}\p{N}])1(?:ère|re)(?![\p{L}\p{N}])/gu, "première")
      .replace(/(?<![\p{L}\p{N}])1ers(?![\p{L}\p{N}])/gu, "premiers")
      .replace(/(?<![\p{L}\p{N}])1er(?![\p{L}\p{N}])/gu, "premier")
      .replace(/(?<![\p{L}\p{N}])(\d{1,2})(?:e|ème|eme)(?![\p{L}\p{N}])/gu, (match, n: string) =>
        Number(n) >= 2 && Number(n) <= 10 ? ORDINALS_FR[Number(n)] : match,
      );
  }
  return text.replace(/(?<![\p{L}\p{N}])(\d{1,2})\.?([ºª°])(?![\p{L}\p{N}])/gu, (match, n: string, mark: string) => {
    const [masculine, feminine] = lang === "pt" ? [ORDINALS_PT_M, ORDINALS_PT_F] : [ORDINALS_ES_M, ORDINALS_ES_F];
    const table = mark === "ª" ? feminine : masculine;
    return Number(n) >= 1 && Number(n) <= 10 ? table[Number(n)] : match;
  });
}

// Words that only exist in one of the languages, used to tell which side of
// "chat — el gato" is in the wrong language. Deliberately short: a part with no
// evidence either way is "unknown", never guessed.
const ONLY_FR_WORDS = new Set(
  "le les une des du est et au aux ce cette ces avec pour très mais où il elle je ne pas vous nous ils elles dans sur sous qui".split(" "),
);
const ONLY_ES_WORDS = new Set(
  "el los una unos unas está están por para pero muy más sí del al yo tú ella ellos ellas nosotros usted ustedes".split(" "),
);
const ONLY_EN_WORDS = new Set(
  "the this that these those which with from have has are was were you they their would should about your".split(" "),
);
const ONLY_PT_WORDS = new Set("um uma uns umas não em na com muito muita você vocês ela eles elas nós isso são ao aos".split(" "));
const ONLY_FR_CHARS = /[àèùâêîôûçëïœæ]/i;
const ONLY_ES_CHARS = /[ñ¿¡áíóú]/i;
const ONLY_PT_CHARS = /[ãõ]/i;
/** Next to Portuguese its own letters and words say nothing about the others: água, avô, para. */
const FR_BESIDE_PT = /[èùîûëïœæ]/i;
const ES_BESIDE_PT = /[ñ¿¡]/i;
const SHARED_WITH_PT = new Set(["para", "por"]);

type Evidence = "target" | "foreign" | "unknown";

function judge(part: string, lang: SpeechLang): Evidence {
  const lower = part.toLowerCase();
  const words = lower.split(/[^\p{L}]+/u).filter(Boolean);
  const besidePt = lang === "pt";
  const fr = (besidePt ? FR_BESIDE_PT : ONLY_FR_CHARS).test(lower) || words.some((w) => ONLY_FR_WORDS.has(w));
  const es = (besidePt ? ES_BESIDE_PT : ONLY_ES_CHARS).test(lower) || words.some((w) => ONLY_ES_WORDS.has(w) && !(besidePt && SHARED_WITH_PT.has(w)));
  const en = words.some((w) => ONLY_EN_WORDS.has(w));
  const pt = ONLY_PT_CHARS.test(lower) || (besidePt && words.some((w) => ONLY_PT_WORDS.has(w)));
  const evidence: SpeechLang[] = [];
  if (fr) evidence.push("fr");
  if (es) evidence.push("es");
  if (en) evidence.push("en");
  if (pt) evidence.push("pt");
  if (evidence.length !== 1) return "unknown";
  return evidence[0] === lang ? "target" : "foreign";
}

/** Spoken form of symbols, per language. */
const SYMBOL_WORDS: Record<SpeechLang, Array<[RegExp, string]>> = {
  fr: [
    [/%/g, " pour cent "],
    [/€/g, " euros "],
    [/\$/g, " dollars "],
    [/°/g, " degrés "],
  ],
  es: [
    [/%/g, " por ciento "],
    [/€/g, " euros "],
    [/\$/g, " dólares "],
    [/°/g, " grados "],
  ],
  en: [
    [/%/g, " percent "],
    [/€/g, " euros "],
    [/\$/g, " dollars "],
    [/°/g, " degrees "],
  ],
  pt: [
    [/%/g, " por cento "],
    [/€/g, " euros "],
    [/R\$\s*(\d+(?:[.,]\d+)*)?/g, " $1 reais "],
    [/\$/g, " dólares "],
    [/°/g, " graus "],
  ],
};

/** Clean one part: abbreviations, ordinals, symbols. Returns "" when nothing speakable is left. */
function cleanPart(part: string, lang: SpeechLang): string {
  let out = part;
  out = expandOrdinals(out, lang).replace(NOTE_LABEL_RE, " ");
  for (const [pattern, word] of SYMBOL_WORDS[lang]) out = out.replace(pattern, word);
  out = out
    .replace(/&/g, { fr: " et ", es: " y ", en: " and ", pt: " e " }[lang])
    // Syllable dots from dictionaries ("re·gar·der") join the word back together.
    .replace(/(?<=\p{L})·(?=\p{L})/gu, "")
    .replace(/…|\.{2,}|;/g, ", ")
    // Anything that is not a letter, digit, space or plain punctuation is a symbol: never passed on.
    .replace(/[^\p{L}\p{M}\p{N}\s',.!?:-]/gu, " ")
    // Quotes written with apostrophes and stray hyphens ("-er", "chat -") are not words.
    .replace(/(?<![\p{L}\p{N}])'+|'+(?![\p{L}\p{N}])/gu, " ")
    .replace(/(?<![\p{L}\p{N}])-+|-+(?![\p{L}\p{N}])/gu, " ")
    .replace(/\s+([,.!?:])/g, "$1")
    .replace(/([,.!?:])(?:\s*[,.:])+/g, "$1")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.:!?]+/, "")
    .replace(/[\s,:]+$/, "")
    .trim();
  return /[\p{L}\p{N}]/u.test(out) ? out : "";
}

/**
 * The parts to speak for a piece of text, in order. `[]` when nothing speakable remains.
 *
 * - entities decoded, NFC, emoji and control characters dropped
 * - notes in brackets dropped (an unclosed "(" drops everything after it)
 * - alternatives ("le/la", "beau ; belle", "beau ou belle") become separate parts
 * - mixed-language text ("chien — gato", "a → b") keeps the part in the right language;
 *   with no evidence either way only the first part is kept (word cards only)
 * - symbols are never passed on, abbreviations are spelled out
 */
export function normaliseSpoken(text: string, lang: SpeechLang, options: NormaliseOptions = {}): string[] {
  const sentence = options.sentence === true;
  let s = decodeEntities(String(text ?? "")).normalize("NFC");
  s = s
    // Arrows of every kind separate parts; do it before emoji removal eats some of them.
    .replace(/[\u2190-\u21ff\u27f5-\u27ff\u2794-\u27bf\u2b05-\u2b07\u2900-\u297f]/g, " → ")
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1f3fb}-\u{1f3ff}\ufe0e\ufe0f\u20e3]/gu, " ")
    .replace(/[\p{Cc}\p{Zs}\u2028\u2029]/gu, " ")
    .replace(/\p{Cf}/gu, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/(?<=\d)\/(?=\d)/g, " ");
  s = stripBrackets(s);

  // 1. Mixed-language separators: arrows, dashes.
  const segments = s.split(/\s*→\s*|\s*[—–]\s*|\s+-\s+/).map((p) => p.trim()).filter(Boolean);

  // 2. Alternatives inside a segment (or, for a sentence, in-order breaks at sentence ends).
  const alternatives = sentence
    ? /\s*[/|]\s*|(?<=[.!?])\s+(?=[\p{Lu}¿¡«"“\d])/u
    : lang === "es"
      ? /\s*[/|;]\s*|\s+o\s+/iu
      : lang === "en"
        ? /\s*[/|;]\s*|\s+or\s+/iu
        : /\s*[/|;]\s*|\s+ou\s+/iu;

  let kept = segments;
  if (!sentence && segments.length > 1) {
    const evidence = segments.map((segment) => judge(segment, lang));
    const targets = segments.filter((_, i) => evidence[i] === "target");
    if (targets.length > 0) kept = targets;
    else if (evidence.every((e) => e === "foreign")) kept = segments.slice(0, 1);
    else kept = segments.filter((_, i) => evidence[i] !== "foreign").slice(0, 1);
  }

  const parts: string[] = [];
  for (const segment of kept) {
    // Expand abbreviations first: "M. Dupont" must not look like the end of a sentence.
    const expanded = ABBREVIATION_RES[lang].reduce((acc, [re, spoken]) => acc.replace(re, spoken), segment);
    for (const piece of expanded.split(alternatives)) {
      const clean = cleanPart(piece ?? "", lang);
      if (clean && !parts.some((p) => p.toLowerCase() === clean.toLowerCase())) parts.push(clean);
    }
  }
  return parts;
}

/** Longest text (after normalisation) the server voice will synthesise. */
export const MAX_SERVER_TTS_CHARS = 300;

/**
 * The single text the server voice says for a list of parts, and the text its audio cache
 * is keyed on. Client and server both build it from `normaliseSpoken`, so the keys match.
 * Alternatives of a word card ("le", "la") become "le, la" (a short pause); the parts of a
 * sentence stay in order.
 */
export function spokenText(parts: readonly string[], sentence: boolean): string {
  return parts.join(sentence ? " " : ", ");
}
