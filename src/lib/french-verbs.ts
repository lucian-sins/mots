/**
 * The verbs of the "Conjugación" game in French: the six forms of the present, the past participle, and whether the
 * passé composé goes with être. Compared with the conjugations of Wiktionary, verb by verb.
 */

type Six = [je: string, tu: string, il: string, nous: string, vous: string, ils: string];

interface FrenchVerb {
  present: Six;
  participle: string;
}

/** By how a verb ends, the longest one first: contenir and obtenir go like tenir. Six forms, then the participle. */
const IRREGULAR = new Map(
  `être suis es est sommes êtes sont été; avoir ai as a avons avez ont eu; aller vais vas va allons allez vont allé;
   tenir tiens tiens tient tenons tenez tiennent tenu; venir viens viens vient venons venez viennent venu;
   courir cours cours court courons courez courent couru; mourir meurs meurs meurt mourons mourez meurent mort;
   quérir quiers quiers quiert quérons quérez quièrent quis; ouvrir ouvre ouvres ouvre ouvrons ouvrez ouvrent ouvert;
   ffrir ffre ffres ffre ffrons ffrez ffrent ffert; cueillir cueille cueilles cueille cueillons cueillez cueillent cueilli;
   assaillir assaille assailles assaille assaillons assaillez assaillent assailli; tressaillir tressaille tressailles tressaille tressaillons tressaillez tressaillent tressailli;
   partir pars pars part partons partez partent parti; sortir sors sors sort sortons sortez sortent sorti;
   mentir mens mens ment mentons mentez mentent menti; sentir sens sens sent sentons sentez sentent senti;
   servir sers sers sert servons servez servent servi; dormir dors dors dort dormons dormez dorment dormi;
   fuir fuis fuis fuit fuyons fuyez fuient fui; bouillir bous bous bout bouillons bouillez bouillent bouilli;
   vêtir vêts vêts vêt vêtons vêtez vêtent vêtu; haïr hais hais hait haïssons haïssez haïssent haï;
   voir vois vois voit voyons voyez voient vu; savoir sais sais sait savons savez savent su; devoir dois dois doit devons devez doivent dû;
   pouvoir peux peux peut pouvons pouvez peuvent pu; vouloir veux veux veut voulons voulez veulent voulu;
   cevoir çois çois çoit cevons cevez çoivent çu; valoir vaux vaux vaut valons valez valent valu;
   mouvoir meus meus meut mouvons mouvez meuvent mu; asseoir assieds assieds assied asseyons asseyez asseyent assis;
   prendre prends prends prend prenons prenez prennent pris; mettre mets mets met mettons mettez mettent mis;
   battre bats bats bat battons battez battent battu; foutre fous fous fout foutons foutez foutent foutu;
   aindre ains ains aint aignons aignez aignent aint; eindre eins eins eint eignons eignez eignent eint;
   oindre oins oins oint oignons oignez oignent oint; résoudre résous résous résout résolvons résolvez résolvent résolu;
   absoudre absous absous absout absolvons absolvez absolvent absous; dissoudre dissous dissous dissout dissolvons dissolvez dissolvent dissous;
   coudre couds couds coud cousons cousez cousent cousu; moudre mouds mouds moud moulons moulez moulent moulu;
   aître ais ais aît aissons aissez aissent u; connaître connais connais connaît connaissons connaissez connaissent connu; naître nais nais naît naissons naissez naissent né;
   croître crois crois croît croissons croissez croissent cru; uire uis uis uit uisons uisez uisent uit;
   nuire nuis nuis nuit nuisons nuisez nuisent nui; luire luis luis luit luisons luisez luisent lui;
   lire lis lis lit lisons lisez lisent lu; dire dis dis dit disons dites disent dit;
   contredire contredis contredis contredit contredisons contredisez contredisent contredit; interdire interdis interdis interdit interdisons interdisez interdisent interdit;
   prédire prédis prédis prédit prédisons prédisez prédisent prédit; dédire dédis dédis dédit dédisons dédisez dédisent dédit; médire médis médis médit médisons médisez médisent médit;
   maudire maudis maudis maudit maudissons maudissez maudissent maudit; crire cris cris crit crivons crivez crivent crit;
   rire ris ris rit rions riez rient ri; suffire suffis suffis suffit suffisons suffisez suffisent suffi;
   confire confis confis confit confisons confisez confisent confit; croire crois crois croit croyons croyez croient cru;
   boire bois bois boit buvons buvez boivent bu; plaire plais plais plaît plaisons plaisez plaisent plu;
   taire tais tais tait taisons taisez taisent tu; faire fais fais fait faisons faites font fait;
   traire trais trais trait trayons trayez traient trait; suivre suis suis suit suivons suivez suivent suivi;
   vivre vis vis vit vivons vivez vivent vécu; clure clus clus clut cluons cluez cluent clu;
   inclure inclus inclus inclut incluons incluez incluent inclus; vaincre vaincs vaincs vainc vainquons vainquez vainquent vaincu;
   rompre romps romps rompt rompons rompez rompent rompu`
    .split(";")
    .map((line) => {
      const [ending, ...forms] = line.trim().split(/\s+/) as [string, ...string[]];
      return [ending, forms] as const;
    }),
);
const LONGEST = Math.max(...[...IRREGULAR.keys()].map((ending) => ending.length));

