/**
 * How Spanish and English make the plural of a noun or an adjective, and Spanish the feminine. Our word lists have these
 * forms only for the words being learnt, and a form that was typed is answered with one: libraries, bibliotecas; fleurs,
 * flowers; boa, buena.
 */

/** Foreign words, those whose stress moves, and the short forms of adjectives. */
const OF_THEIR_OWN: Record<string, string> = {
  álbum: "álbumes", beis: "beis", buen: "buenos", carácter: "caracteres", champú: "champús", club: "clubes", espécimen: "especímenes", espray: "espráis",
  esquí: "esquís", fan: "fans", flash: "flashes", gay: "gais", gran: "grandes", guay: "guais", hacker: "hackers", jersey: "jerséis", maniquí: "maniquís",
  menú: "menús", primer: "primeros", régimen: "regímenes", sándwich: "sándwiches", tercer: "terceros", tutú: "tutús", wéstern: "wésterns",
};
/** Behind a noun these stay as they are: horas punta. */
const STAYS = /^(?:atrás|basura|bici|brasil|cama|clave|delta|ficción|folk|índice|invernadero|límite|lobo|madre|pop|punta|restaurante|sorpresa|web)$/;
/** Before the word that changes: bien pagadas, recién nacida. */
const NEVER_CHANGES = /^(?:bien|casi|mal|más|menos|muy|no|poco|recién|tan)$/;

const ACCENTS: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
const withoutAccent = (text: string) => text.normalize("NFD").replace(/\u0301/g, "").normalize("NFC");

function spanishWord(word: string): string {
  if (Object.hasOwn(OF_THEIR_OWN, word)) return OF_THEIR_OWN[word]!; // constructor is in every object
  if (/[aeiouáéó]$/.test(word)) return `${word}s`;
  if (/z$/.test(word)) return word.replace(/z$/, "ces");
  const vowels = word.match(/[aeiouáéíóúü]+/g) ?? [];
  // Autobús and canción have their stress at the end, and lose the accent. País keeps it.
  const last = /[áéíóú][nsx]$/.test(word) && !/[aeo][íú][nsx]$/.test(word) ? withoutAccent(word) : word;
  // Lunes and crisis are the same in the plural.
  if (/[sx]$/.test(word)) return last !== word || vowels.length === 1 || /[íú][sx]$/.test(word) ? `${last}es` : word;
  // Joven: jóvenes.
  if (/n$/.test(word) && last === word && vowels.length > 1 && word === withoutAccent(word)) return word.replace(/([aeiou])([^aeiou]+[aeiou]+n)$/, (_, vowel: string, rest: string) => `${ACCENTS[vowel]}${rest}es`);
  if (/[íúlrnj]$|[aeiouáéíóú]d$|[aeo]y$/.test(word)) return `${last}es`;
  return /y$/.test(word) ? "" : `${word}s`; // robots, récords
}

/** "" for a name, and where it is not certain. */
export function spanishPlural(noun: string): string {
  const words = noun.split(" ");
  const at = words.findIndex((word, index) => index > 0 && /^(?:al?|con|del?|en|para|por|sin|y)$/.test(word));
  const [own, rest] = at === -1 ? [words, []] : [words.slice(0, at), words.slice(at)]; // fines de semana, ordenadores portátiles
  const plural = own.map((word, index) => ((index > 0 && STAYS.test(word)) || (index === 0 && own.length > 1 && NEVER_CHANGES.test(word)) ? word : spanishWord(word)));
  return own.length > 2 || plural.includes("") || /^\p{Lu}| sí mismo$/u.test(noun) ? "" : [...plural, ...rest].join(" ");
}

/** What stays as it is for both genders, though it ends like words that change. */
const FOR_BOTH = /^(?:afín|cortés|descortés|marrón|montés|\p{L}*color|(?:super|infer|exter|inter|anter|poster|ulter)ior|mayor|menor|mejor|peor)$/u;
const FEMININE: Record<string, string> = { algún: "alguna", buen: "buena", el: "la", los: "las", mal: "mala", ningún: "ninguna", primer: "primera", tercer: "tercera", un: "una" };

function feminineWord(word: string): string {
  if (Object.hasOwn(FEMININE, word)) return FEMININE[word]!;
  if (FOR_BOTH.test(word)) return word;
  if (/^(?:cuánt|much|otr|poc|tant|tod|vari)os$/.test(word)) return word.replace(/os$/, "as");
  if (/o$/.test(word)) return word.replace(/o$/, "a");
  if (/[áéíó][ns]$/.test(word)) return `${withoutAccent(word)}a`; // alemana, inglesa, bailarina, llorona
  return /(?:or|^español|^andaluz)$/.test(word) ? `${word}a` : word;
}

/** The feminine of an adjective, or of a noun that is not for both: buena, trabajadora. The word itself where they are the same. */
export function spanishFeminine(masculine: string): string {
  const words = masculine.split(" ");
  const at = words.findIndex((word, index) => index > 0 && /^(?:al?|con|del?|en|para|por|que|sin|y)$/.test(word));
  const last = at === -1 ? words.length : at;
  if (/ sí mismo$/.test(masculine)) return "";
  return words.map((word, index) => (index < last && !(index < last - 1 && NEVER_CHANGES.test(word)) ? feminineWord(word) : word)).join(" ");
}

/** Of an English word that is not in our list; "" where it is not certain. */
export function regularPlural(noun: string): string {
  if (/[^ius]s$|ese$|children$|itis$/.test(noun)) return noun; // expenses, Japanese
  if (/-(?:by|de|in|law|on)(?:-|$)|er-up$/.test(noun)) return ""; // the first word changes
  if (/[sx]is$/.test(noun)) return noun.replace(/is$/, "es"); // oases
  if (/(?:[sxz]|[cs]h)$/.test(noun)) return `${noun}es`;
  if (/[^aeiou]y$/.test(noun)) return noun.replace(/y$/, "ies");
  return /man$/.test(noun) && !/^(?:German|human|Roman)$/.test(noun) ? noun.replace(/man$/, "men") : `${noun}s`;
}
