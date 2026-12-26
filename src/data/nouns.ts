/**
 * Is a French word that can be a noun and something else meant as the noun? The dictionaries list both and do not say
 * which one people use.
 */

import type { Lang } from "../lib/lang";

const spaced = (word: string) => word.replace(/_/g, " ");

/** Nouns too for the dictionaries (le bel, le soi), but hardly ever in the 500,000 French sentences of Tatoeba. */
const RARELY = new Set(
  `
  abandonné absolu accompli accusée achète adapté adieu adresses affamé affamés affreux agité agréable ailleurs aime aimes ainsi alentour allée
  allemande aller allo allonge allumé ambitieux amen amené américaine amicale amoureuse ancien ancienne anglaise animé anonyme antérieur antique
  appelé appelle appelles après ardent arrêté arrêtés arrivé arrivés as assassine assassiné assis assise associée assuré attache attaché attardé
  atteinte attendu attentif attrape au auguste aura auras authentique automatique autour autrefois avant avions avoir ayant baisé baisser ballot
  barbare basse bat bâti bats battu battue beau beaux bel belle belles ben besoin bien bio bizarre bizarres blâme blanc blanche blesse blessé
  blessée bleue bleus blond bloque bloqué bon bonjour bonne bonnes bons bonsoir bouge branché brave bravo bref brillant brûlant brulé brûlé brun
  brune brut brutal bu ça cache calmes capable car cardiaque carole caroline carter casse cassé ce ceci célèbre céleste célibataire celle celles
  cent central centrale cents certain ces cesse chacun chacune chaleureux chanceux change changes chargé chargée charmante chaud chaude chauffe
  cher cherche cherches chères chic chier chimique chinoise chrétienne chut cinq cinquante cinquante_et_un civil civile clair claire clairs
  classique clos coincé combine comestible comment commercial commis complet complète complètement comprendre comptant concentré conclu condamné
  conditionnelle conduit confortable connu considérant constante construit content continue contre convaincu convenu cool coupé coupée courante
  court couvert couverte crains crasseux créatif créative crée crevé croisé croit cru cruel cuit cultivé curieux dans de déchire déclenche déconne
  découvert décroché déçu dedans défait défoncé dégoûtant dégueulasse dehors délaissé délégué délicat délirant demain dément demi demie dépêche
  dépendant déplacé dernier dernière dernières derrière désespéré déshabillé désiré désolé dessus déterminé deux deuxième devant devenir devine
  devons dévoué différent différents difficile dingue dire dis disparu distrait dit divers divorcé divorcée dix do doit donne donnée donnes doré
  doublé douce doué douloureuse douteux doux douze dramatique dû dur dure dures durs écarté échappe échappé économique écoute écoutes écrit
  efficace effronté égal également égaré égaux égoïste el électrique élégant élégante elle elles éloigné élu embêtant embrasse émissaire emmerde
  émotif empêche emprunte en enceinte endormi enfermé engagé engourdi ennuyé ennuyeux enragé enseigne ensemble entendu entendue enthousiaste entier
  envie environ envolée envoyé épais épineux épousée es est et établi étais étant été étrangère être étroit eu exagéré excellent excellents
  excessif excitant excité existant exprès expulsé extraordinaire extrême fâche faible failli fainéante faire fait faite faites familier
  fantastique fatigant fauché favori fédéral fédérale fêlé féminin fermé fervent fiche fichu fidèle fiévreux filer financier financiers fine fini
  fixe fixé fixer folle font formidable fort forts fouille fourre fourré fracturé fraîche franc frappe frappé frisé fumé funèbre furieux fut gâche
  gagne gai galant garant garanti gaucher gay gêne gêné généreuse généreux gentil gentille germain glorieux grâce grand grandiose gras gratte grave
  gris gros grosse grosses grotesque ha habile habillé habiter habitué handicapé hâte haute hé hélas heureuses heureux hier historique ho homo
  homosexuel honnête horrible huit humain humaine humide humilié illégal illustre impair impoli important importants impossible imprimé improbable
  in incapable inconnue incroyable indésirable indienne indigne indiscret inférieur infidèle injuste inné inquiet inquiète inquiets insensé
  instructif insulté intellectuelle intensifs interdit intéressant intéressé international internationale interne internes intime intimes inutile
  invite invitée invraisemblable irrégulier isolé italienne jadis jalouse jaloux japonaise je jean jeté jeune joli jolis joseph joue joyeux juive
  juré juste la laid laide laïque laisse laisses lamentable lancé lancer large las laura légitime lente leur leurs levant lève libre licencié lié
  lire lis lisse local loin longue loupé lourd lumineux madame maigre mais majeur malade malgré malheureuse malheureux maligne malpoli manquant
  manqué manques marcher maria marié mariés marines marrant marre marron masculin mate matinal maudit maudits mauvais max méchant méchante même
  ménager mené mène menée mental merci mérite merveilleuse merveilleux mesdames met mets mettons meurtrière miaou mignon mignonne mille minuscule
  mis misérable mixte moche modéré moderne modeste molle mon monte monté moque mordu morne morte mortel morveux motivé mou mouille mouillé mouvoir
  muet multiples naïf national nationale naturel nécessaire négatif négligé nerveuse nerveux neuf neutre noble nocturne noire nommé non normal nos
  notre nous nouveau nouveaux nu nucléaire nue nul nulle obligé obligée obsédé offensé officiel offrant on onze oratoire orgueilleux originale ou
  oublie oui outre-mer ouvert ouverts ouvrière paie par paraître paranoïaque pareil pareille pareilles pareils paresseux parfait parler pars
  partage parti partis partons pas passe passé passée passes passés pathétique patraque paumé payant paye payes pêcher pendant pendu pénible perce
  perdu perdue permanent personnels pété petit petite petites petits peut-être picole pige pincé piquant piqué pires pis placé placer plaisant
  plait plaît planétaire plate plein pleure pleures plus pointer poli populaire porté porter pose positif possible poster pour pourquoi pourri
  pousse poussé poussée précieuse précieux précis précoce préféré préférée préférés préjudice première prenant près présente présents pressée prêt
  prête prétendu prêts prévenu prévu principal principale prises probable prochain prochaine proche professionnelle profond promis prompt propre
  propres protège prudent publicitaire puceau puissant pur pure quant quarante quarante_et_un quatorze quatre quatrième quelconque quinze quoi
  raide raisonnable ralentis rancune ranger rapide rassembler raté ratée ravi reçu réel réels régulier régulière relatif religieuse religieux remis
  remonte rempli rendu rentrée répété répète repu résident respire retardé retourne retourné retrouvée réveillée revenu revenue revient
  révolutionnaire riche ridicule ridicules rien rigolo risible rit romain romaine romantique rompu rouge rouges roule roux roux royal royale rude
  rugueux rusé sa sachant sacré saignant sain sais saisie sale salé sales salut san sanitaire sara satisfait satisfaite saute sauté sauvage savoir
  savons sec sèche secrète semblable semblant sensationnel sensible sente sept sera serein servant serve seule si silencieux simple sinistre six
  snob social soixante soixante_et_onze soixante_et_un solide solitaire sombre sommes son sors souffrir soûl sourd sourde sournois sous souveraine
  spatial spéciale spéciaux spécifique stable statique stop su sucré suffisant suicidé suivant suivi super superbe superbes supporter suprême sur
  surtout surveille sympathique ta tantôt tapé taper tard te teinte tel tendance tendre tendue terrible timide tire tiré tombé tombée tombées
  tomber ton tôt touché tourne tout tragique traite traites transporté traverse trempé trente trente_et_un trois trompe trop tué tuée tués un une
  uni unique user utile vaillant vaincu valide vaste vécu venant vend vendu venue venues vers verte vêtu vicieux vieille vieilles vienne viennes
  vieux vif vilain vingt vingt_et_un violent violet vire vis visite vit vivant vivante vive vivre vole volontaire vos vouloir vrai vrais
  vraisemblable vu vues vulgaire y
`.split(/\s+/)
    .map(spaced),
);

