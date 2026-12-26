/**
 * Portuguese as Brazilians write it today. The way of Portugal (económico, facto) and the one from before 2009 (idéia,
 * vôo) are the same words, and right in every answer. Cards show the one of Brazil.
 */

/** Portugal on the left, or how it was written once. They take the endings below: contactos, registar. */
const PAIRS = `acção:ação actor:ator actriz:atriz actual:atual amnistia:anistia aspeto:aspecto bebé:bebê camião:caminhão camiões:caminhões
  caraté:caratê carácter:caráter cocó:cocô conceção:concepção connosco:conosco contact:contat controlo:controle croché:crochê
  dezanove:dezenove dezasseis:dezesseis dezassete:dezessete direcção:direção director:diretor equipa:equipe excepto:exceto
  excepção:exceção fact:fat factura:fatura guiché:guichê humidade:umidade húmid:úmid indemniz:indeniz judo:judô objecto:objeto
  óptim:ótim pêlo:pelo pêra:pera perceção:percepção perspetiva:perspectiva planear:planejar pólo:polo projecto:projeto puré:purê
  quotidian:cotidian receção:recepção regist:registr respetiv:respectiv subtil:sutil subtis:sutis súbdit:súdit`;
const BRAZILIAN = new Map(PAIRS.split(/\s+/).map((pair) => pair.split(":") as [string, string]));
const ENDINGS = ["s", "o", "a", "os", "as", "ar", "ado", "ada", "ados", "adas", "ação", "ações", "amente"];

function brazilianWord(word: string): string {
  const whole = BRAZILIAN.get(word);
  if (whole) return whole;
  for (const ending of ENDINGS) {
    const stem = word.endsWith(ending) ? BRAZILIAN.get(word.slice(0, -ending.length)) : undefined;
    if (stem) return stem + ending;
  }
  return word
    .replace(/é(?=[mn][aeiouáâãéêíóôõú])/g, "ê") // académico, género
    .replace(/ó(?=[mn][aeiouáâãéêíóôõú])/g, "ô") // económico, António
    .replace(/ü/g, "u") // lingüiça
    .replace(/é(?=i[ao])/g, "e") // idéia
    .replace(/ó(?=i[aod])/g, "o") // jóia, heróico
    .replace(/ôo(?=s?$)/, "oo") // vôo
    .replace(/êem$/, "eem"); // lêem
}

/** A text in small letters as Brazilians write it, to compare two: "facto económico" → "fato econômico". */
export const brazilian = (text: string): string => text.replace(/\p{L}+/gu, brazilianWord);

/** Brazilians say the pronoun first, and the dictionaries have it behind: se lembrar → lembrar-se. */
export const pronounBehind = (text: string): string => text.replace(/^se (\p{L}+[aeiouáâêíôõ]r)(?=\s|$)/iu, "$1-se");

/** The verb without its pronoun, which many leave out: lembrar-se → lembrar, casar-se com → casar com. "" for all others. */
export function withoutSe(text: string): string {
  const bare = pronounBehind(text).replace(/^(\p{L}+r)-se(?=\s|$)/iu, "$1");
  return bare === pronounBehind(text) ? "" : bare;
}
