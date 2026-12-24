import { describe, expect, it } from "vitest";
import { firstTranslation, listedAs, readBackwards } from "../src/data/first-translations";
import { isAboutAWord, readGloss } from "../src/lib/kaikki";
import { normalizeEntry } from "../src/lib/headword";
import { parseEntries } from "../src/lib/quickadd";
import { sameLetters, withAccents, wordRank } from "../src/lib/word-rank";
import { dictionary, entry, formOf } from "./fixtures/dictionary";

describe("the answers in a gloss", () => {
  it.each([
    ["Tempestad o tormenta₂.", ["Tempestad", "tormenta"]],
    ["Frère, homme qui a le même père.", ["Frère"]],
    ["to take away or out", ["to take away"]],
    ["Más o menos.", ["Más o menos"]],
    ["¡Aquí está!", ["Aquí está"]],
    ["Amérique (continent). Note d’usage : au singulier.", ["Amérique"]],
    ["Le: pronombre personal.", ["Le"]],
    ["Porc → voir cerdo", ["Porc"]],
    ["Professeur·e.", ["Professeur"]],
    ["huile d’ olive", ["huile d’olive"]],
    ["people, mainly young, who engage in rowdy behaviour; rabble", ["rabble"]],
    ["look out! watch out! careful!", ["look out", "watch out", "careful"]],
    ["tais-toi! informal and impolite", ["tais-toi"]],
  ])("%s", (gloss, terms) => {
    expect(readGloss(gloss)).toEqual({ terms, explains: false });
  });

  it("tells an explanation from a translation", () => {
    for (const gloss of ["Persona que trabaja en un hospital", "Action de pleurer", "Qui a tort", "Relatif à l’Angleterre", "Fait de partir", "Color verde oscuro", "De color de chocolate"]) {
      expect(readGloss(gloss)).toEqual({ terms: [gloss], explains: true });
    }
  });

  it("knows what is said about a word instead of translating it", () => {
    for (const text of [
      "pluriel de eye", "participio pasado de faire", "forme pronominale de llamar", "misspelling of receive", "used other than figuratively or idiomatically",
      "expressing skepticism", "utilisé pour confirmer", "se dice de una persona", "huitième lettre de l'alphabet", "deuxième personne du pluriel",
      "short for mille nautique", "female equivalent of saint", "Forms the partitive article", "Introduces a contradiction",
    ]) expect(isAboutAWord(text), text).toBe(true);
    for (const text of ["forma de pago", "forme", "plural", "letra", "personne", "expression", "used", "short", "forms", "introduce"]) expect(isAboutAWord(text), text).toBe(false);
  });
});

describe("how frequent a word is", () => {
  it("counts from the most frequent one, and is 0 for a word that is not on the list", () => {
    expect(wordRank("de", "fr")).toBeLessThan(10);
    expect(wordRank("dinero", "es")).toBeLessThan(wordRank("plata", "es"));
    expect(wordRank("DINERO", "es")).toBe(wordRank("dinero", "es"));
    expect(wordRank("zzyzx", "fr")).toBe(0);
    expect(wordRank("aujourd’hui", "fr")).toBe(wordRank("aujourd'hui", "fr"));
  });

  it("finds the word whose accents were left out", () => {
    expect([withAccents("boite", "fr")[0], withAccents("ca", "fr")[0], withAccents("cote", "fr")[0], withAccents("ecole", "fr")[0]]).toEqual(["boîte", "ça", "côté", "école"]);
    expect([withAccents("ano", "es")[0], withAccents("tambien", "es")[0], withAccents("corazon", "es")[0]]).toEqual(["año", "también", "corazón"]);
    // An accent that was typed counts, and a more frequent word was not meant to be a rarer one.
    expect(withAccents("donné", "fr")).not.toContain("donne");
    expect(withAccents("école", "fr")).toEqual([]);
    expect(sameLetters("coeur", "fr")).toContain("cœur");
  });
});