/** They only look like partir, sortir and servir: ils répartissent. */
const LIKE_FINIR = new Set(["répartir", "impartir", "assortir", "réassortir", "désassortir", "asservir"]);
/** The l and the t that are doubled: j'appelle, je jette. The other verbs of this kind have an è: j'achète. */
const DOUBLED = /^(?:(?:r?ap|r?é|inter)pel|(?:re|pro|sur|dé|inter|ob)?jet|(?:chanc|dent|ép|étinc|fic|ensorc|gromm|ham|jum|morc|musc|niv|renouv|ruiss|amonc|carr|att|dét|ress?em|bos?s|empaqu|étiqu|feuill|cach|paquet|déchiqu|cliqu|voil?|souffl|tach|caqu)(?:el|et))er$/;

/** Only "il" has them, or hardly anybody says them. */
const LEFT_OUT = new Set("advenir braire circoncire croître mouvoir occire falloir pleuvoir repleuvoir neiger grêler venter bruiner gésir ouïr clore éclore enclore frire bruire surseoir choir déchoir échoir seoir messeoir faillir saillir férir quérir paître repaître apparoir".split(" "));

const SILENT = [0, 1, 2, 5];
/** (Not vexer, interviewer, tweeter.) */
const TAKES_ACCENT = /(^|[^e])e(?=(?:[bcdfghjklmnpqrstvz]|vr)$)/;
const HAS_ACUTE = /é(?=(?:[bcdfghjklmnpqrstvwxz]+|[gq]u)$)/;

function inEr(verb: string): FrenchVerb {
  const stem = verb.slice(0, -2);
  // Nous mangeons, nous commençons.
  const soft = /[^g]g$/.test(stem) ? `${stem}e` : stem.endsWith("c") ? `${stem.slice(0, -1)}ç` : stem;
  // Where the ending is not heard: j'appelle, j'achète, je préfère, je nettoie.
  const strong = DOUBLED.test(verb)
    ? stem + stem.slice(-1)
    : /[aou]y$/.test(stem)
      ? `${stem.slice(0, -1)}i`
      : stem.replace(TAKES_ACCENT, "$1è").replace(HAS_ACUTE, "è");
  const present = ["e", "es", "e", "ons", "ez", "ent"].map((ending, person) => (SILENT.includes(person) ? strong : person === 3 ? soft : stem) + ending);
  return { present: present as Six, participle: `${stem}é` };
}

/** (Since 1990 connaitre is right as well.) */
const plain = (verb: string): string => verb.trim().toLowerCase().replace(/([ao])itre$/, "$1ître");

/** The forms of a verb of one word; null when it is none, or has not all of them. */
export function frenchVerb(verb: string): FrenchVerb | null {
  const v = plain(verb);
  if (!/^\p{L}{2,}(?:er|[iï]r|re)$/u.test(v) && !IRREGULAR.has(v)) return null;
  if (LEFT_OUT.has(v)) return null;
  if (!LIKE_FINIR.has(v)) {
    for (let length = Math.min(LONGEST, v.length); length > 2; length--) {
      // (Aller and être are nobody's family: installer, naître.)
      const forms = IRREGULAR.get(v.slice(-length));
      if (!forms || (length < v.length && /^(?:aller|être|avoir)$/.test(v.slice(-length)))) continue;
      const front = v.slice(0, -length);
      const all = forms.map((form) => front + form);
      return { present: all.slice(0, 6) as Six, participle: all[6]! };
    }
  }
  const stem = v.slice(0, -2);
  if (v.endsWith("er")) return inEr(v);
  if (v.endsWith("ir")) return { present: ["is", "is", "it", "issons", "issez", "issent"].map((ending) => stem + ending) as Six, participle: `${stem}i` };
  return { present: ["s", "s", "", "ons", "ez", "ent"].map((ending) => stem + ending) as Six, participle: `${stem}u` };
}

/** Their passé composé goes with être: je suis allé. */
const WITH_ETRE = new Set(
  "aller venir devenir redevenir revenir parvenir provenir intervenir survenir partir repartir sortir ressortir arriver entrer rentrer rester tomber retomber naître renaître mourir décéder monter remonter descendre redescendre passer retourner".split(" "),
);
/** …and with avoir when they have an object: j'ai passé la soirée, j'ai descendu la valise. */
const WITH_BOTH = new Set("sortir ressortir rentrer monter remonter descendre redescendre passer retourner".split(" "));

export const goesWithEtre = (verb: string): boolean => WITH_ETRE.has(plain(verb));
export const goesWithBoth = (verb: string): boolean => WITH_BOTH.has(plain(verb));

/** What is right too in the present: je paye, j'assois, il connait, and since 1990 je renouvèle. */
export function otherPresent(verb: string, person: number): string[] {
  const form = frenchVerb(verb)?.present[person];
  if (!form) return [];
  const v = plain(verb);
  const others = [form.replace("î", "i")];
  if (v.endsWith("ayer") && SILENT.includes(person)) others.push(form.replace(/i(e|es|ent)$/, "y$1"));
  if (v === "asseoir") others.push(["assois", "assois", "assoit", "assoyons", "assoyez", "assoient"][person]!);
  if (DOUBLED.test(v) && !/(?:pel|jet)er$/.test(v) && SILENT.includes(person)) others.push(form.replace(/e([lt])\1(?=e)/, "è$1"));
  return others.filter((other) => other !== form);
}