/**
 * With this translation the noun is meant, though the dictionaries have another kind of word first or do not say its
 * gender (checked by hand). The gender follows the word where they leave it open; mf is el/la paciente, and p a plural.
 */
type Known = "" | "m" | "f" | "mf" | "p" | "mp" | "fp" | "mfp";
const MEANT = new Map<string, { fr: Known; other: Known }>(
  `
  voleur=ladrón, voisin=vecino, voisine=vecina, ennemi=enemigo, ennemie=enemiga, étranger=extranjero, propriétaire=propietario, meurtrier=asesino,
  sujet=sujeto, intérieur=interior:m, extérieur=exterior:m, incident=incidente:m, criminel=criminal, maximum=máximo, désert=desierto,
  objectif=objetivo, droit=derecho, droite=derecha, courant=corriente, expert=experto, secret=secreto, clinique=clínica, menteur=mentiroso,
  patient=paciente:mf, uniforme=uniforme, amateur=aficionado, moyen=medio, moyenne=media, public=público, portable=portátil:m, adulte=adulto,
  liquide=líquido, panique=pánico, géant=gigante, juré=jurado, est=este, pas=paso, fait=hecho, passé=pasado, partage=reparto, envie=ganas,
  invité=invitado, invitée=invitada, disque:m=disco, part:f=parte:f, tour:m=turno, tour:m=vez:f, coma:m=coma:m, batte:f=bate:m, pub:f=publicidad,
  business:m=negocio, pote:m=amigo, pote:m=colega, front=frente:f, coupe=corte:m, cour=corte:f, curé=cura:m, prêtre=cura:m, bande=tira:f,
  sainte=santa:f, gardien=guarda:mf, caporal=cabo:m, poste:f=correo, contrée=país:m, bout=final:m, morceau=parte:f, coupé=cupé:m, fonds=capital:m,
  parfum=aroma:m, élève=alumna:f, cricket=críquet:m, drogue=estupefaciente:m, petit-déjeuner:m=desayuno, pamplemousse:m=pomelo, dinde:f=pavo,
  frigo:m=nevera, sucre=azúcar:m, crêpe:f=crepe:f, micro-ondes:m=microondas:m, collant:m=medias:fp, collants:mp=medias:fp, jumeau=gemelo:m,
  jumelle:f=gemela:f, adolescent:m=adolescente:mf, adolescente:f=adolescente:mf, ouvrier=obrero:m, ouvrière:f=obrera:f, vendeuse:f=vendedora:f,
  meuble=mueble:m, imperméable:m=impermeable:m, serveuse=camarera:f, scooter=scooter:m, boucle_d'oreille:f=pendiente:m,
  boucles_d'oreilles:fp=pendientes:mp, capitale:f=capital:f, frites:fp=patatas_fritas:fp, bus:m=autobús, menottes:fp=esposas:fp,
  vivres:mp=víveres:mp, environs:mp=alrededores:mp, alentours:mp=alrededores:mp, sous-vêtements:mp=ropa_interior:f, amie=amiga, rayon:m=radio:m,
  bas:mp=medias:fp, commode:f=cómoda:f, patiente:f=paciente:mf, étrangère:f=extranjera:f, crêpe:f=crep:f, arc-en-ciel:m=arcoíris:m,
  arc-en-ciel:m=arco_iris:m, vendeur:m=dependiente:m, poissonnier:m=pescadero:m, poissonnière:f=pescadera:f, trottinette:f=patinete:m,
  sandwich:m=bocadillo:m, sandwich:m=sándwich:m, marchand_de_fruits:m=frutería:f, marchand_de_légumes:m=verdulería:f,
  magasin_de_jouets:m=juguetería:f, lever_du_soleil:m=amanecer:m, voisin=neighbor, voisine=neighbor, intérieur=inside, sujet=subject,
  femelle=female, mâle=male, futur=future, objectif=objective, carré=square, expert=expert, secret=secret, droit=right, droite=right,
  courant=current, patient=patient, uniforme=uniform, moyenne=average, public=public, adulte=adult, liquide=liquid, géant=giant, est=east,
  passé=past, fait=fact, avant=front, disque:m=disc, disque:m=disk, disque:m=record, part:f=part, part:f=share, part:f=bit, face:f=side,
  tour:m=tour, tour:m=turn, tour:m=trip, tour:m=ride, touche:f=touch, touche:f=key, touche:f=button, geste:m=move, gamme:f=range, gamme:f=spectrum,
  poste:f=mail, remise:f=garage, business:m=business, business:m=company, batte:f=bat, pub:f=ad, pub:f=advertising, fin:f=finish, œuvre:f=book,
  petit-déjeuner:m=breakfast, amie=friend, patiente=patient, étrangère=foreigner, arc-en-ciel:m=rainbow, sandwich:m=sandwich,
  lever_du_soleil:m=sunrise, pamplemousse:m=grapefruit, imperméable:m=raincoat, collant:m=tights:p, collants:mp=tights:p, frites:fp=fries:p,
  boucle_d'oreille:f=earring, boucles_d'oreilles:fp=earrings:p, sous-vêtements:mp=underwear, adolescent:m=teenager, adolescente:f=teenager,
  commode:f=chest_of_drawers, moule:f=mussel, moule:f=mejillón, coiffeuse:f=hairdresser, gymnastique:f=gymnastics, micro-ondes:m=microwave,
  baskets:fp=trainers:p, glace:f=ice_cream, souris:fp=mice:p, bas:mp=stockings:p,
`
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((pair) => {
      const [french, other] = spaced(pair).split("=").map((side) => side.split(":"));
      return [`${french![0]}=${other![0]}`, { fr: (french![1] ?? "") as Known, other: (other![1] ?? "") as Known }];
    }),
);