describe("words and expressions", () => {
  it("keeps the article that belongs to an expression, and takes the others away", () => {
    const read = (text: string, from: "fr" | "es" | "en" = "fr", to: "fr" | "es" | "en" = "es") => parseEntries(text, from, to).map((one) => [one.word, one.translation]);
    expect(read("un peu = un poco\nla plupart = la mayoría\nle lendemain = el día siguiente")).toEqual([["un peu", "un poco"], ["plupart", "mayoría"], ["lendemain", "el día siguiente"]]);
    expect(read("a little = un peu\nthe dog = le chien", "en", "fr")).toEqual([["a little", "un peu"], ["dog", "chien"]]);
    expect(read("les deux = los dos\nle long de = a lo largo de\nle mien = el mío\nla semaine dernière = la semana pasada\nle chat = el gato")).toEqual([
      ["les deux", "los dos"], ["le long de", "a lo largo de"], ["le mien", "el mío"], ["la semaine dernière", "la semana pasada"], ["chat", "gato"],
    ]);
    expect(normalizeEntry({ text: "un peu", answer: "un poco" }, "fres")).toMatchObject({ text: "un peu", answer: "un poco" });
    expect(normalizeEntry({ text: "la plupart", answer: "la mayoría" }, "fres")).toMatchObject({ text: "plupart", answer: "mayoría" });
  });

  it("has the usual translation of everyday words, checked by hand", () => {
    expect([firstTranslation("comprendre", "fr", "es"), firstTranslation("un peu", "fr", "es"), firstTranslation("bonito", "es", "fr"), firstTranslation("people", "en", "fr")]).toEqual(["comprender", "un poco", "joli", "gens"]);
    // Either apostrophe; "" for a mere form of a verb; undefined for all other words.
    expect(firstTranslation("jus d'orange", "fr", "es")).toBe("zumo de naranja");
    expect(firstTranslation("jus d’orange", "fr", "es")).toBe("zumo de naranja");
    expect(firstTranslation("bouge", "fr", "es")).toBe("");
    expect(firstTranslation("maison", "fr", "es")).toBeUndefined();
  });
});

const PAGES = {
  "fr:fr:s’ennuyer": [entry("s’ennuyer", "verb", ["Éprouver de l’ennui."], { es: ["aburrirse"] })],
  "fr:fr:gribouiller": [entry("gribouiller", "verb", ["Dessiner mal."], { es: ["garabatear", "borronear"] })],
  "es:es:garabatear": [entry("garabatear", "verb", ["Hacer garabatos."], { fr: ["gribouiller"] })],
  "fr:fr:barbouiller": [entry("barbouiller", "verb", ["Salir."], { es: ["embadurnar"] })],
  "fr:fr:laver": [entry("laver", "verb", ["Nettoyer avec de l’eau."], { es: ["lavar"] })],
  "fr:fr:gigoter": [entry("gigoter", "verb", ["Remuer."], {})],
  "fr:fr:gigotais": [formOf("gigotais", "gigoter", "Première personne du singulier de l’imparfait de gigoter.")],
  "fr:fr:pomme de terre": [entry("pomme de terre", "noun f", ["Tubercule."], { es: ["patata"] })],
  "es:es:conmigo": [entry("conmigo", "pron", ["Con la persona que habla."], { fr: ["avec moi"] })],
  "fr:fr:chat": [entry("chat", "noun m", ["Animal."], { es: ["gato"] })],
  "fr:fr:Chat": [entry("Chat", "name", ["Nom de famille."], { es: ["Chat"] })],
  "fr:fr:pierre": [entry("pierre", "noun f", ["Roche."], { es: ["piedra"] })],
  "fr:fr:Pierre": [entry("Pierre", "name", ["Prénom masculin."], { es: ["Pedro"] })],
  "fr:fr:suisse": [entry("suisse", "adj", ["Relatif à la Suisse."], { es: ["suizo"] })],
  "fr:fr:Suisse": [entry("Suisse", "name", ["Pays."], { es: ["Suiza"] })],
  "es:es:escocia": [entry("escocia", "noun f", ["Moldura."], { fr: ["scotie"] })],
  "es:es:Escocia": [entry("Escocia", "name", ["País."], { fr: ["Écosse"] })],
  "fr:fr:TV": [entry("TV", "noun f", ["Télévision."], { es: ["tele"] })],
  "fr:fr:La Haye": [entry("La Haye", "name", ["Ville des Pays-Bas."], { es: ["La Haya"] })],
  "fr:fr:le long de": [entry("le long de", "prep", ["En suivant le bord."], { es: ["a lo largo de"] })],
  "fr:fr:long": [entry("long", "adj", ["Qui a de la longueur."], { es: ["largo"] })],
};

