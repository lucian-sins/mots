/**
 * How Spanish and English make the plural of a noun or an adjective. Our word lists have plurals only for the words being
 * learnt, and a plural that was typed is answered with one: libraries, bibliotecas; fleurs, flowers.
 */

/** Foreign words, those whose stress moves, and the short forms of adjectives. */
const OF_THEIR_OWN: Record<string, string> = {
  álbum: "álbumes", buen: "buenos", carácter: "caracteres", champú: "champús", club: "clubes", espécimen: "especímenes", espray: "espráis",
  esquí: "esquís", fan: "fans", flash: "flashes", gran: "grandes", jersey: "jerséis", maniquí: "maniquís", menú: "menús",
  primer: "primeros", régimen: "regímenes", sándwich: "sándwiches", tercer: "terceros", tutú: "tutús",
};
/** Behind a noun these stay as they are: horas punta. */
const STAYS = /^(?:basura|clave|ficción|folk|invernadero|límite|pop|punta|web)$/;

const ACCENTS: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
const withoutAccent = (text: string) => text.normalize("NFD").replace(/\u0301/g, "").normalize("NFC");

function spanishWord(word: string): string {
  if (OF_THEIR_OWN[word]) return OF_THEIR_OWN[word];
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
  const plural = own.map((word, index) => (index > 0 && STAYS.test(word) ? word : spanishWord(word)));
  return own.length > 2 || plural.includes("") || /^\p{Lu}/u.test(noun) ? "" : [...plural, ...rest].join(" ");
}

/** Of an English word that is not in our list; "" where it is not certain. */
export function regularPlural(noun: string): string {
  if (/[^ius]s$|ese$|children$/.test(noun)) return noun; // expenses, Japanese
  if (noun.includes("-")) return "";
  if (/(?:[sxz]|[cs]h)$/.test(noun)) return `${noun}es`;
  if (/[^aeiou]y$/.test(noun)) return noun.replace(/y$/, "ies");
  return /man$/.test(noun) && !/^(?:German|human|Roman)$/.test(noun) ? noun.replace(/man$/, "men") : `${noun}s`;
}