const words = (text: string) => text.trim().split(/\s+/).map(spaced);
/**
 * Nouns the dictionaries mark with both genders because a region, a century or a poet has the other one (une job in
 * Québec, la mar): the one of today's France and Spain, checked by hand. Not le/la journaliste, who is a person.
 */
const ONE_GENDER: Record<"fr" | "es", Record<"m" | "f", Set<string>>> = {
  fr: {
    m: new Set(
      words(`
        alien amour astérisque autobus automne badge bus cadre ducon extra folk gang indic job keuf laideron minuit pamplemousse personnage porno
        poto procureur sandwich shérif trois quatre cinq six dix onze treize quatorze quinze dix-huit dix-neuf vingt vingt-deux trente quarante
        soixante-dix quatre-vingt-dix
      `),
    ),
    f: new Set(words("autoroute boutique chiotte clope écritoire espèce fringue interview mdma oasis putain sage-femme team tequila vidéo")),
  },
  es: { m: new Set(words("ánade arte azúcar esperma mar margen portátil")), f: new Set(["artes"]) },
};

/** Forms the dictionary has and nobody says (une enfant, not enfante), or that mean something else: matelote is a stew. */
const ODD_FORMS = new Set(
  `
  amateure apothicairesse autruie avertisseuse bébée béguine bêtasse biberonne boyesse brouillonne cafarde caféière choute clodote compteuse
  cotonnière couleuse daine dauphine dingote drôlesse è écureuille enfante évêchesse fantômesse femme-médecin fistonne gendarmette gravine
  hérissonne humeuse jugesse mairesse malletière mamounette mannequine marinette marqueuse marronne matelote médecienne médecine membresse mineuse
  minimette offrante oiselle ordinatrice ouistitite pagesse pastoresse pauvresse payse peintresse pigeonne pilotesse potesse poulaine prud’femme
  pupillette quidane ratonne rejetonne reportère reportrice rosière sachante salaude sanglière saumonne sauvagesse snobe souteneuse sujette
  supportrice teneuse toubibe tyrane tyranne vainqueure vainqueuse vampiresse velle vites voyoue yoyette zébresse
`.split(/\s+/)
    .map(spaced),
);

