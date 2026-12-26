/**
 * English as British and Americans write it. Both are right in every answer: colour and color, realise and realize,
 * travelled and traveled. Cards show the British way, unless somebody wrote the other one.
 */

/** Americans on the left. They take the endings below: colors, colorful, neighborhood. */
const PAIRS = `aeroplane:airplane aesthetic:esthetic afterwards:afterward ageing:aging aluminium:aluminum amoeba:ameba anaemia:anemia
  anaemic:anemic anaesthesia:anesthesia anaesthetic:anesthetic analogue:analog arbour:arbor archaeologist:archeologist archaeology:archeology
  ardour:ardor armour:armor armoury:armory artefact:artifact axe:ax behaviour:behavior calibre:caliber candour:candor
  catalogue:catalog centimetre:centimeter centre:center clamour:clamor colour:color cosier:cozier cosiest:coziest cosy:cozy
  counsellor:counselor defence:defense demeanour:demeanor dialogue:dialog diarrhoea:diarrhea discolour:discolor doughnut:donut
  encyclopaedia:encyclopedia endeavour:endeavor enquire:inquire enquiries:inquiries enquiry:inquiry faeces:feces favour:favor fervour:fervor
  fibre:fiber flavour:flavor foetus:fetus glamour:glamor grey:gray gynaecologist:gynecologist gynaecology:gynecology haemorrhage:hemorrhage
  harbour:harbor honour:honor humour:humor instalment:installment jeweller:jeweler jewellery:jewelry judgement:judgment kilometre:kilometer
  labour:labor leukaemia:leukemia licence:license likeable:likable litre:liter lustre:luster manoeuvre:maneuver marvellous:marvelous meagre:meager metre:meter
  millimetre:millimeter monologue:monolog mould:mold mouldy:moldy moult:molt moustache:mustache mum:mom mummy:mommy neighbour:neighbor
  ochre:ocher odour:odor oesophagus:esophagus offence:offense omelette:omelet orthopaedic:orthopedic paediatric:pediatric paediatrician:pediatrician parlour:parlor plough:plow practice:practise
  practicing:practising pretence:pretense programme:program pyjama:pajama rancour:rancor rigour:rigor rumour:rumor sabre:saber saviour:savior savour:savor
  savoury:savory sceptic:skeptic sceptical:skeptical sceptre:scepter skilful:skillful smoulder:smolder sombre:somber spectre:specter splendour:splendor sulphur:sulfur
  theatre:theater towards:toward tumour:tumor valour:valor vapour:vapor vigour:vigor watercolour:watercolor whisky:whiskey wilful:willful
  woollen:woolen worshipped:worshiped worshipping:worshiping yoghurt:yogurt`;
const BRITISH = new Map(PAIRS.split(/\s+/).map((pair) => pair.split(":").reverse() as [string, string]));
const THEIRS = new Set(BRITISH.values());
const ENDINGS = ["s", "d", "ed", "ing", "ings", "er", "ers", "est", "ful", "fully", "less", "able", "ably", "hood", "hoods", "ite", "ites", "ly"];

/** British nouns that Americans write like another word. That one is no answer the other way round: to check is not to cheque. */
const ONLY_THERE: Record<string, string> = { cheque: "check", draught: "draft", kerb: "curb", storey: "story", tyre: "tire" };

/** Verbs in l that Americans do not double: traveled, canceling, labeled. */
const ONE_L = /^((?:travel|cancel|label|level|model|signal|fuel|quarrel|marvel|counsel|dial|total|equal|rival|channel|tunnel|shovel|pedal|panel|unravel|initial))(ed|ing|ers?)$/;
/** …and those they always do: fulfill, enrollment. */
const TWO_LS = /^(appa|disti|enro|fulfi|insti)ll(|s|ments?)$/;
const IN_IZE = /^(\p{L}{2,}[^aeou\P{L}])iz(e|es|ed|ing|ers?|ations?)$/u;

function britishWord(word: string): string {
  const whole = THEIRS.has(word) ? word : BRITISH.get(word);
  if (whole) return whole;
  for (const ending of ENDINGS) {
    const stem = word.endsWith(ending) ? BRITISH.get(word.slice(0, -ending.length)) : undefined;
    if (stem) return (/e$/.test(stem) && /^[ei]/.test(ending) ? stem.slice(0, -1) : stem) + ending; // centred, catalogued
  }
  return word.replace(ONE_L, "$1l$2").replace(TWO_LS, "$1l$2").replace(IN_IZE, "$1is$2").replace(/lyz(e|es|ed|ing|ers?)$/, "lys$1");
}

/** A text in small letters as the British write it, to compare two: "gray colors" → "grey colours". */
export const british = (text: string): string => text.replace(/\p{L}+/gu, britishWord);

/** Right in Britain too, with a meaning of their own: a computer program, a gas meter, to practise. */
const BRITISH_AS_WELL = /^(?:programs?|meters?|practis(?:e[ds]?|ing)|licens(?:e[ds]?|ing)|inquir(?:e[ds]?|y|ies|ing))$/;

/** A word of the dictionary as the British write it: gray → grey. Names stay: Pearl Harbor. */
export const asBritish = (text: string): string =>
  text.replace(/\p{L}+/gu, (word) => (word !== word.toLowerCase() || BRITISH_AS_WELL.test(word) ? word : britishWord(word)));

/** The American spelling of a British noun that is also another word: tyre → tire. "" for all others. */
export function americanToo(text: string): string {
  const plural = text.endsWith("s") ? ONLY_THERE[text.slice(0, -1)] : undefined;
  return ONLY_THERE[text] ?? (plural ? (plural.endsWith("y") ? `${plural.slice(0, -1)}ies` : `${plural}s`) : "");
}
