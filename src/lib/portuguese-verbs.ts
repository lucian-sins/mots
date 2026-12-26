/**
 * The verbs of the "Conjugación" game in Portuguese: the present and the simple past (pretérito perfeito) as Brazilians
 * say them. Você goes with the verb of ele, vocês with that of eles, so a verb has four forms in each tense:
 * eu, você = ele, nós, vocês = eles.
 */

type Forms = [eu: string, ele: string, nos: string, eles: string];

const list = (text: string) => new Map(text.trim().split(/\s*;\s*/).map((line) => {
  const [verb, forms] = line.split(/\s*=\s*/) as [string, string];
  return [verb, forms.split(/\s+/) as Forms] as const;
}));

/** The present of the verbs that follow no rule. They lend it to those made of them: conter, propor, intervir. */
const PRESENT = list(`
  ser = sou é somos são; estar = estou está estamos estão; ir = vou vai vamos vão; dar = dou dá damos dão;
  ter = tenho tem temos têm; vir = venho vem vimos vêm; pôr = ponho põe pomos põem; fazer = faço faz fazemos fazem;
  dizer = digo diz dizemos dizem; trazer = trago traz trazemos trazem; poder = posso pode podemos podem; querer = quero quer queremos querem;
  requerer = requeiro requer requeremos requerem; saber = sei sabe sabemos sabem; caber = caibo cabe cabemos cabem;
  ver = vejo vê vemos veem; ler = leio lê lemos leem; crer = creio crê cremos creem; rir = rio ri rimos riem; perder = perco perde perdemos perdem;
  valer = valho vale valemos valem; ouvir = ouço ouve ouvimos ouvem; pedir = peço pede pedimos pedem; medir = meço mede medimos medem;
  impedir = impeço impede impedimos impedem; dormir = durmo dorme dormimos dormem; subir = subo sobe subimos sobem; fugir = fujo foge fugimos fogem;
  sumir = sumo some sumimos somem; consumir = consumo consome consumimos consomem; sacudir = sacudo sacode sacudimos sacodem;
  cuspir = cuspo cospe cuspimos cospem; acudir = acudo acode acudimos acodem; entupir = entupo entope entupimos entopem;
  construir = construo constrói construímos constroem; destruir = destruo destrói destruímos destroem;
  polir = pulo pule polimos pulem; roer = roo rói roemos roem; moer = moo mói moemos moem; corroer = corroo corrói corroemos corroem`);

const PAST = list(`
  ser = fui foi fomos foram; estar = estive esteve estivemos estiveram; ir = fui foi fomos foram; dar = dei deu demos deram;
  ter = tive teve tivemos tiveram; vir = vim veio viemos vieram; pôr = pus pôs pusemos puseram; fazer = fiz fez fizemos fizeram;
  dizer = disse disse dissemos disseram; trazer = trouxe trouxe trouxemos trouxeram; poder = pude pôde pudemos puderam;
  querer = quis quis quisemos quiseram; requerer = requeri requereu requeremos requereram; saber = soube soube soubemos souberam; caber = coube coube coubemos couberam;
  ver = vi viu vimos viram; roer = roí roeu roemos roeram; moer = moí moeu moemos moeram; corroer = corroí corroeu corroemos corroeram`);