export const isOddForm = (form: string): boolean => ODD_FORMS.has(form);
export const isRarelyNoun = (french: string): boolean => RARELY.has(french.toLowerCase());

/** The gender people use where the dictionaries have both; "" for all other nouns. */
export function usualGender(noun: string, lang: Lang): "" | "m" | "f" {
  if (lang !== "fr" && lang !== "es") return "";
  const { m, f } = ONE_GENDER[lang];
  const word = noun.toLowerCase();
  return m.has(word) ? "m" : f.has(word) ? "f" : "";
}

/** What a word may be the plural of: hijos → hijo, meses → mes, veces → vez, ratones → ratón, oiseaux → oiseau, ladies → lady. */
export const singularsOf = (word: string): string[] =>
  /[sx]$/.test(word)
    ? [
        word.slice(0, -1),
        word.replace(/es$/, ""),
        word.replace(/ces$/, "z"),
        word.replace(/ies$/, "y"),
        word.replace(/([aeiou])([ns])es$/, (_, vowel: string, end: string) => `${vowel}\u0301${end}`.normalize("NFC")),
      ].filter((one) => one !== word)
    : [];

/** The genders of a pair that means the noun, "" where the dictionaries know them; undefined for all other pairs. */
export function meantAsNoun(french: string, meaning: string): { fr: Known; other: Known } | undefined {
  const [fr, other] = [french, meaning].map((side) => side.toLowerCase().replace(/’/g, "'")) as [string, string];
  const known = MEANT.get(`${fr}=${other}`);
  if (known) return known;
  // Voisins with vecinos is the noun, as voisin is with vecino. Pas is the same in the plural.
  const one = [...(/[sxz]$/.test(fr) ? [fr] : []), ...singularsOf(fr)].flatMap((word) => singularsOf(other).map((said) => MEANT.get(`${word}=${said}`))).find(Boolean);
  return one && { fr: `${one.fr}p` as Known, other: `${one.other}p` as Known };
}
