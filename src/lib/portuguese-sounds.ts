/** How Portuguese words sound in Brazil: in the dictionaries, and on the recordings of Wikimedia Commons. */

/**
 * The people on Lingua Libre whose recordings the dictionaries mark as Brazilian, those with many words and the most usual
 * accents first: MedK1 has the r of the countryside. All others with more than a few words are from Portugal, or learners.
 */
export const BRAZILIAN_SPEAKERS = [
  "Juliano P. Junho (Jjunho)", "Sillim", "Ed Guimaraes", "Wiktionairy", "NMaia", "JnpoJuwan", "Trooper57", "Vitorperrut555", "Cathodography",
  "Davi6596", "Stríðsdrengur", "Jessie Edwin Lawrence", "GiuliaCastela", "MedK1",
];

/** Does the name of the file say that this is a voice of Brazil? "Pt-br-casa.ogg", or one of the people above. */
export function saidInBrazil(file: string): boolean {
  const name = file.replace(/_/g, " ");
  const speaker = /^LL-Q5146 \(por\)-(.+)$/i.exec(name)?.[1];
  return speaker ? BRAZILIAN_SPEAKERS.some((one) => speaker.startsWith(`${one}-`)) : /^(?:pt-?br|br)[- ]/i.test(name);
}

interface Sound {
  ipa?: unknown;
  tags?: unknown;
  raw_tags?: unknown;
}

const asList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);

/** (j) and (w) are said where they are written (primeiro, ouro), not where some people add them (três, boa). */
const careful = (ipa: string): string =>
  ipa
    .replace(/\(j\)(?=s(?:$|[ .ˈ]))/g, "")
    .replace(/\([wj]\)(?=\.?[ˈˌ]?[aeiouɐɛɔẽĩõũ])/g, "")
    .replace(/[()]/g, "")
    .replace(/\.([ˈˌ])/g, "$1");

/** The pronunciations of Brazil in an entry, without those of one region; the ones without a place when no other is given. */
export function brazilianIpa(sounds: unknown): string[] {
  const said = (Array.isArray(sounds) ? (sounds as Sound[]) : []).flatMap(({ ipa, tags, raw_tags }) =>
    typeof ipa === "string" && /^\/.+\/$/.test(ipa) ? [{ ipa: `/${careful(ipa.slice(1, -1))}/`, places: [...asList(tags), ...asList(raw_tags)] }] : [],
  );
  const brazil = said.filter(({ places }) => places.length > 0 && places.every((place) => /^brazil(?:ian)?$/i.test(place)));
  const found = brazil.length > 0 || said.some(({ places }) => places.length > 0) ? brazil : said;
  return found.map(({ ipa }) => ipa);
}

/** A word only said that way elsewhere: autocarro, machimbombo. */
export const notInBrazil = (places: readonly string[]): boolean => !places.includes("Brazil") && places.some((place) => /^(?:Portugal|European|Angola|Mozambique|Madeira|Azores|Macau|Cape-Verde|Timor)/.test(place));