/** Made of another verb, with something in front: they are said like it. */
const FAMILIES: ReadonlyArray<[base: string, compounds: RegExp]> = [
  ["ter", /^(?:con|man|ob|de|re|entre|abs|sus|a)(?=ter$)/],
  ["vir", /^(?:inter|con|pro|ad|sobre)(?=vir$)/],
  ["pôr", /^(?:com|pro|ex|su|dis|im|o|de|re|trans|pressu|contra|sobre|justa|inter|recom|decom|descom|predis|indis|entre|ante|pos|a)(?=por$)/],
  ["fazer", /^(?:des|re|satis|per|contra|lique|rare|putre|tume|mal|a)(?=fazer$)/],
  ["dizer", /^(?:contra|des|pre|ben|mal|con)(?=dizer$)/],
  ["ver", /^(?:re|pre|entre|ante)(?=ver$)/],
  ["ler", /^re(?=ler$)/],
  ["crer", /^des(?=crer$)/],
  ["rir", /^sor(?=rir$)/],
  ["pedir", /^(?:des|ex)(?=pedir$)/],
  ["impedir", /^des(?=impedir$)/],
  ["ouvir", /^entre(?=ouvir$)/],
  ["moer", /^re(?=moer$)/],
  ["valer", /^(?:equi|pre)(?=valer$)/],
  ["construir", /^re(?=construir$)/],
];

/** With an i for its e, or a u for its o, in "eu": sentir, sinto; cobrir, cubro. */
const E_TO_I = /^(?:.*(?:s[ei]nt|m[ei]nt|v[ei]st|s[ei]rv|s[ei]gu|f[ei]r|g[ei]r|p[ei]t|v[ei]rt|fl[ei]t|h[ei]r|p[ei]l|v[ei]rg|c[ei]rn|t[ei]r)|desp|ader|ins[ei]r)$/;
/** …and in all forms but "nós": prevenir, previne; agredir, agride. */
const ALL_I = /^(?:preven|agred|progred|regred|transgred|deneg)$/;
const O_TO_U = /^(?:.*cobr|engol|toss)$/;

/** The i or the u is a syllable of its own, and has the accent when it is the strong one: reunir, reúne; saudar, saúda. */
const APART = /^(?:reun|proib|coib|saud|arruin|reus|(?:re)?tuit|(?:des)?enraiz|ajuiz|faisc|europeiz|homogeneiz|judaiz|arcaiz|abaul|embauc|esmiuç|(?:en)?viuv|(?:des)?cafein)$/;
const ACCENT: Record<string, string> = { i: "í", u: "ú" };

/** Only for them the i is said apart in "eu": odiar, odeio. */
const LIKE_ODIAR = /^(?:od|ans|incend|med|remed|intermed)iar$/;

/** What happens, or hurts, has no "eu": chover, acontecer, doer. The others are hardly ever said, or in more than one way. */
const LEFT_OUT = new Set(
  `haver chover nevar ventar trovejar relampejar garoar chuviscar anoitecer amanhecer entardecer acontecer ocorrer doer suceder decorrer
   constar urgir aprazer abolir demolir colorir falir banir explodir extorquir precaver reaver computar prover arguir redarguir
   aguar enxaguar desaguar averiguar apaziguar obliquar adequar mobiliar delinquir florir concernir jazer subjazer puir ruir remir combalir
   denegrir parir bulir frigir renhir carpir cerzir espavorir empedernir delir barrir soer prazer desprazer comprazer malquerer desver
   descolorir comedir premir brandir fulgir retorquir gear diluviar neblinar chuvinhar redar desdar terçar estiar devir tar`.trim().split(/\s+/),
);

const plain = (verb: string): string => verb.trim().toLowerCase();

/** A verb this module has the right forms of: one word, without its pronoun. */
export function isPortugueseVerb(verb: string): boolean {
  const v = plain(verb);
  return /^\p{L}+$/u.test(v) && (v === "pôr" || /[aei]r$|por$/.test(v)) && v !== "por" && !LEFT_OUT.has(v);
}

/** The forms of the verb it is made of: propor → ponho, with its "pro". The one syllable alone needs no accent any more, others do. */
function fromFamily(verb: string, table: Map<string, Forms>): Forms | null {
  for (const [base, compounds] of FAMILIES) {
    const front = compounds.exec(verb)?.[0];
    if (!front) continue;
    const forms = table.get(base);
    if (!forms) return null;
    const joined = forms.map((form) => front + form) as Forms;
    // Contém, contêm; intervém; and in the past interveio.
    if ((base === "ter" || base === "vir") && table === PRESENT) joined[1] = joined[1].replace(/em$/, "ém");
    return joined;
  }
  return null;
}

