import { describe, expect, it } from "vitest";
import { englishPlural } from "../src/lib/common-english";
import { regularPlural, spanishPlural } from "../src/lib/plurals";

const pairs = (text: string) => text.trim().split(/\s*[;\n]\s*/).map((pair) => pair.split(" = ") as [string, string]);

describe("the plural of a Spanish noun", () => {
  it.each(pairs(`
    casa = casas; café = cafés; árbol = árboles; pared = paredes; ley = leyes; reloj = relojes; luz = luces; lápiz = lápices
    canción = canciones; autobús = autobuses; inglés = ingleses; país = países; raíz = raíces; mes = meses; gas = gases
    joven = jóvenes; examen = exámenes; imagen = imágenes; tren = trenes; jardín = jardines; ratón = ratones
    lunes = lunes; crisis = crisis; paraguas = paraguas; tórax = tórax; club = clubes; menú = menús; jersey = jerséis; robot = robots
    fin de semana = fines de semana; ordenador portátil = ordenadores portátiles; hora punta = horas punta; barra de pan = barras de pan`))("%s: %s", (noun, plural) => {
    expect(spanishPlural(noun)).toBe(plural);
  });

  it("is not made up for a name", () => {
    expect([spanishPlural("Madrid"), spanishPlural("España")]).toEqual(["", ""]);
  });
});

describe("the plural of an English noun", () => {
  it("is the one of our list where it has the word", () => {
    expect(["child", "foot", "wife", "city", "potato", "photo", "fish", "advice", "trousers"].map(englishPlural)).toEqual(["children", "feet", "wives", "cities", "potatoes", "photos", "fish", "advice", "trousers"]);
  });

  it("follows the rule for all others, and that of its last word", () => {
    expect(["gazebo", "lynx", "canopy", "yeoman", "Londoner"].map(regularPlural)).toEqual(["gazebos", "lynxes", "canopies", "yeomen", "Londoners"]);
    expect(["wooden box", "shopping mall", "school child"].map(englishPlural)).toEqual(["wooden boxes", "shopping malls", "school children"]);
    // Runners-up, passers-by and sons-in-law: nobody knows without looking.
    expect(["runner-up", "passer-by", "son-in-law", "close-up", "oasis", "arthritis"].map(regularPlural)).toEqual(["", "", "", "close-ups", "oases", "arthritis"]);
    expect(englishPlural("cup of tea")).toBe("cups of tea");
  });
});