describe("looking a word up", () => {
  it("finds its page with either apostrophe", async () => {
    const { kaikki } = dictionary(PAGES);
    for (const typed of ["s'ennuyer", "s’ennuyer"]) expect((await kaikki.lookup(typed, "fres")).meanings[0]?.term).toBe("aburrirse");
  });

  it("gives an answer when only a check fails, says so, and asks again soon", async () => {
    const down = (page: string) => page.includes("garabatear") || page.includes("borronear");
    const { kaikki, client } = dictionary(PAGES, down);
    const found = await kaikki.lookup("gribouiller", "fres");
    expect(found.unsure).toBe(true);
    expect(found.meanings.map((meaning) => meaning.term)).toContain("garabatear");
    const seconds = async () => Number((await client.execute("SELECT expires_at FROM cache WHERE key LIKE 'lookup%'")).rows[0]!.expires_at) - Date.now() / 1000;
    expect(await seconds()).toBeLessThan(6 * 60);

    const sure = dictionary(PAGES);
    expect((await sure.kaikki.lookup("gribouiller", "fres")).unsure).toBeUndefined();
    const row = await sure.client.execute("SELECT expires_at FROM cache WHERE key LIKE 'lookup%'");
    expect(Number(row.rows[0]!.expires_at) - Date.now() / 1000).toBeGreaterThan(20 * 60 * 60);
  });

  it("fails for a word that has no answer without the page that did not load", async () => {
    await expect(dictionary(PAGES, (page) => page.includes("barbouiller")).kaikki.lookup("barbouiller", "fres")).rejects.toThrow("offline");
  });

  it("ignores the capital a phone starts a line with, unless a name is meant", async () => {
    const { kaikki } = dictionary(PAGES);
    const found = async (typed: string, mode: "fres" | "esfr" = "fres") => {
      const { word, meanings, correctedFrom } = await kaikki.lookup(typed, mode);
      return [word, meanings[0]?.term, correctedFrom];
    };
    expect(await found("Chat")).toEqual(["chat", "gato", "Chat"]);
    expect(await found("Pierre")).toEqual(["pierre", "piedra", "Pierre"]);
    // Suisse is the country and suisse the adjective; escocia is Scotland, however it is typed.
    expect(await found("Suisse")).toEqual(["Suisse", "Suiza", undefined]);
    expect(await found("suisse")).toEqual(["suisse", "suizo", undefined]);
    expect(await found("escocia", "esfr")).toEqual(["Escocia", "Écosse", "escocia"]);
    expect(await found("TV")).toEqual(["TV", "tele", undefined]);
    // Nobody translates it: it stays as it was typed.
    expect(await found("Zzyzx")).toEqual(["Zzyzx", undefined, undefined]);
  });

  it("asks for a word without its article, and for an expression or a name with it", async () => {
    const { kaikki } = dictionary(PAGES);
    const found = async (typed: string) => {
      const { word, meanings } = await kaikki.lookup(typed, "fres");
      return [word, meanings[0]?.term];
    };
    expect(await found("le chat")).toEqual(["chat", "gato"]);
    expect(await found("Le Chat")).toEqual(["chat", "gato"]);
    expect(await found("le long de")).toEqual(["le long de", "a lo largo de"]);
    expect(await found("Le long de")).toEqual(["le long de", "a lo largo de"]);
    expect(await found("La Haye")).toEqual(["La Haye", "La Haya"]);
    // Checked by hand: it needs no page of its own.
    expect(await found("La semaine dernière")).toEqual(["la semaine dernière", "la semana pasada"]);
  });

  it("reads the list of the other direction backwards for an expression without a page", async () => {
    const { kaikki } = dictionary(PAGES);
    const found = async (typed: string, mode: "fres" | "esfr" = "fres") => {
      const { word, meanings } = await kaikki.lookup(typed, mode);
      return [word, meanings[0]?.term];
    };
    expect(await found("Avec moi")).toEqual(["avec moi", "conmigo"]);
    expect(await found("zumo de naranja", "esfr")).toEqual(["zumo de naranja", "jus d’orange"]);
    expect(await found("el más", "esfr")).toEqual(["el más", "le plus"]);
    // Only the first capital is the one of a phone.
    expect(await found("Veille de Noël")).toEqual(["veille de Noël", "Nochebuena"]);
    expect(readBackwards("hier", "fr", "es")).toBeUndefined();
    expect([listedAs("christmas eve", "en", "fr"), listedAs("i'm sorry", "en", "fr"), listedAs("I’m sorry", "en", "fr"), listedAs("polish", "en", "fr"), listedAs("the cat", "en", "fr")]).toEqual(["Christmas Eve", "I'm sorry", "I’m sorry", undefined, undefined]);
  });

  it("offers translations to choose from, no explanations and no misspellings", async () => {
    const { kaikki } = dictionary({
      "en:fr:patron": [entry("patron", "noun m", ["boss", "piece of wood from which an instrument is made", "patron saint"])],
      "en:fr:tô": [entry("tô", "noun m", ["dish made from pearl millet, sorghum, or maize"])],
      "es:fr:avocat": [entry("avocat", "noun m", ["Abogado", "Color verde oscuro", "Aguacate"])],
      "es:fr:désormais": [entry("désormais", "adv", ["En adelante", "De aqui en adelante", "De aquí en adelante"])],
      "es:fr:mémoire": [entry("mémoire", "noun f", ["Memoria", "Mémoria", "Recuerdo"])],
      "es:es:gusto": [entry("gusto", "noun m", [""], { fr: ["gout", "goût", "plaisir"] })],
      "es:es:estado": [entry("estado", "noun m", [""], { fr: ["Etat", "connaitre", "sur", "soul", "Marie"] })],
      "en:en:hit": [entry("hit", "noun", [""], { fr: ["frappe", "frappé", "coup", "tube", "succès", "touche", "visite", "attaque", "enorme"] })],
    });
    const offered = async (word: string, mode: "fres" | "esfr" | "fren" | "enfr") => (await kaikki.lookup(word, mode)).meanings.map((meaning) => meaning.term).sort();
    expect(await offered("patron", "fren")).toEqual(["boss", "patron saint"]);
    // …unless there is nothing else.
    expect(await offered("tô", "fren")).toEqual(["dish made from pearl millet, sorghum, or maize"]);
    expect(await offered("avocat", "fres")).toEqual(["abogado", "aguacate"]);
    expect(await offered("désormais", "fres")).toEqual(["de aquí en adelante", "en adelante"]);
    expect(await offered("mémoire", "fres")).toEqual(["memoria", "recuerdo"]);
    // The spelling of 1990 gives way to the one in most books; sur, soul and names stay what they are.
    expect(await offered("gusto", "esfr")).toEqual(["goût", "plaisir"]);
    expect(await offered("estado", "esfr")).toEqual(["Marie", "connaître", "soul", "sur", "État"]);
    // Two words that only differ in their accents are both offered; the last one of a long list is spelled right too.
    expect(await offered("hit", "enfr")).toEqual(["attaque", "coup", "frappe", "frappé", "succès", "touche", "tube", "visite", "énorme"]);
  });

  it("takes an English word with its to for the verb", async () => {
    const { kaikki } = dictionary({
      "en:en:water": [entry("water", "noun", ["A liquid."], { fr: ["eau"] }), entry("water", "verb", ["To pour water on."], { fr: ["arroser"] })],
      "en:en:left": [entry("left", "adj", ["On the west side when facing north."], { fr: ["gauche"] })],
      "en:en:japan": [entry("japan", "verb", ["To varnish."], { fr: ["laquer"] })],
    });
    const found = async (typed: string) => {
      const { word, meanings, correctedFrom } = await kaikki.lookup(typed, "enfr");
      return [word, meanings[0]?.term, correctedFrom];
    };
    expect(await found("water")).toEqual(["water", "eau", undefined]);
    // The card keeps the word as it was written, without the capital of a phone.
    expect(await found("to water")).toEqual(["to water", "arroser", undefined]);
    expect(await found("To Water")).toEqual(["to water", "arroser", "To Water"]);
    expect(await found("to ring")).toEqual(["to ring", "sonner", undefined]); // checked by hand
    expect(await found("to the left")).toEqual(["to the left", undefined, undefined]);
    expect(await found("to Japan")).toEqual(["to Japan", undefined, undefined]);
  });

  it("knows two right spellings of a word, and what was meant by a wrong one", async () => {
    const { kaikki } = dictionary({
      "en:en:realize": [entry("realize", "verb", ["To become aware of."], { fr: ["prendre conscience", "réaliser"] })],
      "fr:fr:prendre conscience": [entry("prendre conscience", "verb", ["Réaliser."])],
      "en:en:realise": [entry("realise", "verb", ["Non-Oxford British standard spelling of realize."])],
      "en:en:curb": [entry("curb", "noun", ["The edge of a road."], { fr: ["bordure"] }), entry("curb", "verb", ["To restrain."], { fr: ["retenir"] })],
      "en:en:kerb": [entry("kerb", "noun", ["Alternative spelling of curb."]), entry("kerb", "verb", ["To damage a wheel."])],
      "fr:en:programme": [entry("programme", "noun", ["Variante orthographique de program."]), entry("programme", "verb", ["Variante orthographique de to program."])],
      "en:en:program": [entry("program", "noun", ["A set of activities."], { fr: ["programme"] }), entry("program", "verb", ["To write a program."], { fr: ["programmer"] })],
      "es:es:yogur": [entry("yogur", "noun m", ["Leche fermentada."], { fr: ["yaourt"] })],
      "es:es:yogurt": [entry("yogurt", "noun m", ["Grafía alternativa de yogur."])],
      "fr:fr:boîte": [entry("boîte", "noun f", ["Récipient."], { es: ["caja"] })],
      "fr:fr:boite": [entry("boite", "noun f", ["Variante orthographique de boîte."])],
      "en:en:receive": [entry("receive", "verb", ["To take."], { fr: ["recevoir"] })],
      "en:en:recieve": [entry("recieve", "verb", ["Misspelling of receive."])],
      "en:en:per se": [entry("per se", "adv", ["In itself."], { fr: ["intrinsèquement"] })],
      "en:en:per say": [entry("per say", "adv", ["Misspelling of per se."])],
      "en:en:which": [entry("which", "pron", ["What one."], { fr: ["lequel"] })],
      "en:en:wick": [entry("wick", "noun", ["The cord of a candle."], { fr: ["mèche"] })],
      "fr:en:wich": [entry("wich", "noun", ["Variante de wick (« mèche »)."])],
      "en:en:wich": [entry("wich", "pron", ["Misspelling of which."])],
      "en:en:us": [entry("us", "pron", ["Me and others."], { fr: ["nous"] })],
      "en:en:is": [formOf("is", "be", "third-person singular simple present indicative of be"), entry("is", "pron", ["Alternative spelling of us (“me”)."]), entry("is", "noun", ["Alternative form of i's."])],
      "en:en:be": [entry("be", "verb", ["To exist."], { fr: ["être"] })],
      "en:en:clerk": [entry("clerk", "noun", ["One who works in an office."], { fr: ["commis"] })],
      "en:en:clark": [entry("clark", "noun", ["Alternative form of clerk."])],
      "en:en:Clark": [entry("Clark", "name", ["A surname."])],
      "en:en:loos": [entry("loos", "noun", ["Praise."], { fr: ["louange"] })],
      "en:en:los": [entry("los", "noun", ["Alternative form of loos (“praise”)."])],
      "fr:fr:ouais": [entry("ouais", "intj", ["Oui."], { es: ["sí"] })],
      "fr:fr:ouai": [entry("ouai", "intj", ["Variante orthographique de ouais."])],
      "fr:fr:cauchemar": [entry("cauchemar", "noun m", ["Mauvais rêve."], { es: ["pesadilla"] })],
      "fr:fr:cauchemard": [entry("cauchemard", "noun m", ["Variante de cauchemar."])],
      "fr:fr:chercher": [entry("chercher", "verb", ["Essayer de trouver."], { es: ["buscar"] })],
      "fr:fr:cherche": [formOf("cherche", "chercher", "Première personne du singulier de chercher."), entry("cherche", "noun f", ["Variante de cerce, courbe."])],
      "fr:fr:cerce": [entry("cerce", "noun f", ["Courbe."], { es: ["cercha"] })],
    });
    const found = async (typed: string, mode: "enfr" | "esfr" | "fres" = "enfr") => {
      const { word, meanings, suggestions } = await kaikki.lookup(typed, mode);
      return [word, ...meanings.map((meaning) => meaning.term).sort(), ...(suggestions ? [suggestions] : [])];
    };
    expect(await found("realise")).toEqual(["realise", "prendre conscience", "réaliser"]);
    expect(await found("to realise")).toEqual(["to realise", "prendre conscience", "réaliser"]);
    // Next to the one that was checked by hand, and only as the same kind of word.
    expect(await found("kerb")).toEqual(["kerb", "bordure", "bordure du trottoir"]);
    expect(await found("programme")).toEqual(["programme", "programme", "programmer"]);
    expect(await found("to programme")).toEqual(["to programme", "programmer"]);
    expect(await found("yogurt", "esfr")).toEqual(["yogurt", "yaourt"]);
    // In French the usual one is learned: its dictionary calls mistakes variants.
    expect(await found("boite", "fres")).toEqual(["boîte", "caja"]);
    expect(await found("cauchemard", "fres")).toEqual(["cauchemar", "pesadilla"]);
    expect(await found("ouai", "fres")).toEqual(["ouais", "sí"]);
    expect(await found("recieve")).toEqual(["receive", "recevoir"]);
    expect(await found("to recieve")).toEqual(["to receive", "recevoir"]);
    expect(await found("wich")).toEqual(["which", "lequel", "quel"]);
    expect(await found("per say")).toEqual(["per se", "intrinsèquement"]);
    // Forms of a verb and names are frequent words, and not the rare one they are said to be as well.
    expect(await found("is")).toEqual(["is", ["be"]]);
    expect(await found("cherche", "fres")).toEqual(["cherche", ["chercher"]]);
    expect(await found("clark")).toEqual(["clark"]);
    expect(await found("los")).toEqual(["los"]);
  });

  it("suggests the verb for one of its forms only when the verb has a translation", async () => {
    const { kaikki } = dictionary({ ...PAGES, "fr:fr:lavais": [formOf("lavais", "laver", "Première personne du singulier de l’imparfait de laver.")] });
    expect(await kaikki.lookup("lavais", "fres")).toMatchObject({ meanings: [], suggestions: ["laver"] });
    expect(await kaikki.lookup("gigotais", "fres")).toMatchObject({ meanings: [] });
    expect((await kaikki.lookup("gigotais", "fres")).suggestions).toBeUndefined();
  });
});

describe("several words as the French side of a card", () => {
  it("are an expression of the dictionary, a verb with its pronoun, or the translation of the other side", async () => {
    const { kaikki } = dictionary(PAGES);
    expect(await kaikki.isFrenchSide("pomme de terre", "patata", "es")).toBe(true);
    expect(await kaikki.isFrenchSide("se laver", "lavarse", "es")).toBe(true);
    expect(await kaikki.isFrenchSide("il pleut", "llueve", "es")).toBe(true);
    expect(await kaikki.isFrenchSide("avec moi", "conmigo", "es")).toBe(true);
    expect(await kaikki.isFrenchSide("donner un coup de pied", "to kick", "en")).toBe(true);
  });

  it("are no sentence", async () => {
    const { kaikki } = dictionary(PAGES);
    expect(await kaikki.isFrenchSide("avec moi", "gato", "es")).toBe(false);
    expect(await kaikki.isFrenchSide("le chat dort", "el gato duerme", "es")).toBe(false);
  });
});