function present(verb: string): Forms {
  const [stem, vowel] = [verb.slice(0, -2), verb.at(-2)!];
  if (APART.test(stem)) {
    const strong = stem.replace(/[iu](?=[^aeiou]+$)/, (letter) => ACCENT[letter]!);
    return vowel === "a" ? [`${strong}o`, `${strong}a`, `${stem}amos`, `${strong}am`] : [`${strong}o`, `${strong}e`, `${stem}imos`, `${strong}em`];
  }
  if (vowel === "a") {
    if (stem.endsWith("e")) return [`${stem}io`, `${stem}ia`, `${stem}amos`, `${stem}iam`]; // passear
    if (LIKE_ODIAR.test(verb)) return [`${stem.slice(0, -1)}eio`, `${stem.slice(0, -1)}eia`, `${stem}amos`, `${stem.slice(0, -1)}eiam`];
    return [`${stem}o`, `${stem}a`, `${stem}amos`, `${stem}am`];
  }
  if (vowel === "e") return [`${softened(stem)}o`, `${stem}e`, `${stem}emos`, `${stem}em`];
  if (stem.endsWith("a")) return [`${stem}io`, `${stem}i`, `${stem}ímos`, `${stem}em`]; // sair
  if (stem.endsWith("u") && !/[gq]u$/.test(stem)) return [`${stem}o`, `${stem}i`, `${stem}ímos`, `${stem}em`]; // contribuir
  const she = verb.endsWith("uzir") ? stem : `${stem}e`; // traduz
  if (ALL_I.test(stem)) {
    const other = stem.replace(/e(?=[^e]*$)/, "i");
    return [`${other}o`, `${other}e`, `${stem}imos`, `${other}em`];
  }
  const first = E_TO_I.test(stem) ? stem.replace(/e(?=[^e]*$)/, "i") : O_TO_U.test(stem) ? stem.replace(/o(?=[^o]*$)/, "u") : stem;
  return [`${softened(first)}o`, she, `${stem}imos`, `${stem}em`];
}

/** The same sound before an o: conheço, dirijo, sigo. */
const softened = (stem: string): string => (stem.endsWith("c") ? `${stem.slice(0, -1)}ç` : stem.endsWith("gu") ? stem.slice(0, -1) : stem.endsWith("g") ? `${stem.slice(0, -1)}j` : stem);

function past(verb: string): Forms {
  const [stem, vowel] = [verb.slice(0, -2), verb.at(-2)!];
  if (vowel === "a") {
    // Fiquei, cheguei, comecei.
    const first = stem.endsWith("c") ? `${stem.slice(0, -1)}qu` : stem.endsWith("ç") ? `${stem.slice(0, -1)}c` : stem.endsWith("g") ? `${stem}u` : stem;
    return [`${first}ei`, `${stem}ou`, `${stem}amos`, `${stem}aram`];
  }
  if (vowel === "e") return [`${stem}i`, `${stem}eu`, `${stem}emos`, `${stem}eram`];
  if (/[au]$/.test(stem) && !/[gq]u$/.test(stem)) return [`${stem}í`, `${stem}iu`, `${stem}ímos`, `${stem}íram`]; // saí, saíram
  return [`${stem}i`, `${stem}iu`, `${stem}imos`, `${stem}iram`];
}

/** The four forms of a verb in one tense; null when it is none of ours. */
export function portugueseForms(verb: string, tense: "present" | "passe"): Forms | null {
  const v = plain(verb);
  if (!isPortugueseVerb(v)) return null;
  const table = tense === "present" ? PRESENT : PAST;
  return table.get(v) ?? fromFamily(v, table) ?? (tense === "present" ? present(v) : past(v));
}
