/**
 * What the lookup answers with real pages of the dictionary (tests/fixtures/pages.json.gz, from Wiktionary through
 * kaikki.org, CC BY-SA): everyday words, and the ones it once got wrong. When a change asks for other pages,
 *   RECORD=1 npx vitest run tests/real-pages.test.ts
 * downloads the missing ones and writes the file again.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { createClient } from "@libsql/client";
import { afterAll, describe, expect, it } from "vitest";
import { articleFacts, sideArticle } from "../src/lib/articles";
import { BASE_URL, Kaikki, createHttpFetcher, parseJsonl, posHint, slimRecord } from "../src/lib/kaikki";
import type { Gender, Lang, Mode } from "../src/lib/lang";

const FILE = fileURLToPath(new URL("./fixtures/pages.json.gz", import.meta.url));
const RECORD = process.env.RECORD === "1";
/** Page → its entries, none for a word the dictionary does not have. */
const pages: Record<string, object[]> = existsSync(FILE) ? JSON.parse(gunzipSync(readFileSync(FILE)).toString("utf8")) : {};
const used: Record<string, object[]> = {};
const missing: string[] = [];

/** What the lookup reads of a page: the meanings and translations, and the plural and the feminine of a word. */
function readable(body: string | null): object[] {
  return parseJsonl(body ?? "").map(slimRecord).map(({ word, pos, tags, hAspire, senses, forms, translations }) => ({
    word,
    pos,
    tags: hAspire ? [...tags, "h aspiré"] : tags,
    senses: senses.map(({ glosses, senseIndex, formOf, altOf }) => ({
      glosses: [...new Set([glosses[0], glosses.at(-1)])],
      sense_index: senseIndex ?? undefined,
      form_of: formOf.length > 0 ? formOf.map((of) => ({ word: of })) : undefined,
      alt_of: altOf?.map((of) => ({ word: of })),
    })),
    forms: pos === "verb" ? [] : forms.filter(({ tags: of }) => of.includes("plural") || of.includes("feminine")),
    translations: translations.map(({ word: said, langCode, sense, senseIndex }) => ({ word: said, lang_code: langCode, sense: sense || undefined, sense_index: senseIndex ?? undefined })),
  }));
}

const download = RECORD ? createHttpFetcher() : null;
const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => {
  const page = url.replace(BASE_URL, "");
  if (!(page in pages)) {
    if (download) pages[page] = readable(await download(url));
    else missing.push(decodeURIComponent(page));
  }
  used[page] = pages[page] ?? [];
  return used[page].map((record) => JSON.stringify(record)).join("\n");
});

afterAll(() => {
  if (RECORD) writeFileSync(FILE, gzipSync(JSON.stringify(Object.fromEntries(Object.entries(used).sort(([a], [b]) => (a < b ? -1 : 1)))), { level: 9 }));
});

const list = (text: string) => text.split(/\s*[;\n]\s*/).filter(Boolean).map((line) => line.trim().split(/\s*=\s*/) as [string, string]);

/** The first answer; with ⇒ the word it was taken for, in [ ] what is suggested instead of an answer. */
async function answer(word: string, mode: Mode): Promise<string> {
  const { meanings, correctedFrom, suggestions, word: meant } = await kaikki.lookup(word, mode);
  if (suggestions) return `[${suggestions.join(", ")}]`;
  return `${correctedFrom ? `${meant} ⇒ ` : ""}${meanings[0]?.term ?? "nothing"}`;
}

const ANSWERS: Record<Mode, string> = {
  fres: `
    comprendre = comprender; rester = quedarse; livre = libro; argent = dinero; question = pregunta; aller = ir; avoir = tener; être = ser
    petit = pequeño; petite = pequeña; beau = hermoso; pour = para; dans = en; mais = pero; avec = con; parce que = porque; très = muy
    merci = gracias; hier = ayer; demain = mañana; aujourd'hui = hoy; toujours = siempre; devoir = deber; travailler = trabajar; manger = comer
    maison = casa; eau = agua; enfant = niño; femme = mujer; homme = hombre; jour = día; ami = amigo; amie = amiga; chat = gato; mur = pared
    avocat = abogado; joli = bonito; malaise = malestar; yeux = ojos; jusqu'à = hasta; un peu = un poco; petit déjeuner = desayuno
    se laver = lavarse; s'habiller = vestirse; s'ennuyer = aburrirse; se lever = levantarse; se préparer = prepararse
    coeur = cœur ⇒ corazón; ecole = école ⇒ escuela; boite = boîte ⇒ caja; ca = ça ⇒ eso; cote = côté ⇒ lado; japon = Japon ⇒ Japón
    Chat = chat ⇒ gato; Pierre = pierre ⇒ piedra; Suisse = Suiza; suisse = suizo; Vienne = Viena; les deux = ambos; le mien = mío
    un jour = algún día; la semaine dernière = la semana pasada; La Havane = La Habana; le long de = a lo largo de
    lys = lirio; cauchemard = cauchemar ⇒ pesadilla; cacahouète = cacahuète ⇒ cacahuete; vidéo = vídeo; rêver = soñar
    haricot = judía; baguette = barra de pan; glace = helado; gants = guantes; baskets = zapatillas deportivas; propre = limpio; cher = caro
    grand mère = grand-mère ⇒ abuela; petit dejeuner = petit déjeuner ⇒ desayuno; daccord = d’accord ⇒ de acuerdo
    suis = [être, suivre]; aime = [aimer]; mange = [manger]; zzyzx = nothing`,
  esfr: `
    con = avec; conmigo = avec moi; comer = manger; casa = maison; hablar = parler; libro = livre; perro = chien; agua = eau; gracias = merci
    abogada = avocate; zapatos = chaussures; bonito = joli; quedarse = rester; lavarse = se laver; levantarse = se lever
    ano = año ⇒ année; tambien = también ⇒ aussi; idolo = ídolo ⇒ idole; buenos dias = buenos días ⇒ bonjour; roma = Roma ⇒ Rome
    Gato = gato ⇒ chat; escocia = Escocia ⇒ Écosse; La Habana = La Havane; los dos = les deux; la mayoría de = la plupart de; un día = un jour
    poner = mettre; porque = parce que; escalera = escalier; huesos = os
    yogurt = yaourt; setiembre = septembre; remplazar = remplacer
    calcetines = chaussettes; gafas = lunettes; patatas fritas = frites; lavadora = machine à laver; pantalón corto = short
    hacerlo = [hacer]; pongo = [poner]; mira = [mirar]; tenido = [tener]`,
  fren: `
    comprendre = understand; livre = book; maison = house; chat = cat; joli = pretty; petits = little; portes = doors; traîner = drag
    Chat = chat ⇒ cat; Suisse = Switzerland; les deux = both; des fois = sometimes
    lentille = lentil; tartine = slice of bread; coiffeuse = hairdresser; boucles d'oreilles = earrings
    tzar = tsar ⇒ tsar; ognon = oignon ⇒ onion; sonner = ring; vidéo = video
    un peu = a little; se laver = wash; japon = Japon ⇒ Japan; étais = [être]`,
  enfr: `
    tonight = ce soir; book = livre; house = maison; cat = chat; dog = chien; eat = manger; glasses = lunettes; parents = parents
    Love = love ⇒ amour; turkey = dinde; Turkey = Turquie; friday = Friday ⇒ vendredi; the most = le plus; another time = une autre fois
    hair = cheveux; trainers = baskets; ice cream = glace; T-shirt = t-shirt
    to wash = laver; To water = to water ⇒ arroser; to love = aimer; to ring = sonner; to have breakfast = prendre le petit déjeuner; to the left = nothing
    realise = se rendre compte; to apologise = s’excuser; jewelry = bijoux; programme = programme; yoghurt = yaourt; recieve = receive ⇒ recevoir
    a little = un peu; english = English ⇒ anglais; open = ouvrir; get dressed = s’habiller; came = [come]; been = [be]; knows = [know]`,
};

