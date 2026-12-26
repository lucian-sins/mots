/**
 * Names whose letters are also another word. The dictionaries have both and cannot tell which one is meant: suède is
 * a leather, Escocia a moulding, and Turkey may be the bird. Checked by hand among some 350 names of each language.
 * In English also the languages, peoples and holidays, which the dictionary has without their capital too.
 */

import type { Lang } from "../lib/lang";
import { foldForSearch } from "../lib/fold";

/** The name is meant however it is written: suède, escocia, friday. Some have an article: habana is La Habana. */
const ALWAYS: Record<Lang, string> = {
  fr: `
    Auvergne Bavière Belgique Bénin Brésil Brest Bretagne Bulgarie Caire=Le_Caire Castille Catalogne Chartres Chili Congo Cuba Dijon Écosse Galice
    Gambie Guinée Havane=La_Havane Haye=La_Haye Hollande Jura Laos Lima Limoges Lorraine Mali Malte Mecque=La_Mecque Méditerranée Milan Nice Noël Panama Paris Pékin Philippines Pyrénées Seine Somalie Suède Tamise
    Toscane Vichy`,
  es: `
    Alicante Alsacia Amazonas Andes Argentina Armenia Baleares Berlín Bosnia Bruselas Canarias Chad Chile China Congo Córdoba Coruña=La_Coruña Creta Cuba Ebro Escocia
    Estonia Filipinas Gales Guinea Habana=La_Habana Holanda Honduras India Indonesia Irán Japón Laos Libia Málaga Malasia Malí Malta Marruecos Marte Meca=La_Meca Navarra
    Navidad Nochebuena Nochevieja Noruega Panamá Pascua Pirineos Provenza Salamanca Sena Serbia Siria Suiza Támesis Tenerife Toledo Toscana Ucrania Valencia`,
  en: `
    African Afrikaans Alps American Arab Arabic Asian Atlantic August Australian Austrian Belgian Brazilian British Buddhist Bulgarian Canadian
    Catalan Catholic China Chinese Christmas Croatian Cuban Czech Dane Danish Dutch Easter English European Finnish French Frenchman Friday German
    Greek Guinea Hague=The_Hague Hebrew Hindi Hungarian I Icelandic Irish Italian Japanese Jew Jewish Korean Latin Mars Mediterranean Mexican Mr Mrs
    Muslim Norwegian Pacific Persian Polish Portuguese Romanian Russian Saturday Scottish Serbian Slovak Spaniard Spanish Sunday Swedish Swiss Thai
    Thanksgiving Turk Turkish Ukrainian Vietnamese Wales Wednesday Welsh`,
  pt: `
    Alasca Alemanha Alpes Amazônia Argentina Armênia Austrália Áustria Bélgica Berlim Bolívia Brasil Brasília Bulgária Cairo Canadá Chile China Colômbia
    Congo Coreia Cuba Dinamarca Escócia Espanha Estônia Filipinas Finlândia França Grécia Guiana Guiné Haia Havana Holanda Hungria Índia
    Indonésia Inglaterra Irã Irlanda Itália Japão Laos Líbia Lisboa Madri Malásia Malta Marrocos México Milão Natal Noruega Panamá Páscoa
    Polônia Portugal Quaresma Romênia Rússia Sérvia Síria Somália Suécia Suíça Tâmisa Turquia Ucrânia Venezuela`,
};

/** The name is meant when it is written with its capital: Turkey is no turkey, nor Suisse suisse. */
const WITH_CAPITAL: Record<Lang, string> = {
  fr: `
    Amazone Argentine Atlantique Bible Bordeaux Bourgogne Cannes Corse Dieu Équateur Grenade Macédoine Pacifique Rabat Rennes Saturne Suisse Valence
    Vienne`,
  es: `
    Atlántico Barbados Burdeos Catar Dios Ecuador Ginebra Granada Lima Macedonia Mediterráneo Pacífico Rin`,
  en: `
    Amazon Basque Bible Breton Burgundy Cologne God March May Mercury Swede Turkey`,
  pt: `
    Atlântico Bíblia Deus Equador Granada Marte Nice Pacífico Peru Saturno Vênus`,
};

const names = new Map<string, string>();
for (const lang of ["fr", "es", "en", "pt"] as const) {
  for (const entry of ALWAYS[lang].split(/\s+/).filter(Boolean)) {
    const [name, spelled = name] = entry.split("=") as [string, string?];
    names.set(`${lang}:${foldForSearch(name)}`, spelled.replace("_", " "));
  }
  for (const name of WITH_CAPITAL[lang].split(/\s+/).filter(Boolean)) names.set(`${lang}:${name}`, name);
}

/** The name `typed` stands for, as it is spelled; "" when it is another word, or one the dictionaries can tell. */
export const nameMeant = (typed: string, lang: Lang): string => names.get(`${lang}:${foldForSearch(typed)}`) ?? names.get(`${lang}:${typed}`) ?? "";