describe("the first answer of the dictionary", () => {
  for (const mode of Object.keys(ANSWERS) as Mode[]) {
    it(`is the usual one (${mode})`, async () => {
      const wanted = list(ANSWERS[mode]);
      expect(await Promise.all(wanted.map(async ([word]) => `${word} = ${await answer(word, mode)}`))).toEqual(wanted.map((pair) => pair.join(" = ")));
    });
  }
});

/** Both sides of a card as the app shows them, with the questions of the check of a card (enrich.ts). */
async function card(french: string, said: string, other: "es" | "en"): Promise<string> {
  const fr = await kaikki.details(french, "fr", posHint("", said, other), other, said);
  const its = await kaikki.details(said, other, fr.pos === "noun" ? "noun" : "", "fr", french);
  const af = articleFacts({ ...fr, otherPlural: its.pluralOnly, otherEpicene: its.epicene }, other === "es" ? "fres" : "fren");
  const side = (word: string, lang: Lang, gender: Gender) => sideArticle({ word, lang, gender, pos: fr.pos, af }).full;
  return `${side(french, "fr", fr.gender)} = ${side(said, other, its.pos === "noun" ? its.gender : "")}`;
}
const without = (side: string) => side.replace(/^(?:(?:le|la|les|le\/la|el|los|las|el\/la|los\/las|the) |l')/, "");

const CARDS: Record<"es" | "en", string> = {
  es: `
    le livre = el libro; la livre = la libra; la tour = la torre; le tour = la vuelta; le dîner = la cena; dîner = cenar; parler = hablar
    dans = en; merci = gracias; hier = ayer; devoir = deber; petite = pequeña; l'ami = el amigo; l'eau = el agua; le héros = el héroe
    les vacances = las vacaciones; les lunettes = las gafas; les yeux = los ojos; les cieux = los cielos; le plaisir = el placer
    le meurtrier = el asesino; le patient = el/la paciente; l'intérieur = el interior; le disque = el disco; la part = la parte
    les amis = los amigos; les gants = los guantes; les bras = los brazos; les souris = los ratones; les voisines = las vecinas; la chienne = la perra
    la boulangère = la panadera; les étudiantes = los/las estudiantes; l'étagère = la estantería; le yaourt = el yogur; l'eau minérale = el agua mineral
    la baguette = la barra de pan; les frites = las patatas fritas; le mal de tête = el dolor de cabeza; le cerf-volant = la cometa; les pâtes = la pasta
    le bus = el autobús; la vidéo = el vídeo; l'interview = la entrevista; l'art = el arte; la mer = el mar; le/la journaliste = el/la periodista
    le pays = el país; le raisin = la uva; janvier = enero; madame = la señora; les aides = las ayudas; frappé = golpeado`,
  en: `une = one; peu = few; vu = seen; le livre = the book; les lunettes = the glasses; le lundi = Monday; beau = beautiful; la nuit = the night
    les devoirs = the homework; le tee-shirt = the T-shirt; les os = the bones; les cours = the lessons`,
};

describe("the articles of a card", () => {
  for (const other of ["es", "en"] as const) {
    it(`belong to the very meaning on it (${other})`, async () => {
      const wanted = list(CARDS[other]);
      expect(await Promise.all(wanted.map(([french, said]) => card(without(french), without(said), other)))).toEqual(wanted.map((pair) => pair.join(" = ")));
    });
  }
});

it("the pages of the dictionary are all there", () => {
  expect(missing).toEqual([]);
});
