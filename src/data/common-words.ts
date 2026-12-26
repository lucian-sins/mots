/**
 * Our own word list: the most common French words and those of everyday life and of class, written and checked by hand.
 * The lookup answers from here first, and the games on grammar ask only about these words.
 *
 * One entry per line: word|kind|plural|partner|pronunciation|Spanish|English
 * - A word that is two words has two lines: le livre (libro) and la livre (libra). The first line is the usual one.
 * - kind: m, f, mf (one form for both), mp, fp (only used in the plural), a adjective, v verb, d adverb, p preposition,
 *   c conjunction, r pronoun, i interjection, n number, t article or determiner, e expression with a verb.
 * - plural: empty when it is hardly ever used (la faim). For an adjective, its masculine plural.
 * - partner: the word for the other gender (acteur: actrice, père: mère), the feminine of an adjective.
 * - In brackets, a plural or a partner that is right as well, but is not the one to learn: maximums,(maxima).
 * - Meanings: the most usual first. Spanish nouns with their gender: m, f, mf, mp, fp.
 */
export default `
à|p|||a|a,en|to,at,in
à bientôt|i|||a bjɛ̃.to|hasta pronto|see you soon
à cause de|p|||a koz də|a causa de,por culpa de|because of
à côté|d|||a ko.te|al lado|next door,nearby
à côté de|p|||a ko.te də|al lado de,junto a|next to,beside
à demain|i|||a də.mɛ̃|hasta mañana|see you tomorrow
à droite|d|||a dʁwat|a la derecha|on the right,to the right
à gauche|d|||a ɡoʃ|a la izquierda|on the left,to the left
à l’heure|d|||a l‿œʁ|a tiempo,puntual|on time
à moins que|c|||a mwɛ̃ kə|a menos que|unless
à partir de|p|||a paʁ.tiʁ də|a partir de|from,starting from
à pied|d|||a pje|a pie,andando|on foot
à plus tard|i|||a ply taʁ|hasta luego|see you later
à travers|p|||a tʁa.vɛʁ|a través de|through,across
abandonner|v|||a.bɑ̃.dɔ.ne|abandonar|abandon,give up
abattre|v|||a.batʁ|derribar,abatir|shoot down,knock down,cut down
abeille|f|abeilles||a.bɛj|abeja f|bee
abonnement|m|abonnements||a.bɔn.mɑ̃|suscripción f,abono m|subscription,season ticket
abri|m|abris||a.bʁi|refugio m|shelter
abricot|m|abricots||a.bʁi.ko|albaricoque m|apricot
abruti|m|abrutis|abrutie|a.bʁy.ti|idiota m,imbécil m|moron,idiot
abrutie|f|abruties|abruti|a.bʁy.ti|idiota f,imbécil f|moron,idiot
absence|f|absences||ap.sɑ̃s|ausencia f|absence
absent|a|absents|absente|ap.sɑ̃|ausente|absent
absolument|d|||ap.sɔ.ly.mɑ̃|absolutamente|absolutely
absurde|a|absurdes|absurde|ap.syʁd|absurdo|absurd
accéder|v|||ak.se.de|acceder|access,reach
accélérer|v|||ak.se.le.ʁe|acelerar|accelerate,speed up
accent|m|accents||ak.sɑ̃|acento m|accent
accepter|v|||ak.sɛp.te|aceptar|accept
accès|m|accès||ak.sɛ|acceso m|access
accident|m|accidents||ak.si.dɑ̃|accidente m|accident
accompagner|v|||a.kɔ̃.pa.ɲe|acompañar|accompany,go with
accomplir|v|||a.kɔ̃.pliʁ|cumplir,realizar|accomplish,carry out
accord|m|accords||a.kɔʁ|acuerdo m|agreement,deal
accorder|v|||a.kɔʁ.de|conceder,otorgar|grant,give
accrocher|v|||a.kʁɔ.ʃe|colgar,enganchar|hang,hook
accueillir|v|||a.kœ.jiʁ|acoger,recibir|welcome,receive
accusation|f|accusations||a.ky.za.sjɔ̃|acusación f|accusation
accuser|v|||a.ky.ze|acusar|accuse
acheter|v|||a.ʃə.te|comprar|buy
acide|a|acides|acide|a.sid|ácido|acid,sour
acide|m|acides||a.sid|ácido m|acid
acier|m|||a.sje|acero m|steel
acte|m|actes||akt|acto m|act,deed
acteur|m|acteurs|actrice|ak.tœʁ|actor m|actor
actif|a|actifs|active|ak.tif|activo|active
action|f|actions||ak.sjɔ̃|acción f|action,share
actionnaire|mf|actionnaires||ak.sjɔ.nɛʁ|accionista mf|shareholder
activité|f|activités||ak.ti.vi.te|actividad f|activity
actrice|f|actrices|acteur|ak.tʁis|actriz f|actress
actuel|a|actuels|actuelle|ak.tɥɛl|actual|current,present
actuellement|d|||ak.tɥɛl.mɑ̃|actualmente|currently,at the moment
adaptation|f|adaptations||a.dap.ta.sjɔ̃|adaptación f|adaptation
addition|f|additions||a.di.sjɔ̃|cuenta f,suma f|bill,check,addition
adieu|i|||a.djø|adiós|goodbye,farewell
adjectif|m|adjectifs||ad.ʒɛk.tif|adjetivo m|adjective
adjoint|m|adjoints|adjointe|ad.ʒwɛ̃|adjunto m,ayudante m|deputy,assistant
adjointe|f|adjointes|adjoint|ad.ʒwɛ̃t|adjunta f,ayudante f|deputy,assistant
admettre|v|||ad.mɛtʁ|admitir|admit
administration|f|administrations||ad.mi.nis.tʁa.sjɔ̃|administración f|administration
ado|mf|ados||a.do|adolescente mf|teen,teenager
adolescent|m|adolescents|adolescente|a.dɔ.le.sɑ̃|adolescente m|teenager
adolescente|f|adolescentes|adolescent|a.dɔ.lɛ.sɑ̃t|adolescente f|teenager
adorable|a|adorables|adorable|a.dɔ.ʁabl|adorable,encantador|adorable,lovely
adorer|v|||a.dɔ.ʁe|adorar,encantar|love,adore
adresse|f|adresses||a.dʁɛs|dirección f,señas f|address
adulte|mf|adultes||a.dylt|adulto m|adult
adulte|a|adultes|adulte|a.dylt|adulto|adult
adversaire|mf|adversaires||ad.vɛʁ.sɛʁ|adversario m|opponent,adversary
aéroport|m|aéroports||a.e.ʁo.pɔʁ|aeropuerto m|airport
affaire|f|affaires||a.fɛʁ|asunto m,caso m,negocio m|matter,case,deal,business
affaires|fp|||a.fɛʁ|negocios mp,cosas fp|business,things,belongings
affamé|a|affamés|affamée|a.fa.me|hambriento|starving,hungry
affection|f|affections||a.fɛk.sjɔ̃|afecto m,cariño m|affection
affreux|a|affreux|affreuse|a.fʁø|horrible,espantoso|awful,horrible,hideous
affronter|v|||a.fʁɔ̃.te|enfrentarse a,afrontar|face,confront
afin de|p|||a.fɛ̃ də|para,con el fin de|in order to
africain|a|africains|africaine|a.fʁi.kɛ̃|africano|African
âge|m|âges||ɑʒ|edad f|age
âgé|a|âgés|âgée|ɑ.ʒe|mayor,anciano|elderly,old
agence|f|agences||a.ʒɑ̃s|agencia f|agency
agenda|m|agendas||a.ʒɛ̃.da|agenda f|diary,planner
agent|m|agents|agente,(agent)|a.ʒɑ̃|agente m|agent,officer
agente|f|agentes|agent|a.ʒɑ̃t|agente f|agent,officer
agir|v|||a.ʒiʁ|actuar|act
agneau|m|agneaux|agnelle|a.ɲo|cordero m|lamb
agnelle|f|agnelles|agneau|a.ɲɛl|cordera f|ewe lamb
agréable|a|agréables|agréable|a.ɡʁe.abl|agradable|pleasant,nice
agressif|a|agressifs|agressive|a.ɡʁɛ.sif|agresivo|aggressive
agression|f|agressions||a.ɡʁe.sjɔ̃|agresión f|assault,attack
agriculteur|m|agriculteurs|agricultrice|a.ɡʁi.kyl.tœʁ|agricultor m|farmer
agricultrice|f|agricultrices|agriculteur|a.ɡʁi.kyl.tʁis|agricultora f|farmer
ah|i|||a|ah|ah
aide|f|aides||ɛd|ayuda f|help,aid
aider|v|||e.de|ayudar|help
aïe|i|||aj|ay|ouch
aigle|m|aigles||ɛɡl|águila f|eagle
aigu|a|aigus|aiguë,(aigüe)|e.ɡy|agudo|acute,high-pitched,sharp
aiguille|f|aiguilles||e.ɡɥij|aguja f|needle
ail|m|||aj|ajo m|garlic
aile|f|ailes||ɛl|ala f|wing
ailleurs|d|||a.jœʁ|en otra parte,en otro lugar|elsewhere,somewhere else
aimable|a|aimables|aimable|ɛ.mabl|amable|kind,friendly,pleasant
aimer|v|||e.me|amar,querer,gustar|love,like
aîné|a|aînés|aînée|ɛ.ne|mayor|elder,eldest
ainsi|d|||ɛ̃.si|así|thus,so,like this
air|m|airs||ɛʁ|aire m,aspecto m|air,look
aise|f|||ɛz|comodidad f|ease,comfort
ajouter|v|||a.ʒu.te|añadir,agregar|add
alarme|f|alarmes||a.laʁm|alarma f|alarm
album|m|albums||al.bɔm|álbum m|album
alcool|m|alcools||al.kɔl|alcohol m|alcohol
alerte|f|alertes||a.lɛʁt|alerta f,alarma f|alert,warning
algérien|a|algériens|algérienne|al.ʒe.ʁjɛ̃|argelino|Algerian
alibi|m|alibis||a.li.bi|coartada f|alibi
allée|f|allées||a.le|paseo m,sendero m|path,driveway,aisle
allemand|a|allemands|allemande|al.mɑ̃|alemán|German
allemand|m|||al.mɑ̃|alemán m|German
aller|v|||a.le|ir|go
allergie|f|allergies||a.lɛʁ.ʒi|alergia f|allergy
alliance|f|alliances||a.ljɑ̃s|alianza f|alliance,wedding ring
allô|i|||a.lo|diga,hola|hello
allumer|v|||a.ly.me|encender|turn on,light,switch on
alors|d|||a.lɔʁ|entonces|then,so
altesse|f|altesses||al.tɛs|alteza f|highness
amande|f|amandes||a.mɑ̃d|almendra f|almond
amant|m|amants|amante|a.mɑ̃|amante m|lover
amante|f|amantes|amant|a.mɑ̃t|amante f|lover
amasser|v|||a.ma.se|amontonar,acumular|amass,pile up
ambassade|f|ambassades||ɑ̃.ba.sad|embajada f|embassy
ambassadeur|m|ambassadeurs|ambassadrice|ɑ̃.ba.sa.dœʁ|embajador m|ambassador
ambassadrice|f|ambassadrices|ambassadeur|ɑ̃.ba.sa.dʁis|embajadora f|ambassador
ambiance|f|ambiances||ɑ̃.bjɑ̃s|ambiente m|atmosphere
ambitieux|a|ambitieux|ambitieuse|ɑ̃.bi.sjø|ambicioso|ambitious
ambulance|f|ambulances||ɑ̃.by.lɑ̃s|ambulancia f|ambulance
âme|f|âmes||ɑm|alma f|soul
améliorer|v|||a.me.ljɔ.ʁe|mejorar|improve
amen|i|||a.mɛn|amén|amen
amende|f|amendes||a.mɑ̃d|multa f|fine
amener|v|||a.mə.ne|traer,llevar|bring,take
amer|a|amers|amère|a.mɛʁ|amargo|bitter
américain|a|américains|américaine|a.me.ʁi.kɛ̃|americano,estadounidense|American
ami|m|amis|amie|a.mi|amigo m|friend
amie|f|amies|ami|a.mi|amiga f|friend
amiral|m|amiraux||a.mi.ʁal|almirante m|admiral
amitié|f|amitiés||a.mi.tje|amistad f|friendship
amour|m|amours||a.muʁ|amor m|love
amoureux|a|amoureux|amoureuse|a.mu.ʁø|enamorado|in love
ampoule|f|ampoules||ɑ̃.pul|bombilla f,ampolla f|light bulb,bulb,blister
amusant|a|amusants|amusante|a.my.zɑ̃|divertido|fun,funny,amusing
amuser|v|||a.my.ze|divertir|amuse,entertain
an|m|ans||ɑ̃|año m|year
analyse|f|analyses||a.na.liz|análisis m|analysis,test
ananas|m|ananas||a.na.nas|piña f|pineapple
ancêtre|mf|ancêtres||ɑ̃.sɛtʁ|antepasado m,ancestro m|ancestor
ancien|a|anciens|ancienne|ɑ̃.sjɛ̃|antiguo,viejo|former,old,ancient
âne|m|ânes|ânesse|an|burro m,asno m|donkey
ânesse|f|ânesses|âne|ɑ.nɛs|burra f,asna f|female donkey
ange|m|anges||ɑ̃ʒ|ángel m|angel
anglais|a|anglais|anglaise|ɑ̃.ɡlɛ|inglés|English
anglais|m|||ɑ̃.ɡlɛ|inglés m|English
angle|m|angles||ɑ̃ɡl|ángulo m,esquina f|angle,corner
animal|m|animaux||a.ni.mal|animal m|animal
anneau|m|anneaux||a.no|anillo m,aro m|ring
année|f|années||a.ne|año m|year
anniversaire|m|anniversaires||a.ni.vɛʁ.sɛʁ|cumpleaños m,aniversario m|birthday,anniversary
annonce|f|annonces||a.nɔ̃s|anuncio m|announcement,advertisement,ad
annoncer|v|||a.nɔ̃.se|anunciar|announce
annuel|a|annuels|annuelle|a.nɥɛl|anual|annual
annuler|v|||a.ny.le|anular,cancelar|cancel,annul
anonyme|a|anonymes|anonyme|a.nɔ.nim|anónimo|anonymous
antenne|f|antennes||ɑ̃.tɛn|antena f|antenna,aerial
anxiété|f|||ɑ̃k.sje.te|ansiedad f|anxiety
août|m|||u|agosto m|August
apéritif|m|apéritifs||a.pe.ʁi.tif|aperitivo m|aperitif,pre-dinner drink
apparaître|v|||a.pa.ʁɛtʁ|aparecer|appear
appareil|m|appareils||a.pa.ʁɛj|aparato m|device,machine,appliance
appareil photo|m|appareils photo,(appareils photos)||a.pa.ʁɛj fɔ.to|cámara de fotos f,cámara f|camera
apparemment|d|||a.pa.ʁa.mɑ̃|aparentemente,al parecer|apparently
apparence|f|apparences||a.pa.ʁɑ̃s|apariencia f,aspecto m|appearance
appart|m|apparts||a.paʁt|piso m,apartamento m|apartment,flat
appartement|m|appartements||a.paʁ.tə.mɑ̃|apartamento m,piso m|apartment,flat
appartenir|v|||a.paʁ.tə.niʁ|pertenecer|belong
appel|m|appels||a.pɛl|llamada f|call,appeal
appeler|v|||a.pə.le|llamar|call
appétit|m|||a.pe.ti|apetito m|appetite
applaudir|v|||a.plo.diʁ|aplaudir|clap,applaud
application|f|applications||a.pli.ka.sjɔ̃|aplicación f|app,application
apporter|v|||a.pɔʁ.te|traer,llevar|bring
apprécier|v|||a.pʁe.sje|apreciar,valorar|appreciate,like,enjoy
apprendre|v|||a.pʁɑ̃dʁ|aprender,enseñar,enterarse de|learn,teach,hear
approche|f|approches||a.pʁɔʃ|enfoque m,acercamiento m|approach
approcher|v|||a.pʁɔ.ʃe|acercar,acercarse|approach,bring closer
appuyer|v|||a.pɥi.je|apoyar,pulsar,presionar|press,lean,support
après|p|||a.pʁɛ|después de,tras|after
après|d|||a.pʁɛ|después|afterwards,later
après tout|d|||a.pʁɛ tu|al fin y al cabo,después de todo|after all
après-demain|d|||a.pʁɛ.də.mɛ̃|pasado mañana|the day after tomorrow
après-midi|m|après-midi,(après-midis)||a.pʁɛ.mi.di|tarde f|afternoon
arabe|a|arabes|arabe|a.ʁab|árabe|Arab,Arabic
arabe|m|||a.ʁab|árabe m|Arabic
araignée|f|araignées||a.ʁɛ.ɲe|araña f|spider
arbitre|mf|arbitres||aʁ.bitʁ|árbitro m|referee
arbre|m|arbres||aʁbʁ|árbol m|tree
arc-en-ciel|m|arcs-en-ciel||aʁ.kɑ̃.sjɛl|arcoíris m|rainbow
architecte|mf|architectes||aʁ.ʃi.tɛkt|arquitecto m|architect
archives|fp|||aʁ.ʃiv|archivos mp,archivo m|archives
argent|m|||aʁ.ʒɑ̃|dinero m,plata f|money,silver
argenté|a|argentés|argentée|aʁ.ʒɑ̃.te|plateado|silver,silvery
argentin|a|argentins|argentine|aʁ.ʒɑ̃.tɛ̃|argentino|Argentinian
arme|f|armes||aʁm|arma f|weapon
armé|a|armés|armée|aʁ.me|armado|armed
armée|f|armées||aʁ.me|ejército m|army
armoire|f|armoires||aʁ.mwaʁ|armario m|wardrobe
arracher|v|||a.ʁa.ʃe|arrancar|tear off,pull out,snatch
arrangement|m|arrangements||a.ʁɑ̃ʒ.mɑ̃|arreglo m,acuerdo m|arrangement,agreement
arranger|v|||a.ʁɑ̃.ʒe|arreglar,organizar|arrange,fix,sort out
arrestation|f|arrestations||a.ʁe.ta.sjɔ̃|detención f,arresto m|arrest
arrêt|m|arrêts||a.ʁɛ|parada f|stop
arrêter|v|||a.ʁe.te|parar,detener|stop,arrest
arrière|m|arrières||a.ʁjɛʁ|parte trasera f|back,rear
arrivée|f|arrivées||a.ʁi.ve|llegada f|arrival
arriver|v|||a.ʁi.ve|llegar,pasar,ocurrir|arrive,happen
arroser|v|||a.ʁo.ze|regar|water
art|m|arts||aʁ|arte m|art
article|m|articles||aʁ.tikl|artículo m|article
artiste|mf|artistes||aʁ.tist|artista mf|artist
ascenseur|m|ascenseurs||a.sɑ̃.sœʁ|ascensor m|elevator,lift
asile|m|asiles||a.zil|asilo m|asylum,shelter
aspirateur|m|aspirateurs||as.pi.ʁa.tœʁ|aspiradora f|vacuum cleaner
assassin|m|assassins||a.sa.sɛ̃|asesino m|murderer,killer,assassin
assassinat|m|assassinats||a.sa.si.na|asesinato m|murder,assassination
assaut|m|assauts||a.so|asalto m|assault,attack
asseoir|v|||a.swaʁ|sentar|sit,seat
assez|d|||a.se|bastante,suficiente|enough,quite
assiette|f|assiettes||a.sjɛt|plato m|plate
assis|a|assis|assise|a.si|sentado|sitting,seated
assistant|m|assistants|assistante|a.sis.tɑ̃|asistente m,ayudante m|assistant
assistante|f|assistantes|assistant|a.sis.tɑ̃t|asistente f,ayudante f|assistant
assister|v|||a.sis.te|asistir,presenciar|attend,assist
association|f|associations||a.sɔ.sja.sjɔ̃|asociación f|association
associé|m|associés|associée|a.sɔ.sje|socio m|partner,associate
associée|f|associées|associé|a.sɔ.sje|socia f|partner,associate
assurance|f|assurances||a.sy.ʁɑ̃s|seguro m,seguridad f|insurance,assurance,confidence
assurer|v|||a.sy.ʁe|asegurar,garantizar|assure,ensure,insure
atelier|m|ateliers||a.tə.lje|taller m|workshop,studio
athlétisme|m|||a.tle.tism|atletismo m|athletics,track and field
atmosphère|f|atmosphères||at.mɔs.fɛʁ|atmósfera f,ambiente m|atmosphere
atome|m|atomes||a.tom|átomo m|atom
attacher|v|||a.ta.ʃe|atar,abrochar|tie,fasten,attach
attaque|f|attaques||a.tak|ataque m|attack
attaquer|v|||a.ta.ke|atacar|attack
atteindre|v|||a.tɛ̃dʁ|alcanzar,llegar a|reach,attain
attendre|v|||a.tɑ̃dʁ|esperar|wait,wait for,expect
attente|f|attentes||a.tɑ̃t|espera f|wait,waiting,expectation
attention|f|attentions||a.tɑ̃.sjɔ̃|atención f,cuidado m|attention,care
atterrir|v|||a.tɛ.ʁiʁ|aterrizar|land
atterrissage|m|atterrissages||a.tɛ.ʁi.saʒ|aterrizaje m|landing
attirer|v|||a.ti.ʁe|atraer|attract,draw
attitude|f|attitudes||a.ti.tyd|actitud f|attitude
attraper|v|||a.tʁa.pe|atrapar,coger|catch,grab
au|t|||o|al|to the,at the
au lieu de|p|||o ljø də|en lugar de,en vez de|instead of
au milieu de|p|||o mi.ljø də|en medio de|in the middle of
au revoir|i|||o ʁə.vwaʁ|adiós,hasta luego|goodbye
au-dessous de|p|||o də.su də|debajo de,por debajo de|below,under
au-dessus|d|||o də.sy|encima,arriba|above
au-dessus de|p|||o.də.sy də|encima de,por encima de|above,over
aube|f|aubes||ob|alba f,amanecer m|dawn
auberge|f|auberges||o.bɛʁʒ|posada f,albergue m|inn
auberge de jeunesse|f|auberges de jeunesse||o.bɛʁʒ də ʒø.nɛs|albergue juvenil m|youth hostel
aubergine|f|aubergines||o.bɛʁ.ʒin|berenjena f|eggplant,aubergine
aucun|t|||o.kœ̃|ningún,ninguno|no,none,any
aucune|t|||o.kyn|ninguna|no,none,any
audience|f|audiences||o.djɑ̃s|audiencia f|audience,hearing
audition|f|auditions||o.di.sjɔ̃|audición f|audition,hearing
augmenter|v|||oɡ.mɑ̃.te|aumentar,subir|increase,raise
aujourd’hui|d|||o.ʒuʁ.d‿ɥi|hoy|today
auparavant|d|||o.pa.ʁa.vɑ̃|antes,anteriormente|before,previously
aussi|d|||o.si|también,tan|also,too,as
aussitôt|d|||o.si.to|enseguida,inmediatamente|immediately,right away
autant|d|||o.tɑ̃|tanto|as much,as many,so much
auteur|m|auteurs|autrice,(auteure)|o.tœʁ|autor m|author
auto|f|autos||o.to|coche m,auto m|car
automne|m|automnes||o.tɔn|otoño m|fall,autumn
autorisation|f|autorisations||o.to.ʁi.za.sjɔ̃|autorización f,permiso m|authorization,permission
autorité|f|autorités||o.tɔ.ʁi.te|autoridad f|authority
autoroute|f|autoroutes||o.to.ʁut|autopista f|highway,freeway,motorway
autour|d|||o.tuʁ|alrededor|around
autour de|p|||o.tuʁ də|alrededor de|around
autre|a|autres|autre|otʁ|otro|other,another
autrefois|d|||o.tʁə.fwa|antiguamente,en otro tiempo|in the past,formerly
autrement|d|||o.tʁə.mɑ̃|de otra manera,si no|differently,otherwise
autrice|f|autrices|auteur|o.tʁis|autora f|author
autrui|r|||o.tʁɥi|otros,los demás,el prójimo|others
aux|t|||o|a los,a las|to the,at the
avaler|v|||a.va.le|tragar|swallow
avance|f|avances||a.vɑ̃s|adelanto m,ventaja f|advance,lead
avancer|v|||a.vɑ̃.se|avanzar,adelantar|advance,move forward
avant|p|||a.vɑ̃|antes de|before
avant|d|||a.vɑ̃|antes|before,earlier
avant-hier|d|||a.vɑ̃.t‿jɛʁ|anteayer|the day before yesterday
avantage|m|avantages||a.vɑ̃.taʒ|ventaja f|advantage
avec|p|||a.vɛk|con|with
avenir|m|||a.və.niʁ|futuro m,porvenir m|future
aventure|f|aventures||a.vɑ̃.tyʁ|aventura f|adventure,affair
avenue|f|avenues||av.ny|avenida f|avenue
avertir|v|||a.vɛʁ.tiʁ|avisar,advertir|warn,inform
avertissement|m|avertissements||a.vɛʁ.tis.mɑ̃|advertencia f,aviso m|warning
aveugle|a|aveugles|aveugle|a.vœɡl|ciego|blind
avion|m|avions||a.vjɔ̃|avión m|plane,airplane
avis|m|avis||a.vi|opinión f,aviso m|opinion,notice
avocat|m|avocats|avocate|a.vɔ.ka|abogado m|lawyer
avocat|m|avocats||a.vɔ.ka|aguacate m|avocado
avocate|f|avocates|avocat|a.vɔ.kat|abogada f|lawyer
avoir|v|||a.vwaʁ|tener,haber|have
avoir besoin|e|||a.vwaʁ bə.zwɛ̃|necesitar|need
avoir besoin de|e|||a.vwaʁ bə.zwɛ̃ də|necesitar,tener necesidad de|need
avoir chaud|e|||a.vwaʁ ʃo|tener calor|be hot
avoir de la chance|e|||a.vwaʁ də la ʃɑ̃s|tener suerte|be lucky
avoir envie|e|||a.vwa.ʁ‿ɑ̃.vi|tener ganas|feel like
avoir envie de|e|||a.vwaʁ ɑ̃.vi də|tener ganas de|feel like,want
avoir faim|e|||a.vwaʁ fɛ̃|tener hambre|be hungry
avoir froid|e|||a.vwaʁ fʁwa|tener frío|be cold
avoir l’air|e|||a.vwaʁ l‿ɛʁ|parecer|seem,look
avoir lieu|e|||a.vwaʁ ljø|tener lugar|take place
avoir mal|e|||a.vwaʁ mal|tener dolor|be in pain,hurt
avoir peur|e|||a.vwaʁ pœʁ|tener miedo|be afraid
avoir raison|e|||a.vwaʁ ʁɛ.zɔ̃|tener razón|be right
avoir soif|e|||a.vwaʁ swaf|tener sed|be thirsty
avoir sommeil|e|||a.vwaʁ sɔ.mɛj|tener sueño|be sleepy
avoir tort|e|||a.vwaʁ tɔʁ|estar equivocado,no tener razón|be wrong
avouer|v|||a.vwe|confesar,reconocer|confess,admit
avril|m|||a.vʁil|abril m|April
bactérie|f|bactéries||bak.te.ʁi|bacteria f|bacterium
bagage|m|bagages||ba.ɡaʒ|equipaje m|luggage,baggage
bagages|mp|||ba.ɡaʒ|equipaje m|luggage,baggage
bagarre|f|bagarres||ba.ɡaʁ|pelea f|fight,brawl
bagnole|f|bagnoles||ba.ɲɔl|coche m|car
bague|f|bagues||baɡ|anillo m,sortija f|ring
baguette|f|baguettes||ba.ɡɛt|barra de pan f,varita f,palillo m|baguette,wand,chopstick
bah|i|||baː|bah|well,bah
baignoire|f|baignoires||bɛ.ɲwaʁ|bañera f|bathtub
bail|m|baux||baj|contrato de alquiler m,arrendamiento m|lease
bain|m|bains||bɛ̃|baño m|bath
baiser|m|baisers||bɛ.ze|beso m|kiss
baisse|f|baisses||bɛs|bajada f,descenso m|drop,fall,decrease
baisser|v|||be.se|bajar|lower,drop,turn down
bal|m|bals||bal|baile m|ball,dance
balai|m|balais||ba.lɛ|escoba f|broom
balance|f|balances||ba.lɑ̃s|balanza f,báscula f|scales,scale
balancer|v|||ba.lɑ̃.se|balancear,tirar|swing,throw,sway
balançoire|f|balançoires||ba.lɑ̃.swaʁ|columpio m|swing
balayer|v|||ba.lɛ.je|barrer|sweep
balcon|m|balcons||bal.kɔ̃|balcón m|balcony
baleine|f|baleines||ba.lɛn|ballena f|whale
balle|f|balles||bal|pelota f,bala f|ball,bullet
ballon|m|ballons||ba.lɔ̃|balón m,pelota f,globo m|ball,balloon
banane|f|bananes||ba.nan|plátano m|banana
bandage|m|bandages||bɑ̃.daʒ|venda f,vendaje m|bandage
bande|f|bandes||bɑ̃d|banda f,cinta f,pandilla f|gang,band,tape,strip
bande dessinée|f|bandes dessinées||bɑ̃d dɛ.si.ne|cómic m,tebeo m|comic book,comic strip
banlieue|f|banlieues||bɑ̃.ljø|afueras fp,periferia f|suburbs,suburb
banque|f|banques||bɑ̃k|banco m|bank
bar|m|bars||baʁ|bar m,lubina f|bar,sea bass
barbe|f|barbes||baʁb|barba f|beard
baron|m|barons|baronne|ba.ʁɔ̃|barón m|baron
baronne|f|baronnes|baron|ba.ʁɔn|baronesa f|baroness
barre|f|barres||baʁ|barra f|bar,rod
bas|a|bas|basse|ba|bajo|low
bas|m|bas||ba|parte de abajo f,media f|bottom,stocking
base|f|bases||bɑz|base f|base,basis
base-ball|m|||bɛz.bol|béisbol m|baseball
basket|m|||bas.kɛt|baloncesto m|basketball
basket|f|||bas.kɛt|zapatilla deportiva f|sneaker,trainer
basket-ball|m|||bas.kɛt.bol|baloncesto m|basketball
baskets|fp|||bas.kɛt|zapatillas deportivas fp|trainers,sneakers
bataille|f|batailles||ba.tɑj|batalla f|battle
bâtard|m|bâtards|bâtarde|bɑ.taʁ|bastardo m|bastard
bâtarde|f|bâtardes|bâtard|bɑ.taʁd|bastarda f|bastard
bateau|m|bateaux||ba.to|barco m|boat,ship
bâtiment|m|bâtiments||bɑ.ti.mɑ̃|edificio m|building
bâtir|v|||ba.tiʁ|construir,edificar|build
bâton|m|bâtons||bɑ.tɔ̃|palo m,bastón m|stick
batte|f|battes||bat|bate m|bat
batterie|f|batteries||ba.tʁi|batería f|battery,drums
battre|v|||batʁ|batir,golpear,vencer|beat,hit
bavard|a|bavards|bavarde|ba.vaʁ|hablador,charlatán|talkative,chatty
bavarder|v|||ba.vaʁ.de|charlar|chat
BD|f|BDs||be.de|cómic m,tebeo m|comic book,comic strip
beau|a|beaux|belle|bo|guapo,hermoso,bonito|beautiful,handsome,nice
beau-fils|m|beaux-fils|belle-fille|bo.fis|yerno m,hijastro m|son-in-law,stepson
beau-frère|m|beaux-frères|belle-sœur|bo.fʁɛʁ|cuñado m,hermanastro m|brother-in-law,stepbrother
beau-père|m|beaux-pères|belle-mère|bo.pɛʁ|suegro m,padrastro m|father-in-law,stepfather
beaucoup|d|||bo.ku|mucho|a lot,much,very much
beaucoup de|t|||bo.ku də|mucho,muchos|a lot of,many,much
beauté|f|beautés||bo.te|belleza f|beauty
bébé|m|bébés||be.be|bebé m|baby
beige|a|beiges|beige|bɛʒ|beis|beige
belge|a|belges|belge|bɛlʒ|belga|Belgian
belle-fille|f|belles-filles|beau-fils|bɛl.fij|nuera f,hijastra f|daughter-in-law,stepdaughter
belle-mère|f|belles-mères|beau-père|bɛl mɛʁ|suegra f,madrastra f|mother-in-law,stepmother
belle-sœur|f|belles-sœurs|beau-frère|bɛl.sœʁ|cuñada f,hermanastra f|sister-in-law,stepsister
ben|i|||bɛ̃|bueno,pues|well
bénédiction|f|bénédictions||be.ne.dik.sjɔ̃|bendición f|blessing
bénéfice|m|bénéfices||be.ne.fis|beneficio m|profit,benefit
bénir|v|||be.niʁ|bendecir|bless
besoin|m|besoins||bə.zwɛ̃|necesidad f|need
bête|a|bêtes|bête|bɛt|tonto|stupid,silly
bête|f|bêtes||bɛt|animal m,bicho m|animal,beast
bêtise|f|bêtises||be.tiz|tontería f|stupid thing,nonsense
beurre|m|||bœʁ|mantequilla f|butter
bible|f|bibles||bibl|biblia f|bible
bibliothèque|f|bibliothèques||bi.bli.jɔ.tɛk|biblioteca f,librería f|library,bookcase
biche|f|biches|cerf|biʃ|cierva f|doe
bien|d|||bjɛ̃|bien|well
bien|m|biens||bjɛ̃|bien m|good,property
bien cuit|a|bien cuits|bien cuite|bjɛ̃ kɥi|muy hecho|well done
bien que|c|||bjɛ̃ kə|aunque|although,even though
bien sûr|d|||bjɛ̃ syʁ|por supuesto,claro|of course
bien-être|m|||bjɛ̃.n‿ɛtʁ|bienestar m|well-being
bientôt|d|||bjɛ̃.to|pronto|soon
bienvenu|a|bienvenus|bienvenue|bjɛ̃.və.ny|bienvenido|welcome
bienvenue|i|||bjɛ̃.və.ny|bienvenido|welcome
bienvenue|f|bienvenues||bjɛ̃.və.ny|bienvenida f|welcome
bière|f|bières||bjɛʁ|cerveza f|beer
bijou|m|bijoux||bi.ʒu|joya f|jewel,piece of jewelry
billet|m|billets||bi.jɛ|billete m,entrada f|ticket,banknote
biographie|f|biographies||bjɔ.ɡʁa.fi|biografía f|biography
biologie|f|||bjɔ.lɔ.ʒi|biología f|biology
biscuit|m|biscuits||bis.kɥi|galleta f|cookie,biscuit
bisou|m|bisous||bi.zu|beso m,besito m|kiss
bite|f|bites||bit|polla f|dick,cock
bizarre|a|bizarres|bizarre|bi.zɑʁ|raro,extraño|strange,weird,odd
bizarrement|d|||bi.zaʁ.mɑ̃|extrañamente|strangely,oddly
blague|f|blagues||blaɡ|broma f,chiste m|joke
blanc|a|blancs|blanche|blɑ̃|blanco|white,blank
blé|m|||ble|trigo m|wheat
blessé|a|blessés|blessée|blɛ.se|herido|injured,wounded,hurt
blesser|v|||blɛ.se|herir,lastimar|hurt,injure,wound
blessure|f|blessures||blɛ.syʁ|herida f|injury,wound
bleu|a|bleus|bleue|blø|azul|blue
bleu|m|bleus||blø|moratón m,azul m|bruise,blue
bloc|m|blocs||blɔk|bloque m|block,pad
blond|a|blonds|blonde|blɔ̃|rubio|blond
blouson|m|blousons||blu.zɔ̃|cazadora f,chaqueta f|jacket
bœuf|m|||bœf|buey m,ternera f|beef,ox
boire|v|||bwaʁ|beber|drink
bois|m|bois||bwa|madera f,bosque m,leña f|wood,woods
boisson|f|boissons||bwa.sɔ̃|bebida f|drink,beverage
boîte|f|boîtes||bwat|caja f,lata f,discoteca f|box,can,nightclub,company
boîte aux lettres|f|boîtes aux lettres||bwa.t‿o lɛtʁ|buzón m|mailbox,letterbox
bol|m|bols||bɔl|bol m,tazón m,cuenco m|bowl
bombe|f|bombes||bɔ̃b|bomba f|bomb
bon|a|bons|bonne|bɔ̃|bueno|good,right
bon|i|||bɔ̃|bueno|well
bon anniversaire|i|||bɔ̃ a.ni.vɛʁ.sɛʁ|feliz cumpleaños|happy birthday
bon appétit|i|||bɔ.n‿a.pe.ti|buen provecho|enjoy your meal
bon marché|a|bon marché|bon marché|bɔ̃ maʁ.ʃe|barato|cheap
bon voyage|i|||bɔ̃ vwa.jaʒ|buen viaje|have a good trip
bonbon|m|bonbons||bɔ̃.bɔ̃|caramelo m|candy,sweet
bonheur|m|||bɔ.nœʁ|felicidad f|happiness
bonhomme|m|bonshommes||bɔ.nɔm|hombre m,tipo m|man,fellow
bonjour|i|||bɔ̃.ʒuʁ|buenos días,hola|hello,good morning
bonne chance|i|||bɔn ʃɑ̃s|buena suerte|good luck
bonne journée|i|||bɔn ʒuʁ.ne|que tengas un buen día|have a good day
bonne nuit|i|||bɔn nɥi|buenas noches|good night
bonnet|m|bonnets||bɔ.nɛ|gorro m|hat,beanie,cap
bonsoir|i|||bɔ̃.swaʁ|buenas noches,buenas tardes|good evening
bonté|f|||bɔ̃.te|bondad f|kindness,goodness
bord|m|bords||bɔʁ|borde m,orilla f|edge,side,shore
bordel|m|bordels||bɔʁ.dɛl|burdel m,desorden m|brothel,mess
boss|m|boss||bɔs|jefe m|boss
bosse|f|bosses||bɔs|chichón m,joroba f,bulto m|bump,hump
bosser|v|||bɔ.se|currar,trabajar|work
botte|f|bottes||bɔt|bota f|boot
bouche|f|bouches||buʃ|boca f|mouth
boucher|m|bouchers|bouchère|bu.ʃe|carnicero m|butcher
bouchère|f|bouchères|boucher|bu.ʃɛʁ|carnicera f|butcher
boucherie|f|boucheries||buʃ.ʁi|carnicería f|butcher’s shop
bouchon|m|bouchons||bu.ʃɔ̃|corcho m,tapón m,atasco m|cork,stopper,traffic jam
boucle|f|boucles||bukl|hebilla f,rizo m,bucle m|buckle,curl,loop
boucle d’oreille|f|boucles d’oreilles,(boucles d’oreille)||bu.kl(ə) d‿ɔ.ʁɛj|pendiente m|earring
boue|f|||bu|barro m,lodo m|mud
bouffe|f|||buf|comida f|food,grub
bouffer|v|||bu.fe|comer,zampar|eat,scoff
bouger|v|||bu.ʒe|mover,moverse|move
bougie|f|bougies||bu.ʒi|vela f|candle
bouillir|v|||bu.jiʁ|hervir|boil
boulanger|m|boulangers|boulangère|bu.lɑ̃.ʒe|panadero m|baker
boulangère|f|boulangères|boulanger|bu.lɑ̃.ʒɛʁ|panadera f|baker
boulangerie|f|boulangeries||bu.lɑ̃ʒ.ʁi|panadería f|bakery
boule|f|boules||bul|bola f|ball
boulot|m|boulots||bu.lo|trabajo m,curro m|job,work
bourse|f|bourses||buʁs|beca f,bolsa f|scholarship,stock exchange,purse,stock market
boussole|f|boussoles||bu.sɔl|brújula f|compass
bout|m|bouts||bu|extremo m,final m,trozo m|end,tip,bit
bouteille|f|bouteilles||bu.tɛj|botella f|bottle
boutique|f|boutiques||bu.tik|tienda f|shop,boutique,store
bouton|m|boutons||bu.tɔ̃|botón m,grano m|button,pimple
bracelet|m|bracelets||bʁas.lɛ|pulsera f,brazalete m|bracelet
branche|f|branches||bʁɑ̃ʃ|rama f|branch
brancher|v|||bʁɑ̃.ʃe|enchufar,conectar|plug in,connect
bras|m|bras||bʁa|brazo m|arm
brave|a|braves|brave|bʁav|valiente,bueno|brave,good,decent
bravo|i|||bʁa.vo|bravo|well done,bravo
brebis|f|brebis||bʁə.bi|oveja f|ewe
bref|a|brefs|brève|bʁɛf|breve|brief,short
bref|d|||bʁɛf|en resumen|in short
brésilien|a|brésiliens|brésilienne|bʁe.zi.ljɛ̃|brasileño|Brazilian
bricoler|v|||bʁi.kɔ.le|hacer bricolaje|do DIY,tinker
brigade|f|brigades||bʁi.ɡad|brigada f|squad,brigade
brillant|a|brillants|brillante|bʁi.jɑ̃|brillante|brilliant,shiny,bright
briller|v|||bʁi.je|brillar|shine
brise|f|brises||bʁiz|brisa f|breeze
briser|v|||bʁi.ze|romper,quebrar|break,shatter
britannique|a|britanniques|britannique|bʁi.ta.nik|británico|British
brochure|f|brochures||bʁɔ.ʃyʁ|folleto m|brochure,leaflet
bronzer|v|||bʁɔ̃.ze|broncearse,ponerse moreno|tan,get a tan
brosse|f|brosses||bʁɔs|cepillo m|brush
brosse à dents|f|brosses à dents||bʁɔ.s‿a dɑ̃|cepillo de dientes m|toothbrush
brouillard|m|brouillards||bʁu.jaʁ|niebla f|fog
bruit|m|bruits||bʁɥi|ruido m|noise,sound
brûlant|a|brûlants|brûlante|bʁy.lɑ̃|ardiente,muy caliente|burning hot
brûler|v|||bʁy.le|quemar,quemarse|burn
brun|a|bruns|brune|bʁœ̃|moreno,castaño|brown,dark-haired
bruyant|a|bruyants|bruyante|bʁɥi.jɑ̃|ruidoso|noisy,loud
budget|m|budgets||byd.ʒɛ|presupuesto m|budget
bulletin|m|bulletins||byl.tɛ̃|boletín m|report card,bulletin
bureau|m|bureaux||by.ʁo|oficina f,despacho m,escritorio m|office,desk
bus|m|bus||bys|autobús m,bus m|bus
business|m|business||biz.nɛs|negocio m|business
but|m|buts||byt|gol m,meta f,objetivo m|goal,aim
c’est-à-dire|d|||s‿ɛ.t‿a.diʁ|es decir|that is,that is to say
ça|r|||sa|eso,esto|that,this,it
cabane|f|cabanes||ka.ban|cabaña f|hut,cabin
cabine|f|cabines||ka.bin|cabina f,camarote m|cabin,booth
cabine d’essayage|f|cabines d’essayage||ka.bin d‿e.sɛ.jaʒ|probador m|fitting room,changing room
cabinet|m|cabinets||ka.bi.nɛ|consulta f,bufete m,despacho m|office,practice,cabinet
câble|m|câbles||kabl|cable m|cable
cache|f|caches||kaʃ|escondite m|hiding place
cacher|v|||ka.ʃe|esconder,ocultar|hide
cadavre|m|cadavres||ka.dɑvʁ|cadáver m|corpse,dead body
cadeau|m|cadeaux||ka.do|regalo m|present,gift
cadet|a|cadets|cadette|ka.dɛ|menor|younger,youngest
cadre|m|cadres||kadʁ|marco m,ejecutivo m|frame,setting,executive
café|m|cafés||ka.fe|café m,cafetería f|coffee,café
cage|f|cages||kaʒ|jaula f|cage
cahier|m|cahiers||ka.je|cuaderno m|notebook,exercise book
caisse|f|caisses||kɛs|caja f|cash register,checkout,crate
caissier|m|caissiers|caissière|kɛ.sje|cajero m|cashier
caissière|f|caissières|caissier|kɛ.sjɛʁ|cajera f|cashier
calculatrice|f|calculatrices||kal.ky.la.tʁis|calculadora f|calculator
calendrier|m|calendriers||ka.lɑ̃.dʁi.je|calendario m|calendar
câlin|m|câlins||kɑ.lɛ̃|mimo m,abrazo m|hug,cuddle
calme|a|calmes|calme|kalm|tranquilo|calm,quiet
calme|m|||kalm|calma f|calm,quiet
calmer|v|||kal.me|calmar|calm,calm down,soothe
camarade|mf|camarades||ka.ma.ʁad|compañero m,camarada mf|comrade,classmate,friend
caméra|f|caméras||ka.me.ʁɑ|cámara f|movie camera,camera
camion|m|camions||ka.mjɔ̃|camión m|truck,lorry
camp|m|camps||kɑ̃|campamento m,campo m|camp,side
campagne|f|campagnes||kɑ̃.paɲ|campo m,campaña f|countryside,campaign
camper|v|||kɑ̃.pe|acampar|camp
camping|m|campings||kɑ̃.piŋ(ɡ)|camping m|campsite,camping
campus|m|campus||kɑ̃.pys|campus m|campus
canadien|a|canadiens|canadienne|ka.na.djɛ̃|canadiense|Canadian
canal|m|canaux||ka.nal|canal m|canal,channel
canapé|m|canapés||ka.na.pe|sofá m,canapé m|couch,sofa
canard|m|canards|cane|ka.naʁ|pato m|duck
cancer|m|cancers||kɑ̃.sɛʁ|cáncer m|cancer
candidat|m|candidats|candidate|kɑ̃.di.da|candidato m|candidate,applicant
candidate|f|candidates|candidat|kɑ̃.di.dat|candidata f|candidate,applicant
cane|f|canes|canard|kan|pata f|female duck
canicule|f|canicules||ka.ni.kyl|ola de calor f|heatwave
canon|m|canons||ka.nɔ̃|cañón m|cannon
cantine|f|cantines||kɑ̃.tin|comedor escolar m,cantina f|cafeteria,canteen
cap|m|caps||kap|cabo m,rumbo m|cape,course
capable|a|capables|capable|ka.pabl|capaz|capable,able
capacité|f|capacités||ka.pa.si.te|capacidad f|ability,capacity
capitaine|m|capitaines||ka.pi.tɛn|capitán m|captain
capitale|f|capitales||ka.pi.tal|capital f|capital
caporal|m|caporaux||ka.pɔ.ʁal|cabo m|corporal
car|c|||kaʁ|porque,pues|because
car|m|cars||kaʁ|autocar m|coach,bus
caractère|m|caractères||ka.ʁak.tɛʁ|carácter m|character,nature
carafe|f|carafes||ka.ʁaf|jarra f|carafe,pitcher
carburant|m|carburants||kaʁ.by.ʁɑ̃|combustible m,carburante m|fuel
cardiaque|a|cardiaques|cardiaque|kaʁ.djak|cardíaco|cardiac,heart
carotte|f|carottes||ka.ʁɔt|zanahoria f|carrot
carré|a|carrés|carrée|ka.ʁe|cuadrado|square
carré|m|carrés||ka.ʁe|cuadrado m|square
carrefour|m|carrefours||kaʁ.fuʁ|cruce m|crossroads,intersection
carrément|d|||ka.ʁe.mɑ̃|totalmente,directamente|completely,downright
carrière|f|carrières||ka.ʁjɛʁ|carrera f,cantera f|career,quarry
cartable|m|cartables||kaʁ.tabl|cartera f,mochila f|schoolbag
carte|f|cartes||kaʁt|tarjeta f,mapa m,carta f|card,map,menu
carte d’embarquement|f|cartes d’embarquement||kaʁ.tə d‿ɑ̃.baʁ.kə.mɑ̃|tarjeta de embarque f|boarding pass
carte de crédit|f|cartes de crédit||kaʁt də kʁe.di|tarjeta de crédito f|credit card
carte postale|f|cartes postales||kaʁt pɔs.tal|postal f|postcard
cas|m|cas||kɑ|caso m|case
cascade|f|cascades||kas.kad|cascada f|waterfall
casier|m|casiers||kɑ.zje|taquilla f,casillero m|locker,rack
casino|m|casinos||ka.zi.no|casino m|casino
casque|m|casques||kask|casco m,auriculares mp|helmet,headphones
casquette|f|casquettes||kas.kɛt|gorra f|cap
casser|v|||ka.se|romper|break
casserole|f|casseroles||ka.sʁɔl|cacerola f,cazo m,olla f|saucepan,pan
cassette|f|cassettes||ka.sɛt|casete m,cinta f|cassette,tape
catastrophe|f|catastrophes||ka.ta.stʁɔf|catástrofe f|disaster,catastrophe
cathédrale|f|cathédrales||ka.te.dʁal|catedral f|cathedral
catholique|a|catholiques|catholique|ka.tɔ.lik|católico|Catholic
cauchemar|m|cauchemars||koʃ.maʁ|pesadilla f|nightmare
cause|f|causes||koz|causa f|cause
causer|v|||ko.ze|causar,charlar|cause,chat
caution|f|cautions||ko.sjɔ̃|fianza f,aval m|deposit,security deposit
cave|f|caves||kav|sótano m,bodega f|cellar,basement
ce|t|||sə|este,ese|this,that
ce matin|d|||sə ma.tɛ̃|esta mañana|this morning
ce soir|d|||sə swaʁ|esta noche,esta tarde|tonight,this evening
ceci|r|||sə.si|esto|this
ceinture|f|ceintures||sɛ̃.tyʁ|cinturón m,cintura f|belt,waist
ceinture de sécurité|f|ceintures de sécurité||sɛ̃.tyʁ də se.ky.ʁi.te|cinturón de seguridad m|seat belt
cela|r|||sə.la|eso,esto|that,this,it
célèbre|a|célèbres|célèbre|se.lɛbʁ|famoso,célebre|famous
célébrer|v|||se.le.bʁe|celebrar|celebrate
célibataire|a|célibataires|célibataire|se.li.ba.tɛʁ|soltero|single
célibataire|mf|célibataires||se.li.ba.tɛʁ|soltero m|bachelor,single person
celle|r||celui|sɛl|la,aquella|the one
celle-ci|r||celui-ci|sɛl.si|esta|this one
celle-là|r||celui-là|sɛl.la|esa,aquella|that one
celles|r||ceux|sɛl|las,aquellas|the ones,those
cellule|f|cellules||se.lyl|célula f,celda f|cell
celui|r||celle|sə.lɥi|el,aquel|the one
celui-ci|r||celle-ci|sə.lɥi.si|este|this one
celui-là|r||celle-là|sə.lɥi.la|ese,aquel|that one
cendre|f|cendres||sɑ̃dʁ|ceniza f|ash
censé|a|censés|censée|sɑ̃.se|supuesto|supposed
censure|f|||sɑ̃.syʁ|censura f|censorship
cent|n|||sɑ̃|cien,ciento|hundred
centaine|f|centaines||sɑ̃.tɛn|centenar m,centena f|hundred,about a hundred
central|a|centraux|centrale|sɑ̃.tʁal|central|central
centrale|f|centrales||sɑ̃.tʁal|central f|power plant
centre|m|centres||sɑ̃tʁ|centro m|center
centre commercial|m|centres commerciaux||sɑ̃.tʁə kɔ.mɛʁ.sjal|centro comercial m|shopping mall,shopping center
centre-ville|m|centres-villes||sɑ̃.tʁə.vil|centro m,centro de la ciudad m|downtown,city center
cependant|d|||sə.pɑ̃.dɑ̃|sin embargo|however
cercle|m|cercles||sɛʁkl|círculo m|circle
cercueil|m|cercueils||sɛʁ.kœj|ataúd m|coffin
céréale|f|céréales||se.ʁe.al|cereal m|cereal
céréales|fp|||se.ʁe.al|cereales mp|cereal
cérémonie|f|cérémonies||se.ʁe.mɔ.ni|ceremonia f|ceremony
cerf|m|cerfs|biche|sɛʁ|ciervo m|deer,stag
cerise|f|cerises||sə.ʁiz|cereza f|cherry
certain|a|certains|certaine|sɛʁ.tɛ̃|cierto,seguro|certain,sure,some
certainement|d|||sɛʁ.tɛn.mɑ̃|seguramente,ciertamente|certainly,probably
certes|d|||sɛʁt|desde luego,ciertamente|certainly,admittedly
cerveau|m|cerveaux||sɛʁ.vo|cerebro m|brain
ces|t|||se|estos,esos|these,those
cesser|v|||se.se|cesar,dejar de|cease,stop
cet|t|||sɛt|este,ese|this,that
cette|t|||sɛt|esta,esa|this,that
ceux|r||celles|sø|los,aquellos|those,the ones
chacun|r||chacune|ʃa.kœ̃|cada uno|each,everyone
chacune|r||chacun|ʃa.kyn|cada una|each,each one
chagrin|m|chagrins||ʃa.ɡʁɛ̃|pena f,tristeza f|grief,sorrow
chaîne|f|chaînes||ʃɛn|cadena f,canal m|chain,channel
chair|f|chairs||ʃɛʁ|carne f|flesh
chaise|f|chaises||ʃɛz|silla f|chair
chaleur|f|||ʃa.lœʁ|calor m|heat,warmth
chambre|f|chambres||ʃɑ̃bʁ|habitación f,cuarto m,dormitorio m|bedroom,room
chambre à coucher|f|chambres à coucher||ʃɑ̃.bʁ‿a ku.ʃe|dormitorio m|bedroom
chambre double|f|chambres doubles||ʃɑ̃bʁ dubl|habitación doble f|double room
chameau|m|chameaux||ʃa.mo|camello m|camel
champ|m|champs||ʃɑ̃|campo m|field
champagne|m|||ʃɑ̃.paɲ|champán m|champagne
champignon|m|champignons||ʃɑ̃.pi.ɲɔ̃|seta f,champiñón m,hongo m|mushroom
champion|m|champions|championne|ʃɑ̃.pjɔ̃|campeón m|champion
championne|f|championnes|champion|ʃɑ̃.pjɔn|campeona f|champion
chance|f|chances||ʃɑ̃s|suerte f,oportunidad f|luck,chance
chanceux|a|chanceux|chanceuse|ʃɑ̃.sø|afortunado|lucky
chandelier|m|chandeliers||ʃɑ̃.də.lje|candelabro m,candelero m|candlestick
changement|m|changements||ʃɑ̃.ʒə.mɑ̃|cambio m|change
changement climatique|m|||ʃɑ̃ʒ.mɑ̃ kli.ma.tik|cambio climático m|climate change
changer|v|||ʃɑ̃.ʒe|cambiar|change
chanson|f|chansons||ʃɑ̃.sɔ̃|canción f|song
chant|m|chants||ʃɑ̃|canto m|singing,song
chanter|v|||ʃɑ̃.te|cantar|sing
chanteur|m|chanteurs|chanteuse|ʃɑ̃.tœʁ|cantante m|singer
chanteuse|f|chanteuses|chanteur|ʃɑ̃.tøz|cantante f|singer
chaos|m|||ka.o|caos m|chaos
chapeau|m|chapeaux||ʃa.po|sombrero m|hat
chapitre|m|chapitres||ʃa.pitʁ|capítulo m|chapter
chaque|t|||ʃak|cada|each,every
charbon|m|charbons||ʃaʁ.bɔ̃|carbón m|coal
charge|f|charges||ʃaʁʒ|carga f|load,burden,charge
charger|v|||ʃaʁ.ʒe|cargar,encargar|load,charge
chargeur|m|chargeurs||ʃaʁ.ʒœʁ|cargador m|charger
chariot|m|chariots||ʃa.ʁjo|carro m,carrito m|cart,trolley
charité|f|charités||ʃa.ʁi.te|caridad f|charity
charmant|a|charmants|charmante|ʃaʁ.mɑ̃|encantador|charming
charme|m|charmes||ʃaʁm|encanto m|charm
chasse|f|chasses||ʃas|caza f|hunting,hunt
chasser|v|||ʃa.se|cazar,echar|hunt,chase away
chasseur|m|chasseurs|chasseuse|ʃa.sœʁ|cazador m|hunter
chasseuse|f|chasseuses|chasseur|ʃa.søz|cazadora f|hunter
chat|m|chats|chatte|ʃa|gato m|cat
château|m|châteaux||ʃɑ.to|castillo m|castle
chaton|m|chatons||ʃa.tɔ̃|gatito m|kitten
chatte|f|chattes|chat|ʃat|gata f|cat,female cat
chaud|a|chauds|chaude|ʃo|caliente,cálido|hot,warm
chauffage|m|||ʃo.faʒ|calefacción f|heating
chauffer|v|||ʃo.fe|calentar|heat,heat up
chauffeur|m|chauffeurs|chauffeuse,(chauffeure)|ʃo.fœʁ|chófer m,conductor m|driver
chauffeuse|f|chauffeuses|chauffeur|ʃo.føz|conductora f,chófer m|driver
chaussette|f|chaussettes||ʃo.sɛt|calcetín m|sock
chaussure|f|chaussures||ʃo.syʁ|zapato m|shoe
chauve|a|chauves|chauve|ʃov|calvo|bald
chef|m|chefs|cheffe,(chef)|ʃɛf|jefe m,chef m|boss,chief,chef
chef d’orchestre|m|chefs d’orchestre||ʃɛf d‿ɔʁ.kɛstʁ|director de orquesta m|conductor
chef-d’œuvre|m|chefs-d’œuvre||ʃɛ.d‿œvʁ|obra maestra f|masterpiece
cheffe|f|cheffes|chef|ʃɛf|jefa f,chef f|boss,chief,chef
chemin|m|chemins||ʃə.mɛ̃|camino m|path,way
cheminée|f|cheminées||ʃə.mi.ne|chimenea f|fireplace,chimney
chemise|f|chemises||ʃə.miz|camisa f|shirt
chemisier|m|chemisiers||ʃə.mi.zje|blusa f|blouse
chèque|m|chèques||ʃɛk|cheque m|check,cheque
cher|a|chers|chère|ʃɛʁ|caro,querido|expensive,dear
chercher|v|||ʃɛʁ.ʃe|buscar|look for,search
chercheur|m|chercheurs|chercheuse|ʃɛʁ.ʃœʁ|investigador m|researcher
chercheuse|f|chercheuses|chercheur|ʃɛʁ.ʃøz|investigadora f|researcher
chéri|m|chéris|chérie|ʃe.ʁi|cariño m,querido m|darling,honey
chérie|f|chéries|chéri|ʃe.ʁi|cariño m,querida f|darling,honey
cheval|m|chevaux|jument|ʃə.val|caballo m|horse
chevalier|m|chevaliers||ʃ(ə.)va.lje|caballero m|knight
cheveu|m|cheveux||ʃə.vø|pelo m,cabello m|hair
cheveux|mp|||ʃə.vø|pelo m,cabello m|hair
cheville|f|chevilles||ʃə.vij|tobillo m|ankle
chèvre|f|chèvres||ʃɛvʁ|cabra f|goat
chez|p|||ʃe|en casa de|at,at the home of
chien|m|chiens|chienne|ʃjɛ̃|perro m|dog
chienne|f|chiennes|chien|ʃjɛn|perra f|female dog,bitch
chier|v|||ʃje|cagar|shit
chiffre|m|chiffres||ʃifʁ|cifra f,número m|figure,digit,number
chimie|f|||ʃi.mi|química f|chemistry
chinois|a|chinois|chinoise|ʃi.nwa|chino|Chinese
chinois|m|||ʃi.nwa|chino m|Chinese
chiot|m|chiots||ʃjo|cachorro m|puppy
chirurgie|f|||ʃi.ʁyʁ.ʒi|cirugía f|surgery
chirurgien|m|chirurgiens|chirurgienne|ʃi.ʁyʁ.ʒjɛ̃|cirujano m|surgeon
chirurgienne|f|chirurgiennes|chirurgien|ʃi.ʁyʁ.ʒjɛn|cirujana f|surgeon
choc|m|chocs||ʃɔk|choque m,impacto m|shock,impact
chocolat|m|chocolats||ʃɔ.kɔ.la|chocolate m|chocolate
chœur|m|chœurs||kœʁ|coro m|choir,chorus
choisir|v|||ʃwa.ziʁ|elegir,escoger|choose,pick
choix|m|choix||ʃwa|elección f,opción f|choice
chômage|m|||ʃo.maʒ|desempleo m,paro m|unemployment
chômeur|m|chômeurs|chômeuse|ʃo.mœʁ|parado m,desempleado m|unemployed person
chômeuse|f|chômeuses|chômeur|ʃo.møz|parada f,desempleada f|unemployed person
chorale|f|chorales||kɔ.ʁal|coro m|choir
chose|f|choses||ʃoz|cosa f|thing
chou|m|choux||ʃu|col f,repollo m|cabbage
chouette|a|chouettes|chouette|ʃwɛt|genial,majo|great,nice
chouette|f|chouettes||ʃwɛt|lechuza f,búho m|owl
chrétien|a|chrétiens|chrétienne|kʁe.tjɛ̃|cristiano|Christian
chuchoter|v|||ʃy.ʃɔ.te|susurrar|whisper
chut|i|||ʃyt|chist,silencio|shh
chute|f|chutes||ʃyt|caída f|fall,drop
cible|f|cibles||sibl|blanco m,objetivo m|target
cicatrice|f|cicatrices||si.ka.tʁis|cicatriz f|scar
ciel|m|cieux,(ciels)||sjɛl|cielo m|sky,heaven
cigare|m|cigares||si.ɡaʁ|puro m,cigarro m|cigar
cigarette|f|cigarettes||si.ɡa.ʁɛt|cigarrillo m|cigarette
cil|m|cils||sil|pestaña f|eyelash
cimetière|m|cimetières||sim.tjɛʁ|cementerio m|cemetery,graveyard
cinéma|m|cinémas||si.ne.ma|cine m|movie theater,cinema
cinglé|a|cinglés|cinglée|sɛ̃.ɡle|chiflado,loco|crazy,nuts
cinq|n|||sɛ̃k|cinco|five
cinquante|n|||sɛ̃.kɑ̃t|cincuenta|fifty
cinquième|a|cinquièmes|cinquième|sɛ̃.kjɛm|quinto|fifth
cintre|m|cintres||sɛ̃tʁ|percha f|hanger,coat hanger
circonstance|f|circonstances||siʁ.kɔ̃s.tɑ̃s|circunstancia f|circumstance
circulation|f|||siʁ.ky.la.sjɔ̃|tráfico m,circulación f|traffic,circulation
circuler|v|||siʁ.ky.le|circular|circulate,run,move along
cirque|m|cirques||siʁk|circo m|circus
ciseaux|mp|||si.zo|tijeras fp|scissors
cité|f|cités||si.te|ciudad f,barrio m|city,housing estate
citoyen|m|citoyens|citoyenne|si.twa.jɛ̃|ciudadano m|citizen
citoyenne|f|citoyennes|citoyen|si.twa.jɛn|ciudadana f|citizen
citron|m|citrons||si.tʁɔ̃|limón m|lemon
citrouille|f|citrouilles||si.tʁuj|calabaza f|pumpkin
civil|a|civils|civile|si.vil|civil|civil,civilian
civil|m|civils|civile|si.vil|civil m|civilian
civile|f|civiles|civil|si.vil|civil f|civilian
clair|a|clairs|claire|klɛʁ|claro|clear,light,bright
clairement|d|||klɛʁ.mɑ̃|claramente|clearly
classe|f|classes||klɑs|clase f|class,classroom
classeur|m|classeurs||kla.sœʁ|archivador m,carpeta f|binder,folder
classique|a|classiques|classique|kla.sik|clásico|classic,classical
clavier|m|claviers||kla.vje|teclado m|keyboard
clé|f|clés||kle|llave f,clave f|key,wrench
clef|f|clefs||kle|llave f,clave f|key
client|m|clients|cliente|kli.jɑ̃|cliente m|customer,client
cliente|f|clientes|client|kli.jɑ̃t|clienta f|customer,client
climat|m|climats||kli.mɑ|clima m|climate
clinique|f|cliniques||kli.nik|clínica f|clinic
cliquer|v|||kli.ke|hacer clic|click
cloche|f|cloches||klɔʃ|campana f|bell
clou|m|clous||klu|clavo m|nail
clown|m|clowns||klun|payaso m|clown
club|m|clubs||klœb|club m|club
coach|mf|coachs,(coaches)||kotʃ|entrenador m|coach
cocaïne|f|||kɔ.ka.in|cocaína f|cocaine
coccinelle|f|coccinelles||kɔk.si.nɛl|mariquita f|ladybug,ladybird
cochon|m|cochons||kɔ.ʃɔ̃|cerdo m|pig
code|m|codes||kɔd|código m|code
cœur|m|cœurs||kœʁ|corazón m|heart
coffre|m|coffres||kɔfʁ|maletero m,cofre m,caja fuerte f|trunk,chest,safe
coiffer|v|||kwa.fe|peinar|do someone’s hair
coiffeur|m|coiffeurs|coiffeuse|kwa.fœʁ|peluquero m|hairdresser
coiffeuse|f|coiffeuses|coiffeur|kwa.føz|peluquera f|hairdresser
coin|m|coins||kwɛ̃|rincón m,esquina f|corner,spot
coincé|a|coincés|coincée|kwɛ̃.se|atascado|stuck
coïncidence|f|coïncidences||kɔ.ɛ̃.si.dɑ̃s|coincidencia f,casualidad f|coincidence
colère|f|||kɔ.lɛʁ|ira f,enfado m,cólera f|anger
colis|m|colis||kɔ.li|paquete m|parcel,package
collant|m|collants||kɔ.lɑ̃|medias fp,pantis mp|tights
collant|a|collants|collante|kɔ.lɑ̃|pegajoso,ajustado|sticky,tight
colle|f|colles||kɔl|pegamento m,cola f|glue
collection|f|collections||kɔ.lɛk.sjɔ̃|colección f|collection
collège|m|collèges||kɔ.lɛʒ|instituto m,colegio m|middle school
collégien|m|collégiens|collégienne|kɔ.le.ʒjɛ̃|estudiante de secundaria m|middle school student
collégienne|f|collégiennes|collégien|kɔ.le.ʒjɛn|estudiante de secundaria f|middle school student
collègue|mf|collègues||kɔ.lɛɡ|colega mf,compañero m|colleague,coworker
coller|v|||kɔ.le|pegar|stick,glue,paste
collier|m|colliers||kɔ.lje|collar m|necklace,collar
colline|f|collines||ko.lin|colina f|hill
colonel|m|colonels||kɔ.lɔ.nɛl|coronel m|colonel
colonne|f|colonnes||kɔ.lɔn|columna f|column
coma|m|||kɔ.ma|coma m|coma
combat|m|combats||kɔ̃.ba|combate m,pelea f|fight,combat
combattre|v|||kɔ̃.batʁ|combatir,luchar contra|fight
combien|d|||kɔ̃.bjɛ̃|cuánto|how much,how many
combien de|t|||kɔ̃.bjɛ̃ də|cuánto,cuántos|how much,how many
combinaison|f|combinaisons||kɔ̃.bi.nɛ.zɔ̃|combinación f,mono m|combination,jumpsuit
comédie|f|comédies||kɔ.me.di|comedia f|comedy
comédien|m|comédiens|comédienne|kɔ.me.djɛ̃|actor m,comediante m|actor
comédienne|f|comédiennes|comédien|kɔ.me.djɛn|actriz f,comedianta f|actress
comité|m|comités||kɔ.mi.te|comité m|committee
commandant|m|commandants||kɔ.mɑ̃.dɑ̃|comandante m|commander,major
commande|f|commandes||kɔ.mɑ̃d|pedido m,mando m|order,control
commandement|m|commandements||kɔ.mɑ̃d.mɑ̃|mando m,mandamiento m|command,commandment
commander|v|||kɔ.mɑ̃.de|pedir,mandar,encargar|order,command
comme|c|||kɔm|como|like,as
commencer|v|||kɔ.mɑ̃.se|empezar,comenzar|start,begin
comment|d|||kɔ.mɑ̃|cómo|how
commentaire|m|commentaires||kɔ.mɑ̃.tɛʁ|comentario m|comment
commerce|m|commerces||kɔ.mɛʁs|comercio m,tienda f|trade,business,shop
commercial|a|commerciaux|commerciale|kɔ.mɛʁ.sjal|comercial|commercial
commissaire|mf|commissaires||kɔ.mi.sɛʁ|comisario m|commissioner,superintendent
commissariat|m|commissariats||kɔ.mi.sa.ʁja|comisaría f|police station
commission|f|commissions||kɔ.mi.sjɔ̃|comisión f|commission,committee
commode|f|commodes||kɔ.mɔd|cómoda f|chest of drawers
commode|a|commodes|commode|kɔ.mɔd|cómodo,práctico|convenient,handy
commun|a|communs|commune|kɔ.mœ̃|común|common,shared
communauté|f|communautés||kɔ.my.no.te|comunidad f|community
communication|f|communications||kɔ.my.ni.ka.sjɔ̃|comunicación f|communication
communiquer|v|||kɔ.my.ni.ke|comunicar,comunicarse|communicate
compagnie|f|compagnies||kɔ̃.pa.ɲi|compañía f|company
comparer|v|||kɔ̃.pa.ʁe|comparar|compare
compassion|f|||kɔ̃.pɑ.sjɔ̃|compasión f|compassion
compatissant|a|compatissants|compatissante|kɔ̃.pa.ti.sɑ̃|compasivo|compassionate,sympathetic
compétition|f|compétitions||kɔ̃.pe.ti.sjɔ̃|competición f|competition
complet|a|complets|complète|kɔ̃.plɛ|completo,lleno|complete,full
complètement|d|||kɔ̃.plɛt.mɑ̃|completamente|completely
compléter|v|||kɔ̃.ple.te|completar|complete
complexe|a|complexes|complexe|kɔ̃.plɛks|complejo|complex
complexe|m|complexes||kɔ̃.plɛks|complejo m|complex
complice|mf|complices||kɔ̃.plis|cómplice mf|accomplice
compliment|m|compliments||kɔ̃.pli.mɑ̃|cumplido m|compliment
compliqué|a|compliqués|compliquée|kɔ̃.pli.ke|complicado|complicated
comportement|m|comportements||kɔ̃.pɔʁ.tə.mɑ̃|comportamiento m|behavior,behaviour
composer|v|||kɔ̃.po.ze|componer|compose,make up
compréhensif|a|compréhensifs|compréhensive|kɔ̃.pʁe.ɑ̃.sif|comprensivo|understanding
comprendre|v|||kɔ̃.pʁɑ̃dʁ|comprender,entender|understand,include
comprimé|m|comprimés||kɔ̃.pʁi.me|comprimido m,pastilla f|tablet,pill
compromis|m|compromis||kɔ̃.pʁɔ.mi|acuerdo m,compromiso m|compromise
comptable|mf|comptables||kɔ̃.tabl|contable mf|accountant
compte|m|comptes||kɔ̃t|cuenta f|account,count
compte bancaire|m|comptes bancaires||kɔ̃t bɑ̃.kɛʁ|cuenta bancaria f|bank account
compter|v|||kɔ̃.te|contar|count,matter
con|m|cons|conne|kɔ̃|imbécil m,gilipollas m|idiot,asshole
concentrer|v|||kɔ̃.sɑ̃.tʁe|concentrar|concentrate,focus
concernant|p|||kɔ̃.sɛʁ.nɑ̃|respecto a,sobre|concerning,regarding
concert|m|concerts||kɔ̃.sɛʁ|concierto m|concert
conclure|v|||kɔ̃.klyʁ|concluir|conclude
conclusion|f|conclusions||kɔ̃.kly.zjɔ̃|conclusión f|conclusion
concombre|m|concombres||kɔ̃.kɔ̃bʁ|pepino m|cucumber
concours|m|concours||kɔ̃.kuʁ|concurso m,oposición f|competition,contest
concurrence|f|concurrences||kɔ̃.ky.ʁɑ̃s|competencia f|competition
condamnation|f|condamnations||kɔ̃.da.na.sjɔ̃|condena f|sentence,conviction
condamner|v|||kɔ̃.dɑ.ne|condenar|condemn,sentence
condition|f|conditions||kɔ̃.di.sjɔ̃|condición f|condition
condoléances|fp|||kɔ̃.dɔ.le.ɑ̃s|condolencias fp,pésame m|condolences
conducteur|m|conducteurs|conductrice|kɔ̃.dyk.tœʁ|conductor m|driver
conductrice|f|conductrices|conducteur|kɔ̃.dyk.tʁis|conductora f|driver
conduire|v|||kɔ̃.dɥiʁ|conducir,llevar|drive,lead,take
conduite|f|conduites||kɔ̃.dɥit|conducta f,conducción f|driving,behavior,conduct
conférence|f|conférences||kɔ̃.fe.ʁɑ̃s|conferencia f|conference,lecture
confiance|f|||kɔ̃.fjɑ̃s|confianza f|trust,confidence
confidence|f|confidences||kɔ̃.fi.dɑ̃s|confidencia f|secret
confier|v|||kɔ̃.fje|confiar|entrust,confide
confirmer|v|||kɔ̃.fiʁ.me|confirmar|confirm
confiture|f|confitures||kɔ̃.fi.tyʁ|mermelada f|jam
conflit|m|conflits||kɔ̃.fli|conflicto m|conflict
confondre|v|||kɔ̃.fɔ̃dʁ|confundir|confuse,mix up
confortable|a|confortables|confortable|kɔ̃.fɔʁ.tabl|cómodo|comfortable
confus|a|confus|confuse|kɔ̃.fy|confuso,avergonzado|confused,embarrassed
congé|m|congés||kɔ̃.ʒe|día libre m,permiso m|day off,leave,holiday
congélateur|m|congélateurs||kɔ̃.ʒe.la.tœʁ|congelador m|freezer
congrès|m|congrès||kɔ̃.ɡʁɛ|congreso m|congress,conference
connaissance|f|connaissances||kɔ.nɛ.sɑ̃s|conocimiento m,conocido m|knowledge,acquaintance
connaître|v|||kɔ.nɛtʁ|conocer|know
connard|m|connards|connasse|kɔ.naʁ|cabrón m,gilipollas m|asshole,jerk
connasse|f|connasses|connard|kɔ.nas|gilipollas f,zorra f|bitch
conne|f|connes|con|kɔn|gilipollas f,imbécil f|idiot,bitch
connerie|f|conneries||kɔn.ʁi|gilipollez f,tontería f|bullshit,stupid thing
connexion|f|connexions||kɔ.nɛk.sjɔ̃|conexión f|connection,login
connu|a|connus|connue|kɔ.ny|conocido|known,well-known
conscience|f|consciences||kɔ̃.sjɑ̃s|conciencia f|conscience,consciousness,awareness
conscient|a|conscients|consciente|kɔ̃.sjɑ̃|consciente|aware,conscious
conseil|m|conseils||kɔ̃.sɛj|consejo m|advice,council
conseiller|v|||kɔ̃.sɛ.je|aconsejar,recomendar|advise,recommend
conseiller|m|conseillers|conseillère|kɔ̃.sɛ.je|consejero m,asesor m|adviser,counselor
conseillère|f|conseillères|conseiller|kɔ̃.sɛ.jɛʁ|consejera f,asesora f|adviser,counselor
conséquence|f|conséquences||kɔ̃.se.kɑ̃s|consecuencia f|consequence
conservateur|m|conservateurs||kɔ̃.sɛʁ.va.tœʁ|conservante m|preservative
conserver|v|||kɔ̃.sɛʁ.ve|conservar|keep,preserve
considérer|v|||kɔ̃.si.de.ʁe|considerar|consider
consommation|f|consommations||kɔ̃.sɔ.ma.sjɔ̃|consumo m,consumición f|consumption,drink
constamment|d|||kɔ̃s.ta.mɑ̃|constantemente|constantly
constater|v|||kɔ̃s.ta.te|constatar,comprobar|notice,observe
constipé|a|constipés|constipée|kɔ̃s.ti.pe|estreñido|constipated
construction|f|constructions||kɔ̃s.tʁyk.sjɔ̃|construcción f|construction,building
construire|v|||kɔ̃s.tʁɥiʁ|construir|build,construct
contact|m|contacts||kɔ̃.takt|contacto m|contact
contacter|v|||kɔ̃.tak.te|contactar,ponerse en contacto con|contact
conte|m|contes||kɔ̃t|cuento m|tale,story
contenir|v|||kɔ̃t.niʁ|contener|contain
content|a|contents|contente|kɔ̃.tɑ̃|contento|happy,glad,pleased
contester|v|||kɔ̃.tɛs.te|cuestionar,impugnar|dispute,challenge
continuer|v|||kɔ̃.ti.nɥe|continuar,seguir|continue,go on
contraire|m|contraires||kɔ̃.tʁɛʁ|contrario m|opposite,contrary
contrairement|d|||kɔ̃.tʁɛʁ.mɑ̃|contrariamente|contrary,unlike
contrat|m|contrats||kɔ̃.tʁa|contrato m|contract
contre|p|||kɔ̃tʁ|contra|against
contrôle|m|contrôles||kɔ̃.tʁol|control m|control,check,test
contrôler|v|||kɔ̃.tʁo.le|controlar,comprobar|control,check
convaincre|v|||kɔ̃.vɛ̃kʁ|convencer|convince
convaincu|a|convaincus|convaincue|kɔ̃.vɛ̃.ky|convencido|convinced
convenir|v|||kɔ̃v.niʁ|convenir|suit,agree
conversation|f|conversations||kɔ̃.vɛʁ.sa.sjɔ̃|conversación f|conversation
cool|a|cool|cool|kul|genial,guay|cool
coordonnées|fp|||kɔ.ɔʁ.dɔ.ne|datos de contacto mp,coordenadas fp|contact details,coordinates
copain|m|copains|copine|kɔ.pɛ̃|amigo m,novio m|friend,boyfriend
copie|f|copies||kɔ.pi|copia f|copy,paper
copier|v|||kɔ.pje|copiar|copy
copine|f|copines|copain|kɔ.pin|amiga f,novia f|girlfriend,friend
coq|m|coqs|poule|kɔk|gallo m|rooster
coquillage|m|coquillages||kɔ.ki.jaʒ|concha f|seashell,shell
corde|f|cordes||kɔʁd|cuerda f|rope,string
cordial|a|cordiaux|cordiale|kɔʁ.djal|cordial|cordial,friendly
corps|m|corps||kɔʁ|cuerpo m|body
correct|a|corrects|correcte|kɔ.ʁɛkt|correcto|correct,right
correctement|d|||kɔ.ʁɛk.tə.mɑ̃|correctamente|correctly,properly
corriger|v|||kɔ.ʁi.ʒe|corregir|correct
costume|m|costumes||kɔs.tym|traje m,disfraz m|suit,costume
côte|f|côtes||kot|costa f,costilla f,cuesta f|coast,rib,hill
côté|m|côtés||ko.te|lado m|side
coton|m|||kɔ.tɔ̃|algodón m|cotton
cou|m|cous||ku|cuello m|neck
couche|f|couches||kuʃ|capa f,pañal m|layer,diaper,nappy
coucher|v|||ku.ʃe|acostar,acostarse|put to bed,go to bed
coucou|i|||ku.ku|hola,cucú|hi
coucou|m|coucous||ku.ku|cuco m|cuckoo
coude|m|coudes||kud|codo m|elbow
coudre|v|||kudʁ|coser|sew
couler|v|||ku.le|fluir,hundirse,correr|flow,sink,run
couleur|f|couleurs||ku.lœʁ|color m|color
couloir|m|couloirs||ku.lwaʁ|pasillo m|corridor,hallway,aisle
coup|m|coups||ku|golpe m|blow,hit,knock,shot
coupable|a|coupables|coupable|ku.pabl|culpable|guilty
coupable|mf|coupables||ku.pabl|culpable mf|culprit
coupe|f|coupes||kup|copa f,corte m|cup,cut
couper|v|||ku.pe|cortar|cut
couple|m|couples||kupl|pareja f|couple
cour|f|cours||kuʁ|patio m,corte f|courtyard,playground,court
courage|m|||ku.ʁaʒ|valor m,coraje m,ánimo m|courage,bravery
courageux|a|courageux|courageuse|ku.ʁa.ʒø|valiente|brave,courageous
courant|m|courants||ku.ʁɑ̃|corriente f|current
courant|a|courants|courante|ku.ʁɑ̃|corriente,común|common,current
courgette|f|courgettes||kuʁ.ʒɛt|calabacín m|zucchini,courgette
courir|v|||ku.ʁiʁ|correr|run
couronne|f|couronnes||ku.ʁɔn|corona f|crown
courriel|m|courriels||ku.ʁjɛl|correo electrónico m|email
courrier|m|courriers||ku.ʁje|correo m,correspondencia f|mail,post
cours|m|cours||kuʁ|clase f,curso m|class,lesson,course
course|f|courses||kuʁs|carrera f,recado m|race,errand
courses|fp|||kuʁs|compras fp|shopping,errands
court|a|courts|courte|kuʁ|corto|short
cousin|m|cousins|cousine|ku.zɛ̃|primo m|cousin
cousine|f|cousines|cousin|ku.zin|prima f|cousin
coussin|m|coussins||ku.sɛ̃|cojín m|cushion
couteau|m|couteaux||ku.to|cuchillo m|knife
coûter|v|||ku.te|costar|cost
couvert|m|couverts||ku.vɛʁ|cubierto m|cutlery,place setting
couvert|a|couverts|couverte|ku.vɛʁ|cubierto,nublado|covered,overcast
couverture|f|couvertures||ku.vɛʁ.tyʁ|manta f,portada f,cobertura f|blanket,cover,coverage
couvrir|v|||ku.vʁiʁ|cubrir,tapar|cover
craie|f|craies||kʁɛ|tiza f|chalk
craindre|v|||kʁɛ̃dʁ|temer|fear,be afraid of
crainte|f|craintes||kʁɛ̃t|temor m,miedo m|fear
crâne|m|crânes||kʁɑn|cráneo m|skull
cravate|f|cravates||kʁa.vat|corbata f|tie
crayon|m|crayons||kʁɛ.jɔ̃|lápiz m|pencil
crayon de couleur|m|crayons de couleur||kʁɛ.jɔ̃ də ku.lœʁ|lápiz de color m|colored pencil,coloured pencil
créatif|a|créatifs|créative|kʁe.a.tif|creativo|creative
création|f|créations||kʁe.a.sjɔ̃|creación f|creation
créature|f|créatures||kʁe.a.tyʁ|criatura f|creature
crédit|m|crédits||kʁe.di|crédito m|credit
créer|v|||kʁe.e|crear|create
crème|f|crèmes||kʁɛm|crema f,nata f|cream
crème solaire|f|crèmes solaires||kʁɛm sɔ.lɛʁ|crema solar f|sunscreen
crêpe|f|crêpes||kʁɛp|crepe f|crêpe,pancake
crétin|m|crétins|crétine|kʁe.tɛ̃|cretino m|moron,cretin
crétine|f|crétines|crétin|kʁe.tin|cretina f|moron
creuser|v|||kʁø.ze|cavar,excavar|dig
creux|a|creux|creuse|kʁø|hueco|hollow
crever|v|||kʁə.ve|pinchar,reventar,palmarla|puncture,burst,die
crevette|f|crevettes||kʁə.vɛt|gamba f,camarón m|shrimp,prawn
cri|m|cris||kʁi|grito m|cry,shout,scream
crier|v|||kʁi.je|gritar|shout,scream,yell
crime|m|crimes||kʁim|crimen m,delito m|crime
criminel|m|criminels|criminelle|kʁi.mi.nɛl|criminal m,delincuente m|criminal
criminelle|f|criminelles|criminel|kʁi.mi.nɛl|criminal f,delincuente f|criminal
crise|f|crises||kʁiz|crisis f,ataque m|crisis,attack
crise cardiaque|f|crises cardiaques||kʁiz kaʁ.djak|infarto m,ataque al corazón m|heart attack
critique|f|critiques||kʁi.tik|crítica f|criticism,review
critique|a|critiques|critique|kʁi.tik|crítico|critical
critiquer|v|||kʁi.ti.ke|criticar|criticize
crocodile|m|crocodiles||kʁɔ.kɔ.dil|cocodrilo m|crocodile
croire|v|||kʁwaʁ|creer|believe,think
croissance|f|||kʁwa.sɑ̃s|crecimiento m|growth
croissant|m|croissants||kʁwa.sɑ̃|cruasán m,creciente m|croissant,crescent
croix|f|croix||kʁwa|cruz f|cross
croûte|f|croûtes||kʁut|corteza f,costra f|crust,scab
croyance|f|croyances||kʁwa.jɑ̃s|creencia f|belief
cru|a|crus|crue|kʁy|crudo|raw
cruel|a|cruels|cruelle|kʁy.ɛl|cruel|cruel
cueillir|v|||kœ.jiʁ|coger,recoger|pick,gather
cuillère|f|cuillères||kɥi.jɛʁ|cuchara f|spoon
cuir|m|cuirs||kɥiʁ|cuero m,piel f|leather
cuire|v|||kɥiʁ|cocer,cocinar|cook,bake
cuisine|f|cuisines||kɥi.zin|cocina f|kitchen,cooking
cuisiner|v|||kɥi.zi.ne|cocinar|cook
cuisinier|m|cuisiniers|cuisinière|kɥi.zi.nje|cocinero m|cook
cuisinière|f|cuisinières|cuisinier|kɥi.zi.njɛʁ|cocinera f,cocina f|cook,stove
cul|m|culs||ky|culo m|ass
culotte|f|culottes||ky.lɔt|bragas fp,braga f|panties,underpants
culpabilité|f|||kyl.pa.bi.li.te|culpa f,culpabilidad f|guilt
cultiver|v|||kyl.ti.ve|cultivar|grow,cultivate
culture|f|cultures||kyl.tyʁ|cultura f,cultivo m|culture,crop
curieux|a|curieux|curieuse|ky.ʁjø|curioso|curious,nosy,strange
curiosité|f|curiosités||ky.ʁjɔ.zi.te|curiosidad f|curiosity
CV|m|CV||se.ve|currículum m|CV,résumé
cyclisme|m|||si.klism|ciclismo m|cycling
d’abord|d|||d‿a.bɔʁ|primero,en primer lugar|first,at first
d’accord|d|||d‿a.kɔʁ|de acuerdo,vale|OK,all right
d’ailleurs|d|||d‿a.jœʁ|además,por cierto|besides,by the way
d’un autre côté|d|||d‿œ̃.n‿o.tʁə ko.te|por otro lado|on the other hand
dame|f|dames||dam|señora f,dama f|lady
danger|m|dangers||dɑ̃.ʒe|peligro m|danger
dangereux|a|dangereux|dangereuse|dɑ̃ʒ.ʁø|peligroso|dangerous
dans|p|||dɑ̃|en,dentro de|in,inside,into
danse|f|danses||dɑ̃s|baile m,danza f|dance,dancing
danser|v|||dɑ̃.se|bailar|dance
danseur|m|danseurs|danseuse|dɑ̃.sœʁ|bailarín m|dancer
danseuse|f|danseuses|danseur|dɑ̃.søz|bailarina f|dancer
date|f|dates||dat|fecha f|date
dauphin|m|dauphins||do.fɛ̃|delfín m|dolphin
davantage|d|||da.vɑ̃.taʒ|más|more
de|p|||də|de|of,from
dé|m|dés||de|dado m|die,dice
de plus|d|||də plys|además|moreover,besides
de rien|i|||də ʁjɛ̃|de nada|you’re welcome
débarrasser|v|||de.ba.ʁa.se|quitar,despejar,librar|clear,rid
débat|m|débats||de.ba|debate m|debate
débile|a|débiles|débile|de.bil|estúpido,tonto|stupid,moronic
debout|d|||də.bu|de pie|standing,up
débrancher|v|||de.bʁɑ̃.ʃe|desenchufar,desconectar|unplug,disconnect
début|m|débuts||de.by|principio m,comienzo m|beginning,start
décembre|m|||de.sɑ̃bʁ|diciembre m|December
déception|f|déceptions||de.sɛp.sjɔ̃|decepción f|disappointment
décès|m|décès||de.sɛ|fallecimiento m,muerte f|death
décevoir|v|||de.sə.vwaʁ|decepcionar|disappoint
déchet|m|déchets||de.ʃɛ|residuo m,desecho m|waste
déchets|mp|||de.ʃɛ|residuos mp,basura f|waste,trash
décider|v|||de.si.de|decidir|decide
décision|f|décisions||de.si.zjɔ̃|decisión f|decision
déclaration|f|déclarations||de.kla.ʁa.sjɔ̃|declaración f|statement,declaration
décollage|m|décollages||de.kɔ.laʒ|despegue m|take-off
découper|v|||de.ku.pe|recortar,cortar|cut out,cut up
découverte|f|découvertes||de.ku.vɛʁt|descubrimiento m|discovery
découvrir|v|||de.ku.vʁiʁ|descubrir|discover,find out
décrire|v|||de.kʁiʁ|describir|describe
déçu|a|déçus|déçue|de.sy|decepcionado|disappointed
dedans|d|||də.dɑ̃|dentro,adentro|inside
déesse|f|déesses|dieu|de.ɛs|diosa f|goddess
défaut|m|défauts||de.fo|defecto m|defect,fault,flaw
défendre|v|||de.fɑ̃dʁ|defender,prohibir|defend,forbid
défense|f|défenses||de.fɑ̃s|defensa f,prohibición f|defense,prohibition
défi|m|défis||de.fi|desafío m,reto m|challenge
définir|v|||de.fi.niʁ|definir|define
définitivement|d|||de.fi.ni.tiv.mɑ̃|definitivamente|for good,permanently
dégât|m|dégâts||de.ɡa|daño m,destrozo m|damage
dégoûtant|a|dégoûtants|dégoûtante|de.ɡu.tɑ̃|asqueroso|disgusting
degré|m|degrés||də.ɡʁe|grado m|degree
dégueulasse|a|dégueulasses|dégueulasse|de.ɡœ.las|asqueroso|disgusting,gross
dehors|d|||də.ɔʁ|fuera,afuera|outside
déjà|d|||de.ʒa|ya|already
déjeuner|m|déjeuners||de.ʒœ.ne|almuerzo m,comida f|lunch
déjeuner|v|||de.ʒœ.ne|almorzar,comer|have lunch
délai|m|délais||de.lɛ|plazo m|deadline,time limit
délicat|a|délicats|délicate|de.li.ka|delicado|delicate,tricky
délicieux|a|délicieux|délicieuse|de.li.sjø|delicioso|delicious
délire|m|délires||de.liʁ|delirio m|delirium
délit|m|délits||de.li|delito m|offense,crime
demain|d|||də.mɛ̃|mañana|tomorrow
demande|f|demandes||də.mɑ̃d|petición f,solicitud f|request,demand,application
demander|v|||də.mɑ̃.de|pedir,preguntar|ask,ask for
démarrer|v|||de.ma.ʁe|arrancar|start,start up
déménager|v|||de.me.na.ʒe|mudarse|move,move house
demeure|f|demeures||də.mœʁ|residencia f,mansión f|residence,home
demi|a|demis|demie|də.mi|medio|half
demi-frère|m|demi-frères|demi-sœur|də.mi.fʁɛʁ|hermanastro m,medio hermano m|half-brother,stepbrother
demi-heure|f|demi-heures||də.mi.œʁ|media hora f|half hour,half an hour
demi-sœur|f|demi-sœurs|demi-frère|də.mi.sœʁ|hermanastra f,media hermana f|half-sister,stepsister
démocratie|f|démocraties||de.mɔ.kʁa.si|democracia f|democracy
demoiselle|f|demoiselles||də.mwa.zɛl|señorita f|young lady
démon|m|démons||de.mɔ̃|demonio m|demon
démontrer|v|||de.mɔ̃.tʁe|demostrar|demonstrate,prove
dent|f|dents||dɑ̃|diente m,muela f|tooth
dentifrice|m|dentifrices||dɑ̃.ti.fʁis|pasta de dientes f,dentífrico m|toothpaste
dentiste|mf|dentistes||dɑ̃.tist|dentista mf|dentist
départ|m|départs||de.paʁ|salida f,partida f|departure,start
département|m|départements||de.paʁ.tə.mɑ̃|departamento m|department
dépasser|v|||de.pɑ.se|adelantar,superar,sobrepasar|overtake,exceed,go past
dépendre|v|||de.pɑ̃dʁ|depender|depend
dépense|f|dépenses||de.pɑ̃s|gasto m|expense,spending
dépenser|v|||de.pɑ̃.se|gastar|spend
déplacer|v|||de.pla.se|mover,desplazar|move,shift
déposer|v|||de.po.ze|depositar,dejar|drop off,put down,deposit
déprimé|a|déprimés|déprimée|de.pʁi.me|deprimido|depressed
depuis|p|||də.pɥi|desde,desde hace|since,for,from
depuis que|c|||də.pɥi kə|desde que|since
déranger|v|||de.ʁɑ̃.ʒe|molestar|disturb,bother
dernier|a|derniers|dernière|dɛʁ.nje|último,pasado|last,latest
dernièrement|d|||dɛʁ.njɛʁ.mɑ̃|últimamente|lately,recently
derrière|p|||dɛ.ʁjɛʁ|detrás de|behind
derrière|m|derrières||dɛ.ʁjɛʁ|trasero m|bottom,behind
des|t|||de|unos,unas|some
dès|p|||dɛ|desde|from,as of
dès que|c|||dɛ kə|en cuanto,tan pronto como|as soon as
désastre|m|désastres||de.zastʁ|desastre m|disaster
descendre|v|||de.sɑ̃dʁ|bajar|go down,get off,come down
descente|f|descentes||de.sɑ̃t|bajada f,descenso m|descent
description|f|descriptions||dɛs.kʁip.sjɔ̃|descripción f|description
désert|m|déserts||de.zɛʁ|desierto m|desert
désespéré|a|désespérés|désespérée|de.zɛs.pe.ʁe|desesperado|desperate,hopeless
désespoir|m|||de.zɛs.pwaʁ|desesperación f|despair
désir|m|désirs||de.ziʁ|deseo m|desire,wish
désirer|v|||de.zi.ʁe|desear|desire,want
désolé|a|désolés|désolée|de.zɔ.le|lo siento,afligido|sorry
désordre|m|désordres||de.zɔʁdʁ|desorden m|mess,disorder
désormais|d|||de.zɔʁ.mɛ|a partir de ahora,en adelante|from now on
dessert|m|desserts||de.sɛʁ|postre m|dessert
dessin|m|dessins||de.sɛ̃|dibujo m|drawing
dessin animé|m|dessins animés||dɛ.sɛ̃ a.ni.me|dibujos animados mp|cartoon
dessiner|v|||de.si.ne|dibujar|draw
dessous|d|||də.su|debajo|underneath,below
dessus|d|||də.sy|encima|above,on top
destin|m|destins||dɛs.tɛ̃|destino m|fate,destiny
destinée|f|||dɛs.ti.ne|destino m|destiny
destruction|f|destructions||dɛs.tʁyk.sjɔ̃|destrucción f|destruction
détail|m|détails||de.taj|detalle m|detail
détective|mf|détectives||de.tɛk.tiv|detective mf|detective
détendre|v|||de.tɑ̃dʁ|relajar,aflojar|relax,loosen
détention|f|détentions||de.tɑ̃.sjɔ̃|detención f,reclusión f|detention
déterminer|v|||de.tɛʁ.mi.ne|determinar|determine
détester|v|||de.tɛs.te|odiar,detestar|hate,detest
détruire|v|||de.tʁɥiʁ|destruir|destroy
dette|f|dettes||dɛt|deuda f|debt
deuil|m|deuils||dœj|luto m,duelo m|mourning,grief
deux|n|||dø|dos|two
deuxième|a|deuxièmes|deuxième|dø.zjɛm|segundo|second
devant|p|||də.vɑ̃|delante de|in front of
développement|m|développements||de.və.lɔp.mɑ̃|desarrollo m|development
développer|v|||dɛv.lɔ.pe|desarrollar|develop
devenir|v|||dəv.niʁ|volverse,convertirse en,llegar a ser|become
deviner|v|||də.vi.ne|adivinar|guess
devoir|v|||də.vwaʁ|deber,tener que|must,have to,owe
devoir|m|devoirs||də.vwaʁ|deber m,tarea f|duty,homework,assignment
devoirs|mp|||də.vwaʁ|deberes mp|homework
dévorer|v|||de.vɔ.ʁe|devorar|devour
diable|m|diables||djɑbl|diablo m|devil
diagnostic|m|diagnostics||djaɡ.nɔs.tik|diagnóstico m|diagnosis
diamant|m|diamants||dja.mɑ̃|diamante m|diamond
dictionnaire|m|dictionnaires||dik.sjɔ.nɛʁ|diccionario m|dictionary
dieu|m|dieux|déesse|djø|dios m|god
différemment|d|||di.fe.ʁa.mɑ̃|de otra manera|differently
différence|f|différences||di.fe.ʁɑ̃s|diferencia f|difference
différent|a|différents|différente|di.fe.ʁɑ̃|diferente,distinto|different
difficile|a|difficiles|difficile|di.fi.sil|difícil|difficult,hard
digne|a|dignes|digne|diɲ|digno|worthy,dignified
dignité|f|||di.ɲi.te|dignidad f|dignity
dimanche|m|dimanches||di.mɑ̃ʃ|domingo m|Sunday
dinde|f|dindes|dindon|dɛ̃d|pavo m,pava f|turkey
dindon|m|dindons|dinde|dɛ̃.dɔ̃|pavo m|turkey
dîner|m|dîners||di.ne|cena f|dinner
dîner|v|||di.ne|cenar|have dinner
dingue|a|dingues|dingue|dɛ̃ɡ|loco,chiflado|crazy,nuts
diplôme|m|diplômes||di.plom|título m,diploma m|diploma,degree
dire|v|||diʁ|decir|say,tell
direct|a|directs|directe|di.ʁɛkt|directo|direct
directement|d|||di.ʁɛk.tə.mɑ̃|directamente|directly,straight
directeur|m|directeurs|directrice|di.ʁɛk.tœʁ|director m|director,manager,principal
direction|f|directions||di.ʁɛk.sjɔ̃|dirección f|direction,management
directrice|f|directrices|directeur|di.ʁɛk.tʁis|directora f|director,manager,principal
diriger|v|||di.ʁi.ʒe|dirigir|direct,manage,lead,run
discours|m|discours||dis.kuʁ|discurso m|speech
discret|a|discrets|discrète|dis.kʁɛ|discreto|discreet
discussion|f|discussions||dis.ky.sjɔ̃|conversación f,discusión f|discussion,conversation
discuter|v|||dis.ky.te|hablar,discutir,charlar|discuss,talk,chat
disparaître|v|||dis.pa.ʁɛtʁ|desaparecer|disappear,vanish
disparition|f|disparitions||dis.pa.ʁi.sjɔ̃|desaparición f|disappearance
disparu|a|disparus|disparue|dis.pa.ʁy|desaparecido|missing,disappeared
disponible|a|disponibles|disponible|dis.pɔ.nibl|disponible|available
dispute|f|disputes||dis.pyt|pelea f,disputa f,discusión f|argument,quarrel
disque|m|disques||disk|disco m|disc,record,disk
distance|f|distances||dis.tɑ̃s|distancia f|distance
distribuer|v|||dis.tʁi.bɥe|distribuir,repartir|distribute,hand out
distributeur|m|distributeurs||dis.tʁi.by.tœʁ|cajero automático m,distribuidor m|cash machine,ATM,distributor
diviser|v|||di.vi.ze|dividir|divide
division|f|divisions||di.vi.zjɔ̃|división f|division
divorce|m|divorces||di.vɔʁs|divorcio m|divorce
divorcé|a|divorcés|divorcée|di.vɔʁ.se|divorciado|divorced
divorcer|v|||di.vɔʁ.se|divorciarse|divorce,get divorced
dix|n|||dis|diez|ten
dix-huit|n|||di.z‿ɥit|dieciocho|eighteen
dix-neuf|n|||diz.nœf|diecinueve|nineteen
dix-sept|n|||di.sɛt|diecisiete|seventeen
dixième|a|dixièmes|dixième|di.zjɛm|décimo|tenth
dizaine|f|dizaines||di.zɛn|decena f|ten,about ten
docteur|m|docteurs|docteure,(doctoresse)|dɔk.tœʁ|doctor m,médico m|doctor
docteure|f|docteures|docteur|dɔk.tœʁ|doctora f,médica f|doctor
document|m|documents||dɔ.ky.mɑ̃|documento m|document
documentaire|m|documentaires||dɔ.ky.mɑ̃.tɛʁ|documental m|documentary
doigt|m|doigts||dwa|dedo m|finger
dollar|m|dollars||dɔ.laʁ|dólar m|dollar
domaine|m|domaines||dɔ.mɛn|ámbito m,campo m,finca f|field,area,estate
domicile|m|domiciles||dɔ.mi.sil|domicilio m|home,residence
dommage|m|dommages||dɔ.maʒ|lástima f,daño m|pity,shame,damage
don|m|dons||dɔ̃|don m,donación f|gift,donation
donc|c|||dɔ̃k|así que,por lo tanto,entonces|so,therefore
donnée|f|données||dɔ.ne|dato m|piece of data
données|fp|||dɔ.ne|datos mp|data
donner|v|||dɔ.ne|dar|give
dont|r|||dɔ̃|cuyo,del que|whose,of which
doré|a|dorés|dorée|dɔ.ʁe|dorado|golden,gilded
dormir|v|||dɔʁ.miʁ|dormir|sleep
dos|m|dos||do|espalda f|back
dose|f|doses||doz|dosis f|dose
dossier|m|dossiers||do.sje|expediente m,carpeta f,archivo m|file,folder,record
douane|f|douanes||dwan|aduana f|customs
double|a|doubles|double|dubl|doble|double
doucement|d|||dus.mɑ̃|despacio,suavemente|gently,slowly,softly
douche|f|douches||duʃ|ducha f|shower
doué|a|doués|douée|dwe|talentoso,dotado|gifted,talented
douleur|f|douleurs||du.lœʁ|dolor m|pain,grief
douloureusement|d|||du.lu.ʁøz.mɑ̃|dolorosamente|painfully
douloureux|a|douloureux|douloureuse|du.lu.ʁø|doloroso|painful
doute|m|doutes||dut|duda f|doubt
douter|v|||du.te|dudar|doubt
doux|a|doux|douce|du|dulce,suave|soft,sweet,gentle,mild
douzaine|f|douzaines||du.zɛn|docena f|dozen
douze|n|||duz|doce|twelve
dragon|m|dragons||dʁa.ɡɔ̃|dragón m|dragon
drame|m|drames||dʁam|drama m,tragedia f|drama,tragedy
drap|m|draps||dʁa|sábana f|sheet
drapeau|m|drapeaux||dʁa.po|bandera f|flag
drogue|f|drogues||dʁɔɡ|droga f|drug
drogué|m|drogués|droguée|dʁɔ.ɡe|drogadicto m|drug addict
droguée|f|droguées|drogué|dʁɔ.ɡe|drogadicta f|drug addict
droit|m|droits||dʁwa|derecho m|right,law
droit|a|droits|droite|dʁwa|derecho,recto|right,straight
droite|f|||dʁwat|derecha f|right
droits de l’homme|mp|||dʁwa də l‿ɔm|derechos humanos mp|human rights
drôle|a|drôles|drôle|dʁol|gracioso,divertido,raro|funny,strange
du|t|||dy|del|of the,from the,some
duc|m|ducs|duchesse|dyk|duque m|duke
duchesse|f|duchesses|duc|dy.ʃɛs|duquesa f|duchess
dur|a|durs|dure|dyʁ|duro,difícil|hard,difficult,tough
durable|a|durables|durable|dy.ʁabl|sostenible,duradero|sustainable,durable,lasting
durant|p|||dy.ʁɑ̃|durante|during
durer|v|||dy.ʁe|durar|last
e-mail|m|e-mails||i.mɛl|correo electrónico m|email
eau|f|eaux||o|agua f|water
écart|m|écarts||e.kaʁ|diferencia f,distancia f|gap,difference
échange|m|échanges||e.ʃɑ̃ʒ|intercambio m,cambio m|exchange
échanger|v|||e.ʃɑ̃.ʒe|intercambiar,cambiar|exchange,swap
échantillon|m|échantillons||e.ʃɑ̃.ti.jɔ̃|muestra f|sample
échapper|v|||e.ʃa.pe|escapar|escape
écharpe|f|écharpes||e.ʃaʁp|bufanda f|scarf
échec|m|échecs||e.ʃɛk|fracaso m|failure
échecs|mp|||e.ʃɛk|ajedrez m|chess
échelle|f|échelles||e.ʃɛl|escalera f,escala f|ladder,scale
échouer|v|||e.ʃwe|fracasar,suspender|fail
éclair|m|éclairs||e.klɛʁ|relámpago m|lightning,flash
éclairer|v|||e.kle.ʁe|iluminar,alumbrar|light,light up
éclater|v|||e.kla.te|estallar,reventar|burst,break out
école|f|écoles||e.kɔl|escuela f,colegio m|school
école maternelle|f|écoles maternelles||e.kɔl ma.tɛʁ.nɛl|escuela infantil f,jardín de infancia m|nursery school,kindergarten
école primaire|f|écoles primaires||e.kɔl pʁi.mɛʁ|escuela primaria f|elementary school,primary school
économie|f|économies||e.kɔ.nɔ.mi|economía f,ahorro m|economy,savings
économique|a|économiques|économique|e.kɔ.nɔ.mik|económico|economic,economical
économiser|v|||e.kɔ.nɔ.mi.ze|ahorrar|save,save money
écossais|a|écossais|écossaise|e.kɔ.sɛ|escocés|Scottish
écouter|v|||e.ku.te|escuchar|listen,listen to
écouteurs|mp|||e.ku.tœʁ|auriculares mp|earphones,headphones
écran|m|écrans||e.kʁɑ̃|pantalla f|screen
écraser|v|||e.kʁa.ze|aplastar,atropellar|crush,run over
écrire|v|||e.kʁiʁ|escribir|write
écrit|a|écrits|écrite|e.kʁi|escrito|written
écriture|f|écritures||e.kʁi.tyʁ|escritura f,letra f|writing,handwriting
écrivain|m|écrivains|écrivaine,(écrivain)|e.kʁi.vɛ̃|escritor m|writer
écrivaine|f|écrivaines|écrivain|e.kʁi.vɛn|escritora f|writer
écureuil|m|écureuils||e.ky.ʁœj|ardilla f|squirrel
éditeur|m|éditeurs|éditrice|e.di.tœʁ|editor m|publisher
éditrice|f|éditrices|éditeur|e.di.tʁis|editora f|publisher
éducation|f|éducations||e.dy.ka.sjɔ̃|educación f|education,upbringing
effacer|v|||e.fa.se|borrar|erase,delete,wipe
effectivement|d|||e.fɛk.tiv.mɑ̃|efectivamente,en efecto|indeed,actually
effet|m|effets||e.fɛ|efecto m|effect
efficace|a|efficaces|efficace|e.fi.kas|eficaz|effective,efficient
effort|m|efforts||e.fɔʁ|esfuerzo m|effort
effrayant|a|effrayants|effrayante|e.fʁɛ.jɑ̃|espantoso,aterrador|frightening,scary
effrayer|v|||e.fʁɛ.je|asustar,espantar|frighten,scare
égal|a|égaux|égale|e.ɡal|igual|equal
également|d|||e.ɡal.mɑ̃|también,igualmente|also,too,equally
égalité|f|||e.ɡa.li.te|igualdad f|equality
église|f|églises||e.ɡliz|iglesia f|church
égoïste|a|égoïstes|égoïste|e.ɡɔ.ist|egoísta|selfish
eh|i|||e|eh|hey
élection|f|élections||e.lɛk.sjɔ̃|elección f|election
électricien|m|électriciens|électricienne|e.lɛk.tʁi.sjɛ̃|electricista m|electrician
électricienne|f|électriciennes|électricien|e.lɛk.tʁi.sjɛn|electricista f|electrician
électricité|f|||e.lɛk.tʁi.si.te|electricidad f|electricity
électrique|a|électriques|électrique|e.lɛk.tʁik|eléctrico|electric,electrical
élément|m|éléments||e.le.mɑ̃|elemento m|element
éléphant|m|éléphants|éléphante|e.le.fɑ̃|elefante m|elephant
éléphante|f|éléphantes|éléphant|e.le.fɑ̃t|elefanta f|female elephant
élevé|a|élevés|élevée|el.ve|elevado,alto|high
élève|mf|élèves||e.lɛv|alumno m|student,pupil
élever|v|||e.lə.ve|criar,educar,elevar|raise,bring up
éliminer|v|||e.li.mi.ne|eliminar|eliminate
elle|r|||ɛl|ella|she,it,her
elle-même|r|||ɛl.mɛm|ella misma|herself
elles|r|||ɛl|ellas|they,them
éloigner|v|||e.lwa.ɲe|alejar|move away
élu|a|élus|élue|e.ly|elegido|elected
embarrassé|a|embarrassés|embarrassée|ɑ̃.ba.ʁa.se|avergonzado,incómodo|embarrassed
embaucher|v|||ɑ̃.bo.ʃe|contratar|hire
embêter|v|||ɑ̃.be.te|fastidiar,molestar|annoy,bother
embrasser|v|||ɑ̃.bʁa.se|besar,abrazar|kiss,hug
émission|f|émissions||e.mi.sjɔ̃|programa m,emisión f|show,program,broadcast
emménager|v|||ɑ̃.me.na.ʒe|mudarse,instalarse|move in
emmener|v|||ɑ̃.mə.ne|llevar,llevarse|take,take away
émotion|f|émotions||e.mo.sjɔ̃|emoción f|emotion
empathie|f|||ɑ̃.pa.ti|empatía f|empathy
empêcher|v|||ɑ̃.pe.ʃe|impedir|prevent,stop
empereur|m|empereurs|impératrice|ɑ̃.pʁœʁ|emperador m|emperor
empire|m|empires||ɑ̃.piʁ|imperio m|empire
emploi|m|emplois||ɑ̃.plwa|empleo m,trabajo m,uso m|job,employment,use
emploi du temps|m|emplois du temps||ɑ̃.plwa dy tɑ̃|horario m|schedule,timetable
employé|m|employés|employée|ɑ̃.plwa.je|empleado m|employee
employée|f|employées|employé|ɑ̃.plwa.je|empleada f|employee
emporter|v|||ɑ̃.pɔʁ.te|llevarse|take away,take along
empreinte|f|empreintes||ɑ̃.pʁɛ̃t|huella f|print,footprint
emprunter|v|||ɑ̃.pʁœ̃.te|pedir prestado,tomar prestado|borrow
ému|a|émus|émue|e.my|emocionado,conmovido|moved
en|p|||ɑ̃|en|in
en avance|d|||ɑ̃.n‿a.vɑ̃s|con antelación,temprano|early
en bas|d|||ɑ̃ bɑ|abajo|downstairs,below
en direct|d|||ɑ̃ di.ʁɛkt|en directo,en vivo|live
en effet|d|||ɑ̃ e.fɛ|en efecto|indeed
en face de|p|||ɑ̃ fas də|enfrente de|opposite,across from
en fait|d|||ɑ̃ fɛt|en realidad,de hecho|in fact,actually
en général|d|||ɑ̃ ʒe.ne.ʁal|en general,por lo general|in general,usually
en haut|d|||ɑ̃ o|arriba|upstairs,at the top
en même temps|d|||ɑ̃ mɛm tɑ̃|al mismo tiempo,a la vez|at the same time
en raison de|p|||ɑ̃ ʁɛ.zɔ̃ də|debido a,a causa de|due to,because of
en résumé|d|||ɑ̃ ʁe.zy.me|en resumen|in short,to sum up
en retard|d|||ɑ̃ ʁə.taʁ|tarde,con retraso|late
en train de|p|||ɑ̃ tʁɛ̃ də|en plena acción de|in the process of
enceinte|a|enceinte|enceinte|ɑ̃.sɛ̃t|embarazada|pregnant
enceinte|f|enceintes||ɑ̃.sɛ̃t|recinto m,altavoz m|enclosure,speaker
enchanté|a|enchantés|enchantée|ɑ̃.ʃɑ̃.te|encantado|delighted,pleased to meet you,nice to meet you
encore|d|||ɑ̃.kɔʁ|todavía,aún,otra vez|still,yet,again
encourager|v|||ɑ̃.ku.ʁa.ʒe|animar,alentar|encourage
enculé|m|enculés||ɑ̃.ky.le|cabrón m|motherfucker,asshole
endormir|v|||ɑ̃.dɔʁ.miʁ|adormecer,dormir|put to sleep
endroit|m|endroits||ɑ̃.dʁwa|lugar m,sitio m|place,spot
énergie|f|énergies||e.nɛʁ.ʒi|energía f|energy
énergie renouvelable|f|énergies renouvelables||e.nɛʁ.ʒi ʁə.nu.vlabl|energía renovable f|renewable energy
énergique|a|énergiques|énergique|e.nɛʁ.ʒik|enérgico|energetic
énervé|a|énervés|énervée|e.nɛʁ.ve|enfadado,nervioso|annoyed,irritated
énerver|v|||e.nɛʁ.ve|poner nervioso,irritar|annoy,irritate
enfance|f|||ɑ̃.fɑ̃s|infancia f,niñez f|childhood
enfant|mf|enfants||ɑ̃.fɑ̃|niño m,hijo m|child,kid
enfer|m|enfers||ɑ̃.fɛʁ|infierno m|hell
enfermer|v|||ɑ̃.fɛʁ.me|encerrar|lock up,shut in
enfin|d|||ɑ̃.fɛ̃|por fin,al fin,por último|finally,at last,lastly
enfoiré|m|enfoirés|enfoirée|ɑ̃.fwa.ʁe|cabrón m|bastard,asshole
enfoirée|f|enfoirées|enfoiré|ɑ̃.fwa.ʁe|cabrona f|bitch
engagement|m|engagements||ɑ̃.ɡaʒ.mɑ̃|compromiso m|commitment
engager|v|||ɑ̃.ɡa.ʒe|contratar,comprometer|hire,engage,commit
enlèvement|m|enlèvements||ɑ̃.lɛv.mɑ̃|secuestro m|kidnapping,removal
enlever|v|||ɑ̃l.ve|quitar,quitarse,secuestrar|remove,take off,kidnap
ennemi|m|ennemis|ennemie|ɛn.mi|enemigo m|enemy
ennemie|f|ennemies|ennemi|ɛn.mi|enemiga f|enemy
ennui|m|ennuis||ɑ̃.nɥi|aburrimiento m,problema m|boredom,trouble
ennuis|mp|||ɑ̃.nɥi|problemas mp|trouble
ennuyé|a|ennuyés|ennuyée|ɑ̃.nɥi.je|molesto,aburrido|bored,annoyed
ennuyeux|a|ennuyeux|ennuyeuse|ɑ̃.nɥi.jø|aburrido,molesto|boring,annoying
énorme|a|énormes|énorme|e.nɔʁm|enorme|huge,enormous
enquête|f|enquêtes||ɑ̃.kɛt|investigación f,encuesta f|investigation,survey
enquêter|v|||ɑ̃.ke.te|investigar|investigate
enregistrement|m|enregistrements||ɑ̃.ʁə.ʒis.tʁə.mɑ̃|grabación f,registro m,facturación f|recording,registration,check-in
enregistrer|v|||ɑ̃.ʁə.ʒis.tʁe|grabar,registrar,guardar|record,save,register
enrhumé|a|enrhumés|enrhumée|ɑ̃.ʁy.me|resfriado,acatarrado|with a cold
enseigner|v|||ɑ̃.sɛ.ɲe|enseñar|teach
ensemble|d|||ɑ̃.sɑ̃bl|juntos|together
ensemble|m|ensembles||ɑ̃.sɑ̃bl|conjunto m|set,whole,outfit
ensoleillé|a|ensoleillés|ensoleillée|ɑ̃.sɔ.lɛ.je|soleado|sunny
ensuite|d|||ɑ̃.sɥit|después,luego|then,next,afterwards
entendre|v|||ɑ̃.tɑ̃dʁ|oír|hear
enterrement|m|enterrements||ɑ̃.tɛʁ.mɑ̃|entierro m,funeral m|funeral,burial
enterrer|v|||ɑ̃.te.ʁe|enterrar|bury
entier|a|entiers|entière|ɑ̃.tje|entero|whole,entire
entièrement|d|||ɑ̃.tjɛʁ.mɑ̃|enteramente,completamente|entirely,completely
entourer|v|||ɑ̃.tu.ʁe|rodear|surround,circle
entraînement|m|entraînements||ɑ̃.tʁɛn.mɑ̃|entrenamiento m|training,practice
entraîner|v|||ɑ̃.tʁe.ne|entrenar,arrastrar,conllevar|train,lead to,drag along
entraîneur|m|entraîneurs|entraîneuse,(entraîneure)|ɑ̃.tʁɛ.nœʁ|entrenador m|coach,trainer
entraîneuse|f|entraîneuses|entraîneur|ɑ̃.tʁɛ.nøz|entrenadora f|coach,trainer
entre|p|||ɑ̃tʁ|entre|between,among
entrecôte|f|entrecôtes||ɑ̃.tʁə.kot|entrecot m|rib steak
entrée|f|entrées||ɑ̃.tʁe|entrada f,entrante m|entrance,entry,starter
entrepôt|m|entrepôts||ɑ̃.tʁə.po|almacén m|warehouse
entrepreneur|m|entrepreneurs|entrepreneuse|ɑ̃.tʁə.pʁə.nœʁ|emprendedor m,empresario m|entrepreneur,contractor
entrepreneuse|f|entrepreneuses|entrepreneur|ɑ̃.tʁə.pʁə.nøz|emprendedora f,empresaria f|entrepreneur,contractor
entreprise|f|entreprises||ɑ̃.tʁə.pʁiz|empresa f|company,business,firm
entrer|v|||ɑ̃.tʁe|entrar|enter,come in,go in
entretenir|v|||ɑ̃.tʁət.niʁ|mantener|maintain
entretien|m|entretiens||ɑ̃.tʁə.tjɛ̃|entrevista f,mantenimiento m|interview,maintenance
enveloppe|f|enveloppes||ɑ̃v.lɔp|sobre m|envelope
envie|f|envies||ɑ̃.vi|ganas f,envidia f|desire,urge,envy
environ|d|||ɑ̃.vi.ʁɔ̃|aproximadamente,unos|about,approximately,around
environnement|m|environnements||ɑ̃.vi.ʁɔn.mɑ̃|medio ambiente m,entorno m|environment
envisager|v|||ɑ̃.vi.za.ʒe|plantearse,considerar|consider,contemplate
envoyer|v|||ɑ̃.vwa.je|enviar,mandar|send
épais|a|épais|épaisse|e.pɛ|grueso,espeso|thick
épargne|f|||e.paʁɲ|ahorros mp,ahorro m|savings
épaule|f|épaules||e.pol|hombro m|shoulder
épée|f|épées||e.pe|espada f|sword
épeler|v|||e.ple|deletrear|spell
épicé|a|épicés|épicée|e.pi.se|picante|spicy
épicerie|f|épiceries||e.pi.sʁi|tienda de comestibles f|grocery store
épinard|m|épinards||e.pi.naʁ|espinaca f|spinach
épinards|mp|||e.pi.naʁ|espinacas fp|spinach
épisode|m|épisodes||e.pi.zɔd|episodio m|episode
éplucher|v|||e.ply.ʃe|pelar|peel
époque|f|époques||e.pɔk|época f|era,time,period
épouse|f|épouses|époux,(mari)|e.puz|esposa f|wife,spouse
épouser|v|||e.pu.ze|casarse con|marry
époux|m|époux|épouse,(femme)|e.pu|esposo m|husband,spouse
épreuve|f|épreuves||e.pʁœv|prueba f|test,ordeal,event
équilibre|m|équilibres||e.ki.libʁ|equilibrio m|balance
équipage|m|équipages||e.ki.paʒ|tripulación f|crew
équipe|f|équipes||e.kip|equipo m|team
équipement|m|équipements||e.kip.mɑ̃|equipamiento m,equipo m|equipment
équipier|m|équipiers|équipière|e.ki.pje|compañero de equipo m|teammate
équipière|f|équipières|équipier|e.ki.pjɛʁ|compañera de equipo f|teammate
équitation|f|||e.ki.ta.sjɔ̃|equitación f|horse riding
ère|f|ères||ɛʁ|era f|era
erreur|f|erreurs||ɛ.ʁœʁ|error m|mistake,error
escalade|f|||ɛs.ka.lad|escalada f|climbing
escale|f|escales||ɛs.kal|escala f|stopover,layover
escalier|m|escaliers||ɛs.ka.lje|escalera f|stairs,staircase
escargot|m|escargots||ɛs.kaʁ.ɡo|caracol m|snail
esclave|mf|esclaves||ɛs.klav|esclavo m|slave
espace|m|espaces||ɛs.pas|espacio m|space
espagnol|a|espagnols|espagnole|ɛs.pa.ɲɔl|español|Spanish
espagnol|m|||ɛs.pa.ɲɔl|español m,castellano m|Spanish
espèce|f|espèces||ɛs.pɛs|especie f,tipo m|species,kind
espèces|fp|||ɛs.pɛs|efectivo m|cash
espérance|f|||ɛs.pe.ʁɑ̃s|esperanza f|hope
espérer|v|||ɛs.pe.ʁe|esperar|hope
espion|m|espions|espionne|ɛs.pjɔ̃|espía m|spy
espionne|f|espionnes|espion|ɛs.pjɔn|espía f|spy
espoir|m|espoirs||ɛs.pwaʁ|esperanza f|hope
esprit|m|esprits||ɛs.pʁi|espíritu m,mente f|mind,spirit,wit
esquisse|f|esquisses||ɛs.kis|boceto m,esbozo m|sketch,outline
essai|m|essais||e.sɛ|prueba f,ensayo m,intento m|test,try,essay
essayer|v|||e.se.je|intentar,probar,probarse|try,try on
essence|f|||e.sɑ̃s|gasolina f,esencia f|gasoline,gas,essence
essentiel|a|essentiels|essentielle|e.sɑ̃.sjɛl|esencial|essential
est-ce que|d|||ɛs kə|acaso|do,is it that
estimer|v|||ɛs.ti.me|estimar,considerar|estimate,consider
estomac|m|estomacs||ɛs.tɔ.ma|estómago m|stomach
et|c|||e|y|and
établir|v|||e.ta.bliʁ|establecer|establish,set up
étage|m|étages||e.taʒ|piso m,planta f|floor,storey
étagère|f|étagères||e.ta.ʒɛʁ|estantería f,estante m|shelf
étape|f|étapes||e.tap|etapa f,paso m|stage,step,stopover
état|m|états||e.ta|estado m|state,condition
été|m|étés||e.te|verano m|summer
éteindre|v|||e.tɛ̃dʁ|apagar|turn off,switch off,put out
éternité|f|||e.tɛʁ.ni.te|eternidad f|eternity
éternuer|v|||e.tɛʁ.nɥe|estornudar|sneeze
étoile|f|étoiles||e.twal|estrella f|star
étonnant|a|étonnants|étonnante|e.tɔ.nɑ̃|sorprendente,asombroso|surprising,amazing
étonné|a|étonnés|étonnée|e.tɔ.ne|sorprendido|surprised,astonished
étonner|v|||e.tɔ.ne|sorprender,asombrar|surprise,astonish
étrange|a|étranges|étrange|e.tʁɑ̃ʒ|extraño,raro|strange,odd
étranger|a|étrangers|étrangère|e.tʁɑ̃.ʒe|extranjero|foreign
étranger|m|étrangers|étrangère|e.tʁɑ̃.ʒe|extranjero m,desconocido m|foreigner,stranger
étrangère|f|étrangères|étranger|e.tʁɑ̃.ʒɛʁ|extranjera f,desconocida f|foreigner,stranger
être|v|||ɛtʁ|ser,estar|be
être|m|êtres||ɛtʁ|ser m|being
étroit|a|étroits|étroite|e.tʁwa|estrecho|narrow
étude|f|études||e.tyd|estudio m|study
études|fp|||e.tyd|estudios m|studies
étudiant|m|étudiants|étudiante|e.ty.djɑ̃|estudiante m|student
étudiante|f|étudiantes|étudiant|e.ty.djɑ̃t|estudiante f|student
étudier|v|||e.ty.dje|estudiar|study
euh|i|||ø(ː)|eh|um,uh
européen|a|européens|européenne|ø.ʁɔ.pe.ɛ̃|europeo|European
eux|r|||ø|ellos|them
eux-mêmes|r|||ø.mɛm|ellos mismos|themselves
évacuer|v|||e.va.kɥe|evacuar|evacuate
évasion|f|évasions||e.va.zjɔ̃|evasión f,fuga f|escape
événement|m|événements||e.vɛn.mɑ̃|acontecimiento m,suceso m|event
éventuellement|d|||e.vɑ̃.tɥɛl.mɑ̃|eventualmente,si acaso|possibly
évidemment|d|||e.vi.da.mɑ̃|evidentemente,por supuesto|obviously,of course
évidence|f|||e.vi.dɑ̃s|evidencia f|obviousness
évident|a|évidents|évidente|e.vi.dɑ̃|evidente,obvio|obvious,evident
évier|m|éviers||e.vje|fregadero m|sink
éviter|v|||e.vi.te|evitar|avoid
ex|mf|ex||ɛks|ex mf|ex
exact|a|exacts|exacte|ɛɡ.zakt|exacto|exact,correct
exactement|d|||ɛɡ.zak.tə.mɑ̃|exactamente|exactly
exagérer|v|||ɛ.ɡza.ʒe.ʁe|exagerar|exaggerate
examen|m|examens||ɛɡ.za.mɛ̃|examen m|exam,examination
examiner|v|||ɛɡ.za.mi.ne|examinar|examine
excellence|f|||ɛk.se.lɑ̃s|excelencia f|excellence
excellent|a|excellents|excellente|ɛk.sɛ.lɑ̃|excelente|excellent
exception|f|exceptions||ɛk.sɛp.sjɔ̃|excepción f|exception
excitant|a|excitants|excitante|ɛk.si.tɑ̃|emocionante,excitante|exciting
excuse|f|excuses||ɛks.kyz|excusa f,disculpa f|excuse,apology
excuse-moi|i|||ɛk.skyz mwa|perdona,disculpa|excuse me,sorry
excuser|v|||ɛk.sky.ze|disculpar,perdonar|excuse,forgive
excusez-moi|i|||ɛk.sky.ze mwa|perdone,disculpe|excuse me,sorry
exécution|f|exécutions||ɛɡ.ze.ky.sjɔ̃|ejecución f|execution
exemple|m|exemples||ɛɡ.zɑ̃pl|ejemplo m|example
exercice|m|exercices||ɛɡ.zɛʁ.sis|ejercicio m|exercise
exiger|v|||eɡ.zi.ʒe|exigir|demand,require
existence|f|existences||ɛɡ.zis.tɑ̃s|existencia f|existence
exister|v|||ɛɡ.zis.te|existir|exist
expérience|f|expériences||ɛks.pe.ʁjɑ̃s|experiencia f,experimento m|experience,experiment
expert|m|experts|experte|ɛks.pɛʁ|experto m|expert
experte|f|expertes|expert|ɛk.spɛʁt|experta f|expert
explication|f|explications||ɛks.pli.ka.sjɔ̃|explicación f|explanation
expliquer|v|||ɛks.pli.ke|explicar|explain
exploser|v|||ɛk.splo.ze|explotar,estallar|explode,blow up
explosif|a|explosifs|explosive|ɛks.plo.zif|explosivo|explosive
explosif|m|explosifs||ɛks.plo.zif|explosivo m|explosive
explosion|f|explosions||ɛk.splo.zjɔ̃|explosión f|explosion
exposé|m|exposés||ɛks.po.ze|exposición f,presentación f|presentation
exposer|v|||ɛks.po.ze|exponer|exhibit,expose,explain
exposition|f|expositions||ɛk.spo.zi.sjɔ̃|exposición f|exhibition
exprès|d|||ɛk.spʁɛ|a propósito,adrede|on purpose,deliberately
expression|f|expressions||ɛk.spʁɛ.sjɔ̃|expresión f|expression
exprimer|v|||ɛks.pʁi.me|expresar|express
extérieur|m|extérieurs||ɛk.ste.ʁjœʁ|exterior m|outside,exterior
extérieur|a|extérieurs|extérieure|ɛk.ste.ʁjœʁ|exterior|outer,external,outside
extraordinaire|a|extraordinaires|extraordinaire|ɛk.stʁa.ɔʁ.di.nɛʁ|extraordinario|extraordinary
extrêmement|d|||ɛk.stʁɛm.mɑ̃|extremadamente|extremely
fabrique|f|fabriques||fa.bʁik|fábrica f|factory
fabriquer|v|||fa.bʁi.ke|fabricar|make,manufacture
fabuleux|a|fabuleux|fabuleuse|fa.by.lø|fabuloso|fabulous
fac|f|facs||fak|facultad f,universidad f|college,university
face|f|faces||fas|cara f|face,side
fâché|a|fâchés|fâchée|fɑ.ʃe|enfadado|angry
facile|a|faciles|facile|fa.sil|fácil|easy
facilement|d|||fa.sil.mɑ̃|fácilmente|easily
façon|f|façons||fa.sɔ̃|manera f,forma f|way,manner
facteur|m|facteurs|factrice|fak.tœʁ|cartero m,factor m|postman,mail carrier,factor
factrice|f|factrices|facteur|fak.tʁis|cartera f|mail carrier,postwoman
facture|f|factures||fak.tyʁ|factura f|bill,invoice
faible|a|faibles|faible|fɛbl|débil|weak,low
faiblesse|f|faiblesses||fɛ.blɛs|debilidad f|weakness
faillite|f|faillites||fa.jit|quiebra f,bancarrota f|bankruptcy
faim|f|||fɛ̃|hambre f|hunger
faire|v|||fɛʁ|hacer|do,make
faire attention|e|||fɛ.ʁ‿a.tɑ̃.sjɔ̃|tener cuidado,prestar atención|be careful,pay attention
faire confiance|e|||fɛʁ kɔ̃.fjɑ̃s|confiar|trust
faire du sport|e|||fɛʁ dy spɔʁ|hacer deporte|do sport,play sports
faire du vélo|e|||fɛʁ dy ve.lo|montar en bicicleta|ride a bike,cycle
faire la cuisine|e|||fɛʁ la kɥi.zin|cocinar|cook,do the cooking
faire la fête|e|||fɛʁ la fɛt|ir de fiesta|party
faire la queue|e|||fɛʁ la kø|hacer cola|stand in line,queue
faire la vaisselle|e|||fɛʁ la vɛ.sɛl|fregar los platos,lavar los platos|do the dishes,wash the dishes
faire le ménage|e|||fɛʁ lə me.naʒ|limpiar la casa,hacer la limpieza|do the housework,clean
faire les courses|e|||fɛʁ lɛ kuʁs|hacer la compra|go shopping,do the shopping
faire partie de|e|||fɛʁ paʁ.ti də|formar parte de|be part of
faire semblant|e|||fɛʁ sɑ̃.blɑ̃|fingir|pretend
fait|m|faits||fɛ|hecho m|fact
falloir|v|||fa.lwaʁ|haber que,ser necesario|be necessary,have to
familier|a|familiers|familière|fa.mi.lje|familiar,coloquial|familiar,informal
famille|f|familles||fa.mij|familia f|family
fan|mf|fans||fan|fan mf,admirador m|fan
fantastique|a|fantastiques|fantastique|fɑ̃.tas.tik|fantástico|fantastic
fantôme|m|fantômes||fɑ̃.tom|fantasma m|ghost
farine|f|||fa.ʁin|harina f|flour
fascinant|a|fascinants|fascinante|fa.si.nɑ̃|fascinante|fascinating
fatigant|a|fatigants|fatigante|fa.ti.ɡɑ̃|cansado,agotador|tiring
fatigue|f|||fa.tiɡ|cansancio m,fatiga f|tiredness,fatigue
fatigué|a|fatigués|fatiguée|fa.ti.ɡe|cansado|tired
fatiguer|v|||fa.ti.ɡe|cansar|tire
faute|f|fautes||fot|culpa f,falta f,error m|fault,mistake
fauteuil|m|fauteuils||fo.tœj|sillón m,butaca f|armchair
faux|a|faux|fausse|fo|falso|false,wrong,fake
faveur|f|faveurs||fa.vœʁ|favor m|favor
fédéral|a|fédéraux|fédérale|fe.de.ʁal|federal|federal
félicitations|fp|||fe.li.si.ta.sjɔ̃|felicitaciones fp,felicidades fp,enhorabuena f|congratulations
féliciter|v|||fe.li.si.te|felicitar|congratulate
femme|f|femmes|homme,mari,(époux)|fam|mujer f,esposa f|woman,wife
femme d’affaires|f|femmes d’affaires|homme d’affaires|fam d‿a.fɛʁ|mujer de negocios f,empresaria f|businesswoman
femme de ménage|f|femmes de ménage||fam də me.naʒ|mujer de la limpieza f|cleaning lady
fenêtre|f|fenêtres||fə.nɛtʁ|ventana f|window
fer|m|fers||fɛʁ|hierro m|iron
ferme|f|fermes||fɛʁm|granja f|farm
ferme|a|fermes|ferme|fɛʁm|firme|firm
fermé|a|fermés|fermée|fɛʁ.me|cerrado|closed
fermer|v|||fɛʁ.me|cerrar|close,shut
fermeture|f|fermetures||fɛʁ.mə.tyʁ|cierre m|closing,closure
fermier|m|fermiers|fermière|fɛʁ.mje|granjero m|farmer
fermière|f|fermières|fermier|fɛʁ.mjɛʁ|granjera f|farmer
fesse|f|fesses||fɛs|nalga f|buttock
fesses|fp|||fɛs|nalgas fp,trasero m|buttocks,bottom
festival|m|festivals||fɛs.ti.val|festival m|festival
fête|f|fêtes||fɛt|fiesta f|party,holiday,festival
fêter|v|||fe.te|celebrar,festejar|celebrate
feu|m|feux||fø|fuego m,semáforo m|fire,traffic light
feu de camp|m|feux de camp||fø də kɑ̃|hoguera f,fogata f|campfire
feu rouge|m|feux rouges||fø ʁuʒ|semáforo en rojo m|red light
feuille|f|feuilles||fœj|hoja f|leaf,sheet
feuilleton|m|feuilletons||fœj.tɔ̃|serie f,telenovela f|soap opera,serial
feutre|m|feutres||føtʁ|rotulador m,fieltro m|felt-tip pen,felt
feux|mp|||fø|semáforo m|traffic lights
février|m|||fe.vʁi.je|febrero m|February
fiançailles|fp|||fi.jɑ̃.sɑj|compromiso m|engagement
fiancé|m|fiancés|fiancée|fi.jɑ̃.se|prometido m,novio m|fiancé
fiancée|f|fiancées|fiancé|fi.jɑ̃.se|prometida f,novia f|fiancée
fiche|f|fiches||fiʃ|ficha f|form,index card
fichier|m|fichiers||fi.ʃje|archivo m,fichero m|file
fidèle|a|fidèles|fidèle|fi.dɛl|fiel|faithful,loyal
fier|a|fiers|fière|fjɛʁ|orgulloso|proud
fierté|f|||fjɛʁ.te|orgullo m|pride
fièvre|f|fièvres||fjɛvʁ|fiebre f|fever
figure|f|figures||fi.ɡyʁ|cara f,figura f|face,figure
fil|m|fils||fil|hilo m,cable m|thread,wire
file|f|files||fil|fila f,cola f|line,queue,lane
filet|m|filets||fi.lɛ|red f,filete m|net,fillet
fille|f|filles|garçon,fils|fij|chica f,niña f,hija f|girl,daughter
film|m|films||film|película f|movie,film
filmer|v|||fil.me|filmar,grabar|film
fils|m|fils|fille|fis|hijo m|son
fin|f|fins||fɛ̃|fin m,final m|end
fin|a|fins|fine|fɛ̃|fino|thin,fine
final|a|finals|finale|fi.nal|final|final
finalement|d|||fi.nal.mɑ̃|finalmente,al final|finally,in the end
fini|a|finis|finie|fi.ni|terminado,acabado|finished,over
finir|v|||fi.niʁ|terminar,acabar|finish,end
fixer|v|||fi.kse|fijar|fix,set,stare at
fleur|f|fleurs||flœʁ|flor f|flower
fleuve|m|fleuves||flœv|río m|river
flic|m|flics||flik|poli f|cop
flingue|m|flingues||flɛ̃ɡ|pistola f,pipa f|gun
flotte|f|flottes||flɔt|flota f|fleet
flûte|f|flûtes||flyt|flauta f|flute
foi|f|||fwa|fe f|faith
foie|m|foies||fwa|hígado m|liver
fois|f|fois||fwa|vez f|time
folie|f|folies||fɔ.li|locura f|madness,folly
foncé|a|foncés|foncée|fɔ̃.se|oscuro|dark
fonction|f|fonctions||fɔ̃k.sjɔ̃|función f|function
fonctionner|v|||fɔ̃k.sjɔ.ne|funcionar|work,function
fond|m|fonds||fɔ̃|fondo m|bottom,background,back
fondre|v|||fɔ̃dʁ|derretir,fundir|melt
fonds|m|fonds||fɔ̃|fondo m,fondos mp|funds,fund
fontaine|f|fontaines||fɔ̃.tɛn|fuente f|fountain
foot|m|||fut|fútbol m|soccer,football
football|m|||fut.bol|fútbol m|soccer,football
force|f|forces||fɔʁs|fuerza f|strength,force
forcé|a|forcés|forcée|fɔʁ.se|forzado|forced
forcément|d|||fɔʁ.se.mɑ̃|forzosamente,necesariamente|necessarily,inevitably
forcer|v|||fɔʁ.se|forzar,obligar|force
forêt|f|forêts||fɔ.ʁɛ|bosque m,selva f|forest
formation|f|formations||fɔʁ.ma.sjɔ̃|formación f|training,education
forme|f|formes||fɔʁm|forma f|shape,form
former|v|||fɔʁ.me|formar|form,train
formidable|a|formidables|formidable|fɔʁ.mi.dabl|estupendo,formidable|great,wonderful
formulaire|m|formulaires||fɔʁ.my.lɛʁ|formulario m,impreso m|form
formule|f|formules||fɔʁ.myl|fórmula f|formula
fort|a|forts|forte|fɔʁ|fuerte|strong,loud
fortune|f|fortunes||fɔʁ.tyn|fortuna f|fortune
fou|a|fous|folle|fu|loco|crazy,mad
fouiller|v|||fu.je|registrar,hurgar,rebuscar|search,rummage
foulard|m|foulards||fu.laʁ|pañuelo m,fular m|scarf
foule|f|foules||ful|multitud f,muchedumbre f|crowd
four|m|fours||fuʁ|horno m|oven
fourchette|f|fourchettes||fuʁ.ʃɛt|tenedor m|fork
fourmi|f|fourmis||fuʁ.mi|hormiga f|ant
fournir|v|||fuʁ.niʁ|proporcionar,suministrar|provide,supply
fournisseur|m|fournisseurs|fournisseuse|fuʁ.ni.sœʁ|proveedor m|supplier
fournisseuse|f|fournisseuses|fournisseur|fuʁ.ni.søz|proveedora f|supplier
foutre|v|||futʁ|joder,hacer|do,put,fuck
foutu|a|foutus|foutue|fu.ty|jodido|damn,screwed
foyer|m|foyers||fwa.je|hogar m,residencia f|home,hearth,hostel
fragile|a|fragiles|fragile|fʁa.ʒil|frágil|fragile
frais|a|frais|fraîche|fʁɛ|fresco|fresh,cool
frais|mp|||fʁɛ|gastos mp|expenses,fees
fraise|f|fraises||fʁɛz|fresa f|strawberry
framboise|f|framboises||fʁɑ̃.bwaz|frambuesa f|raspberry
franc|a|francs|franche|fʁɑ̃|franco,sincero|frank
franc|m|francs||fʁɑ̃|franco m|franc
français|a|français|française|fʁɑ̃.sɛ|francés|French
français|m|||fʁɑ̃.sɛ|francés m|French
Français|m|Français|Française|fʁɑ̃.sɛ|francés m|Frenchman,French person
Française|f|Françaises|Français|fʁɑ̃.sɛz|francesa f|Frenchwoman,French person
franchement|d|||fʁɑ̃ʃ.mɑ̃|francamente|frankly,honestly
frapper|v|||fʁa.pe|golpear,llamar|hit,knock,strike
fraternité|f|||fʁa.tɛʁ.ni.te|fraternidad f|brotherhood,fraternity
frein|m|freins||fʁɛ̃|freno m|brake
freiner|v|||fʁɛ.ne|frenar|brake
fréquemment|d|||fʁe.ka.mɑ̃|frecuentemente,con frecuencia|frequently
fréquence|f|fréquences||fʁe.kɑ̃s|frecuencia f|frequency
frère|m|frères|sœur|fʁɛʁ|hermano m|brother
fric|m|||fʁik|dinero m,pasta f|cash,dough
frigo|m|frigos||fʁi.ɡo|nevera f,frigorífico m|fridge
frire|v|||fʁiʁ|freír|fry
frisé|a|frisés|frisée|fʁi.ze|rizado|curly
frite|f|frites||fʁit|patata frita f|French fry,chip
frites|fp|||fʁit|patatas fritas fp|fries,French fries,chips
froid|a|froids|froide|fʁwa|frío|cold
froid|m|||fʁwa|frío m|cold
fromage|m|fromages||fʁɔ.maʒ|queso m|cheese
front|m|fronts||fʁɔ̃|frente f|forehead,front
frontière|f|frontières||fʁɔ̃.tjɛʁ|frontera f|border,frontier
fruit|m|fruits||fʁɥi|fruta f|fruit
fruits de mer|mp|||fʁɥi d‿mɛʁ|mariscos mp,marisco m|seafood
fuir|v|||fɥiʁ|huir|flee,run away
fuite|f|fuites||fɥit|fuga f,huida f|escape,leak,flight
fumée|f|fumées||fy.me|humo m|smoke
fumer|v|||fy.me|fumar|smoke
funérailles|fp|||fy.ne.ʁɑj|funeral m,exequias fp|funeral
furieux|a|furieux|furieuse|fy.ʁjø|furioso|furious
fusil|m|fusils||fy.zi|fusil m,escopeta f|rifle,gun,shotgun
fusion|f|fusions||fy.zjɔ̃|fusión f|merger,fusion
futur|m|||fy.tyʁ|futuro m|future
futur|a|futurs|future|fy.tyʁ|futuro|future
gâcher|v|||ɡɑ.ʃe|arruinar,estropear|spoil,ruin,waste
gaffe|f|gaffes||ɡaf|metedura de pata f|blunder,gaffe
gagnant|m|gagnants|gagnante|ɡa.ɲɑ̃|ganador m|winner
gagnante|f|gagnantes|gagnant|ɡa.ɲɑ̃t|ganadora f|winner
gagner|v|||ɡa.ɲe|ganar|win,earn,gain
gamin|m|gamins|gamine|ɡa.mɛ̃|niño m,crío m|kid
gamine|f|gamines|gamin|ɡa.min|niña f,cría f|kid
gang|m|gangs||ɡɑ̃ɡ|banda f|gang
gant|m|gants||ɡɑ̃|guante m|glove
garage|m|garages||ɡa.ʁaʒ|garaje m,taller m|garage
garantie|f|garanties||ɡa.ʁɑ̃.ti|garantía f|guarantee,warranty
garantir|v|||ɡa.ʁɑ̃.tiʁ|garantizar|guarantee
garce|f|garces||ɡaʁs|zorra f,perra f|bitch
garçon|m|garçons|fille|ɡaʁ.sɔ̃|chico m,niño m|boy
garde|f|gardes||ɡaʁd|guardia f,custodia f|guard,custody
garde|m|gardes||ɡaʁd|guardia m|guard
garder|v|||ɡaʁ.de|guardar,quedarse con,cuidar|keep,look after,guard
gardien|m|gardiens|gardienne|ɡaʁ.djɛ̃|guardián m,vigilante m,portero m|guard,keeper,caretaker
gardienne|f|gardiennes|gardien|ɡaʁ.djɛn|guardiana f,vigilante m,portera f|guard,keeper,caretaker
gare|f|gares||ɡaʁ|estación f|station,train station
garer|v|||ɡa.ʁe|aparcar|park
gars|m|gars||ɡa|tipo m,chico m|guy
gaspiller|v|||ɡas.pi.je|malgastar,desperdiciar|waste
gâteau|m|gâteaux||ɡa.to|pastel m,tarta f|cake
gauche|f|||ɡoʃ|izquierda f|left
gauche|a|gauches|gauche|ɡoʃ|izquierdo,torpe|left,clumsy
gay|a|gays|gaye|ɡɛ|gay|gay
gaz|m|gaz||ɡɑz|gas m|gas
géant|m|géants|géante|ʒe.ɑ̃|gigante m|giant
géant|a|géants|géante|ʒe.ɑ̃|gigante|giant,gigantic
géante|f|géantes|géant|ʒe.ɑ̃t|giganta f|giant
gelé|a|gelés|gelée|ʒə.le|congelado|frozen
geler|v|||ʒə.le|helar,congelar|freeze
gênant|a|gênants|gênante|ʒɛ.nɑ̃|molesto,embarazoso|annoying,embarrassing
gendre|m|gendres||ʒɑ̃dʁ|yerno m|son-in-law
gène|m|gènes||ʒɛn|gen m|gene
gêne|f|gênes||ʒɛn|molestia f,vergüenza f|embarrassment,discomfort
gêner|v|||ʒe.ne|molestar,estorbar|bother,embarrass
général|m|généraux||ʒe.ne.ʁal|general m|general
général|a|généraux|générale|ʒe.ne.ʁal|general|general
généralement|d|||ʒe.ne.ʁal.mɑ̃|generalmente,por lo general|generally,usually
génération|f|générations||ʒe.ne.ʁa.sjɔ̃|generación f|generation
généreux|a|généreux|généreuse|ʒe.ne.ʁø|generoso|generous
génétique|a|génétiques|génétique|ʒe.ne.tik|genético|genetic
génial|a|géniaux|géniale|ʒe.njal|genial,estupendo|great,brilliant
génie|m|génies||ʒe.ni|genio m|genius,engineering
genou|m|genoux||ʒə.nu|rodilla f|knee
genre|m|genres||ʒɑ̃ʁ|género m,tipo m|kind,type,gender,genre
gens|mp|||ʒɑ̃|gente f|people
gentil|a|gentils|gentille|ʒɑ̃.ti|amable,bueno|kind,nice
gentillesse|f|||ʒɑ̃.ti.jɛs|amabilidad f|kindness
gentiment|d|||ʒɑ̃.ti.mɑ̃|amablemente|kindly,nicely
géographie|f|||ʒe.ɔ.ɡʁa.fi|geografía f|geography
gérer|v|||ʒe.ʁe|gestionar,manejar|manage,handle
geste|m|gestes||ʒɛst|gesto m|gesture,movement
gestion|f|||ʒɛs.tjɔ̃|gestión f|management
gilet|m|gilets||ʒi.lɛ|chaleco m,chaqueta de punto f|vest,waistcoat,cardigan
girafe|f|girafes||ʒi.ʁaf|jirafa f|giraffe
glace|f|glaces||ɡlas|helado m,hielo m,espejo m|ice cream,ice,mirror
glisser|v|||ɡli.se|resbalar,deslizar|slip,slide
gloire|f|||ɡlwaʁ|gloria f|glory
golf|m|||ɡɔlf|golf m|golf
gomme|f|gommes||ɡɔm|goma f,goma de borrar f|eraser
gorge|f|gorges||ɡɔʁʒ|garganta f|throat,gorge
gosse|mf|gosses||ɡɔs|niño m,crío m|kid
goût|m|goûts||ɡu|gusto m,sabor m|taste,flavor
goûter|v|||ɡu.te|probar,merendar|taste,have a snack
goûter|m|goûters||ɡu.te|merienda f|afternoon snack
goutte|f|gouttes||ɡut|gota f|drop
gouvernement|m|gouvernements||ɡu.vɛʁ.nə.mɑ̃|gobierno m|government
gouverneur|m|gouverneurs|gouverneure,(gouverneur)|ɡu.vɛʁ.nœʁ|gobernador m|governor
gouverneure|f|gouverneures|gouverneur|ɡu.vɛʁ.nœʁ|gobernadora f|governor
grâce|f|grâces||ɡʁɑs|gracia f|grace
grâce à|p|||ɡʁɑ.s‿a|gracias a|thanks to
graine|f|graines||ɡʁɛn|semilla f|seed
grammaire|f|||ɡʁa.mɛʁ|gramática f|grammar
gramme|m|grammes||ɡʁam|gramo m|gram
grand|a|grands|grande|ɡʁɑ̃|grande,alto|big,tall,great
grand-chose|r|||ɡʁɑ̃.ʃoz|gran cosa|much
grand-mère|f|grands-mères,(grand-mères)|grand-père|ɡʁɑ̃.mɛʁ|abuela f|grandmother,grandma
grand-père|m|grands-pères|grand-mère|ɡʁɑ̃.pɛʁ|abuelo m|grandfather,grandpa
grandir|v|||ɡʁɑ̃.diʁ|crecer|grow,grow up
grands-parents|mp|||ɡʁɑ̃.pa.ʁɑ̃|abuelos mp|grandparents
grappe|f|grappes||ɡʁap|racimo m|bunch
gras|a|gras|grasse|ɡʁɑ|graso,gordo|fatty,greasy
gratuit|a|gratuits|gratuite|ɡʁa.tɥi|gratis,gratuito|free
grave|a|graves|grave|ɡʁav|grave|serious,severe,deep
gravité|f|gravités||ɡʁa.vi.te|gravedad f|gravity,seriousness
grec|a|grecs|grecque|ɡʁɛk|griego|Greek
greffe|f|greffes||ɡʁɛf|trasplante m,injerto m|transplant,graft
grenier|m|greniers||ɡʁə.nje|desván m,buhardilla f|attic
grenouille|f|grenouilles||ɡʁə.nuj|rana f|frog
grève|f|grèves||ɡʁɛv|huelga f|strike
grignoter|v|||ɡʁi.ɲɔ.te|picar,picotear|snack,nibble
grimper|v|||ɡʁɛ̃.pe|trepar,escalar|climb
grippe|f|||ɡʁip|gripe f|flu
gris|a|gris|grise|ɡʁi|gris|gray,grey
gronder|v|||ɡʁɔ̃.de|regañar,gruñir|scold,rumble
gros|a|gros|grosse|ɡʁo|gordo,grande,grueso|fat,big
grossesse|f|grossesses||ɡʁo.sɛs|embarazo m|pregnancy
grossier|a|grossiers|grossière|ɡʁo.sje|grosero,vulgar|rude,coarse
grossir|v|||ɡʁɔ.siʁ|engordar|put on weight,gain weight
grotte|f|grottes||ɡʁɔt|cueva f,gruta f|cave
groupe|m|groupes||ɡʁup|grupo m|group,band
guêpe|f|guêpes||ɡɛp|avispa f|wasp
guérir|v|||ɡe.ʁiʁ|curar,curarse,sanar|cure,heal,recover
guerre|f|guerres||ɡɛʁ|guerra f|war
guerrier|m|guerriers|guerrière|ɡɛ.ʁje|guerrero m|warrior
guerrière|f|guerrières|guerrier|ɡɛ.ʁjɛʁ|guerrera f|warrior
gueule|f|gueules||ɡœl|hocico m,jeta f|mouth,muzzle,face
guide|m|guides||ɡid|guía m|guide
guitare|f|guitares||ɡi.taʁ|guitarra f|guitar
gym|f|||ʒim|gimnasia f,gimnasio m|gym,gymnastics
gymnase|m|gymnases||ʒim.nɑz|gimnasio m|gymnasium,gym
gymnastique|f|||ʒim.nas.tik|gimnasia f|gymnastics
habillé|a|habillés|habillée|a.bi.je|vestido|dressed
habiller|v|||a.bi.je|vestir|dress
habit|m|habits||a.bi|traje m,vestimenta f|outfit,clothes
habitant|m|habitants|habitante|a.bi.tɑ̃|habitante m|inhabitant,resident
habitante|f|habitantes|habitant|a.bi.tɑ̃t|habitante f|inhabitant,resident
habité|a|habités|habitée|a.bi.te|habitado|inhabited
habiter|v|||a.bi.te|vivir,habitar|live
habitude|f|habitudes||a.bi.tyd|costumbre f,hábito m|habit
habituel|a|habituels|habituelle|a.bi.tɥɛl|habitual|usual
haine|f|||ɛn|odio m|hatred,hate
hall|m|halls||ol|vestíbulo m|hall,lobby
hamster|m|hamsters||am.stɛʁ|hámster m|hamster
handball|m|||ɑ̃d.bal|balonmano m|handball
haricot|m|haricots||a.ʁi.ko|judía f,alubia f|bean
haricot vert|m|haricots verts||a.ʁi.ko vɛʁ|judía verde f|green bean
hasard|m|hasards||a.zaʁ|casualidad f,azar m|chance,coincidence
hâte|f|||ɑt|prisa f|haste,hurry
haut|a|hauts|haute|o|alto|high,tall,loud
haut|m|hauts||o|parte de arriba f|top
hauteur|f|hauteurs||o.tœʁ|altura f|height
hé|i|||e|eh|hey
hein|i|||ɛ̃|eh|huh,eh
hélas|i|||e.las|por desgracia,ay|alas,unfortunately
hélicoptère|m|hélicoptères||e.li.kɔp.tɛʁ|helicóptero m|helicopter
herbe|f|herbes||ɛʁb|hierba f|grass,herb
hérisson|m|hérissons||e.ʁi.sɔ̃|erizo m|hedgehog
héritage|m|héritages||e.ʁi.taʒ|herencia f|inheritance,heritage
héroïne|f|héroïnes|héros|e.ʁɔ.in|heroína f|heroine,heroin
héros|m|héros|héroïne|e.ʁo|héroe m|hero
hésiter|v|||e.zi.te|dudar,vacilar|hesitate
heure|f|heures||œʁ|hora f|hour,time
heureusement|d|||œ.ʁøz.mɑ̃|afortunadamente,por suerte|fortunately,luckily
heureux|a|heureux|heureuse|œ.ʁø|feliz|happy
hey|i|||ɛj|eh,oye|hey
hibou|m|hiboux||i.bu|búho m|owl
hier|d|||jɛʁ|ayer|yesterday
hier soir|d|||jɛʁ swaʁ|anoche,ayer por la noche|last night
histoire|f|histoires||is.twaʁ|historia f,cuento m|story,history
histoire-géo|f|||is.twaʁ.ʒe.o|geografía e historia f|history and geography
historique|a|historiques|historique|is.tɔ.ʁik|histórico|historical,historic
hiver|m|hivers||i.vɛʁ|invierno m|winter
homicide|m|homicides||ɔ.mi.sid|homicidio m|homicide
homme|m|hommes|femme|ɔm|hombre m|man
homme d’affaires|m|hommes d’affaires|femme d’affaires|ɔm d‿a.fɛʁ|hombre de negocios m,empresario m|businessman
honnête|a|honnêtes|honnête|ɔ.nɛt|honesto,honrado|honest
honnêtement|d|||ɔ.nɛt.mɑ̃|honestamente,sinceramente|honestly
honneur|m|honneurs||ɔ.nœʁ|honor m|honor
honte|f|||ɔ̃t|vergüenza f|shame
hôpital|m|hôpitaux||o.pi.tal|hospital m|hospital
horaire|m|horaires||ɔ.ʁɛʁ|horario m|timetable,schedule
horloge|f|horloges||ɔʁ.lɔʒ|reloj m|clock
horreur|f|horreurs||ɔ.ʁœʁ|horror m|horror
horrible|a|horribles|horrible|ɔ.ʁibl|horrible|horrible
hors|p|||ɔʁ|fuera de|out of,outside
hôte|m|hôtes|hôtesse,(hôte)|ot|anfitrión m,huésped m|host,guest
hôtel|m|hôtels||o.tɛl|hotel m|hotel
hôtesse|f|hôtesses|hôte|o.tɛs|anfitriona f,azafata f|hostess
hôtesse de l’air|f|hôtesses de l’air||o.tɛs də l‿ɛʁ|azafata f|flight attendant
huile|f|huiles||ɥil|aceite m|oil
huit|n|||ɥit|ocho|eight
huitième|a|huitièmes|huitième|ɥi.tjɛm|octavo|eighth
huître|f|huîtres||ɥitʁ|ostra f|oyster
humain|a|humains|humaine|y.mɛ̃|humano|human
humain|m|humains||y.mɛ̃|humano m,ser humano m|human
humanité|f|||y.ma.ni.te|humanidad f|humanity,mankind
humeur|f|humeurs||y.mœʁ|humor m|mood
humide|a|humides|humide|y.mid|húmedo|damp,wet,humid
humoriste|mf|humoristes||y.mɔ.ʁist|humorista mf|comedian
humour|m|||y.muʁ|humor m|humor
hurler|v|||yʁ.le|aullar,chillar|scream,howl,yell
hypothèque|f|hypothèques||i.pɔ.tɛk|hipoteca f|mortgage
hypothèse|f|hypothèses||i.pɔ.tɛz|hipótesis f|hypothesis
ici|d|||i.si|aquí|here
idéal|a|idéals|idéale|i.de.al|ideal|ideal
idéal|m|idéaux,(idéals)||i.de.al|ideal m|ideal
idée|f|idées||i.de|idea f|idea
identifier|v|||i.dɑ̃.ti.fje|identificar|identify
identité|f|identités||i.dɑ̃.ti.te|identidad f|identity
idiot|m|idiots|idiote|i.djo|idiota m|idiot
idiot|a|idiots|idiote|i.djo|idiota,tonto|stupid
idiote|f|idiotes|idiot|i.djɔt|idiota f|idiot
ignorer|v|||i.ɲɔ.ʁe|ignorar,no saber|ignore,not know
il|r|||il|él|he,it
il y a|v|||i.l‿j‿a|hay,hace|there is,there are,ago
île|f|îles||il|isla f|island
illégal|a|illégaux|illégale|i.le.ɡal|ilegal|illegal
illusion|f|illusions||i.ly.zjɔ̃|ilusión f|illusion
ils|r|||il|ellos|they
image|f|images||i.maʒ|imagen f|picture,image
imagination|f|imaginations||i.ma.ʒi.na.sjɔ̃|imaginación f|imagination
imaginer|v|||i.ma.ʒi.ne|imaginar,imaginarse|imagine
imbécile|mf|imbéciles||ɛ̃.be.sil|imbécil mf|idiot,fool
immédiatement|d|||i.me.djat.mɑ̃|inmediatamente|immediately
immense|a|immenses|immense|i(m).mɑ̃s|inmenso|huge,immense
immeuble|m|immeubles||i.mœbl|edificio m|building,apartment building
immigré|m|immigrés|immigrée|i.mi.ɡʁe|inmigrante m|immigrant
immigrée|f|immigrées|immigré|i.mi.ɡʁe|inmigrante f|immigrant
immobilier|a|immobiliers|immobilière|i.mɔ.bi.lje|inmobiliario|real estate,property
impact|m|impacts||ɛ̃.pakt|impacto m|impact
impatient|a|impatients|impatiente|ɛ̃.pa.sjɑ̃|impaciente|impatient
impératrice|f|impératrices|empereur|ɛ̃.pe.ʁa.tʁis|emperatriz f|empress
impoli|a|impolis|impolie|ɛ̃.pɔ.li|maleducado,descortés|rude,impolite
importance|f|importances||ɛ̃.pɔʁ.tɑ̃s|importancia f|importance
important|a|importants|importante|ɛ̃.pɔʁ.tɑ̃|importante|important
imposer|v|||ɛ̃.po.ze|imponer|impose
impossible|a|impossibles|impossible|ɛ̃.pɔ.sibl|imposible|impossible
impôt|m|impôts||ɛ̃.po|impuesto m|tax
impression|f|impressions||ɛ̃.pʁɛ.sjɔ̃|impresión f|impression,printing
impressionnant|a|impressionnants|impressionnante|ɛ̃.pʁɛ.sjɔ.nɑ̃|impresionante|impressive
imprimante|f|imprimantes||ɛ̃.pʁi.mɑ̃t|impresora f|printer
imprimer|v|||ɛ̃.pʁi.me|imprimir|print
incapable|a|incapables|incapable|ɛ̃.ka.pabl|incapaz|incapable,unable
incendie|m|incendies||ɛ̃.sɑ̃.di|incendio m|fire
incident|m|incidents||ɛ̃.si.dɑ̃|incidente m|incident
incompréhensible|a|incompréhensibles|incompréhensible|ɛ̃.kɔ̃.pʁe.ɑ̃.sibl|incomprensible|incomprehensible
inconnu|m|inconnus|inconnue|ɛ̃.kɔ.ny|desconocido m|stranger
inconnu|a|inconnus|inconnue|ɛ̃.kɔ.ny|desconocido|unknown
inconnue|f|inconnues|inconnu|ɛ̃.kɔ.ny|desconocida f|stranger
incroyable|a|incroyables|incroyable|ɛ̃.kʁwa.jabl|increíble|incredible,unbelievable
incroyablement|d|||ɛ̃.kʁwa.ja.blə.mɑ̃|increíblemente|incredibly
indice|m|indices||ɛ̃.dis|pista f,índice m|clue,index
indien|a|indiens|indienne|ɛ̃.djɛ̃|indio|Indian
indiquer|v|||ɛ̃.di.ke|indicar|indicate,show,point out
indispensable|a|indispensables|indispensable|ɛ̃.dis.pɑ̃.sabl|indispensable,imprescindible|essential,indispensable
industrie|f|industries||ɛ̃.dys.tʁi|industria f|industry
infection|f|infections||ɛ̃.fɛk.sjɔ̃|infección f|infection
infirmier|m|infirmiers|infirmière|ɛ̃.fiʁ.mje|enfermero m|nurse
infirmière|f|infirmières|infirmier|ɛ̃.fiʁ.mjɛʁ|enfermera f|nurse
inflation|f|||ɛ̃.fla.sjɔ̃|inflación f|inflation
influence|f|influences||ɛ̃.fly.ɑ̃s|influencia f|influence
info|f|infos||ɛ̃.fo|información f,noticia f|information,news
informaticien|m|informaticiens|informaticienne|ɛ̃.fɔʁ.ma.ti.sjɛ̃|informático m|computer scientist,IT specialist
informaticienne|f|informaticiennes|informaticien|ɛ̃.fɔʁ.ma.ti.sjɛn|informática f|computer scientist,IT specialist
information|f|informations||ɛ̃.fɔʁ.ma.sjɔ̃|información f,noticia f|information,news
informatique|f|||ɛ̃.fɔʁ.ma.tik|informática f|computer science,IT
informatique|a|informatiques|informatique|ɛ̃.fɔʁ.ma.tik|informático|computer
informer|v|||ɛ̃.fɔʁ.me|informar|inform
infos|fp|||ɛ̃.fo|noticias fp|news
infox|f|infox||ɛ̃.fɔks|bulo m,noticia falsa f|fake news
ingénieur|m|ingénieurs|ingénieure,(ingénieur)|ɛ̃.ʒe.njœʁ|ingeniero m|engineer
ingénieure|f|ingénieures|ingénieur|ɛ̃.ʒe.njœʁ|ingeniera f|engineer
ingrédient|m|ingrédients||ɛ̃.ɡʁe.djɑ̃|ingrediente m|ingredient
inhabité|a|inhabités|inhabitée|i.na.bi.te|deshabitado|uninhabited
inhabituel|a|inhabituels|inhabituelle|i.na.bi.tɥɛl|inusual|unusual
injure|f|injures||ɛ̃.ʒyʁ|insulto m,injuria f|insult
injuste|a|injustes|injuste|ɛ̃.ʒyst|injusto|unfair,unjust
innocent|a|innocents|innocente|i.nɔ.sɑ̃|inocente|innocent
inondation|f|inondations||i.nɔ̃.da.sjɔ̃|inundación f|flood
inoubliable|a|inoubliables|inoubliable|i.nu.bli.jabl|inolvidable|unforgettable
inquiet|a|inquiets|inquiète|ɛ̃.kjɛ|inquieto,preocupado|worried,anxious
inquiétant|a|inquiétants|inquiétante|ɛ̃.kje.tɑ̃|inquietante,preocupante|worrying,disturbing
inquiéter|v|||ɛ̃.kje.te|preocupar,inquietar|worry
inquiétude|f|inquiétudes||ɛ̃.kje.tyd|preocupación f,inquietud f|worry,concern
inscription|f|inscriptions||ɛ̃s.kʁip.sjɔ̃|inscripción f|registration,enrollment
inscrire|v|||ɛ̃s.kʁiʁ|inscribir,matricular|register,enroll,write down
insecte|m|insectes||ɛ̃.sɛkt|insecto m|insect
insister|v|||ɛ̃.sis.te|insistir|insist
inspecteur|m|inspecteurs|inspectrice|ɛ̃s.pɛk.tœʁ|inspector m|inspector,detective
inspectrice|f|inspectrices|inspecteur|ɛ̃s.pɛk.tʁis|inspectora f|inspector,detective
inspirer|v|||ɛ̃s.pi.ʁe|inspirar|inspire,breathe in
installer|v|||ɛ̃s.ta.le|instalar,colocar|install,set up,settle
instant|m|instants||ɛ̃s.tɑ̃|instante m,momento m|moment,instant
instinct|m|instincts||ɛ̃s.tɛ̃|instinto m|instinct
instituteur|m|instituteurs|institutrice|ɛ̃s.ti.ty.tœʁ|maestro m|elementary school teacher,primary school teacher
institutrice|f|institutrices|instituteur|ɛ̃s.ti.ty.tʁis|maestra f|elementary school teacher,primary school teacher
instruction|f|instructions||ɛ̃s.tʁyk.sjɔ̃|instrucción f|instruction
insupportable|a|insupportables|insupportable|ɛ̃.sy.pɔʁ.tabl|insoportable|unbearable
intelligence|f|intelligences||ɛ̃.te.li.ʒɑ̃s|inteligencia f|intelligence
intelligent|a|intelligents|intelligente|ɛ̃.te.li.ʒɑ̃|inteligente|intelligent,smart,clever
intense|a|intenses|intense|ɛ̃.tɑ̃s|intenso|intense
intention|f|intentions||ɛ̃.tɑ̃.sjɔ̃|intención f|intention
interdire|v|||ɛ̃.tɛʁ.diʁ|prohibir|forbid,prohibit
interdit|a|interdits|interdite|ɛ̃.tɛʁ.di|prohibido|forbidden,prohibited
intéressant|a|intéressants|intéressante|ɛ̃.te.ʁɛ.sɑ̃|interesante|interesting
intéressé|a|intéressés|intéressée|ɛ̃.te.ʁɛ.se|interesado|interested
intéresser|v|||ɛ̃.te.ʁɛ.se|interesar|interest
intérêt|m|intérêts||ɛ̃.te.ʁɛ|interés m|interest
intérieur|m|intérieurs||ɛ̃.tɛ.ʁjœʁ|interior m|inside,interior
intérieur|a|intérieurs|intérieure|ɛ̃.tɛ.ʁjœʁ|interior|inner,interior
international|a|internationaux|internationale|ɛ̃.tɛʁ.na.sjɔ.nal|internacional|international
interne|a|internes|interne|ɛ̃.tɛʁn|interno|internal
interne|mf|internes||ɛ̃.tɛʁn|interno m|intern,boarder
internet|m|||ɛ̃.tɛʁ.nɛt|internet m|internet
interpréter|v|||ɛ̃.tɛʁ.pʁe.te|interpretar|interpret,perform
interrogation|f|interrogations||ɛ̃.tɛ.ʁɔ.ɡa.sjɔ̃|control m,interrogación f|quiz,test,questioning
interrogatoire|m|interrogatoires||ɛ̃.tɛ.ʁɔ.ɡa.twaʁ|interrogatorio m|interrogation,questioning
interroger|v|||ɛ̃.te.ʁɔ.ʒe|interrogar,preguntar|question,ask,interrogate
interrompre|v|||ɛ̃.te.ʁɔ̃pʁ|interrumpir|interrupt
intervenir|v|||ɛ̃.tɛʁ.və.niʁ|intervenir|intervene
intervention|f|interventions||ɛ̃.tɛʁ.vɑ̃.sjɔ̃|intervención f|intervention
interview|f|interviews||ɛ̃.tɛʁ.vju|entrevista f|interview
intime|a|intimes|intime|ɛ̃.tim|íntimo|intimate,private
intimité|f|||ɛ̃.ti.mi.te|intimidad f|privacy,intimacy
intrigue|f|intrigues||ɛ̃.tʁiɡ|trama f,intriga f|plot,intrigue
introduire|v|||ɛ̃.tʁɔ.dɥiʁ|introducir|introduce,insert
inutile|a|inutiles|inutile|i.ny.til|inútil|useless,pointless
inventer|v|||ɛ̃.vɑ̃.te|inventar|invent,make up
invention|f|inventions||ɛ̃.vɑ̃.sjɔ̃|invento m,invención f|invention
inverse|m|inverses||ɛ̃.vɛʁs|contrario m,inverso m|opposite,reverse
investir|v|||ɛ̃.vɛs.tiʁ|invertir|invest
investissement|m|investissements||ɛ̃.vɛs.tis.mɑ̃|inversión f|investment
invisible|a|invisibles|invisible|ɛ̃.vi.zibl|invisible|invisible
invitation|f|invitations||ɛ̃.vi.ta.sjɔ̃|invitación f|invitation
invité|m|invités|invitée|ɛ̃.vi.te|invitado m|guest
invitée|f|invitées|invité|ɛ̃.vi.te|invitada f|guest
inviter|v|||ɛ̃.vi.te|invitar|invite
irlandais|a|irlandais|irlandaise|iʁ.lɑ̃.dɛ|irlandés|Irish
isolation|f|||i.zɔ.la.sjɔ̃|aislamiento m|insulation
isolement|m|isolements||i.zɔl.mɑ̃|aislamiento m,soledad f|isolation
issue|f|issues||i.sy|salida f|exit,outcome
italien|a|italiens|italienne|i.ta.ljɛ̃|italiano|Italian
italien|m|||i.ta.ljɛ̃|italiano m|Italian
ivre|a|ivres|ivre|ivʁ|borracho,ebrio|drunk
jalousie|f|||ʒa.lu.zi|celos m|jealousy
jaloux|a|jaloux|jalouse|ʒa.lu|celoso|jealous
jamais|d|||ʒa.mɛ|nunca,jamás|never,ever
jambe|f|jambes||ʒɑ̃b|pierna f|leg
jambon|m|jambons||ʒɑ̃.bɔ̃|jamón m|ham
janvier|m|||ʒɑ̃.vje|enero m|January
japonais|a|japonais|japonaise|ʒa.pɔ.nɛ|japonés|Japanese
japonais|m|||ʒa.pɔ.nɛ|japonés m|Japanese
jardin|m|jardins||ʒaʁ.dɛ̃|jardín m|garden,yard
jardiner|v|||ʒaʁ.di.ne|cuidar el jardín,trabajar en el jardín|garden,do gardening
jardinier|m|jardiniers|jardinière|ʒaʁ.di.nje|jardinero m|gardener
jardinière|f|jardinières|jardinier|ʒaʁ.di.njɛʁ|jardinera f|gardener,window box
jaune|a|jaunes|jaune|ʒon|amarillo|yellow
je|r|||ʒə|yo|I
jean|m|jeans||dʒin|vaqueros mp,pantalón vaquero m|jeans
jeter|v|||ʒə.te|tirar,lanzar|throw,throw away
jeu|m|jeux||ʒø|juego m|game
jeu de société|m|jeux de société||ʒø d‿sɔ.sje.te|juego de mesa m|board game
jeu vidéo|m|jeux vidéo,(jeux vidéos)||ʒø vi.de.o|videojuego m|video game
jeudi|m|jeudis||ʒø.di|jueves m|Thursday
jeune|a|jeunes|jeune|ʒœn|joven|young
jeunesse|f|||ʒœ.nɛs|juventud f|youth
job|m|jobs||dʒɔb|trabajo m|job
joie|f|joies||ʒwa|alegría f|joy
joindre|v|||ʒwɛ̃dʁ|unir,contactar,adjuntar|join,reach,attach
joli|a|jolis|jolie|ʒɔ.li|bonito,lindo|pretty,nice
joue|f|joues||ʒu|mejilla f|cheek
jouer|v|||ʒwe|jugar,tocar|play
jouet|m|jouets||ʒwɛ|juguete m|toy
joueur|m|joueurs|joueuse|ʒwœʁ|jugador m|player
joueuse|f|joueuses|joueur|ʒwøz|jugadora f|player
jour|m|jours||ʒuʁ|día m|day
journal|m|journaux||ʒuʁ.nal|periódico m,diario m|newspaper,diary
journaliste|mf|journalistes||ʒuʁ.na.list|periodista mf|journalist,reporter
journée|f|journées||ʒuʁ.ne|día m,jornada f|day
joyeux|a|joyeux|joyeuse|ʒwa.jø|alegre,feliz|joyful,happy,merry
jubilation|f|||ʒy.bi.la.sjɔ̃|júbilo m|jubilation
judiciaire|a|judiciaires|judiciaire|ʒy.di.sjɛʁ|judicial|judicial,legal
judo|m|||ʒy.do|judo m|judo
juge|mf|juges||ʒyʒ|juez mf|judge
jugement|m|jugements||ʒyʒ.mɑ̃|juicio m,sentencia f|judgment,verdict
juger|v|||ʒy.ʒe|juzgar|judge,try
juif|a|juifs|juive|ʒɥif|judío|Jewish
juillet|m|||ʒɥi.jɛ|julio m|July
juin|m|||ʒɥɛ̃|junio m|June
jumeau|m|jumeaux|jumelle|ʒy.mo|gemelo m,mellizo m|twin
jumelle|f|jumelles|jumeau|ʒy.mɛl|gemela f,melliza f|twin
jumelles|fp|||ʒy.mɛl|prismáticos mp,gemelas fp|binoculars,twins
jument|f|juments|cheval|ʒy.mɑ̃|yegua f|mare
jungle|f|jungles||ʒœ̃ɡl|selva f,jungla f|jungle
jupe|f|jupes||ʒyp|falda f|skirt
juré|m|jurés|jurée|ʒy.ʁe|jurado m|juror
jurée|f|jurées|juré|ʒy.ʁe|jurado m|juror
jury|m|jurys||ʒy.ʁi|jurado m|jury
jus|m|jus||ʒy|zumo m|juice
jus d’orange|m|jus d’orange||ʒy d‿ɔ.ʁɑ̃ʒ|zumo de naranja m|orange juice
jus de fruits|m|jus de fruits||ʒy də fʁɥi|zumo de frutas m|fruit juice
jusqu’à|p|||ʒys.k‿a|hasta|until,up to
jusque|p|||ʒysk|hasta|until,up to,as far as
juste|a|justes|juste|ʒyst|justo|fair,right
juste|d|||ʒyst|justo,solo|just,only
justement|d|||ʒys.tə.mɑ̃|justamente,precisamente|exactly,precisely,just
justice|f|||ʒys.tis|justicia f|justice
justifier|v|||ʒys.ti.fje|justificar|justify
kangourou|m|kangourous||kɑ̃.ɡu.ʁu|canguro m|kangaroo
kilo|m|kilos||ki.lo|kilo m|kilo
kilomètre|m|kilomètres||ki.lɔ.mɛtʁ|kilómetro m|kilometer
kiosque|m|kiosques||kjɔsk|quiosco m|kiosk
kiwi|m|kiwis||ki.wi|kiwi m|kiwi
klaxonner|v|||klak.sɔ.ne|tocar el claxon|honk
l’un l’autre|r|||l‿œ̃ l‿otʁ|el uno al otro|each other
la|t|||la|la|the
là|d|||la|ahí,allí|there
la plupart de|t|||la ply.paʁ də|la mayoría de,la mayor parte de|most of,most
là-bas|d|||la.ba|allí,allá|over there
là-dedans|d|||la.də.dɑ̃|ahí dentro|in there
là-dessus|d|||la.d(ə).sy|ahí encima,sobre eso|on that,about that
là-haut|d|||la.o|allí arriba|up there
labo|m|labos||la.bo|laboratorio m|lab
laboratoire|m|laboratoires||la.bɔ.ʁa.twaʁ|laboratorio m|laboratory
lac|m|lacs||lak|lago m|lake
lâche|a|lâches|lâche|lɑʃ|cobarde,flojo|cowardly,loose
lâche|mf|lâches||lɑʃ|cobarde m|coward
lâcher|v|||lɑ.ʃe|soltar|let go,release,drop
laid|a|laids|laide|lɛ|feo|ugly
laine|f|||lɛn|lana f|wool
laisser|v|||le.se|dejar|let,leave
lait|m|||lɛ|leche f|milk
lampe|f|lampes||lɑ̃p|lámpara f|lamp
lampe de poche|f|lampes de poche||lɑ̃p də pɔʃ|linterna f|torch,flashlight
lance|f|lances||lɑ̃s|lanza f|spear
lancement|m|lancements||lɑ̃s.mɑ̃|lanzamiento m|launch
lancer|v|||lɑ̃.se|lanzar,tirar|throw,launch
langage|m|langages||lɑ̃.ɡaʒ|lenguaje m|language
langue|f|langues||lɑ̃ɡ|lengua f,idioma m|language,tongue
lapin|m|lapins|lapine|la.pɛ̃|conejo m|rabbit
lapine|f|lapines|lapin|la.pin|coneja f|female rabbit
laquelle|r||lequel|la.kɛl|cuál,la cual|which,which one
large|a|larges|large|laʁʒ|ancho,amplio|wide,broad
larme|f|larmes||laʁm|lágrima f|tear
latin|m|||la.tɛ̃|latín m|Latin
lavabo|m|lavabos||la.va.bo|lavabo m|washbasin,sink
lave-linge|m|lave-linge||lav.lɛ̃ʒ|lavadora f|washing machine
lave-vaisselle|m|lave-vaisselle,(lave-vaisselles)||lav.vɛ.sɛl|lavavajillas m|dishwasher
laver|v|||la.ve|lavar|wash
le|t|||lə|el|the
leader|mf|leaders||li.dœʁ|líder mf|leader
leçon|f|leçons||lə.sɔ̃|lección f|lesson
lecteur|m|lecteurs|lectrice|lɛk.tœʁ|lector m|reader
lectrice|f|lectrices|lecteur|lɛk.tʁis|lectora f|reader
lecture|f|lectures||lɛk.tyʁ|lectura f|reading
légal|a|légaux|légale|le.ɡal|legal|legal
légende|f|légendes||le.ʒɑ̃d|leyenda f|legend,caption
léger|a|légers|légère|le.ʒe|ligero,leve|light,slight
légitime|a|légitimes|légitime|le.ʒi.tim|legítimo|legitimate
légume|m|légumes||le.ɡym|verdura f,legumbre f|vegetable
lendemain|m|||lɑ̃.də.mɛ̃|día siguiente m|next day,day after
lent|a|lents|lente|lɑ̃|lento|slow
lentement|d|||lɑ̃t.mɑ̃|lentamente,despacio|slowly
lequel|r||laquelle|lə.kɛl|cuál,el cual|which,which one
les|t|||le|los,las|the
lettre|f|lettres||lɛtʁ|carta f,letra f|letter
leur|t|||lœʁ|su|their
leur|r|||lœʁ|les|them
leurs|t|||lœʁ|sus|their
lever|v|||lə.ve|levantar|raise,lift
lèvre|f|lèvres||lɛvʁ|labio m|lip
levure|f|levures||lə.vyʁ|levadura f|yeast
liaison|f|liaisons||ljɛ.zɔ̃|relación f,enlace m|connection,affair,link
libération|f|libérations||li.be.ʁa.sjɔ̃|liberación f|release,liberation
libérer|v|||li.be.ʁe|liberar|free,release,set free
liberté|f|libertés||li.bɛʁ.te|libertad f|freedom,liberty
librairie|f|librairies||li.bʁɛ.ʁi|librería f|bookshop,bookstore
libre|a|libres|libre|libʁ|libre|free
licence|f|licences||li.sɑ̃s|licenciatura f,grado m,licencia f|bachelor’s degree,licence
lien|m|liens||ljɛ̃|enlace m,vínculo m,lazo m|link,bond,tie
lier|v|||lje|atar,vincular|link,tie,bind
lieu|m|lieux||ljø|lugar m|place
lieutenant|m|lieutenants||ljøt.nɑ̃|teniente m|lieutenant
ligne|f|lignes||liɲ|línea f|line
ligue|f|ligues||liɡ|liga f|league
limite|f|limites||li.mit|límite m|limit,boundary
limiter|v|||li.mi.te|limitar|limit
limonade|f|limonades||li.mɔ.nad|gaseosa f,limonada f|lemonade,lemon soda
linge|m|||lɛ̃ʒ|ropa f,colada f|laundry,linen
lion|m|lions|lionne|ljɔ̃|león m|lion
lionne|f|lionnes|lion|ljɔn|leona f|lioness
liquide|m|liquides||li.kid|líquido m,efectivo m|liquid,cash
liquide|a|liquides|liquide|li.kid|líquido|liquid
lire|v|||liʁ|leer|read
liste|f|listes||list|lista f|list
lit|m|lits||li|cama f|bed
litre|m|litres||litʁ|litro m|liter
littéralement|d|||li.te.ʁal.mɑ̃|literalmente|literally
livraison|f|livraisons||li.vʁɛ.zɔ̃|entrega f,reparto m|delivery
livre|m|livres||livʁ|libro m|book
livre|f|livres||livʁ|libra f|pound
livrer|v|||li.vʁe|entregar,repartir|deliver,hand over
local|a|locaux|locale|lɔ.kal|local|local
local|m|locaux||lɔ.kal|local m|premises
localiser|v|||lɔ.ka.li.ze|localizar,ubicar|locate
locataire|mf|locataires||lɔ.ka.tɛʁ|inquilino m|tenant
location|f|locations||lɔ.ka.sjɔ̃|alquiler m|rental,hire
logique|a|logiques|logique|lɔ.ʒik|lógico|logical
logique|f|logiques||lɔ.ʒik|lógica f|logic
loi|f|lois||lwa|ley f|law
loin|d|||lwɛ̃|lejos|far
loin de|p|||lwɛ̃ də|lejos de|far from
loisir|m|loisirs||lwa.ziʁ|ocio m,pasatiempo m|leisure,hobby
long|a|longs|longue|lɔ̃|largo|long
longtemps|d|||lɔ̃.tɑ̃|mucho tiempo|a long time,long
look|m|looks||luk|look m,aspecto m|look
lorsque|c|||lɔʁsk|cuando|when
louche|a|louches|louche|luʃ|sospechoso,turbio|shady,suspicious
louche|f|louches||luʃ|cucharón m|ladle
louer|v|||lwe|alquilar|rent,hire
loup|m|loups|louve|lu|lobo m|wolf
lourd|a|lourds|lourde|luʁ|pesado|heavy
louve|f|louves|loup|luv|loba f|she-wolf
loyauté|f|||lwa.jo.te|lealtad f|loyalty
loyer|m|loyers||lwa.je|alquiler m|rent
lui|r|||lɥi|él,le|him,her
lui-même|r|||lɥi.mɛm|él mismo|himself
lumière|f|lumières||ly.mjɛʁ|luz f|light
lunatique|a|lunatiques|lunatique|ly.na.tik|caprichoso,voluble|moody
lundi|m|lundis||lœ̃.di|lunes m|Monday
lune|f|lunes||lyn|luna f|moon
lunettes|fp|||ly.nɛt|gafas fp|glasses
lunettes de soleil|fp|||ly.nɛt də sɔ.lɛj|gafas de sol fp|sunglasses
lustre|m|lustres||lystʁ|araña f,lámpara de araña f|chandelier
lutte|f|luttes||lyt|lucha f|struggle,fight,wrestling
lutter|v|||ly.te|luchar|fight,struggle
luxe|m|||lyks|lujo m|luxury
luxure|f|||lyk.syʁ|lujuria f|lust
lycée|m|lycées||li.se|instituto m|high school
lycéen|m|lycéens|lycéenne|li.se.ɛ̃|estudiante de secundaria m,estudiante de instituto m|high school student
lycéenne|f|lycéennes|lycéen|li.se.ɛn|estudiante de secundaria f,estudiante de instituto f|high school student
ma|t|||ma|mi|my
mâcher|v|||ma.ʃe|masticar|chew
machine|f|machines||ma.ʃin|máquina f|machine
machine à laver|f|machines à laver||ma.ʃin‿a la.ve|lavadora f|washing machine
maçon|m|maçons|maçonne|ma.sɔ̃|albañil m|bricklayer,mason
maçonne|f|maçonnes|maçon|ma.sɔn|albañil m|bricklayer,mason
madame|f|mesdames|monsieur|ma.dam|señora f|madam,lady
mademoiselle|f|mesdemoiselles||mad.mwa.zɛl|señorita f|miss,young lady
magasin|m|magasins||ma.ɡa.zɛ̃|tienda f|store,shop
magazine|m|magazines||ma.ɡa.zin|revista f|magazine
magicien|m|magiciens|magicienne|ma.ʒi.sjɛ̃|mago m|magician,wizard
magicienne|f|magiciennes|magicien|ma.ʒi.sjɛn|maga f|magician,wizard
magie|f|||ma.ʒi|magia f|magic
magique|a|magiques|magique|ma.ʒik|mágico|magic,magical
magnifique|a|magnifiques|magnifique|ma.ɲi.fik|magnífico|magnificent,beautiful
mai|m|||mɛ|mayo m|May
maigre|a|maigres|maigre|mɛɡʁ|flaco,delgado|thin,skinny,lean
maigrir|v|||mɛ.ɡʁiʁ|adelgazar|lose weight
mail|m|mails||maj|correo electrónico m|email
maillot|m|maillots||ma.jo|camiseta f,maillot m|jersey,shirt
maillot de bain|m|maillots de bain||ma.jo də bɛ̃|bañador m,traje de baño m|swimsuit,bathing suit
maillot de corps|m|maillots de corps||ma.jo də kɔʁ|camiseta interior f|vest,undershirt
main|f|mains||mɛ̃|mano f|hand
maintenant|d|||mɛ̃t.nɑ̃|ahora|now
maintenir|v|||mɛ̃t.niʁ|mantener|maintain,keep
maire|m|maires||mɛʁ|alcalde m|mayor
mairie|f|mairies||me.ʁi|ayuntamiento m|town hall,city hall
mais|c|||mɛ|pero|but
maïs|m|||ma.is|maíz m|corn,maize
maison|f|maisons||me.zɔ̃|casa f|house,home
maison d’édition|f|maisons d’édition||mɛ.zɔ̃ d‿e.di.sjɔ̃|editorial f|publishing house,publisher
maître|m|maîtres|maîtresse|mɛtʁ|maestro m,amo m|master,teacher
maîtresse|f|maîtresses|maître|mɛ.tʁɛs|maestra f,amante f|mistress,teacher
majesté|f|majestés||ma.ʒɛs.te|majestad f|majesty
majeur|a|majeurs|majeure|ma.ʒœʁ|principal,mayor de edad|major,main,of age
majorité|f|majorités||ma.ʒɔ.ʁi.te|mayoría f|majority
mal|d|||mal|mal|bad,badly,wrong
mal|m|maux||mal|dolor m,mal m,daño m|pain,ache,harm,evil
mal de tête|m|maux de tête||mal də tɛt|dolor de cabeza m|headache
malade|a|malades|malade|ma.lad|enfermo|sick,ill
malade|mf|malades||ma.lad|enfermo m|patient,sick person
maladie|f|maladies||ma.la.di|enfermedad f|illness,disease
maladroit|a|maladroits|maladroite|ma.la.dʁwa|torpe|clumsy
malédiction|f|malédictions||ma.le.dik.sjɔ̃|maldición f|curse
malentendu|m|malentendus||ma.lɑ̃.tɑ̃.dy|malentendido m|misunderstanding
malgré|p|||mal.ɡʁe|a pesar de|despite,in spite of
malheur|m|malheurs||ma.lœʁ|desgracia f|misfortune,unhappiness
malheureusement|d|||ma.lø.ʁøz.mɑ̃|desgraciadamente,por desgracia|unfortunately
malheureux|a|malheureux|malheureuse|ma.lœ.ʁø|infeliz,desgraciado|unhappy,unfortunate
malin|a|malins|maligne|ma.lɛ̃|astuto,listo|clever,smart,cunning
maman|f|mamans|papa|ma.mɑ̃|mamá f|mom,mum
mamie|f|mamies|papi|ma.mi|abuelita f,yaya f|grandma,granny
manche|f|manches||mɑ̃ʃ|manga f|sleeve
manche|m|manches||mɑ̃ʃ|mango m|handle
manchot|m|manchots||mɑ̃.ʃo|pingüino m,manco m|penguin
mandat|m|mandats||mɑ̃.da|mandato m,orden judicial f,giro m|warrant,term,mandate
manger|v|||mɑ̃.ʒe|comer|eat
manière|f|manières||ma.njɛʁ|manera f,modo m|way,manner
manifestation|f|manifestations||ma.ni.fɛs.ta.sjɔ̃|manifestación f|demonstration,event
manifester|v|||ma.ni.fɛs.te|manifestarse,manifestar|demonstrate,show
mannequin|m|mannequins||man.kɛ̃|modelo m,maniquí m|model,mannequin
manque|m|manques||mɑ̃k|falta f|lack
manquer|v|||mɑ̃.ke|faltar,echar de menos,perder|miss,lack
manteau|m|manteaux||mɑ̃.to|abrigo m|coat
manuel|m|manuels||ma.nɥɛl|manual m,libro de texto m|textbook,manual
manuel|a|manuels|manuelle|ma.nɥɛl|manual|manual
maquillage|m|||ma.ki.jaʒ|maquillaje m|make-up
marchandise|f|marchandises||maʁ.ʃɑ̃.diz|mercancía f|goods,merchandise
marche|f|marches||maʁʃ|marcha f,paseo m,escalón m|walk,walking,step
marché|m|marchés||maʁ.ʃe|mercado m,trato m|market,deal
marché aux puces|m|marchés aux puces||maʁ.ʃe o pys|mercadillo m,rastro m|flea market
marcher|v|||maʁ.ʃe|caminar,andar,funcionar|walk,work,function
mardi|m|mardis||maʁ.di|martes m|Tuesday
mari|m|maris|femme,(épouse)|ma.ʁi|marido m|husband
mariage|m|mariages||ma.ʁjaʒ|boda f,matrimonio m|wedding,marriage
marié|a|mariés|mariée|ma.ʁje|casado|married
marié|m|mariés|mariée|ma.ʁje|novio m|groom
mariée|f|mariées|marié|ma.ʁje|novia f|bride
marier|v|||ma.ʁje|casar|marry
marin|m|marins||ma.ʁɛ̃|marinero m,marino m|sailor
marin|a|marins|marine|ma.ʁɛ̃|marino|marine,sea
marine|f|||ma.ʁin|marina f,armada f|navy
marocain|a|marocains|marocaine|ma.ʁɔ.kɛ̃|marroquí|Moroccan
marque|f|marques||maʁk|marca f|brand,mark
marraine|f|marraines|parrain|ma.ʁɛn|madrina f|godmother
marrant|a|marrants|marrante|ma.ʁɑ̃|divertido,gracioso|funny
marre|d|||maʁ|harto|fed up
marron|a|marron|marron|ma.ʁɔ̃|marrón|brown
marron|m|marrons||ma.ʁɔ̃|castaña f,marrón m|chestnut,brown
mars|m|||maʁs|marzo m|March
marteau|m|marteaux||maʁ.to|martillo m|hammer
masque|m|masques||mask|máscara f,mascarilla f|mask
massacre|m|massacres||ma.sakʁ|masacre f,matanza f|massacre
massage|m|massages||ma.saʒ|masaje m|massage
masse|f|masses||mas|masa f|mass
match|m|matchs,(matches)||matʃ|partido m|match,game
matériel|m|matériels||ma.te.ʁjɛl|equipo m,material m|equipment,material
matériel|a|matériels|matérielle|ma.te.ʁjɛl|material|material
mathématiques|fp|||ma.te.ma.tik|matemáticas fp|mathematics,math
maths|fp|||mat|matemáticas fp,mates fp|math
matière|f|matières||ma.tjɛʁ|materia f,asignatura f|matter,material,subject
matin|m|matins||ma.tɛ̃|mañana f|morning
matinée|f|matinées||ma.ti.ne|mañana f|morning
maudit|a|maudits|maudite|mo.di|maldito|cursed,damned
mauvais|a|mauvais|mauvaise|mo.vɛ|malo|bad,wrong
maximum|m|maximums,(maxima)||mak.si.mɔm|máximo m|maximum
mayonnaise|f|||ma.jɔ.nɛz|mayonesa f|mayonnaise
me|r|||mə|me|me
mec|m|mecs||mɛk|tío m,tipo m|guy,dude
mécanicien|m|mécaniciens|mécanicienne|me.ka.ni.sjɛ̃|mecánico m|mechanic
mécanicienne|f|mécaniciennes|mécanicien|me.ka.ni.sjɛn|mecánica f|mechanic
méchanceté|f|||me.ʃɑ̃s.te|maldad f|wickedness,spite
méchant|a|méchants|méchante|me.ʃɑ̃|malo,malvado|mean,nasty,wicked
médecin|m|médecins||med.sɛ̃|médico m|doctor
médecine|f|||med.sin|medicina f|medicine
média|m|médias||me.dja|medio de comunicación m|media
médical|a|médicaux|médicale|me.di.kal|médico|medical
médicament|m|médicaments||me.di.ka.mɑ̃|medicamento m,medicina f|medicine,drug
meilleur|a|meilleurs|meilleure|mɛ.jœʁ|mejor|better,best
mélange|m|mélanges||me.lɑ̃ʒ|mezcla f|mixture,mix
mélanger|v|||me.lɑ̃.ʒe|mezclar|mix
mêler|v|||me.le|mezclar|mix,mingle,involve
melon|m|melons||mə.lɔ̃|melón m|melon
membre|m|membres||mɑ̃bʁ|miembro m|member,limb
même|a|mêmes|même|mɛm|mismo|same
même|d|||mɛm|incluso,hasta|even
même si|c|||mɛm si|aunque,incluso si|even if,even though
mémoire|f|mémoires||me.mwaʁ|memoria f|memory
mémoire|m|mémoires||me.mwaʁ|tesina f,memoria f|dissertation,memoir
menace|f|menaces||mə.nas|amenaza f|threat
ménage|m|||me.naʒ|limpieza f,hogar m|housework,cleaning,household
mener|v|||mə.ne|llevar,dirigir,conducir|lead,conduct,take
menottes|fp|||mə.nɔt|esposas fp|handcuffs
mensonge|m|mensonges||mɑ̃.sɔ̃ʒ|mentira f|lie
menteur|m|menteurs|menteuse|mɑ̃.tœʁ|mentiroso m|liar
menteuse|f|menteuses|menteur|mɑ̃.tøz|mentirosa f|liar
mentir|v|||mɑ̃.tiʁ|mentir|lie
menton|m|mentons||mɑ̃.tɔ̃|barbilla f,mentón m|chin
menu|m|menus||mə.ny|menú m|menu
menuisier|m|menuisiers|menuisière|mə.nɥi.zje|carpintero m|carpenter
menuisière|f|menuisières|menuisier|mə.nɥi.zjɛʁ|carpintera f|carpenter
mer|f|mers||mɛʁ|mar m|sea
merci|i|||mɛʁ.si|gracias|thank you,thanks
mercredi|m|mercredis||mɛʁ.kʁə.di|miércoles m|Wednesday
merde|f|||mɛʁd|mierda f|shit
mère|f|mères|père|mɛʁ|madre f|mother
mérite|m|mérites||me.ʁit|mérito m|merit
mériter|v|||me.ʁi.te|merecer|deserve
merveilleux|a|merveilleux|merveilleuse|mɛʁ.vɛ.jø|maravilloso|wonderful,marvelous
mes|t|||mɛ|mis|my
message|m|messages||me.saʒ|mensaje m|message
messe|f|messes||mɛs|misa f|mass
mesure|f|mesures||mə.zyʁ|medida f|measure,measurement
mesurer|v|||mə.zy.ʁe|medir|measure
métal|m|métaux||me.tal|metal m|metal
météo|f|||me.te.o|tiempo m,pronóstico del tiempo m|weather forecast,weather
méthode|f|méthodes||me.tɔd|método m|method
métier|m|métiers||me.tje|oficio m,profesión f|profession,job,trade
mètre|m|mètres||mɛtʁ|metro m|meter
métro|m|métros||me.tʁo|metro m|subway,underground
mettre|v|||mɛtʁ|poner,meter,ponerse|put,put on,set
meuble|m|meubles||mœbl|mueble m|piece of furniture
meubles|mp|||mœbl|muebles mp|furniture
meurtre|m|meurtres||mœʁtʁ|asesinato m|murder
meurtrier|m|meurtriers|meurtrière|mœʁ.tʁi.je|asesino m|murderer
meurtrière|f|meurtrières|meurtrier|mœʁ.tʁi.jɛʁ|asesina f|murderer
mexicain|a|mexicains|mexicaine|mɛk.si.kɛ̃|mexicano|Mexican
micro|m|micros||mi.kʁo|micrófono m,micro m|microphone,mic
micro-ondes|m|micro-ondes||mi.kʁo.ɔ̃d|microondas m|microwave
midi|m|||mi.di|mediodía m|noon,midday
miel|m|||mjɛl|miel f|honey
mien|r||mienne|mjɛ̃|mío|mine
miette|f|miettes||mjɛt|miga f,migaja f|crumb
mieux|d|||mjø|mejor|better
mignon|a|mignons|mignonne|mi.ɲɔ̃|mono,lindo|cute
milieu|m|milieux||mi.ljø|medio m,centro m,ambiente m|middle,environment
militaire|a|militaires|militaire|mi.li.tɛʁ|militar|military
militaire|mf|militaires||mi.li.tɛʁ|militar mf|soldier
mille|n|||mil|mil|thousand
milliard|m|milliards||mi.ljaʁ|mil millones m|billion
millier|m|milliers||mi.lje|millar m|thousand
million|m|millions||mi.ljɔ̃|millón m|million
minable|a|minables|minable|mi.nabl|lamentable,penoso|pathetic,shabby
mince|a|minces|mince|mɛ̃s|delgado,fino|slim,thin
mine|f|mines||min|mina f,cara f,aspecto m|mine,look,expression
minimum|m|minimums,(minima)||mi.ni.mɔm|mínimo m|minimum
ministère|m|ministères||mi.nis.tɛʁ|ministerio m|ministry
ministre|mf|ministres||mi.nistʁ|ministro m|minister
minuit|m|||mi.nɥi|medianoche f|midnight
minute|f|minutes||mi.nyt|minuto m|minute
miracle|m|miracles||mi.ʁɑkl|milagro m|miracle
miroir|m|miroirs||mi.ʁwaʁ|espejo m|mirror
mise|f|mises||miz|apuesta f,puesta f|stake,putting
misérable|a|misérables|misérable|mi.ze.ʁabl|miserable|miserable,wretched
misère|f|misères||mi.zɛʁ|miseria f|poverty,misery
mission|f|missions||mi.sjɔ̃|misión f|mission
mobile|a|mobiles|mobile|mɔ.bil|móvil|mobile
mobile|m|mobiles||mɔ.bil|móvil m|motive,mobile
moche|a|moches|moche|mɔʃ|feo|ugly
mode|f|modes||mɔd|moda f|fashion
mode|m|modes||mɔd|modo m|mode,method
modèle|m|modèles||mɔ.dɛl|modelo m|model,pattern
moderne|a|modernes|moderne|mɔ.dɛʁn|moderno|modern
modeste|a|modestes|modeste|mɔ.dɛst|modesto|modest
modifier|v|||mɔ.di.fje|modificar|modify,change
moi|r|||mwa|yo,mí|me
moi-même|r|||mwa.mɛm|yo mismo|myself
moindre|a|moindres|moindre|mwɛ̃dʁ|menor|least,slightest,lesser
moins|d|||mwɛ̃|menos|less,fewer
mois|m|mois||mwa|mes m|month
moitié|f|moitiés||mwa.tje|mitad f|half
moment|m|moments||mɔ.mɑ̃|momento m|moment
mon|t|||mɔ̃|mi|my
monde|m|mondes||mɔ̃d|mundo m,gente f|world,people
mondial|a|mondiaux|mondiale|mɔ̃.djal|mundial|global,worldwide
monnaie|f|monnaies||mɔ.nɛ|moneda f,cambio m,suelto m|change,currency,coin
monsieur|m|messieurs|madame|mə.sjø|señor m,caballero m|sir,gentleman
monstre|m|monstres||mɔ̃stʁ|monstruo m|monster
montagne|f|montagnes||mɔ̃.taɲ|montaña f|mountain
montée|f|montées||mɔ̃.te|subida f,ascenso m|climb,rise,ascent
monter|v|||mɔ̃.te|subir|go up,climb,get on
montre|f|montres||mɔ̃tʁ|reloj m|watch
montrer|v|||mɔ̃.tʁe|mostrar,enseñar|show
moquer|v|||mɔ.ke|burlarse de|mock
moral|a|moraux|morale|mɔ.ʁal|moral|moral
moral|m|||mɔ.ʁal|moral f,ánimo m|morale,spirits
morale|f|||mɔ.ʁal|moral f,moraleja f|morals,moral
morceau|m|morceaux||mɔʁ.so|trozo m,pedazo m|piece,bit
mordre|v|||mɔʁdʁ|morder|bite
morgue|f|morgues||mɔʁɡ|morgue f,depósito de cadáveres m|morgue
mort|f|morts||mɔʁ|muerte f|death
mort|a|morts|morte|mɔʁ|muerto|dead
mortel|a|mortels|mortelle|mɔʁ.tɛl|mortal|deadly,fatal,mortal
mosquée|f|mosquées||mɔs.ke|mezquita f|mosque
mot|m|mots||mo|palabra f,nota f|word,note
mot de passe|m|mots de passe||mo də pas|contraseña f|password
moteur|m|moteurs||mɔ.tœʁ|motor m|engine,motor
motif|m|motifs||mɔ.tif|motivo m,estampado m|motive,reason,pattern
moto|f|motos||mɔ.to|moto f|motorcycle,motorbike
mouche|f|mouches||muʃ|mosca f|fly
mouchoir|m|mouchoirs||mu.ʃwaʁ|pañuelo m|handkerchief,tissue
mouette|f|mouettes||mwɛt|gaviota f|seagull
mouillé|a|mouillés|mouillée|mu.je|mojado|wet
moule|f|moules||mul|mejillón m|mussel
moule|m|moules||mul|molde m|mould,mold
mourir|v|||mu.ʁiʁ|morir|die
moustache|f|moustaches||mus.taʃ|bigote m|mustache
moustique|m|moustiques||mus.tik|mosquito m|mosquito
moutarde|f|||mu.taʁd|mostaza f|mustard
mouton|m|moutons||mu.tɔ̃|oveja f,cordero m,carnero m|sheep,mutton
mouvement|m|mouvements||mu.və.mɑ̃|movimiento m|movement,motion
moyen|m|moyens||mwa.jɛ̃|medio m,manera f|means,way
moyen|a|moyens|moyenne|mwa.jɛ̃|medio,mediano|average,medium
moyenne|f|moyennes||mwa.jɛn|media f,promedio m|average
muet|a|muets|muette|mɥɛ|mudo|mute,silent
multiplier|v|||myl.ti.pli.je|multiplicar|multiply
mur|m|murs||myʁ|pared f,muro m|wall
mûr|a|mûrs|mûre,(mure)|myʁ|maduro|ripe,mature
muscle|m|muscles||myskl|músculo m|muscle
musée|m|musées||my.ze|museo m|museum
musicien|m|musiciens|musicienne|my.zi.sjɛ̃|músico m|musician
musicienne|f|musiciennes|musicien|my.zi.sjɛn|música f|musician
musique|f|musiques||my.zik|música f|music
musulman|a|musulmans|musulmane|my.zyl.mɑ̃|musulmán|Muslim
mystère|m|mystères||mi.stɛʁ|misterio m|mystery
mystérieux|a|mystérieux|mystérieuse|mis.te.ʁjø|misterioso|mysterious
n’importe où|d|||nɛ̃.pɔʁ.t‿u|en cualquier lugar,en cualquier parte|anywhere
n’importe qui|r|||n‿ɛ̃.pɔʁt ki|cualquiera|anyone,anybody
n’importe quoi|r|||n‿ɛ̃.pɔʁ.tə kwa|cualquier cosa,tonterías|anything,nonsense
nager|v|||na.ʒe|nadar|swim
naïf|a|naïfs|naïve|na.if|ingenuo|naive
naissance|f|naissances||nɛ.sɑ̃s|nacimiento m|birth
naître|v|||nɛtʁ|nacer|be born
nana|f|nanas||na.na|chica f,tía f|girl,chick
nappe|f|nappes||nap|mantel m|tablecloth
narrateur|m|narrateurs|narratrice|na.ʁa.tœʁ|narrador m|narrator
narratrice|f|narratrices|narrateur|na.ʁa.tʁis|narradora f|narrator
natation|f|||na.ta.sjɔ̃|natación f|swimming
nation|f|nations||na.sjɔ̃|nación f|nation
national|a|nationaux|nationale|na.sjɔ.nal|nacional|national
nationalité|f|nationalités||na.sjɔ.na.li.te|nacionalidad f|nationality
nature|f|natures||na.tyʁ|naturaleza f|nature
naturel|a|naturels|naturelle|na.ty.ʁɛl|natural|natural
naturellement|d|||na.ty.ʁɛl.mɑ̃|naturalmente|naturally,of course
naturiste|mf|naturistes||na.ty.ʁist|nudista mf|naturist
navette|f|navettes||na.vɛt|lanzadera f|shuttle
navire|m|navires||na.viʁ|barco m,buque m,navío m|ship,vessel
navré|a|navrés|navrée|na.vʁe|lo siento,apenado|sorry,very sorry
ne|d|||nə|no|not
né|a|nés|née|ne|nacido|born
nécessaire|a|nécessaires|nécessaire|ne.se.sɛʁ|necesario|necessary
néerlandais|a|néerlandais|néerlandaise|ne.ɛʁ.lɑ̃.dɛ|neerlandés,holandés|Dutch
négatif|a|négatifs|négative|ne.ɡa.tif|negativo|negative
négociation|f|négociations||ne.ɡɔ.sja.sjɔ̃|negociación f|negotiation
négocier|v|||ne.ɡɔ.sje|negociar|negotiate
neige|f|||nɛʒ|nieve f|snow
neiger|v|||nɛ.ʒe|nevar|snow
nerf|m|nerfs||nɛʁ|nervio m|nerve
nerveux|a|nerveux|nerveuse|nɛʁ.vø|nervioso|nervous
net|a|nets|nette|nɛt|nítido,limpio,neto|clear,clean,net
nettoyer|v|||ne.twa.je|limpiar|clean
neuf|a|neufs|neuve|nœf|nuevo|new,brand new
neuf|n|||nœf|nueve|nine
neuvième|a|neuvièmes|neuvième|nœ.vjɛm|noveno|ninth
neveu|m|neveux|nièce|nə.vø|sobrino m|nephew
nez|m|nez||ne|nariz f|nose
ni|c|||ni|ni|nor,neither
nid|m|nids||ni|nido m|nest
nièce|f|nièces|neveu|njɛs|sobrina f|niece
niveau|m|niveaux||ni.vo|nivel m|level
noble|a|nobles|noble|nɔbl|noble|noble
Noël|m|||nɔ.ɛl|Navidad f|Christmas
noir|a|noirs|noire|nwaʁ|negro,oscuro|black,dark
noisette|f|noisettes||nwa.zɛt|avellana f|hazelnut
noix|f|noix||nwa|nuez f|nut,walnut
nom|m|noms||nɔ̃|nombre m,apellido m|name,last name,noun
nom de famille|m|noms de famille||nɔ̃ də fa.mij|apellido m|last name,surname
nombre|m|nombres||nɔ̃bʁ|número m|number
nombreux|a|nombreux|nombreuse|nɔ̃.bʁø|numeroso|numerous,many
nommer|v|||nɔ.me|nombrar,llamar|name,appoint
non|d|||nɔ̃|no|no
nord|m|||nɔʁ|norte m|north
normal|a|normaux|normale|nɔʁ.mal|normal|normal
normalement|d|||nɔʁ.mal.mɑ̃|normalmente|normally
nos|t|||no|nuestros|our
notamment|d|||nɔ.ta.mɑ̃|especialmente,en particular|in particular,notably
note|f|notes||nɔt|nota f,cuenta f,apunte m|note,grade,bill,mark
noter|v|||nɔ.te|anotar,apuntar|note,write down,grade
notice|f|notices||nɔ.tis|instrucciones fp,folleto m|instructions,leaflet
notre|t|||nɔtʁ|nuestro|our
nôtre|r|||notʁ|nuestro|ours
nourrir|v|||nu.ʁiʁ|alimentar,dar de comer|feed,nourish
nourriture|f|||nu.ʁi.tyʁ|comida f,alimento m|food
nous|r|||nu|nosotros|we,us
nous-mêmes|r|||nu.mɛm|nosotros mismos|ourselves
nouveau|a|nouveaux|nouvelle|nu.vo|nuevo|new
nouvelle|f|nouvelles||nu.vɛl|noticia f,relato corto m,cuento m|news,short story
novembre|m|||nɔ.vɑ̃bʁ|noviembre m|November
nu|a|nus|nue|ny|desnudo|naked,bare
nuage|m|nuages||ny.aʒ|nube f|cloud
nuageux|a|nuageux|nuageuse|nɥa.ʒø|nublado,nuboso|cloudy
nucléaire|a|nucléaires|nucléaire|ny.kle.ɛʁ|nuclear|nuclear
nuit|f|nuits||nɥi|noche f|night
nul|a|nuls|nulle|nyl|nulo,malísimo|useless,hopeless,nil
nulle part|d|||nyl paʁ|en ninguna parte|nowhere
numéro|m|numéros||ny.me.ʁo|número m|number,issue
obéir|v|||ɔ.be.iʁ|obedecer|obey
objectif|m|objectifs||ɔb.ʒɛk.tif|objetivo m|objective,goal,lens
objectif|a|objectifs|objective|ɔb.ʒɛk.tif|objetivo|objective
objection|f|objections||ɔb.ʒɛk.sjɔ̃|objeción f|objection
objet|m|objets||ɔb.ʒɛ|objeto m|object,item
obliger|v|||ɔ.bli.ʒe|obligar|force,oblige
obscur|a|obscurs|obscure|ɔp.skyʁ|oscuro|dark,obscure
obscurité|f|||ɔp.sky.ʁi.te|oscuridad f|darkness
observer|v|||ɔp.sɛʁ.ve|observar|observe,watch
obtenir|v|||ɔp.tə.niʁ|obtener,conseguir|get,obtain
occasion|f|occasions||ɔ.ka.zjɔ̃|ocasión f,oportunidad f|opportunity,occasion
occupé|a|occupés|occupée|ɔ.ky.pe|ocupado|busy,occupied
occuper|v|||ɔ.ky.pe|ocupar|occupy
océan|m|océans||ɔ.se.ɑ̃|océano m|ocean
octobre|m|||ɔk.tɔbʁ|octubre m|October
odeur|f|odeurs||o.dœʁ|olor m|smell,odor
odorat|m|||ɔ.dɔ.ʁa|olfato m|sense of smell
œil|m|yeux||œj|ojo m|eye
œuf|m|œufs||œf|huevo m|egg
œuvre|f|œuvres||œvʁ|obra f|work
officiel|a|officiels|officielle|ɔ.fi.sjɛl|oficial|official
officiellement|d|||ɔ.fi.sjɛl.mɑ̃|oficialmente|officially
officier|m|officiers|officière,(officier)|ɔ.fi.sje|oficial m|officer
officière|f|officières|officier|ɔ.fi.sjɛʁ|oficial m|officer
offre|f|offres||ɔfʁ|oferta f|offer
offrir|v|||ɔ.fʁiʁ|ofrecer,regalar|offer,give
oh|i|||o|oh|oh
oie|f|oies||wa|ganso m,oca f|goose
oignon|m|oignons||ɔ.ɲɔ̃|cebolla f|onion
oiseau|m|oiseaux||wa.zo|pájaro m,ave f|bird
ok|i|||ɔ.ke|de acuerdo,vale|OK
okay|i|||o.ke|de acuerdo,vale|OK
ombre|f|ombres||ɔ̃bʁ|sombra f|shadow,shade
omelette|f|omelettes||ɔm.lɛt|tortilla f|omelet
on|r|||ɔ̃|se,nosotros,uno|we,one,people
oncle|m|oncles|tante|ɔ̃kl|tío m|uncle
ongle|m|ongles||ɔ̃ɡl|uña f|nail,fingernail
onze|n|||ɔ̃z|once|eleven
opéra|m|opéras||ɔ.pe.ʁa|ópera f|opera
opération|f|opérations||ɔ.pe.ʁa.sjɔ̃|operación f|operation,surgery
opérer|v|||ɔ.pe.ʁe|operar|operate,operate on
opinion|f|opinions||ɔ.pi.njɔ̃|opinión f|opinion
opportunité|f|opportunités||ɔ.pɔʁ.ty.ni.te|oportunidad f|opportunity
optimiste|a|optimistes|optimiste|ɔp.ti.mist|optimista|optimistic
option|f|options||ɔp.sjɔ̃|opción f|option
or|m|||ɔʁ|oro m|gold
or|c|||ɔʁ|ahora bien|now,yet
orage|m|orages||ɔ.ʁaʒ|tormenta f|thunderstorm,storm
orange|f|oranges||ɔ.ʁɑ̃ʒ|naranja f|orange
orange|a|orange|orange|ɔ.ʁɑ̃ʒ|naranja|orange
orchestre|m|orchestres||ɔʁ.kɛstʁ|orquesta f|orchestra
ordinaire|a|ordinaires|ordinaire|ɔʁ.di.nɛʁ|ordinario,corriente|ordinary,common
ordinateur|m|ordinateurs||ɔʁ.di.na.tœʁ|ordenador m|computer
ordinateur portable|m|ordinateurs portables||ɔʁ.di.na.tœʁ pɔʁ.tabl|ordenador portátil m,portátil m|laptop
ordonnance|f|ordonnances||ɔʁ.dɔ.nɑ̃s|receta médica f,receta f|prescription
ordre|m|ordres||ɔʁdʁ|orden f|order
ordre du jour|m|ordres du jour||ɔʁ.dʁə dy ʒuʁ|orden del día m|agenda
ordure|f|ordures||ɔʁ.dyʁ|basura f|garbage,trash
ordures|fp|||ɔʁ.dyʁ|basura f|garbage,trash,rubbish
oreille|f|oreilles||ɔ.ʁɛj|oreja f,oído m|ear
oreiller|m|oreillers||ɔ.ʁɛ.je|almohada f|pillow
organisation|f|organisations||ɔʁ.ɡa.ni.za.sjɔ̃|organización f|organization
organiser|v|||ɔʁ.ga.ni.ze|organizar|organize
original|a|originaux|originale|ɔ.ʁi.ʒi.nal|original|original
origine|f|origines||ɔ.ʁi.ʒin|origen m|origin
orteil|m|orteils||ɔʁ.tɛj|dedo del pie m|toe
orthographe|f|||ɔʁ.to.ɡʁaf|ortografía f|spelling
os|m|os||ɔs|hueso m|bone
oser|v|||o.ze|atreverse,osar|dare
otage|m|otages||ɔ.taʒ|rehén m|hostage
ou|c|||u|o|or
où|d|||u|dónde,donde|where
ouais|d|||wɛ|sí|yeah
oublier|v|||u.bli.je|olvidar|forget
ouest|m|||wɛst|oeste m|west
oui|d|||wi|sí|yes
ouïe|f|||wi|oído m|hearing
ouragan|m|ouragans||u.ʁa.ɡɑ̃|huracán m|hurricane
ours|m|ours|ourse|uʁs|oso m|bear
ourse|f|ourses|ours|uʁs|osa f|female bear
outil|m|outils||u.ti|herramienta f|tool
ouvert|a|ouverts|ouverte|u.vɛʁ|abierto|open
ouverture|f|ouvertures||u.vɛʁ.tyʁ|apertura f,abertura f|opening
ouvrier|m|ouvriers|ouvrière|u.vʁi.je|obrero m|worker
ouvrière|f|ouvrières|ouvrier|u.vʁi.jɛʁ|obrera f|worker
ouvrir|v|||u.vʁiʁ|abrir|open
oxygène|m|||ɔk.si.ʒɛn|oxígeno m|oxygen
page|f|pages||paʒ|página f|page
paie|f|paies||pɛ|paga f,sueldo m|pay,wages
pain|m|pains||pɛ̃|pan m|bread
pain complet|m|pains complets||pɛ̃ kɔ̃.plɛ|pan integral m|wholemeal bread,whole-wheat bread
paire|f|paires||pɛʁ|par m|pair
paix|f|||pɛ|paz f|peace
palais|m|palais||pa.lɛ|palacio m,paladar m|palace,palate
panda|m|pandas||pɑ̃.da|panda m|panda
panier|m|paniers||pa.nje|cesta f|basket
panique|f|paniques||pa.nik|pánico m|panic
panne|f|pannes||pan|avería f|breakdown,failure
panneau|m|panneaux||pa.no|panel m,señal f,cartel m|sign,panel
panneau solaire|m|panneaux solaires||pa.no sɔ.lɛʁ|panel solar m,placa solar f|solar panel
pansement|m|pansements||pɑ̃s.mɑ̃|tirita f,vendaje m|bandage
pantalon|m|pantalons||pɑ̃.ta.lɔ̃|pantalón m,pantalones mp|pants,trousers
papa|m|papas|maman|pa.pa|papá m|dad,daddy
pape|m|papes||pap|papa m|pope
papi|m|papis|mamie|pa.pi|abuelito m,yayo m|grandpa
papier|m|papiers||pa.pje|papel m|paper
papillon|m|papillons||pa.pi.jɔ̃|mariposa f|butterfly
Pâques|fp|||pak|Pascua f,Semana Santa f|Easter
paquet|m|paquets||pa.kɛ|paquete m|package,pack,parcel
par|p|||paʁ|por|by,through,per
par cœur|d|||paʁ kœʁ|de memoria|by heart
par exemple|d|||pa.ʁ‿ɛɡ.zɑ̃pl|por ejemplo|for example
par hasard|d|||pa.ʁ‿a.zaʁ|por casualidad|by chance
par-dessus|p|||paʁ də.sy|por encima de|over
paradis|m|paradis||pa.ʁa.di|paraíso m|paradise,heaven
paraître|v|||pa.ʁɛtʁ|parecer,aparecer|seem,appear,look
parapluie|m|parapluies||pa.ʁa.plɥi|paraguas m|umbrella
parasol|m|parasols||pa.ʁa.sɔl|sombrilla f|parasol,beach umbrella
parc|m|parcs||paʁk|parque m|park
parce que|c|||paʁs kə|porque|because
pardon|i|||paʁ.dɔ̃|perdón|sorry,excuse me
pardon|m|pardons||paʁ.dɔ̃|perdón m|forgiveness,pardon
pardonner|v|||paʁ.dɔ.ne|perdonar|forgive,pardon
pareil|a|pareils|pareille|pa.ʁɛj|igual,parecido|similar,same,alike
parent|m|parents|parente|pa.ʁɑ̃|padre m,pariente m|parent,relative
parente|f|parentes|parent|pa.ʁɑ̃t|pariente f|relative
parents|mp|||pa.ʁɑ̃|padres mp|parents
paresseux|a|paresseux|paresseuse|pa.ʁɛ.sø|perezoso,vago|lazy
parfait|a|parfaits|parfaite|paʁ.fɛ|perfecto|perfect
parfaitement|d|||paʁ.fɛt.mɑ̃|perfectamente|perfectly
parfois|d|||paʁ.fwa|a veces|sometimes
parfum|m|parfums||paʁ.fœ̃|perfume m,sabor m|perfume,flavor,scent
pari|m|paris||pa.ʁi|apuesta f|bet
parier|v|||pa.ʁje|apostar|bet
Paris|m|||pa.ʁi|París m|Paris
parking|m|parkings||paʁ.kiŋ|aparcamiento m,parking m|parking lot,car park
parler|v|||paʁ.le|hablar|speak,talk
parmi|p|||paʁ.mi|entre|among
parole|f|paroles||pa.ʁɔl|palabra f|word,speech
paroles|fp|||pa.ʁɔl|letra f|lyrics
parrain|m|parrains|marraine|pa.ʁɛ̃|padrino m|godfather
part|f|parts||paʁ|parte f,porción f|share,part,slice
partage|m|partages||paʁ.taʒ|reparto m|sharing
partager|v|||paʁ.ta.ʒe|compartir,repartir|share,divide
partenaire|mf|partenaires||paʁ.tə.nɛʁ|compañero m,socio m,pareja f|partner
parti|m|partis||paʁ.ti|partido m|party
participer|v|||paʁ.ti.si.pe|participar|participate,take part
particulier|a|particuliers|particulière|paʁ.ti.ky.lje|particular,especial|particular,special,private
particulièrement|d|||paʁ.ti.ky.ljɛʁ.mɑ̃|particularmente,especialmente|particularly,especially
partie|f|parties||paʁ.ti|parte f,partida f|part,game
partir|v|||paʁ.tiʁ|irse,salir,marcharse|leave,go away
partout|d|||paʁ.tu|por todas partes,en todas partes|everywhere
pas|d|||pa|no|not
pas|m|pas||pa|paso m|step
passage|m|passages||pɑ.saʒ|paso m,pasaje m|passage,way
passager|m|passagers|passagère|pa.sa.ʒe|pasajero m|passenger
passagère|f|passagères|passager|pa.sa.ʒɛʁ|pasajera f|passenger
passé|m|||pa.se|pasado m|past
passé|a|passés|passée|pa.se|pasado|past,last
passe-temps|m|passe-temps||pas.tɑ̃|pasatiempo m|hobby,pastime
passeport|m|passeports||pas.pɔʁ|pasaporte m|passport
passer|v|||pa.se|pasar|pass,spend,go past
passif|a|passifs|passive|pa.sif|pasivo|passive
passion|f|passions||pa.sjɔ̃|pasión f|passion
passionnant|a|passionnants|passionnante|pa.sjo.nɑ̃|apasionante|exciting,fascinating
pastèque|f|pastèques||pas.tɛk|sandía f|watermelon
pasteur|m|pasteurs||pas.tœʁ|pastor m|pastor,minister
pâte|f|pâtes||pɑt|masa f,pasta f|dough,paste
pâtes|fp|||pɑt|pasta f|pasta
pathétique|a|pathétiques|pathétique|pa.te.tik|patético|pathetic
patience|f|||pa.sjɑ̃s|paciencia f|patience
patient|a|patients|patiente|pa.sjɑ̃|paciente|patient
patient|m|patients|patiente|pa.sjɑ̃|paciente m|patient
patiente|f|patientes|patient|pa.sjɑ̃t|paciente f|patient
patienter|v|||pa.sjɑ̃.te|esperar|wait,be patient
patinage|m|||pa.ti.naʒ|patinaje m|skating
patiner|v|||pa.ti.ne|patinar|skate
pâtisserie|f|pâtisseries||pɑ.tis.ʁi|pastelería f,pastel m|pastry shop,pastry
patron|m|patrons|patronne|pa.tʁɔ̃|jefe m,patrón m|boss,owner,pattern
patronne|f|patronnes|patron|pa.tʁɔn|jefa f,patrona f|boss,owner
patrouille|f|patrouilles||pa.tʁuj|patrulla f|patrol
patte|f|pattes||pat|pata f|paw,leg
pause|f|pauses||poz|pausa f,descanso m|break,pause
pauvre|a|pauvres|pauvre|povʁ|pobre|poor
pauvreté|f|||po.vʁə.te|pobreza f|poverty
payer|v|||pe.je|pagar|pay,pay for
pays|m|pays||pe.i|país m|country
paysage|m|paysages||pe.i.zaʒ|paisaje m|landscape,scenery
peau|f|peaux||po|piel f|skin
péché|m|péchés||pe.ʃe|pecado m|sin
pêche|f|pêches||pɛʃ|pesca f,melocotón m|fishing,peach
pêcher|v|||pe.ʃe|pescar|fish
peigne|m|peignes||pɛɲ|peine m|comb
peignoir|m|peignoirs||pɛ.ɲwaʁ|albornoz m,bata f|bathrobe,dressing gown
peindre|v|||pɛ̃dʁ|pintar|paint
peine|f|peines||pɛn|pena f|sorrow,trouble,sentence
peintre|mf|peintres||pɛ̃tʁ|pintor m|painter
peinture|f|peintures||pɛ̃.tyʁ|pintura f|painting,paint
pendant|p|||pɑ̃.dɑ̃|durante|during,for
pendant que|c|||pɑ̃.dɑ̃ kə|mientras|while
pendre|v|||pɑ̃dʁ|colgar,ahorcar|hang
péniche|f|péniches||pe.niʃ|barcaza f|barge
pénis|m|pénis||pe.nis|pene m|penis
pensée|f|pensées||pɑ̃.se|pensamiento m|thought
penser|v|||pɑ̃.se|pensar|think
pension|f|pensions||pɑ̃.sjɔ̃|pensión f,internado m|pension,boarding school
percevoir|v|||pɛʁ.sə.vwaʁ|percibir|perceive
perdant|m|perdants|perdante|pɛʁ.dɑ̃|perdedor m|loser
perdante|f|perdantes|perdant|pɛʁ.dɑ̃t|perdedora f|loser
perdre|v|||pɛʁdʁ|perder|lose
perdu|a|perdus|perdue|pɛʁ.dy|perdido|lost
père|m|pères|mère|pɛʁ|padre m|father
périmètre|m|périmètres||pe.ʁi.mɛtʁ|perímetro m|perimeter
période|f|périodes||pe.ʁjɔd|período m|period,time
permettre|v|||pɛʁ.mɛtʁ|permitir|allow,permit,let
permis|m|permis||pɛʁ.mi|permiso m,carné m|license,permit
permis de conduire|m|permis de conduire||pɛʁ.mi də kɔ̃.dɥiʁ|carné de conducir m,permiso de conducir m|driver’s license,driving licence
permission|f|permissions||pɛʁ.mi.sjɔ̃|permiso m|permission,leave
perroquet|m|perroquets||pɛ.ʁɔ.kɛ|loro m,papagayo m|parrot
personnage|m|personnages||pɛʁ.sɔ.naʒ|personaje m|character
personnalité|f|personnalités||pɛʁ.sɔ.na.li.te|personalidad f|personality
personne|f|personnes||pɛʁ.sɔn|persona f|person
personne|r|||pɛʁ.sɔn|nadie|nobody,no one,anyone
personnel|a|personnels|personnelle|pɛʁ.sɔ.nɛl|personal|personal
personnel|m|personnels||pɛʁ.sɔ.nɛl|personal m|staff,personnel
personnellement|d|||pɛʁ.sɔ.nɛl.mɑ̃|personalmente|personally
persuader|v|||pɛʁ.sɥa.de|persuadir|persuade
perte|f|pertes||pɛʁt|pérdida f|loss
peser|v|||pə.ze|pesar|weigh
pessimiste|a|pessimistes|pessimiste|pe.si.mist|pesimista|pessimistic
petit|a|petits|petite|pə.ti|pequeño|small,little,short
petit ami|m|petits amis|petite amie|pə.ti.t‿a.mi|novio m|boyfriend
petit déjeuner|m|petits déjeuners||pə.ti de.ʒœ.ne|desayuno m|breakfast
petit pois|m|petits pois||pə.ti pwa|guisante m|pea
petit-déjeuner|m|petits-déjeuners||pə.ti de.ʒœ.ne|desayuno m|breakfast
petit-fils|m|petits-fils|petite-fille|pə.ti.fis|nieto m|grandson
petite amie|f|petites amies|petit ami|pə.ti.t‿a.mi|novia f|girlfriend
petite-fille|f|petites-filles|petit-fils|pə.tit.fij|nieta f|granddaughter
petits-enfants|mp|||pə.ti.z‿ɑ̃.fɑ̃|nietos mp|grandchildren
pétrin|m|pétrins||pe.tʁɛ̃|lío m,apuro m|mess,jam
pétrir|v|||pe.tʁiʁ|amasar|knead
pétrole|m|||pe.tʁɔl|petróleo m|oil,petroleum
peu|d|||pø|poco|little,not much
peuple|m|peuples||pœpl|pueblo m|people
peur|f|peurs||pœʁ|miedo m|fear
peut-être|d|||pø.t‿ɛtʁ|quizás,tal vez,a lo mejor|maybe,perhaps
pharmacie|f|pharmacies||faʁ.ma.si|farmacia f|pharmacy,drugstore
pharmacien|m|pharmaciens|pharmacienne|faʁ.ma.sjɛ̃|farmacéutico m|pharmacist
pharmacienne|f|pharmaciennes|pharmacien|faʁ.ma.sjɛn|farmacéutica f|pharmacist
phase|f|phases||fɑz|fase f|phase
philosophe|mf|philosophes||fi.lɔ.zɔf|filósofo m|philosopher
philosophie|f|||fi.lɔ.zɔ.fi|filosofía f|philosophy
phoque|m|phoques||fɔk|foca f|seal
photo|f|photos||fɔ.to|foto f|photo,picture
photographe|mf|photographes||fɔ.tɔ.ɡʁaf|fotógrafo m|photographer
phrase|f|phrases||fʁɑz|frase f,oración f|sentence,phrase
physicien|m|physiciens|physicienne|fi.zi.sjɛ̃|físico m|physicist
physicienne|f|physiciennes|physicien|fi.zi.sjɛn|física f|physicist
physique|f|||fi.zik|física f|physics
physique|a|physiques|physique|fi.zik|físico|physical
physique|m|||fi.zik|físico m|physique
piano|m|pianos||pja.no|piano m|piano
pièce|f|pièces||pjɛs|habitación f,moneda f,pieza f,obra de teatro f|room,coin,piece,play
pièce de théâtre|f|pièces de théâtre||pjɛs də te.atʁ|obra de teatro f|play
pied|m|pieds||pje|pie m|foot
piège|m|pièges||pjɛʒ|trampa f|trap
piéger|v|||pje.ʒe|atrapar,tender una trampa a|trap
pierre|f|pierres||pjɛʁ|piedra f|stone
piéton|m|piétons|piétonne|pje.tɔ̃|peatón m|pedestrian
piétonne|f|piétonnes|piéton|pje.tɔn|peatona f|pedestrian
pigeon|m|pigeons||pi.ʒɔ̃|paloma f|pigeon
pile|f|piles||pil|pila f,montón m|battery,pile,stack
pilote|mf|pilotes||pi.lɔt|piloto mf|pilot,driver
pilule|f|pilules||pi.lyl|píldora f,pastilla f|pill
pingouin|m|pingouins||pɛ̃.ɡwɛ̃|pingüino m|penguin
pipe|f|pipes||pip|pipa f|pipe
pipi|m|||pi.pi|pipí m,pis m|pee
piquer|v|||pi.ke|picar,pinchar,birlar|sting,prick,steal
piqûre|f|piqûres||pi.kyʁ|picadura f,inyección f|sting,bite,injection
pirate|m|pirates||pi.ʁat|pirata m|pirate
pire|a|pires|pire|piʁ|peor|worse,worst
piscine|f|piscines||pi.sin|piscina f|swimming pool,pool
pisse|f|||pis|meada f,pis m|piss
pisser|v|||pi.se|mear|piss,pee
piste|f|pistes||pist|pista f|track,trail,runway,slope
pistolet|m|pistolets||pis.tɔ.lɛ|pistola f|pistol,gun
pitié|f|||pi.tje|piedad f,lástima f|pity,mercy
pizza|f|pizzas||pid.za|pizza f|pizza
placard|m|placards||pla.kaʁ|armario m|cupboard,closet
place|f|places||plas|plaza f,sitio m,lugar m,entrada f|square,seat,place,room,ticket
placer|v|||pla.se|colocar,situar|place,put
plafond|m|plafonds||pla.fɔ̃|techo m|ceiling
plage|f|plages||plaʒ|playa f|beach
plaie|f|plaies||plɛ|herida f,llaga f|wound
plaindre|v|||plɛ̃dʁ|compadecer|pity,feel sorry for
plainte|f|plaintes||plɛ̃t|queja f,denuncia f|complaint
plaire|v|||plɛʁ|gustar|please,appeal to
plaisanterie|f|plaisanteries||plɛ.zɑ̃.tʁi|broma f|joke
plaisir|m|plaisirs||ple.ziʁ|placer m,gusto m|pleasure
plan|m|plans||plɑ̃|plan m,plano m,mapa m|plan,map
planche|f|planches||plɑ̃ʃ|tabla f|board,plank
planète|f|planètes||pla.nɛt|planeta m|planet
plante|f|plantes||plɑ̃t|planta f|plant
plaque|f|plaques||plak|placa f,matrícula f|plate,plaque,sheet
plastique|m|plastiques||plas.tik|plástico m|plastic
plat|m|plats||pla|plato m,fuente f|dish,course
plat|a|plats|plate|pla|llano,plano|flat
plat du jour|m|plats du jour||pla dy ʒuʁ|plato del día m|dish of the day
plat principal|m|plats principaux||pla pʁɛ̃.si.pal|plato principal m|main course
plateau|m|plateaux||pla.to|bandeja f,plató m,meseta f|tray,set,plateau
plein|a|pleins|pleine|plɛ̃|lleno|full
pleurer|v|||plœ.ʁe|llorar|cry,weep
pleuvoir|v|||plø.vwaʁ|llover|rain
plier|v|||pli.je|doblar,plegar|fold,bend
plomb|m|||plɔ̃|plomo m|lead
plombier|m|plombiers|plombière|plɔ̃.bje|fontanero m|plumber
plombière|f|plombières|plombier|plɔ̃.bjɛʁ|fontanera f|plumber
plonger|v|||plɔ̃.ʒe|bucear,zambullirse,sumergir|dive,plunge
pluie|f|pluies||plɥi|lluvia f|rain
plume|f|plumes||plym|pluma f|feather
plupart|f|||ply.paʁ|mayoría f,mayor parte m|most,majority
pluriel|m|pluriels||ply.ʁjɛl|plural m|plural
plus|d|||ply|más|more
plusieurs|t|||ply.zjœʁ|varios|several
plutôt|d|||ply.to|más bien,bastante|rather,quite
pluvieux|a|pluvieux|pluvieuse|ply.vjø|lluvioso|rainy
pneu|m|pneus||pnø|neumático m|tire
poche|f|poches||pɔʃ|bolsillo m|pocket
poêle|f|poêles||pwal|sartén f|frying pan
poêle|m|poêles||pwal|estufa f|stove
poème|m|poèmes||pɔ.ɛm|poema m|poem
poésie|f|||pɔ.e.zi|poesía f|poetry
poète|m|poètes|poétesse|pɔ.ɛt|poeta m|poet
poétesse|f|poétesses|poète|pɔ.e.tɛs|poetisa f,poeta f|poet
poids|m|poids||pwa|peso m|weight
poignée|f|poignées||pwa.ɲe|puñado m,picaporte m|handful,handle
poignet|m|poignets||pwa.ɲɛ|muñeca f|wrist
poil|m|poils||pwal|pelo m|hair,fur
poing|m|poings||pwɛ̃|puño m|fist
point|m|points||pwɛ̃|punto m|point,dot,period
point de vue|m|points de vue||pwɛ̃ də vy|punto de vista m|point of view
pointe|f|pointes||pwɛ̃t|punta f|tip,point
pointu|a|pointus|pointue|pwɛ̃.ty|puntiagudo|pointed,sharp
pointure|f|pointures||pwɛ̃.tyʁ|número m|shoe size
poire|f|poires||pwaʁ|pera f|pear
poison|m|poisons||pwa.zɔ̃|veneno m|poison
poisson|m|poissons||pwa.sɔ̃|pez m,pescado m|fish
poitrine|f|poitrines||pwa.tʁin|pecho m|chest,breast
poivre|m|||pwavʁ|pimienta f|pepper
poivron|m|poivrons||pwa.vʁɔ̃|pimiento m|bell pepper,pepper
poli|a|polis|polie|po.li|educado,cortés|polite
police|f|||pɔ.lis|policía f|police
policier|m|policiers|policière|pɔ.li.sje|policía m|police officer,policeman
policier|a|policiers|policière|pɔ.li.sje|policial,policíaco|police,detective
policière|f|policières|policier|pɔ.li.sjɛʁ|policía f|police officer,policewoman
politesse|f|||pɔ.li.tɛs|cortesía f,educación f|politeness
politique|f|||pɔ.li.tik|política f|politics,policy
politique|a|politiques|politique|pɔ.li.tik|político|political
polluer|v|||pɔ.lɥe|contaminar|pollute
pollution|f|||pɔ.ly.sjɔ̃|contaminación f|pollution
polonais|a|polonais|polonaise|pɔ.lɔ.nɛ|polaco|Polish
polyvalent|a|polyvalents|polyvalente|pɔ.li.va.lɑ̃|polivalente,versátil|versatile
pomme|f|pommes||pɔm|manzana f|apple
pomme de terre|f|pommes de terre||pɔm də tɛʁ|patata f|potato
pompier|m|pompiers|pompière|pɔ̃.pje|bombero m|firefighter
pompière|f|pompières|pompier|pɔ̃.pjɛʁ|bombera f|firefighter
pont|m|ponts||pɔ̃|puente m|bridge
populaire|a|populaires|populaire|pɔ.py.lɛʁ|popular|popular
population|f|populations||pɔ.py.la.sjɔ̃|población f|population
porc|m|||pɔʁ|cerdo m|pig,pork
port|m|ports||pɔʁ|puerto m|port,harbor
portable|m|portables||pɔʁ.tabl|móvil m,portátil m|cell phone,laptop,mobile phone
portable|a|portables|portable|pɔʁ.tabl|portátil|portable
porte|f|portes||pɔʁt|puerta f|door,gate
porte-monnaie|m|porte-monnaie,(porte-monnaies)||pɔʁ.t(ə).mɔ.nɛ|monedero m|purse,coin purse
portée|f|portées||pɔ.ʁte|alcance m,camada f|reach,range,scope,litter
portefeuille|m|portefeuilles||pɔʁ.tə.fœj|cartera f|wallet
porter|v|||pɔʁ.te|llevar|carry,wear
portrait|m|portraits||pɔʁ.tʁɛ|retrato m|portrait
portugais|a|portugais|portugaise|pɔʁ.ty.ɡɛ|portugués|Portuguese
portugais|m|||pɔʁ.ty.ɡɛ|portugués m|Portuguese
pose|f|poses||poz|pose f|pose
poser|v|||po.ze|poner,colocar|put,put down,ask
positif|a|positifs|positive|pɔ.zi.tif|positivo|positive
position|f|positions||po.zi.sjɔ̃|posición f|position
posséder|v|||pɔ.se.de|poseer|own,possess
possession|f|possessions||pɔ.sɛ.sjɔ̃|posesión f|possession
possibilité|f|possibilités||pɔ.si.bi.li.te|posibilidad f|possibility
possible|a|possibles|possible|pɔ.sibl|posible|possible
poste|m|postes||pɔst|puesto m,cargo m|position,job,post
poste|f|postes||pɔst|correos m,correo m|post office,mail
pot|m|pots||po|tarro m,bote m,maceta f|pot,jar
pote|m|potes||pɔt|colega m,amigo m|buddy,mate
potentiel|m|potentiels||pɔ.tɑ̃.sjɛl|potencial m|potential
poubelle|f|poubelles||pu.bɛl|cubo de basura m,papelera f,basura f|trash can,garbage can,bin
pouce|m|pouces||pus|pulgar m,pulgada f|thumb,inch
poudre|f|poudres||pudʁ|polvo m,pólvora f|powder
poule|f|poules|coq|pul|gallina f|hen
poulet|m|poulets||pu.lɛ|pollo m|chicken
poumon|m|poumons||pu.mɔ̃|pulmón m|lung
poupée|f|poupées||pu.pe|muñeca f|doll
pour|p|||puʁ|para,por|for,to,in order to
pour que|c|||puʁ kə|para que|so that
pourboire|m|pourboires||puʁ.bwaʁ|propina f|tip
pourquoi|d|||puʁ.kwa|por qué|why
pourri|a|pourris|pourrie|pu.ʁi|podrido|rotten
poursuivre|v|||puʁ.sɥivʁ|perseguir,continuar,proseguir|pursue,continue,chase,sue
pourtant|d|||puʁ.tɑ̃|sin embargo|yet,however
pousser|v|||pu.se|empujar,crecer|push,grow
poussière|f|poussières||pu.sjɛʁ|polvo m|dust
poussin|m|poussins||pu.sɛ̃|pollito m|chick
pouvoir|v|||pu.vwaʁ|poder|can,be able to
pouvoir|m|pouvoirs||pu.vwaʁ|poder m|power
pratique|a|pratiques|pratique|pʁa.tik|práctico|practical,handy,convenient
pratique|f|pratiques||pʁa.tik|práctica f|practice
pratiquement|d|||pʁa.tik.mɑ̃|prácticamente|practically,virtually
précédemment|d|||pʁe.se.da.mɑ̃|anteriormente|previously
précieux|a|précieux|précieuse|pʁe.sjø|precioso,valioso|precious,valuable
précis|a|précis|précise|pʁe.si|preciso,exacto|precise,accurate
précisément|d|||pʁe.si.ze.mɑ̃|precisamente|precisely
préciser|v|||pʁe.si.ze|precisar|specify,clarify
préféré|a|préférés|préférée|pʁe.fe.ʁe|favorito,preferido|favorite
préférer|v|||pʁe.fe.ʁe|preferir|prefer
préjugé|m|préjugés||pʁe.ʒy.ʒe|prejuicio m|prejudice
premier|a|premiers|première|pʁə.mje|primero|first
premièrement|d|||pʁə.mjɛʁ.mɑ̃|en primer lugar,primeramente|firstly,first
prendre|v|||pʁɑ̃dʁ|tomar,coger|take,have
prendre sa retraite|e|||pʁɑ̃.dʁə sa ʁə.tʁɛt|jubilarse|retire
prénom|m|prénoms||pʁe.nɔ̃|nombre m,nombre de pila m|first name
préparer|v|||pʁe.pa.ʁe|preparar|prepare,make
près|d|||pʁɛ|cerca|near,close
près de|p|||pʁɛ də|cerca de|near,close to
présence|f|présences||pʁe.zɑ̃s|presencia f|presence
présent|a|présents|présente|pʁe.zɑ̃|presente|present
présent|m|||pʁe.zɑ̃|presente m|present
présentateur|m|présentateurs|présentatrice|pʁe.zɑ̃.ta.tœʁ|presentador m|presenter,host
présentatrice|f|présentatrices|présentateur|pʁe.zɑ̃.ta.tʁis|presentadora f|presenter,host
présenter|v|||pʁe.zɑ̃.te|presentar|introduce,present
préservatif|m|préservatifs||pʁe.zɛʁ.va.tif|preservativo m,condón m|condom
président|m|présidents|présidente|pʁe.zi.dɑ̃|presidente m|president,chairman
présidente|f|présidentes|président|pʁe.zi.dɑ̃t|presidenta f|president
presque|d|||pʁɛsk|casi|almost,nearly
presse|f|presses||pʁɛs|prensa f|press
pressé|a|pressés|pressée|pʁe.se|con prisa|in a hurry,rushed
presser|v|||pʁɛ.se|exprimir,apretar|squeeze,press
pression|f|pressions||pʁɛ.sjɔ̃|presión f|pressure
prêt|a|prêts|prête|pʁɛ|listo,preparado|ready
prêt|m|prêts||pʁɛ|préstamo m|loan
prétendre|v|||pʁe.tɑ̃dʁ|pretender,afirmar|claim
prêter|v|||pʁe.te|prestar|lend
prêtre|m|prêtres|prêtresse|pʁɛtʁ|sacerdote m,cura m|priest
prêtresse|f|prêtresses|prêtre|pʁɛ.tʁɛs|sacerdotisa f|priestess
preuve|f|preuves||pʁœv|prueba f|proof,evidence
prévenir|v|||pʁev.niʁ|avisar,prevenir|warn,let know,prevent
prévoir|v|||pʁe.vwaʁ|prever|plan,foresee,expect
prévu|a|prévus|prévue|pʁe.vy|previsto|planned,expected
prier|v|||pʁi.je|rezar,rogar|pray,beg
prière|f|prières||pʁi.jɛʁ|oración f,ruego m|prayer
prime|f|primes||pʁim|prima f,bonificación f|bonus,premium
prince|m|princes|princesse|pʁɛ̃s|príncipe m|prince
princesse|f|princesses|prince|pʁɛ̃.sɛs|princesa f|princess
principal|a|principaux|principale|pʁɛ̃.si.pal|principal|main,principal
principe|m|principes||pʁɛ̃.sip|principio m|principle
printemps|m|printemps||pʁɛ̃.tɑ̃|primavera f|spring
priorité|f|priorités||pʁi.jɔ.ʁi.te|prioridad f|priority
prise|f|prises||pʁiz|toma f,enchufe m|socket,outlet,catch
prison|f|prisons||pʁi.zɔ̃|prisión f,cárcel f|prison,jail
prisonnier|m|prisonniers|prisonnière|pʁi.zɔ.nje|prisionero m,preso m|prisoner
prisonnière|f|prisonnières|prisonnier|pʁi.zɔ.njɛʁ|prisionera f,presa f|prisoner
privé|a|privés|privée|pʁi.ve|privado|private
priver|v|||pʁi.ve|privar|deprive
prix|m|prix||pʁi|precio m,premio m|price,prize,cost
pro|mf|pros||pʁo|profesional mf|pro
probable|a|probables|probable|pʁɔ.ba.bl(ə)|probable|likely,probable
probablement|d|||pʁɔ.ba.blə.mɑ̃|probablemente|probably
problème|m|problèmes||pʁɔ.blɛm|problema m|problem
procédure|f|procédures||pʁɔ.se.dyʁ|procedimiento m|procedure
procès|m|procès||pʁɔ.sɛ|juicio m,proceso m|trial,lawsuit
processus|m|processus||pʁɔ.se.sys|proceso m|process
prochain|a|prochains|prochaine|pʁɔ.ʃɛ̃|próximo,siguiente|next
prochainement|d|||pʁɔ.ʃɛn.mɑ̃|próximamente|soon,shortly
proche|a|proches|proche|pʁɔʃ|cercano,próximo|close,near
procureur|m|procureurs|procureure,(procureur)|pʁɔ.ky.ʁœʁ|fiscal m|prosecutor,district attorney
procureure|f|procureures|procureur|pʁɔ.ky.ʁœʁ|fiscal f|prosecutor,district attorney
producteur|m|producteurs|productrice|pʁɔ.dyk.tœʁ|productor m|producer
production|f|productions||pʁɔ.dyk.sjɔ̃|producción f|production
productrice|f|productrices|producteur|pʁɔ.dyk.tʁis|productora f|producer
produire|v|||pʁɔ.dɥiʁ|producir|produce
produit|m|produits||pʁɔ.dɥi|producto m|product
prof|mf|profs||pʁɔf|profesor m,profe mf|teacher
professeur|m|professeurs|professeure,(professeur)|pʁɔ.fɛ.sœʁ|profesor m|teacher,professor
professeure|f|professeures|professeur|pʁɔ.fɛ.sœʁ|profesora f|teacher,professor
professionnel|a|professionnels|professionnelle|pʁɔ.fɛ.sjɔ.nɛl|profesional|professional
professionnel|m|professionnels|professionnelle|pʁɔ.fɛ.sjɔ.nɛl|profesional m|professional
professionnelle|f|professionnelles|professionnel|pʁɔ.fɛ.sjɔ.nɛl|profesional f|professional
profil|m|profils||pʁɔ.fil|perfil m|profile
profit|m|profits||pʁɔ.fi|beneficio m,provecho m|profit,benefit
profiter|v|||pʁɔ.fi.te|aprovechar,disfrutar|enjoy,take advantage,benefit
profond|a|profonds|profonde|pʁɔ.fɔ̃|profundo|deep,profound
profondément|d|||pʁɔ.fɔ̃.de.mɑ̃|profundamente|deeply
programme|m|programmes||pʁɔ.ɡʁam|programa m|program,schedule
progrès|m|progrès||pʁɔ.ɡʁɛ|progreso m|progress
projet|m|projets||pʁɔ.ʒɛ|proyecto m|project,plan
prolonger|v|||pʁɔ.lɔ̃.ʒe|prolongar|extend,prolong
promenade|f|promenades||pʁɔm.nad|paseo m|walk,stroll
promener|v|||pʁɔ.mə.ne|pasear|walk,take for a walk
promesse|f|promesses||pʁɔ.mɛs|promesa f|promise
promettre|v|||pʁɔ.mɛtʁ|prometer|promise
promotion|f|promotions||pʁɔ.mɔ.sjɔ̃|ascenso m,promoción f|promotion
prononcer|v|||pʁɔ.nɔ̃.se|pronunciar|pronounce
prononciation|f|prononciations||pʁo.nɔ̃.sja.sjɔ̃|pronunciación f|pronunciation
propos|m|propos||pʁɔ.po|palabras f,comentario m|remarks,comments
proposer|v|||pʁɔ.po.ze|proponer|suggest,propose,offer
proposition|f|propositions||pʁɔ.pɔ.zi.sjɔ̃|propuesta f,proposición f|proposal,suggestion,offer
propre|a|propres|propre|pʁɔpʁ|limpio,propio|clean,own
propriétaire|mf|propriétaires||pʁɔ.pʁi.je.tɛʁ|propietario m,dueño m|owner,landlord
propriété|f|propriétés||pʁɔ.pʁi.je.te|propiedad f|property,ownership
prostituée|f|prostituées||pʁɔs.ti.tɥe|prostituta f|prostitute
protection|f|protections||pʁɔ.tɛk.sjɔ̃|protección f|protection
protéger|v|||pʁɔ.te.ʒe|proteger|protect
protocole|m|protocoles||pʁɔ.tɔ.kɔl|protocolo m|protocol
prouver|v|||pʁu.ve|probar,demostrar|prove
provisoire|a|provisoires|provisoire|pʁɔ.vi.zwaʁ|provisional|provisional,temporary
provoquer|v|||pʁɔ.vɔ.ke|provocar|cause,provoke
prudence|f|||pʁy.dɑ̃s|prudencia f,precaución f|caution,prudence
prudent|a|prudents|prudente|pʁy.dɑ̃|prudente,cuidadoso|careful,cautious
prune|f|prunes||pʁyn|ciruela f|plum
pruneau|m|pruneaux||pʁy.no|ciruela pasa f|prune
psy|mf|psys||psi|psicólogo m,psiquiatra mf|shrink,therapist
pub|f|pubs||pyb|publicidad f,anuncio m|ad,advertising
pub|m|pubs||pyb|pub m|pub
public|a|publics|publique|py.blik|público|public
public|m|publics||py.blik|público m|public,audience
publicitaire|a|publicitaires|publicitaire|py.bli.si.tɛʁ|publicitario|advertising
publicité|f|publicités||py.bli.si.te|publicidad f,anuncio m|advertising,advertisement,advert
publier|v|||py.bli.je|publicar|publish
puce|f|puces||pys|pulga f,chip m|flea,chip
puis|d|||pɥi|después,luego|then
puisque|c|||pɥisk|ya que,puesto que|since,because
puissance|f|puissances||pɥi.sɑ̃s|potencia f,poder m|power,strength
puissant|a|puissants|puissante|pɥi.sɑ̃|potente,poderoso|powerful
puits|m|puits||pɥi|pozo m|well
pull|m|pulls||pyl|jersey m,suéter m|sweater,jumper
punir|v|||py.niʁ|castigar|punish
punition|f|punitions||py.ni.sjɔ̃|castigo m|punishment
pur|a|purs|pure|pyʁ|puro|pure
putain|i|||py.tɛ̃|joder|fuck,damn
putain|f|putains||py.tɛ̃|puta f|whore
pute|f|putes||pyt|puta f|whore
puzzle|m|puzzles||pœ.zœl|puzle m,rompecabezas m|jigsaw puzzle
pyjama|m|pyjamas||pi.ʒa.ma|pijama m|pajamas
qu’est-ce que|r|||k‿ɛs kə|qué|what
quai|m|quais||kɛ|andén m,muelle m|platform,quay
qualité|f|qualités||ka.li.te|calidad f,cualidad f|quality
quand|c|||kɑ̃|cuándo,cuando|when
quant à|p|||kɑ̃.t‿a|en cuanto a|as for,as to
quantité|f|quantités||kɑ̃.ti.te|cantidad f|quantity,amount
quarantaine|f|||ka.ʁɑ̃.tɛn|cuarentena f|quarantine,about forty
quarante|n|||ka.ʁɑ̃t|cuarenta|forty
quart|m|quarts||kaʁ|cuarto m|quarter
quartier|m|quartiers||kaʁ.tje|barrio m|neighborhood,district,neighbourhood
quasiment|d|||ka.zi.mɑ̃|casi,prácticamente|almost,practically
quatorze|n|||ka.tɔʁz|catorce|fourteen
quatre|n|||katʁ|cuatro|four
quatre-vingt-dix|n|||ka.tʁə.vɛ̃.dis|noventa|ninety
quatre-vingts|n|||ka.tʁə.vɛ̃|ochenta|eighty
quatrième|a|quatrièmes|quatrième|ka.tʁi.jɛm|cuarto|fourth
que|c|||kə|que|that,than
que|r|||kə|qué,que|what,that,which
quel|t||quelle|kɛl|qué,cuál|what,which
quelconque|a|quelconques|quelconque|kɛl.kɔ̃k|cualquiera|any,ordinary
quelqu’un|r|||kɛl.k‿œ̃|alguien|someone,somebody
quelque|t|||kɛlk|algún,alguno|some
quelque chose|r|||kɛl.kə ʃoz|algo|something,anything
quelque part|d|||kɛl.kə paʁ|en alguna parte,en algún lugar|somewhere
quelquefois|d|||kɛl.kə.fwa|a veces|sometimes
quelques|t|||kɛlk|algunos,unos|a few,some
question|f|questions||kɛs.tjɔ̃|pregunta f,cuestión f|question,issue,matter
quête|f|quêtes||kɛt|búsqueda f|quest
queue|f|queues||kø|cola f|tail,line,queue
qui|r|||ki|quién,quien,que|who,that,which
quiconque|r|||ki.kɔ̃k|quienquiera,cualquiera|whoever,anyone
quinze|n|||kɛ̃z|quince|fifteen
quitter|v|||ki.te|dejar,abandonar|leave,quit
quoi|r|||kwa|qué|what
quoique|c|||kwa.kə|aunque|although
quotidien|a|quotidiens|quotidienne|ko.ti.djɛ̃|cotidiano,diario|daily,everyday
quotidien|m|quotidiens||kɔ.ti.djɛ̃|día a día m,diario m|daily life,daily newspaper
quotidiennement|d|||kɔ.ti.djɛn.mɑ̃|diariamente|daily
raccompagner|v|||ʁa.kɔ̃.pa.ɲe|acompañar,llevar a casa|take home,see home
raccrocher|v|||ʁa.kʁɔ.ʃe|colgar|hang up
race|f|races||ʁas|raza f|race,breed
racheter|v|||ʁaʃ.te|volver a comprar,comprar|buy back,buy again
racine|f|racines||ʁa.sin|raíz f|root
racisme|m|||ʁa.sism|racismo m|racism
raconter|v|||ʁa.kɔ̃.te|contar|tell,recount
radio|f|radios||ʁa.djo|radio f,radiografía f|radio,X-ray
rage|f|||ʁaʒ|rabia f|rage,rabies
raide|a|raides|raide|ʁɛd|liso,rígido,empinado|straight,stiff,steep
raisin|m|raisins||ʁɛ.zɛ̃|uva f|grape
raisin sec|m|raisins secs||ʁɛ.zɛ̃ sɛk|pasa f|raisin
raison|f|raisons||ʁɛ.zɔ̃|razón f,motivo m|reason
raisonnable|a|raisonnables|raisonnable|ʁɛ.zɔ.nabl|razonable|reasonable,sensible
rajouter|v|||ʁa.ʒu.te|añadir|add
ralentir|v|||ʁa.lɑ̃.tiʁ|reducir la velocidad,frenar|slow down
ramasser|v|||ʁa.ma.se|recoger|pick up,gather,collect
ramener|v|||ʁa.mə.ne|traer de vuelta,traer,llevar de vuelta|bring back,take home
randonnée|f|randonnées||ʁɑ̃.dɔ.ne|excursión f,senderismo m,caminata f|hike,hiking
rang|m|rangs||ʁɑ̃|fila f,rango m|row,rank
ranger|v|||ʁɑ̃.ʒe|ordenar,guardar,recoger|tidy up,put away
rapide|a|rapides|rapide|ʁa.pid|rápido|fast,quick
rapidement|d|||ʁa.pi.də.mɑ̃|rápidamente|quickly
rappeler|v|||ʁa.ple|recordar,volver a llamar|call back,remind
rapport|m|rapports||ʁa.pɔʁ|relación f,informe m|report,relationship
rapporter|v|||ʁa.pɔʁ.te|traer,devolver|bring back
rapprocher|v|||ʁa.pʁɔ.ʃe|acercar|bring closer
raquette|f|raquettes||ʁa.kɛt|raqueta f|racket
rare|a|rares|rare|ʁaʁ|raro,escaso|rare
rarement|d|||ʁaʁ.mɑ̃|raramente,rara vez|rarely,seldom
raser|v|||ʁɑ.ze|afeitar|shave
rassurant|a|rassurants|rassurante|ʁa.sy.ʁɑ̃|tranquilizador|reassuring
rassurer|v|||ʁa.sy.ʁe|tranquilizar|reassure
rat|m|rats||ʁa|rata f|rat
rater|v|||ʁa.te|perder,fallar,suspender|miss,fail
rattraper|v|||ʁa.tʁa.pe|alcanzar,recuperar|catch up with,make up for
ravager|v|||ʁa.va.ʒe|devastar|devastate
ravi|a|ravis|ravie|ʁa.vi|encantado|delighted
rayon|m|rayons||ʁɛ.jɔ̃|rayo m,radio m,sección f|ray,radius,department,shelf
réaction|f|réactions||ʁe.ak.sjɔ̃|reacción f|reaction
réagir|v|||ʁe.a.ʒiʁ|reaccionar|react
réalisateur|m|réalisateurs|réalisatrice|ʁe.a.li.za.tœʁ|director m,realizador m|director,filmmaker
réalisatrice|f|réalisatrices|réalisateur|ʁe.a.li.za.tʁis|directora f,realizadora f|director,filmmaker
réaliser|v|||ʁe.a.li.ze|realizar,darse cuenta de|carry out,realize,achieve
réalité|f|réalités||ʁe.a.li.te|realidad f|reality
rebelle|a|rebelles|rebelle|ʁə.bɛl|rebelde|rebellious
récemment|d|||ʁe.sa.mɑ̃|recientemente|recently
récent|a|récents|récente|ʁe.sɑ̃|reciente|recent
réception|f|réceptions||ʁe.sɛp.sjɔ̃|recepción f|reception,front desk
recette|f|recettes||ʁə.sɛt|receta f,ingresos mp|recipe,takings
recevoir|v|||ʁə.sə.vwaʁ|recibir|receive,get
recherche|f|recherches||ʁə.ʃɛʁʃ|búsqueda f,investigación f|search,research
réclamer|v|||ʁe.klɑ.me|reclamar|demand,claim
recommander|v|||ʁə.kɔ.mɑ̃.de|recomendar|recommend
recommencer|v|||ʁə.kɔ.mɑ̃.se|volver a empezar|start again,start over
récompense|f|récompenses||ʁe.kɔ̃.pɑ̃s|recompensa f,premio m|reward
reconnaissance|f|reconnaissances||ʁə.kɔ.nɛ.sɑ̃s|reconocimiento m,gratitud f|recognition,gratitude
reconnaissant|a|reconnaissants|reconnaissante|ʁə.kɔ.nɛ.sɑ̃|agradecido|grateful
reconnaître|v|||ʁə.kɔ.nɛtʁ|reconocer|recognize,admit
record|m|records||ʁə.kɔʁ|récord m|record
récréation|f|récréations||ʁe.kʁe.a.sjɔ̃|recreo m|break,recess
reçu|m|reçus||ʁə.sy|recibo m|receipt
reculer|v|||ʁə.ky.le|retroceder,dar marcha atrás|move back,back up
récupérer|v|||ʁe.ky.pe.ʁe|recuperar|recover,get back
recyclage|m|||ʁə.si.klaʒ|reciclaje m|recycling
recycler|v|||ʁə.si.kle|reciclar|recycle
rédacteur|m|rédacteurs|rédactrice|ʁe.dak.tœʁ|redactor m|editor,writer
rédactrice|f|rédactrices|rédacteur|ʁe.dak.tʁis|redactora f|editor,writer
redescendre|v|||ʁə.de.sɑ̃dʁ|volver a bajar|go back down
rédiger|v|||ʁe.di.ʒe|redactar|write,draft
redoutable|a|redoutables|redoutable|ʁə.du.tabl|temible|formidable,fearsome
réduction|f|réductions||ʁe.dyk.sjɔ̃|descuento m,reducción f|discount,reduction
réduire|v|||ʁe.dɥiʁ|reducir|reduce,cut
réel|a|réels|réelle|ʁe.ɛl|real|real
réellement|d|||ʁe.ɛl.mɑ̃|realmente|really,actually
refaire|v|||ʁə.fɛʁ|rehacer,volver a hacer|redo,do again
référence|f|références||ʁe.fe.ʁɑ̃s|referencia f|reference
réfléchir|v|||ʁe.fle.ʃiʁ|reflexionar,pensar|think,reflect
réfrigérateur|m|réfrigérateurs||ʁe.fʁi.ʒe.ʁa.tœʁ|frigorífico m,nevera f|refrigerator,fridge
refuge|m|refuges||ʁə.fyʒ|refugio m|refuge,shelter
refuser|v|||ʁə.fy.ze|rechazar,negarse|refuse,turn down,reject
regard|m|regards||ʁə.ɡaʁ|mirada f|look,gaze
regarder|v|||ʁə.ɡaʁ.de|mirar,ver|look at,watch
régime|m|régimes||ʁe.ʒim|régimen m,dieta f|diet,regime
région|f|régions||ʁe.ʒjɔ̃|región f|region,area
règle|f|règles||ʁɛɡl|regla f|rule,ruler
règlement|m|règlements||ʁɛ.ɡlə.mɑ̃|reglamento m,pago m|rules,regulations,payment
régler|v|||ʁe.ɡle|arreglar,ajustar,pagar|settle,adjust,pay
règne|m|règnes||ʁɛɲ|reinado m,reino m|reign
regretter|v|||ʁə.ɡʁe.te|lamentar,arrepentirse de|regret,be sorry
régulièrement|d|||ʁe.ɡy.ljɛʁ.mɑ̃|regularmente|regularly
rein|m|reins||ʁɛ̃|riñón m|kidney
reine|f|reines|roi|ʁɛn|reina f|queen
rejeter|v|||ʁə.ʒə.te|rechazar|reject
rejoindre|v|||ʁə.ʒwɛ̃dʁ|reunirse con,alcanzar|join,meet
relation|f|relations||ʁə.la.sjɔ̃|relación f|relationship,relation
relever|v|||ʁəl.ve|levantar|raise,pick up,lift
relier|v|||ʁə.lje|conectar,unir|connect,link
religieux|a|religieux|religieuse|ʁə.li.ʒjø|religioso|religious
religion|f|religions||ʁə.li.ʒjɔ̃|religión f|religion
remarquable|a|remarquables|remarquable|ʁə.maʁ.kabl|notable,extraordinario|remarkable
remarque|f|remarques||ʁə.maʁk|observación f,comentario m|remark,comment
remarquer|v|||ʁə.maʁ.ke|notar,darse cuenta de,fijarse en|notice
rembourser|v|||ʁɑ̃.buʁ.se|reembolsar,devolver|refund,pay back,reimburse
remède|m|remèdes||ʁə.mɛd|remedio m|remedy,cure
remercier|v|||ʁə.mɛʁ.sje|agradecer,dar las gracias a|thank
remettre|v|||ʁə.mɛtʁ|volver a poner,entregar,aplazar|put back,hand over,postpone
remise|f|remises||ʁə.miz|descuento m,entrega f|discount,delivery
remonter|v|||ʁə.mɔ̃.te|volver a subir,remontar|go back up,wind up
remplacer|v|||ʁɑ̃.pla.se|reemplazar,sustituir|replace,substitute
remplir|v|||ʁɑ̃.pliʁ|llenar,rellenar|fill,fill in
renard|m|renards|renarde|ʁə.naʁ|zorro m|fox
renarde|f|renardes|renard|ʁə.naʁd|zorra f|vixen
rencontre|f|rencontres||ʁɑ̃.kɔ̃tʁ|encuentro m|meeting,encounter
rencontrer|v|||ʁɑ̃.kɔ̃.tʁe|conocer,encontrar,encontrarse con|meet
rendez-vous|m|rendez-vous||ʁɑ̃.de.vu|cita f|appointment,date,meeting
rendre|v|||ʁɑ̃dʁ|devolver,volver|give back,return,make
renforcer|v|||ʁɑ̃.fɔʁ.se|reforzar|reinforce,strengthen
renoncer|v|||ʁə.nɔ̃.se|renunciar|give up,renounce
renseignement|m|renseignements||ʁɑ̃.sɛɲ.mɑ̃|información f,dato m|information
renseigner|v|||ʁɑ̃.se.ɲe|informar|inform
rentable|a|rentables|rentable|ʁɑ̃.tabl|rentable|profitable
rentrée|f|rentrées||ʁɑ̃.tʁe|vuelta al cole f,regreso m|start of the school year,return
rentrer|v|||ʁɑ̃.tʁe|volver,regresar|go home,return,come back
renverser|v|||ʁɑ̃.vɛʁ.se|volcar,atropellar,derramar|knock over,spill
renvoyer|v|||ʁɑ̃.vwa.je|despedir,devolver,reenviar|send back,dismiss,fire
réparer|v|||ʁe.pa.ʁe|reparar,arreglar|repair,fix,mend
repartir|v|||ʁə.paʁ.tiʁ|volver a irse,marcharse|leave again,set off again
repas|m|repas||ʁə.pɑ|comida f|meal
repasser|v|||ʁə.pɑ.se|planchar,volver a pasar|iron,come back
repérer|v|||ʁə.pe.ʁe|localizar,detectar|spot,locate
répéter|v|||ʁe.pe.te|repetir,ensayar|repeat,rehearse
répétition|f|répétitions||ʁe.pe.ti.sjɔ̃|repetición f,ensayo m|repetition,rehearsal
répondre|v|||ʁe.pɔ̃dʁ|responder,contestar|answer,reply
réponse|f|réponses||ʁe.pɔ̃s|respuesta f|answer,reply
reportage|m|reportages||ʁə.pɔʁ.taʒ|reportaje m|report,feature
repos|m|||ʁə.po|descanso m,reposo m|rest
reposer|v|||ʁə.po.ze|descansar,apoyar|rest,lay
reprendre|v|||ʁə.pʁɑ̃dʁ|retomar,reanudar,volver a tomar|take back,resume,take again
représentant|m|représentants|représentante|ʁə.pʁe.zɑ̃.tɑ̃|representante m|representative
représentante|f|représentantes|représentant|ʁə.pʁe.zɑ̃.tɑ̃t|representante f|representative
représenter|v|||ʁə.pʁe.zɑ̃.te|representar|represent
reprocher|v|||ʁə.pʁɔ.ʃe|reprochar|reproach,blame
république|f|républiques||ʁe.py.blik|república f|republic
réputation|f|réputations||ʁe.py.ta.sjɔ̃|reputación f|reputation
requin|m|requins||ʁə.kɛ̃|tiburón m|shark
réseau|m|réseaux||ʁe.zo|red f|network
réseau social|m|réseaux sociaux||ʁe.zo sɔ.sjal|red social f|social network
réservation|f|réservations||ʁe.zɛʁ.va.sjɔ̃|reserva f|booking,reservation
réserve|f|réserves||ʁe.zɛʁv|reserva f|reserve,stock
réserver|v|||ʁe.zɛʁ.ve|reservar|book,reserve
résidence|f|résidences||ʁe.zi.dɑ̃s|residencia f|residence
résistance|f|résistances||ʁe.zis.tɑ̃s|resistencia f|resistance
résister|v|||ʁe.zis.te|resistir|resist
résoudre|v|||ʁe.zudʁ|resolver|solve,resolve
respect|m|||ʁɛs.pɛ|respeto m|respect
respecter|v|||ʁɛs.pɛk.te|respetar|respect
respiration|f|respirations||ʁɛs.pi.ʁa.sjɔ̃|respiración f|breathing,breath
respirer|v|||ʁes.pi.ʁe|respirar|breathe
responsabilité|f|responsabilités||ʁɛs.pɔ̃.sa.bi.li.te|responsabilidad f|responsibility
responsable|a|responsables|responsable|ʁɛs.pɔ̃.sabl|responsable|responsible
responsable|mf|responsables||ʁɛs.pɔ̃.sabl|responsable mf,encargado m|person in charge,manager
ressembler|v|||ʁə.sɑ̃.ble|parecerse|look like,resemble
ressentir|v|||ʁə.sɑ̃.tiʁ|sentir|feel
ressource|f|ressources||ʁə.suʁs|recurso m|resource
restaurant|m|restaurants||ʁɛs.tɔ.ʁɑ̃|restaurante m|restaurant
restaurer|v|||ʁɛs.tɔ.ʁe|restaurar|restore
reste|m|restes||ʁɛst|resto m|rest,remainder
rester|v|||ʁɛs.te|quedarse,permanecer|stay,remain
résultat|m|résultats||ʁe.zyl.ta|resultado m|result,score
résumé|m|résumés||ʁe.zy.me|resumen m|summary
résumer|v|||ʁe.zy.me|resumir|summarize,summarise,sum up
retard|m|retards||ʁə.taʁ|retraso m|delay,lateness
retenir|v|||ʁət.niʁ|retener,recordar|remember,hold back,retain
retirer|v|||ʁə.ti.ʁe|retirar,sacar,quitar|remove,withdraw,take off
retour|m|retours||ʁə.tuʁ|regreso m,vuelta f|return
retourner|v|||ʁə.tuʁ.ne|volver,regresar,dar la vuelta a|return,go back,turn over
retraite|f|retraites||ʁə.tʁɛt|jubilación f,retirada f|retirement,retreat
retraité|m|retraités|retraitée|ʁə.tʁɛ.te|jubilado m|retiree,pensioner
retraité|a|retraités|retraitée|ʁə.tʁɛ.te|jubilado|retired
retraitée|f|retraitées|retraité|ʁə.tʁɛ.te|jubilada f|retiree,pensioner
retrouvailles|fp|||ʁə.tʁu.vaj|reencuentro m|reunion
retrouver|v|||ʁə.tʁu.ve|reencontrar,encontrar,recuperar|find,find again,meet up with
réunion|f|réunions||ʁe.y.njɔ̃|reunión f|meeting
réunir|v|||ʁe.y.niʁ|reunir|gather,bring together
réussir|v|||ʁe.y.siʁ|lograr,aprobar,tener éxito|succeed,manage,pass
réussite|f|réussites||ʁe.y.sit|éxito m|success
revanche|f|revanches||ʁə.vɑ̃ʃ|revancha f|revenge,rematch
rêve|m|rêves||ʁɛv|sueño m|dream
réveil|m|réveils||ʁe.vɛj|despertador m,despertar m|alarm clock,waking up
réveiller|v|||ʁe.ve.je|despertar|wake up,wake
réveillon|m|réveillons||ʁe.vɛ.jɔ̃|Nochebuena f,Nochevieja f|Christmas Eve,New Year’s Eve
révéler|v|||ʁe.ve.le|revelar|reveal
revenir|v|||ʁə.vniʁ|volver,regresar|come back,return
revenu|m|revenus||ʁ(ə.)v(ə.)ny|ingresos mp,renta f|income
rêver|v|||ʁe.ve|soñar|dream
rêveur|m|rêveurs|rêveuse|ʁɛ.vœʁ|soñador m|dreamer
rêveuse|f|rêveuses|rêveur|ʁɛ.vøz|soñadora f|dreamer
réviser|v|||ʁe.vi.ze|repasar,revisar|review,revise
revoir|v|||ʁə.vwaʁ|volver a ver,repasar|see again,review
révolution|f|révolutions||ʁe.vɔ.ly.sjɔ̃|revolución f|revolution
revue|f|revues||ʁə.vy|revista f|magazine,review
rez-de-chaussée|m|rez-de-chaussée,(rez-de-chaussées)||ʁed.ʃo.se|planta baja f|first floor,ground floor
rhume|m|rhumes||ʁym|resfriado m,catarro m|cold
riche|a|riches|riche|ʁiʃ|rico|rich,wealthy
richesse|f|richesses||ʁi.ʃɛs|riqueza f|wealth
rideau|m|rideaux||ʁi.do|cortina f|curtain
ridicule|a|ridicules|ridicule|ʁi.di.kyl|ridículo|ridiculous
rien|r|||ʁjɛ̃|nada|nothing
rire|v|||ʁiʁ|reír,reírse|laugh
rire|m|rires||ʁiʁ|risa f|laugh,laughter
risque|m|risques||ʁisk|riesgo m|risk
risquer|v|||ʁis.ke|arriesgar|risk
rive|f|rives||ʁiv|orilla f,ribera f|bank,shore
rivière|f|rivières||ʁi.vjɛʁ|río m|river
riz|m|||ʁi|arroz m|rice
robe|f|robes||ʁɔb|vestido m|dress
robinet|m|robinets||ʁɔ.bi.nɛ|grifo m|faucet,tap
robot|m|robots||ʁɔ.bo|robot m|robot
rocher|m|rochers||ʁɔ.ʃe|roca f,peñasco m|rock
rock|m|rocks||ʁɔk|rock m|rock
roi|m|rois|reine|ʁwa|rey m|king
rôle|m|rôles||ʁol|papel m,rol m|role,part
romain|a|romains|romaine|ʁɔ.mɛ̃|romano|Roman
roman|m|romans||ʁɔ.mɑ̃|novela f|novel
romantique|a|romantiques|romantique|ʁɔ.mɑ̃.tik|romántico|romantic
rompre|v|||ʁɔ̃pʁ|romper|break,break up
rond|a|ronds|ronde|ʁɔ̃|redondo|round
rond|m|ronds||ʁɔ̃|círculo m|circle,ring
rond-point|m|ronds-points||ʁɔ̃.pwɛ̃|rotonda f|traffic circle,roundabout
rose|a|roses|rose|ʁoz|rosa|pink
rose|f|roses||ʁoz|rosa f|rose
roue|f|roues||ʁu|rueda f|wheel
rouge|a|rouges|rouge|ʁuʒ|rojo|red
rougir|v|||ʁu.ʒiʁ|sonrojarse,enrojecer|blush,turn red
rouler|v|||ʁu.le|rodar,circular|roll,drive
route|f|routes||ʁut|carretera f,camino m|road,route,way
routine|f|routines||ʁu.tin|rutina f|routine
roux|a|roux|rousse|ʁu|pelirrojo|red-haired
royal|a|royaux|royale|ʁwa.jal|real|royal
royaume|m|royaumes||ʁwa.jom|reino m|kingdom
ruban|m|rubans||ʁy.bɑ̃|cinta f|ribbon
rude|a|rudes|rude|ʁyd|duro,rudo,áspero|harsh,rough,tough
rue|f|rues||ʁy|calle f|street
rugby|m|||ʁyɡ.bi|rugby m|rugby
ruiner|v|||ʁɥi.ne|arruinar|ruin
rumeur|f|rumeurs||ʁy.mœʁ|rumor m|rumor,rumour
rupture|f|ruptures||ʁyp.tyʁ|ruptura f|break-up,break
rural|a|ruraux|rurale|ʁy.ʁal|rural|rural
russe|a|russes|russe|ʁys|ruso|Russian
russe|m|||ʁys|ruso m|Russian
rythme|m|rythmes||ʁitm|ritmo m|rhythm,pace
s’allonger|v|||s‿a.lɔ̃.ʒe|tumbarse,acostarse|lie down
s’améliorer|v|||s‿a.me.ljɔ.ʁe|mejorar|improve,get better
s’amuser|v|||s‿a.my.ze|divertirse,pasarlo bien|have fun,enjoy oneself
s’appeler|v|||s‿a.pə.le|llamarse|be called,be named
s’approcher|v|||s‿a.pʁɔ.ʃe|acercarse|approach,come closer
s’arrêter|v|||s‿a.ʁɛ.te|pararse,detenerse|stop
s’asseoir|v|||s‿a.swaʁ|sentarse|sit down
s’écraser|v|||s‿e.kʁa.ze|estrellarse|crash
s’éloigner|v|||s‿e.lwa.ɲe|alejarse|move away
s’en aller|v|||s‿ɑ̃.n‿a.le|irse,marcharse|go away,leave
s’endormir|v|||s‿ɑ̃.dɔʁ.miʁ|dormirse,quedarse dormido|fall asleep
s’énerver|v|||s‿e.nɛʁ.ve|ponerse nervioso,enfadarse|get annoyed,get angry
s’enfuir|v|||s‿ɑ̃.fɥiʁ|huir,escaparse|run away,flee,escape
s’ennuyer|v|||s‿ɑ̃.nɥi.je|aburrirse|be bored,get bored
s’entendre|v|||s‿ɑ̃.tɑ̃dʁ|entenderse,llevarse bien|get along
s’entraîner|v|||s‿ɑ̃.tʁe.ne|entrenar,entrenarse|train,practice
s’excuser|v|||s‿ɛk.sky.ze|disculparse|apologize
s’exprimer|v|||s‿ɛks.pʁi.me|expresarse|express oneself
s’habiller|v|||s‿a.bi.je|vestirse|get dressed
s’il te plaît|i|||s‿il tə plɛ|por favor|please
s’il vous plaît|i|||s‿il vu plɛ|por favor|please
s’inquiéter|v|||s‿ɛ̃.kje.te|preocuparse|worry
s’inscrire|v|||s‿ɛ̃s.kʁiʁ|inscribirse,matricularse|register,sign up,enroll
s’installer|v|||s‿ɛ̃s.ta.le|instalarse,acomodarse|settle,settle in
s’intéresser|v|||s‿ɛ̃.te.ʁɛ.se|interesarse|be interested
s’occuper|v|||sɔ.ky.pe|ocuparse,encargarse|take care of,deal with
sa|t|||sa|su|his,her,its
sable|m|||sabl|arena f|sand
sabre|m|sabres||sabʁ|sable m|sabre
sac|m|sacs||sak|bolsa f,bolso m,saco m|bag,sack,handbag
sac à dos|m|sacs à dos||sa.k‿a.do|mochila f|backpack
sac à main|m|sacs à main||sa.k‿a mɛ̃|bolso m|handbag
sac de couchage|m|sacs de couchage||sak də ku.ʃaʒ|saco de dormir m|sleeping bag
sacré|a|sacrés|sacrée|sa.kʁe|sagrado,maldito|sacred,holy,damn
sacrifice|m|sacrifices||sa.kʁi.fis|sacrificio m|sacrifice
sage|a|sages|sage|saʒ|bueno,sabio|well-behaved,wise
sagesse|f|||sa.ʒɛs|sabiduría f|wisdom
saignant|a|saignants|saignante|sɛ.ɲɑ̃|poco hecho|rare
sain|a|sains|saine|sɛ̃|sano|healthy,sound
saint|a|saints|sainte|sɛ̃|santo|saint,holy
saint|m|saints|sainte|sɛ̃|santo m|saint
sainte|f|saintes|saint|sɛ̃t|santa f|saint
saisir|v|||sɛ.ziʁ|agarrar,coger,captar|seize,grab,grasp
saison|f|saisons||sɛ.zɔ̃|temporada f,estación f|season
salade|f|salades||sa.lad|ensalada f,lechuga f|salad,lettuce
salaire|m|salaires||sa.lɛʁ|salario m,sueldo m|salary,wage,pay
salaud|m|salauds||sa.lo|cabrón m|bastard
sale|a|sales|sale|sal|sucio|dirty
salé|a|salés|salée|sa.le|salado|salty,savory
saleté|f|saletés||sal.te|suciedad f,porquería f|dirt,filth
salir|v|||sa.liʁ|ensuciar,manchar|dirty,soil
salle|f|salles||sal|sala f|room,hall
salle à manger|f|salles à manger||sa.l‿a mɑ̃.ʒe|comedor m|dining room
salle de bain|f|salles de bain||sal də bɛ̃|cuarto de baño m,baño m|bathroom
salle de bains|f|salles de bains||sal də bɛ̃|cuarto de baño m,baño m|bathroom
salle de classe|f|salles de classe||sal də klas|aula f,clase f|classroom
salle de sport|f|salles de sport||sal də spɔʁ|gimnasio m|gym
salon|m|salons||sa.lɔ̃|salón m,sala de estar f|living room,lounge
salopard|m|salopards||sa.lɔ.paʁ|cabrón m|bastard
salope|f|salopes||sa.lɔp|zorra f,puta f|bitch,slut
saluer|v|||sa.lɥe|saludar|greet,wave to
salut|i|||sa.ly|hola,adiós|hi,bye
salut|m|saluts||sa.ly|saludo m,salvación f|salute,salvation
samedi|m|samedis||sam.di|sábado m|Saturday
sandale|f|sandales||sɑ̃.dal|sandalia f|sandal
sandwich|m|sandwichs,(sandwiches)||sɑ̃.dwitʃ|bocadillo m,sándwich m|sandwich
sang|m|||sɑ̃|sangre f|blood
sans|p|||sɑ̃|sin|without
sans doute|d|||sɑ̃ dut|sin duda,probablemente|probably,no doubt
santé|f|||sɑ̃.te|salud f|health
santé|i|||sɑ̃.te|salud|cheers
satellite|m|satellites||sa.te.lit|satélite m|satellite
satisfait|a|satisfaits|satisfaite|sa.tis.fɛ|satisfecho|satisfied
sauce|f|sauces||sos|salsa f|sauce
saucisse|f|saucisses||so.sis|salchicha f|sausage
saucisson|m|saucissons||so.si.sɔ̃|salchichón m|dry sausage,salami
sauf|p|||sof|excepto,salvo|except
saumon|m|||so.mɔ̃|salmón m|salmon
saut|m|sauts||so|salto m|jump
sauter|v|||so.te|saltar|jump,skip
sauvage|a|sauvages|sauvage|so.vaʒ|salvaje,silvestre|wild,savage
sauvegarder|v|||sov.ɡaʁ.de|guardar|save,back up
sauver|v|||so.ve|salvar|save,rescue
sauvetage|m|sauvetages||so.və.taʒ|rescate m,salvamento m|rescue
savoir|v|||sa.vwaʁ|saber|know,can
savoir|m|savoirs||sa.vwaʁ|saber m,conocimiento m|knowledge
savon|m|savons||sa.vɔ̃|jabón m|soap
scénario|m|scénarios,(scénarii)||se.na.ʁjo|guion m|script,screenplay,scenario
scène|f|scènes||sɛn|escena f,escenario m|scene,stage
science|f|sciences||sjɑ̃s|ciencia f|science
scientifique|mf|scientifiques||sjɑ̃.ti.fik|científico m|scientist
scientifique|a|scientifiques|scientifique|sjɑ̃.ti.fik|científico|scientific
sculpture|f|sculptures||skyl.tyʁ|escultura f|sculpture
se|r|||sə|se|oneself,himself,herself,themselves
se baigner|v|||sə be.ɲe|bañarse|go swimming,bathe
se battre|v|||sə batʁ|pelearse,luchar|fight
se blesser|v|||sə blɛ.se|herirse,hacerse daño|get hurt,hurt oneself
se brosser|v|||sə bʁɔ.se|cepillarse|brush
se brûler|v|||sə bʁy.le|quemarse|burn oneself
se cacher|v|||sə ka.ʃe|esconderse|hide
se calmer|v|||sə kal.me|calmarse|calm down
se coiffer|v|||sə kwa.fe|peinarse|do one’s hair
se coucher|v|||sə ku.ʃe|acostarse|go to bed,lie down
se couper|v|||sə ku.pe|cortarse|cut oneself
se débarrasser|v|||sə de.ba.ʁa.se|deshacerse,librarse|get rid of
se débrouiller|v|||sə de.bʁu.je|arreglárselas|manage,get by
se demander|v|||sə də.mɑ̃.de|preguntarse|wonder
se dépêcher|v|||sə de.pe.ʃe|darse prisa,apresurarse|hurry,hurry up
se déshabiller|v|||sə de.za.bi.je|desvestirse,desnudarse|get undressed
se détendre|v|||sə de.tɑ̃dʁ|relajarse|relax
se dire|v|||sə diʁ|decirse|tell oneself
se disputer|v|||sə dis.py.te|pelearse,discutir|argue,quarrel
se doucher|v|||sə du.ʃe|ducharse|take a shower,shower
se fâcher|v|||sə fɑ.ʃe|enfadarse|get angry
se garer|v|||sə ɡa.ʁe|aparcar|park
se laver|v|||sə la.ve|lavarse|wash,wash oneself
se lever|v|||sə lə.ve|levantarse|get up,stand up
se maquiller|v|||sə ma.ki.je|maquillarse|put on make-up
se marier|v|||sə ma.ʁje|casarse|get married
se méfier|v|||sə me.fje|desconfiar|be wary of,distrust
se mettre|v|||sə mɛtʁ|ponerse|put on,start
se moquer|v|||sə mɔ.ke|burlarse|make fun of
se passer|v|||sə pɑ.se|pasar,ocurrir|happen,take place
se perdre|v|||sə pɛʁdʁ|perderse|get lost
se plaindre|v|||sə plɛ̃dʁ|quejarse|complain
se plaire|v|||sə plɛʁ|gustarse,estar a gusto|like it,like each other
se préparer|v|||sə pʁe.pa.ʁe|prepararse|get ready
se présenter|v|||sə pʁe.zɑ̃.te|presentarse|introduce oneself
se promener|v|||sə pʁɔ.mə.ne|pasear,pasearse|go for a walk
se rappeler|v|||sə ʁa.ple|acordarse,recordar|remember,recall
se raser|v|||sə ʁɑ.ze|afeitarse|shave
se rencontrer|v|||sə ʁɑ̃.kɔ̃.tʁe|encontrarse,conocerse|meet
se reposer|v|||sə ʁə.po.ze|descansar|rest
se retrouver|v|||sə ʁə.tʁu.ve|reunirse,encontrarse|meet up
se réveiller|v|||sə ʁe.ve.je|despertarse|wake up
se sécher|v|||sə se.ʃe|secarse|dry oneself,dry off
se sentir|v|||sə sɑ̃.tiʁ|sentirse|feel
se servir|v|||sə sɛʁ.viʁ|servirse,utilizar|help oneself,use
se souvenir|v|||sə suv.niʁ|acordarse,recordar|remember
se suicider|v|||sə sɥi.si.de|suicidarse|commit suicide,kill oneself
se taire|v|||sə tɛʁ|callarse|be quiet,shut up
se tromper|v|||sə tʁɔ̃.pe|equivocarse|be wrong,make a mistake
se trouver|v|||sə tʁu.ve|encontrarse,estar|be located,find oneself
séance|f|séances||se.ɑ̃s|sesión f|session,showing
seau|m|seaux||so|cubo m|bucket
sec|a|secs|sèche|sɛk|seco|dry
sécher|v|||se.ʃe|secar|dry
sécheresse|f|sécheresses||seʃ.ʁɛs|sequía f|drought
second|a|seconds|seconde|sə.ɡɔ̃|segundo|second
seconde|f|secondes||sə.ɡɔ̃d|segundo m|second
secouer|v|||sə.kwe|sacudir,agitar|shake
secours|m|||sə.kuʁ|socorro m,auxilio m|help,rescue,aid
secret|m|secrets||sə.kʁɛ|secreto m|secret
secret|a|secrets|secrète|sə.kʁɛ|secreto|secret
secrétaire|mf|secrétaires||sə.kʁe.tɛʁ|secretario m|secretary
secteur|m|secteurs||sɛk.tœʁ|sector m|sector,area
section|f|sections||sɛk.sjɔ̃|sección f|section
sécurité|f|||se.ky.ʁi.te|seguridad f|security,safety
séduire|v|||se.dɥiʁ|seducir|seduce,charm
seigneur|m|seigneurs||sɛ.ɲœʁ|señor m|lord
sein|m|seins||sɛ̃|pecho m,seno m|breast
seize|n|||sɛz|dieciséis|sixteen
séjour|m|séjours||se.ʒuʁ|estancia f,sala de estar f|stay,living room
sel|m|||sɛl|sal f|salt
selon|p|||sə.lɔ̃|según|according to
semaine|f|semaines||sə.mɛn|semana f|week
semblable|a|semblables|semblable|sɑ̃.blabl|semejante,parecido|similar
semblant|m|||sɑ̃.blɑ̃|apariencia f|pretense,semblance
sembler|v|||sɑ̃.ble|parecer|seem
semer|v|||sə.me|sembrar|sow
sénateur|m|sénateurs|sénatrice|se.na.tœʁ|senador m|senator
sénatrice|f|sénatrices|sénateur|se.na.tʁis|senadora f|senator
sens|m|sens||sɑ̃s|sentido m,significado m,dirección f|sense,meaning,direction
sensation|f|sensations||sɑ̃.sa.sjɔ̃|sensación f|feeling,sensation
sensationnel|a|sensationnels|sensationnelle|sɑ̃.sa.sjɔ.nɛl|sensacional|sensational
sensible|a|sensibles|sensible|sɑ̃.sibl|sensible|sensitive
sentence|f|sentences||sɑ̃.tɑ̃s|sentencia f|sentence,verdict
sentier|m|sentiers||sɑ̃.tje|sendero m,senda f|path,trail
sentiment|m|sentiments||sɑ̃.ti.mɑ̃|sentimiento m|feeling
sentir|v|||sɑ̃.tiʁ|sentir,oler|feel,smell
séparer|v|||se.pa.ʁe|separar|separate
sept|n|||sɛt|siete|seven
septembre|m|||sɛp.tɑ̃bʁ|septiembre m|September
septième|a|septièmes|septième|sɛ.tjɛm|séptimo|seventh
sergent|m|sergents||sɛʁ.ʒɑ̃|sargento m|sergeant
série|f|séries||se.ʁi|serie f|series,show
sérieusement|d|||se.ʁjøz.mɑ̃|en serio,seriamente|seriously
sérieux|a|sérieux|sérieuse|se.ʁjø|serio|serious,reliable
serment|m|serments||sɛʁ.mɑ̃|juramento m|oath
serpent|m|serpents||sɛʁ.pɑ̃|serpiente f|snake
serrer|v|||se.ʁe|apretar,estrechar|squeeze,tighten
serrer dans ses bras|e|||se.ʁe dɑ̃ se bʁa|abrazar|hug
serveur|m|serveurs|serveuse|sɛʁ.vœʁ|camarero m|waiter,server
serveuse|f|serveuses|serveur|sɛʁ.vøz|camarera f|waitress
service|m|services||sɛʁ.vis|servicio m,favor m|service,favor,department
serviette|f|serviettes||sɛʁ.vjɛt|toalla f,servilleta f,cartera f|towel,napkin,briefcase
servir|v|||sɛʁ.viʁ|servir|serve
ses|t|||se|sus|his,her,its
seul|a|seuls|seule|sœl|solo,único|alone,only,lonely
seulement|d|||sœl.mɑ̃|solo,solamente|only
sexe|m|sexes||sɛks|sexo m|sex
sexuel|a|sexuels|sexuelle|sɛk.sɥɛl|sexual|sexual
sexy|a|sexy|sexy|sɛk.si|sexy|sexy
shampoing|m|shampoings||ʃɑ̃.pwɛ̃|champú m|shampoo
shérif|m|shérifs||ʃe.ʁif|sheriff m|sheriff
short|m|shorts||ʃɔʁt|pantalón corto m,pantalones cortos mp|shorts
show|m|shows||ʃo|espectáculo m|show
si|c|||si|si|if,whether
si|d|||si|sí,tan|yes,so
siècle|m|siècles||sjɛkl|siglo m|century
siège|m|sièges||sjɛʒ|asiento m,sede f,asedio m|seat,headquarters,siege
sien|r||sienne|sjɛ̃|suyo|his,hers
sieste|f|siestes||sjɛst|siesta f|nap
siffler|v|||si.fle|silbar|whistle
signal|m|signaux||si.ɲal|señal f|signal
signaler|v|||si.ɲa.le|señalar,informar de|report,point out,signal
signature|f|signatures||si.ɲa.tyʁ|firma f|signature
signe|m|signes||siɲ|señal f,signo m|sign
signer|v|||si.ɲe|firmar|sign
silence|m|silences||si.lɑ̃s|silencio m|silence
silencieux|a|silencieux|silencieuse|si.lɑ̃.sjø|silencioso|silent,quiet
simple|a|simples|simple|sɛ̃pl|sencillo,simple|simple,easy,single
simplement|d|||sɛ̃.plə.mɑ̃|simplemente|simply,just
sincère|a|sincères|sincère|sɛ̃.sɛʁ|sincero|sincere
sincèrement|d|||sɛ̃.sɛʁ.mɑ̃|sinceramente|sincerely,honestly
singe|m|singes||sɛ̃ʒ|mono m|monkey,ape
singulier|m|singuliers||sɛ̃.ɡy.lje|singular m|singular
sinon|c|||si.nɔ̃|si no,de lo contrario|otherwise,or else
sirop|m|sirops||si.ʁo|jarabe m,sirope m|syrup
site|m|sites||sit|sitio m,lugar m|site,place
site web|m|sites web||sit wɛb|sitio web m|website
situation|f|situations||si.tɥa.sjɔ̃|situación f|situation
situer|v|||si.tɥe|situar|locate,situate
six|n|||sis|seis|six
sixième|a|sixièmes|sixième|si.zjɛm|sexto|sixth
ski|m|skis||ski|esquí m|skiing,ski
skier|v|||skje|esquiar|ski
slip|m|slips||slip|calzoncillos mp,bragas fp|briefs,underpants
sobre|a|sobres|sobre|sɔbʁ|sobrio|sober
social|a|sociaux|sociale|sɔ.sjal|social|social
société|f|sociétés||sɔ.sje.te|sociedad f,empresa f|society,company
soda|m|sodas||sɔ.da|refresco m|soda
sœur|f|sœurs|frère|sœʁ|hermana f|sister
soi|r|||swa|sí mismo,uno mismo|oneself
soie|f|||swa|seda f|silk
soif|f|||swaf|sed f|thirst
soigner|v|||swa.ɲe|curar,cuidar,atender|treat,look after,care for
soin|m|soins||swɛ̃|cuidado m|care
soir|m|soirs||swaʁ|noche f,tarde f|evening,night
soirée|f|soirées||swa.ʁe|velada f,noche f,fiesta f|evening,party
soixante|n|||swa.sɑ̃t|sesenta|sixty
soixante-dix|n|||swa.sɑ̃t.dis|setenta|seventy
sol|m|sols||sɔl|suelo m|floor,ground,soil
soldat|m|soldats|soldate|sɔl.da|soldado m|soldier
soldate|f|soldates|soldat|sɔl.dat|soldado m|soldier
solde|m|soldes||sɔld|saldo m|balance
soldes|mp|||sɔld|rebajas fp|sales
soleil|m|||sɔ.lɛj|sol m|sun
solidarité|f|||sɔ.li.da.ʁi.te|solidaridad f|solidarity
solide|a|solides|solide|so.lid|sólido,resistente|solid,strong,sturdy
solitaire|a|solitaires|solitaire|sɔ.li.tɛʁ|solitario|lonely,solitary
solitude|f|||sɔ.li.tyd|soledad f|loneliness,solitude
solution|f|solutions||so.ly.sjɔ̃|solución f|solution
sombre|a|sombres|sombre|sɔ̃bʁ|oscuro,sombrío|dark,gloomy
somme|f|sommes||sɔm|suma f,cantidad f|sum,amount
somme|m|sommes||sɔm|siesta f,cabezada f|nap
sommeil|m|||sɔ.mɛj|sueño m|sleep,sleepiness
sommet|m|sommets||sɔ.mɛ|cumbre f,cima f|summit,top,peak
son|t|||sɔ̃|su|his,her,its
son|m|sons||sɔ̃|sonido m,salvado m|sound,bran
sondage|m|sondages||sɔ̃.daʒ|encuesta f,sondeo m|survey,poll
sonner|v|||sɔ.ne|sonar,llamar al timbre|ring
sonnette|f|sonnettes||sɔ.nɛt|timbre m|doorbell,bell
sorcier|m|sorciers|sorcière|sɔʁ.sje|brujo m,hechicero m|sorcerer,wizard
sorcière|f|sorcières|sorcier|sɔʁ.sjɛʁ|bruja f|witch
sort|m|sorts||sɔʁ|destino m,suerte f,hechizo m|fate,spell
sorte|f|sortes||sɔʁt|tipo m,clase f|kind,sort
sortie|f|sorties||sɔʁ.ti|salida f|exit,way out,outing
sortir|v|||sɔʁ.tiʁ|salir,sacar|go out,leave,take out
sou|m|sous||su|céntimo m|penny
souci|m|soucis||su.si|preocupación f,problema m|worry,concern,problem
soudain|d|||su.dɛ̃|de repente,de pronto|suddenly
soudain|a|soudains|soudaine|su.dɛ̃|repentino|sudden
soudainement|d|||su.dɛn.mɑ̃|de repente,repentinamente|suddenly
souffle|m|souffles||sufl|aliento m,soplo m|breath,blast
souffrance|f|souffrances||su.fʁɑ̃s|sufrimiento m|suffering
souffrir|v|||su.fʁiʁ|sufrir|suffer
souhaiter|v|||swe.te|desear|wish
soulager|v|||su.la.ʒe|aliviar|relieve
soulever|v|||sul.ve|levantar|lift
souligner|v|||su.li.ɲe|subrayar|underline,stress
soumettre|v|||su.mɛtʁ|someter|submit
soupçonner|v|||sup.sɔ.ne|sospechar|suspect
soupe|f|soupes||sup|sopa f|soup
soupir|m|soupirs||su.piʁ|suspiro m|sigh
souple|a|souples|souple|supl|flexible|flexible,supple
source|f|sources||suʁs|fuente f,manantial m|source,spring
sourcil|m|sourcils||suʁ.sil|ceja f|eyebrow
sourd|a|sourds|sourde|suʁ|sordo|deaf,muffled
sourire|m|sourires||su.ʁiʁ|sonrisa f|smile
sourire|v|||su.ʁiʁ|sonreír|smile
souris|f|souris||su.ʁi|ratón m|mouse
sous|p|||su|debajo de,bajo|under,below
sous-sol|m|sous-sols||su.sɔl|sótano m|basement
sous-titre|m|sous-titres||su.titʁ|subtítulo m|subtitle
sous-vêtement|m|sous-vêtements||su.vɛt.mɑ̃|ropa interior f|underwear
sous-vêtements|mp|||su.vɛt.mɑ̃|ropa interior f|underwear
soustraire|v|||sus.tʁɛʁ|restar,sustraer|subtract
soutenir|v|||sut.niʁ|apoyar,sostener|support,maintain
soutien|m|soutiens||su.tjɛ̃|apoyo m|support
soutien-gorge|m|soutiens-gorge,(soutien-gorges),(soutiens-gorges)||su.tjɛ̃.ɡɔʁʒ|sujetador m|bra
souvenir|m|souvenirs||su.və.niʁ|recuerdo m|memory,souvenir
souvent|d|||su.vɑ̃|a menudo|often
spécial|a|spéciaux|spéciale|spe.sjal|especial|special
spécialiste|mf|spécialistes||spe.sja.list|especialista mf|specialist
spectacle|m|spectacles||spɛk.takl|espectáculo m|show
splendide|a|splendides|splendide|splɑ̃.did|espléndido|splendid,gorgeous
sport|m|sports||spɔʁ|deporte m|sport,sports
sportif|a|sportifs|sportive|spɔʁ.tif|deportista,deportivo|athletic,sporty
sportif|m|sportifs|sportive|spɔʁ.tif|deportista m|athlete
sportive|f|sportives|sportif|spɔʁ.tiv|deportista f|athlete
squelette|m|squelettes||skə.lɛt|esqueleto m|skeleton
stable|a|stables|stable|stabl|estable|stable
stade|m|stades||stad|estadio m,etapa f|stadium,stage
stage|m|stages||staʒ|prácticas fp,curso m|internship,training course
stagiaire|mf|stagiaires||sta.ʒjɛʁ|becario m|intern,trainee
star|f|stars||staʁ|estrella f|star
station|f|stations||sta.sjɔ̃|estación f|station,resort
station-service|f|stations-service,(stations-services)||sta.sjɔ̃.sɛʁ.vis|gasolinera f|gas station,petrol station
statue|f|statues||sta.ty|estatua f|statue
steak|m|steaks||stɛk|bistec m,filete m|steak
stop|i|||stɔp|alto,stop|stop
store|m|stores||stɔʁ|persiana f,estor m|blind
stratégie|f|stratégies||stʁa.te.ʒi|estrategia f|strategy
stress|m|||stʁɛs|estrés m|stress
structure|f|structures||stʁyk.tyʁ|estructura f|structure
studio|m|studios||sty.djo|estudio m|studio,studio apartment
stupide|a|stupides|stupide|sty.pid|estúpido|stupid
style|m|styles||stil|estilo m|style
stylo|m|stylos||sti.lo|bolígrafo m,pluma f|pen
subir|v|||sy.biʁ|sufrir,soportar|undergo,suffer
subvention|f|subventions||syb.vɑ̃.sjɔ̃|subvención f|subsidy,grant
succès|m|succès||syk.sɛ|éxito m|success
succursale|f|succursales||sy.kyʁ.sal|sucursal f|branch
sucre|m|sucres||sykʁ|azúcar m|sugar
sucré|a|sucrés|sucrée|sy.kʁe|dulce,azucarado|sweet
sud|m|||syd|sur m|south
suédois|a|suédois|suédoise|sɥe.dwa|sueco|Swedish
suffire|v|||sy.fiʁ|bastar|be enough
suffisamment|d|||sy.fi.za.mɑ̃|suficientemente,bastante|enough,sufficiently
suffisant|a|suffisants|suffisante|sy.fi.zɑ̃|suficiente|sufficient,enough
suggérer|v|||syɡ.ʒe.ʁe|sugerir|suggest
suggestion|f|suggestions||syɡ.ʒɛs.tjɔ̃|sugerencia f|suggestion
suicide|m|suicides||sɥi.sid|suicidio m|suicide
suisse|a|suisses|suisse|sɥis|suizo|Swiss
suivant|a|suivants|suivante|sɥi.vɑ̃|siguiente|next,following
suivre|v|||sɥivʁ|seguir|follow
sujet|m|sujets||sy.ʒɛ|tema m,asunto m,sujeto m|subject,topic
super|a|super|super|sy.pɛʁ|genial,estupendo|great,super
superbe|a|superbes|superbe|sy.pɛʁb|magnífico,soberbio|superb,gorgeous
supérieur|a|supérieurs|supérieure|sy.pe.ʁjœʁ|superior|superior,upper,higher
supermarché|m|supermarchés||sy.pɛʁ.maʁ.ʃe|supermercado m|supermarket
supplémentaire|a|supplémentaires|supplémentaire|sy.ple.mɑ̃.tɛʁ|adicional,suplementario|additional,extra
supporter|v|||sy.pɔʁ.te|soportar,aguantar|put up with,bear,support
supporter|m|supporters|supportrice,(supporter)|sy.pɔʁ.tɛʁ|hincha m,aficionado m|fan,supporter
supportrice|f|supportrices|supporter|sy.pɔʁ.tʁis|hincha f,aficionada f|fan,supporter
supposer|v|||sy.po.ze|suponer|suppose,assume
supprimer|v|||sy.pʁi.me|suprimir,eliminar,borrar|delete,remove
suprême|a|suprêmes|suprême|sy.pʁɛm|supremo|supreme
sur|p|||syʁ|sobre,en|on,about
sûr|a|sûrs|sûre,(sure)|syʁ|seguro|sure,safe,certain
sûrement|d|||syʁ.mɑ̃|seguramente|surely,probably
surface|f|surfaces||syʁ.fas|superficie f|surface
surmonter|v|||syʁ.mɔ̃.te|superar|overcome
surnom|m|surnoms||syʁ.nɔ̃|apodo m,mote m|nickname
surprenant|a|surprenants|surprenante|syʁ.pʁə.nɑ̃|sorprendente|surprising
surprendre|v|||syʁ.pʁɑ̃dʁ|sorprender|surprise
surpris|a|surpris|surprise|syʁ.pʁi|sorprendido|surprised
surprise|f|surprises||syʁ.pʁiz|sorpresa f|surprise
surtout|d|||syʁ.tu|sobre todo|especially,above all
surveillance|f|||syʁ.vɛ.jɑ̃s|vigilancia f|surveillance,supervision
surveiller|v|||syʁ.vɛ.je|vigilar|watch,monitor,supervise
survie|f|||syʁ.vi|supervivencia f|survival
survivant|m|survivants|survivante|syʁ.vi.vɑ̃|superviviente m|survivor
survivante|f|survivantes|survivant|syʁ.vi.vɑ̃t|superviviente f|survivor
survivre|v|||syʁ.vivʁ|sobrevivir|survive
suspect|a|suspects|suspecte|sys.pɛ|sospechoso|suspicious
suspect|m|suspects|suspecte|sys.pɛ|sospechoso m|suspect
suspecte|f|suspectes|suspect|sys.pɛkt|sospechosa f|suspect
suspendre|v|||sys.pɑ̃dʁ|suspender,colgar|suspend,hang
symbole|m|symboles||sɛ̃.bɔl|símbolo m|symbol
sympa|a|sympas|sympa|sɛ̃.pa|simpático,majo|nice,friendly
sympathique|a|sympathiques|sympathique|sɛ̃.pa.tik|simpático|nice,friendly
symptôme|m|symptômes||sɛ̃p.tom|síntoma m|symptom
système|m|systèmes||sis.tɛm|sistema m|system
t-shirt|m|t-shirts||ti.ʃœʁt|camiseta f|T-shirt
ta|t|||ta|tu|your
tabac|m|||ta.ba|tabaco m,estanco m|tobacco,tobacco shop
table|f|tables||tabl|mesa f|table
tableau|m|tableaux||ta.blo|cuadro m,pizarra f,tabla f|painting,board,table
tablette|f|tablettes||ta.blɛt|tableta f|tablet,bar
tache|f|taches||taʃ|mancha f|stain,spot
tâche|f|tâches||tɑʃ|tarea f|task,job
taille|f|tailles||tɑj|talla f,tamaño m,estatura f,cintura f|size,height,waist
taire|v|||tɛʁ|callar|keep quiet,hush up
talent|m|talents||ta.lɑ̃|talento m|talent
tambour|m|tambours||tɑ̃.buʁ|tambor m|drum
tandis que|c|||tɑ̃.di kə|mientras que|while,whereas
tant|d|||tɑ̃|tanto|so much,so many
tante|f|tantes|oncle|tɑ̃t|tía f|aunt
taper|v|||ta.pe|golpear,teclear,escribir a máquina|hit,type,knock
tapis|m|tapis||ta.pi|alfombra f|carpet,rug
tapisserie|f|tapisseries||ta.pi.sʁi|tapiz m|tapestry
tard|d|||taʁ|tarde|late
tarder|v|||taʁ.de|tardar|take a long time,delay
tarte|f|tartes||taʁt|tarta f|pie,tart
tartine|f|tartines||taʁ.tin|tostada f,rebanada de pan f|slice of bread
tas|m|tas||tɑ|montón m|pile,heap,lot
tasse|f|tasses||tas|taza f|cup
tatouage|m|tatouages||ta.twaʒ|tatuaje m|tattoo
taureau|m|taureaux|vache|tɔ.ʁo|toro m|bull
taux|m|taux||to|tasa f,tipo m|rate
taxi|m|taxis||tak.si|taxi m|taxi,cab
te|r|||tə|te|you
technique|f|techniques||tɛk.nik|técnica f|technique
technique|a|techniques|technique|tɛk.nik|técnico|technical
technologie|f|technologies||tɛk.nɔ.lɔ.ʒi|tecnología f|technology
tee-shirt|m|tee-shirts||ti.ʃœʁt|camiseta f|T-shirt
tel|t||telle|tɛl|tal|such
télé|f|télés||te.le|tele f|TV
télécharger|v|||te.le.ʃaʁ.ʒe|descargar|download
téléphone|m|téléphones||te.le.fɔn|teléfono m|phone,telephone
téléphoner|v|||te.le.fɔ.ne|telefonear,llamar por teléfono|phone,call
télétravail|m|||te.le.tʁa.vaj|teletrabajo m|teleworking,remote work,working from home
télévision|f|télévisions||te.le.vi.zjɔ̃|televisión f|television
tellement|d|||tɛl.mɑ̃|tan,tanto|so,so much
témoignage|m|témoignages||te.mwa.ɲaʒ|testimonio m|testimony
témoigner|v|||te.mwa.ɲe|testificar,declarar|testify,show
témoin|m|témoins||te.mwɛ̃|testigo m|witness
température|f|températures||tɑ̃.pe.ʁa.tyʁ|temperatura f|temperature
tempête|f|tempêtes||tɑ̃.pɛt|tormenta f,tempestad f|storm
temple|m|temples||tɑ̃pl|templo m|temple
temps|m|temps||tɑ̃|tiempo m|time,weather
tendance|f|tendances||tɑ̃.dɑ̃s|tendencia f|trend,tendency
tendre|a|tendres|tendre|tɑ̃dʁ|tierno|tender,soft
tendre|v|||tɑ̃dʁ|tender,tensar|stretch,hold out
tendresse|f|||tɑ̃.dʁɛs|ternura f|tenderness
tendu|a|tendus|tendue|tɑ̃.dy|tenso|tense
ténèbres|fp|||te.nɛbʁ|tinieblas fp|darkness
tenir|v|||tə.niʁ|sostener,sujetar,tener|hold,keep
tennis|m|||tɛ.nis|tenis m|tennis
tension|f|tensions||tɑ̃.sjɔ̃|tensión f|tension,blood pressure,voltage
tentative|f|tentatives||tɑ̃.ta.tiv|intento m,tentativa f|attempt,try
tente|f|tentes||tɑ̃t|tienda de campaña f|tent
tenter|v|||tɑ̃.te|intentar,tentar|try,attempt,tempt
terme|m|termes||tɛʁm|término m|term
terminer|v|||tɛʁ.mi.ne|terminar,acabar|finish,end
terrain|m|terrains||tɛ.ʁɛ̃|terreno m,campo m|land,ground,field,pitch
terrasse|f|terrasses||tɛ.ʁas|terraza f|terrace
terre|f|terres||tɛʁ|tierra f,suelo m|earth,land,ground,soil
terreur|f|terreurs||tɛ.ʁœʁ|terror m|terror
terrible|a|terribles|terrible|tɛ.ʁibl|terrible|terrible,awful
terriblement|d|||tɛ.ʁi.blə.mɑ̃|terriblemente|terribly
territoire|m|territoires||tɛ.ʁi.twaʁ|territorio m|territory
terroriste|mf|terroristes||tɛ.ʁɔ.ʁist|terrorista mf|terrorist
tes|t|||tɛ|tus|your
test|m|tests||tɛst|prueba f,test m|test
testament|m|testaments||tɛs.ta.mɑ̃|testamento m|will,testament
tête|f|têtes||tɛt|cabeza f|head
têtu|a|têtus|têtue|tɛ.ty|terco,testarudo|stubborn
texte|m|textes||tɛkst|texto m|text
texto|m|textos||tɛk.sto|mensaje de texto m,SMS m|text message
thé|m|thés||te|té m|tea
théâtre|m|théâtres||te.atʁ|teatro m|theater
thème|m|thèmes||tɛm|tema m|theme,topic
théorie|f|théories||te.ɔ.ʁi|teoría f|theory
thérapie|f|thérapies||te.ʁa.pi|terapia f|therapy
thon|m|||tɔ̃|atún m|tuna
ticket|m|tickets||ti.kɛ|billete m,tique m|ticket,receipt
tiède|a|tièdes|tiède|tjɛd|tibio|lukewarm
tien|r||tienne|tjɛ̃|tuyo|yours
tigre|m|tigres|tigresse|tiɡʁ|tigre m|tiger
tigresse|f|tigresses|tigre|ti.ɡʁɛs|tigresa f|tigress
timbre|m|timbres||tɛ̃bʁ|sello m|stamp
timide|a|timides|timide|ti.mid|tímido|shy,timid
tir|m|tirs||tiʁ|tiro m,disparo m|shot,shooting
tire-bouchon|m|tire-bouchons||tiʁ.bu.ʃɔ̃|sacacorchos m|corkscrew
tirer|v|||ti.ʁe|tirar,disparar,sacar|pull,shoot,draw
tireur|m|tireurs|tireuse|ti.ʁœʁ|tirador m|shooter
tireuse|f|tireuses|tireur|ti.ʁøz|tiradora f|shooter
tiroir|m|tiroirs||ti.ʁwaʁ|cajón m|drawer
tissu|m|tissus||ti.sy|tela f,tejido m|fabric,cloth,tissue
titre|m|titres||titʁ|título m,titular m|title,headline
toast|m|toasts||tost|brindis m,tostada f|toast
toi|r|||twa|tú,ti|you
toi-même|r|||twa.mɛm|tú mismo|yourself
toile|f|toiles||twal|lienzo m,tela f|canvas,cloth,web
toilettes|fp|||twa.lɛt|baño m,servicio m,aseo m|toilet,bathroom,restroom
toit|m|toits||twa|tejado m,techo m|roof
tolérance|f|||tɔ.le.ʁɑ̃s|tolerancia f|tolerance
tomate|f|tomates||tɔ.mat|tomate m|tomato
tombe|f|tombes||tɔ̃b|tumba f|grave,tomb
tomber|v|||tɔ̃.be|caer,caerse|fall
tomber malade|e|||tɔ̃.be ma.lad|enfermar,ponerse enfermo|fall ill,get sick
ton|t|||tɔ̃|tu|your
tonne|f|tonnes||tɔn|tonelada f|ton
tonnerre|m|tonnerres||tɔ.nɛʁ|trueno m|thunder
tort|m|torts||tɔʁ|error m,culpa f,daño m|wrong,fault,harm
tortue|f|tortues||tɔʁ.ty|tortuga f|turtle,tortoise
torture|f|tortures||tɔʁ.tyʁ|tortura f|torture
tôt|d|||to|temprano,pronto|early,soon
total|a|totaux|totale|tɔ.tal|total|total
total|m|totaux||tɔ.tal|total m|total
totalement|d|||tɔ.tal.mɑ̃|totalmente|totally
touche|f|touches||tuʃ|tecla f,toque m|key,touch
toucher|v|||tu.ʃe|tocar,cobrar|touch,affect,hit
toucher|m|||tu.ʃe|tacto m|touch
toujours|d|||tu.ʒuʁ|siempre,todavía|always,still
tour|m|tours||tuʁ|vuelta f,turno m,truco m|turn,tour,trick,lap
tour|f|tours||tuʁ|torre f|tower
tourisme|m|||tu.ʁism|turismo m|tourism
touriste|mf|touristes||tu.ʁist|turista mf|tourist
tournage|m|tournages||tuʁ.naʒ|rodaje m|filming,shoot
tournée|f|tournées||tuʁ.ne|gira f,ronda f|tour,round
tourner|v|||tuʁ.ne|girar,rodar|turn,spin,shoot
tournevis|m|tournevis||tuʁ.nə.vis|destornillador m|screwdriver
tous|t|||tu|todos|all,every
tousser|v|||tu.se|toser|cough
tout|t||toute|tu|todo|all,every,whole
tout|r|||tu|todo|everything,all
tout|d|||tu|muy|very,quite
tout à coup|d|||tu.t‿a ku|de repente|suddenly
tout à fait|d|||tu.t‿a fɛ|completamente,exactamente|absolutely,completely
tout à l’heure|d|||tu.t‿a l‿œʁ|dentro de un rato,hace un rato|in a little while,a little while ago
tout de suite|d|||tu də sɥit|enseguida,ahora mismo|right away,immediately
tout droit|d|||tu dʁwa|todo recto|straight ahead
tout le monde|r|||tu lə mɔ̃d|todo el mundo,todos|everyone,everybody
toute|t|||tut|toda|all,every,whole
toutefois|d|||tut.fwa|sin embargo,no obstante|however
toutes|t|||tut|todas|all,every
toux|f|||tu|tos f|cough
trace|f|traces||tʁas|rastro m,huella f,marca f|trace,track,mark
tradition|f|traditions||tʁa.di.sjɔ̃|tradición f|tradition
traduction|f|traductions||tʁa.dyk.sjɔ̃|traducción f|translation
traduire|v|||tʁa.dɥiʁ|traducir|translate
trafic|m|trafics||tʁa.fik|tráfico m|traffic,trafficking
tragédie|f|tragédies||tʁa.ʒe.di|tragedia f|tragedy
tragique|a|tragiques|tragique|tʁa.ʒik|trágico|tragic
trahir|v|||tʁa.iʁ|traicionar|betray
trahison|f|trahisons||tʁa.i.zɔ̃|traición f|betrayal,treason
train|m|trains||tʁɛ̃|tren m|train
traîner|v|||tʁe.ne|arrastrar,vagar|drag,hang around
traité|m|traités||tʁɛ.te|tratado m|treaty
traitement|m|traitements||tʁɛt.mɑ̃|tratamiento m|treatment,processing
traiter|v|||tʁe.te|tratar,procesar|treat,deal with,process
traître|m|traîtres|traîtresse|tʁɛtʁ|traidor m|traitor
traîtresse|f|traîtresses|traître|tʁɛ.tʁɛs|traidora f|traitor
tram|m|trams||tʁam|tranvía m|tram,streetcar
tramway|m|tramways||tʁa.mwɛ|tranvía m|tram,streetcar
tranche|f|tranches||tʁɑ̃ʃ|loncha f,rebanada f|slice
tranquille|a|tranquilles|tranquille|tʁɑ̃.kil|tranquilo|quiet,calm,peaceful
transfert|m|transferts||tʁɑ̃s.fɛʁ|traslado m,transferencia f|transfer
transformer|v|||tʁɑ̃s.fɔʁ.me|transformar,convertir|transform,change,turn into
transport|m|transports||tʁɑ̃s.pɔʁ|transporte m|transport
travail|m|travaux||tʁa.vaj|trabajo m|work,job
travailler|v|||tʁa.va.je|trabajar|work
travailleur|a|travailleurs|travailleuse|tʁa.va.jœʁ|trabajador|hard-working
travailleur|m|travailleurs|travailleuse|tʁa.va.jœʁ|trabajador m|worker
travailleuse|f|travailleuses|travailleur|tʁa.va.jøz|trabajadora f|worker
travaux|mp|||tʁa.vo|obras fp,trabajos mp|works,roadworks
traverser|v|||tʁa.vɛʁ.se|cruzar,atravesar|cross,go through
treize|n|||tʁɛz|trece|thirteen
tremblement de terre|m|tremblements de terre||tʁɑ̃.blə.mɑ̃ də tɛʁ|terremoto m|earthquake
trembler|v|||tʁɑ̃.ble|temblar|tremble,shake
trente|n|||tʁɑ̃t|treinta|thirty
très|d|||tʁɛ|muy|very
trésor|m|trésors||tʁe.zɔʁ|tesoro m|treasure,darling
tribu|f|tribus||tʁi.by|tribu f|tribe
tribunal|m|tribunaux||tʁi.by.nal|tribunal m,juzgado m|court
tricher|v|||tʁi.ʃe|hacer trampa,copiar|cheat
tricoter|v|||tʁi.kɔ.te|hacer punto,tejer|knit
triste|a|tristes|triste|tʁist|triste|sad
tristesse|f|||tʁis.tɛs|tristeza f|sadness
trois|n|||tʁwɑ|tres|three
troisième|a|troisièmes|troisième|tʁwɑ.zjɛm|tercero|third
trompe|f|trompes||tʁɔ̃p|trompa f|trunk
tromper|v|||tʁɔ̃.pe|engañar|deceive,cheat on,trick
tromperie|f|tromperies||tʁɔ̃.pə.ʁi|engaño m|deception
trompette|f|trompettes||tʁɔ̃.pɛt|trompeta f|trumpet
trône|m|trônes||tʁon|trono m|throne
trop|d|||tʁo|demasiado|too,too much,too many
trottoir|m|trottoirs||tʁɔ.twaʁ|acera f|sidewalk,pavement
trou|m|trous||tʁu|agujero m,hoyo m|hole
trouble|m|troubles||tʁubl|trastorno m,confusión f|disorder,confusion
troupe|f|troupes||tʁup|tropa f,compañía f|troop,troupe
trousse|f|trousses||tʁus|estuche m|pencil case,kit
trouver|v|||tʁu.ve|encontrar,parecer|find,think
truc|m|trucs||tʁyk|cosa f,truco m|thing,trick
tu|r|||ty|tú|you
tube|m|tubes||tyb|tubo m,éxito m|tube,hit
tuer|v|||tɥe|matar|kill
tueur|m|tueurs|tueuse|tɥœʁ|asesino m|killer
tueuse|f|tueuses|tueur|tɥøz|asesina f|killer
tulipe|f|tulipes||ty.lip|tulipán m|tulip
tumeur|f|tumeurs||ty.mœʁ|tumor m|tumor
tunnel|m|tunnels||ty.nɛl|túnel m|tunnel
turc|a|turcs|turque|tyʁk|turco|Turkish
turquoise|a|turquoise|turquoise|tyʁ.kwaz|turquesa|turquoise
tutoyer|v|||ty.twa.je|tutear|address as tu
tuyau|m|tuyaux||tɥi.jo|tubo m,tubería f,manguera f|pipe,hose,tip
type|m|types||tip|tipo m|type,guy
un|t||une|œ̃|un,uno|a,an
un|n|||œ̃|uno|one
un peu|d|||œ̃ pø|un poco|a little,a bit
un peu de|t|||œ̃ pø də|un poco de|a little,some
une|t|||yn|una|a,an
uniforme|m|uniformes||y.ni.fɔʁm|uniforme m|uniform
union|f|unions||y.njɔ̃|unión f|union
unique|a|uniques|unique|y.nik|único|only,unique,single
uniquement|d|||y.nik.mɑ̃|únicamente,solamente|only,solely
unir|v|||y.niʁ|unir|unite,join
unité|f|unités||y.ni.te|unidad f|unit,unity
univers|m|univers||y.ni.vɛʁ|universo m|universe
université|f|universités||y.ni.vɛʁ.si.te|universidad f|university
urbain|a|urbains|urbaine|yʁ.bɛ̃|urbano|urban
urgence|f|urgences||yʁ.ʒɑ̃s|urgencia f|emergency,urgency
urgences|fp|||yʁ.ʒɑ̃s|urgencias fp|emergency room,casualty
urgent|a|urgents|urgente|yʁ.ʒɑ̃|urgente|urgent
usage|m|usages||y.zaʒ|uso m|use,usage
user|v|||y.ze|gastar,desgastar|wear out
usine|f|usines||y.zin|fábrica f|factory
utile|a|utiles|utile|y.til|útil|useful
utilisateur|m|utilisateurs|utilisatrice|y.ti.li.za.tœʁ|usuario m|user
utilisatrice|f|utilisatrices|utilisateur|y.ti.li.za.tʁis|usuaria f|user
utiliser|v|||y.ti.li.ze|utilizar,usar|use
vacances|fp|||va.kɑ̃s|vacaciones fp|vacation,holidays
vaccin|m|vaccins||vak.sɛ̃|vacuna f|vaccine
vache|f|vaches|taureau|vaʃ|vaca f|cow
vague|f|vagues||vaɡ|ola f|wave
vague|a|vagues|vague|vaɡ|vago,impreciso|vague
vaincre|v|||vɛ̃kʁ|vencer|defeat,overcome
vaisseau|m|vaisseaux||vɛ.so|nave f,buque m|ship,spaceship,vessel
vaisselle|f|||vɛ.sɛl|vajilla f,platos m|dishes
valeur|f|valeurs||va.lœʁ|valor m|value
valise|f|valises||va.liz|maleta f|suitcase
vallée|f|vallées||va.le|valle m|valley
valoir|v|||va.lwaʁ|valer|be worth
vampire|m|vampires||vɑ̃.piʁ|vampiro m|vampire
varier|v|||va.ʁje|variar|vary
vase|m|vases||vɑz|jarrón m|vase
vaste|a|vastes|vaste|vast|vasto,amplio|vast
veau|m|veaux||vo|ternera f,ternero m|veal,calf
vedette|f|vedettes||və.dɛt|estrella f|star,celebrity
végétarien|a|végétariens|végétarienne|ve.ʒe.ta.ʁjɛ̃|vegetariano|vegetarian
véhicule|m|véhicules||ve.i.kyl|vehículo m|vehicle
veille|f|veilles||vɛj|víspera f,día anterior m|eve,day before
veiller|v|||vɛ.je|velar|stay up,watch over
vélo|m|vélos||ve.lo|bicicleta f,bici f|bike,bicycle
vendeur|m|vendeurs|vendeuse|vɑ̃.dœʁ|vendedor m,dependiente m|salesman,seller,shop assistant
vendeuse|f|vendeuses|vendeur|vɑ̃.døz|vendedora f,dependienta f|saleswoman,seller,shop assistant
vendre|v|||vɑ̃dʁ|vender|sell
vendredi|m|vendredis||vɑ̃.dʁə.di|viernes m|Friday
vengeance|f|vengeances||vɑ̃.ʒɑ̃s|venganza f|revenge,vengeance
venger|v|||vɑ̃.ʒe|vengar|avenge
venir|v|||və.niʁ|venir|come
vent|m|vents||vɑ̃|viento m|wind
vente|f|ventes||vɑ̃t|venta f|sale
ventes|fp|||vɑ̃t|ventas fp|sales
ventre|m|ventres||vɑ̃tʁ|vientre m,barriga f|belly,stomach
venue|f|venues||və.ny|llegada f,venida f|arrival,coming
ver|m|vers||vɛʁ|gusano m|worm
verbe|m|verbes||vɛʁb|verbo m|verb
verdict|m|verdicts||vɛʁ.dikt|veredicto m|verdict
verglas|m|||vɛʁ.ɡlɑ|hielo m|black ice
vérifier|v|||ve.ʁi.fje|comprobar,verificar|check,verify
véritable|a|véritables|véritable|ve.ʁi.tabl|verdadero,auténtico|real,true,genuine
vérité|f|vérités||ve.ʁi.te|verdad f|truth
verre|m|verres||vɛʁ|vaso m,copa f,vidrio m,cristal m|glass,drink
vers|p|||vɛʁ|hacia|towards,around
vers|m|vers||vɛʁ|verso m|line,verse
versatile|a|versatiles|versatile|vɛʁ.sa.til|voluble,inconstante|fickle
verser|v|||vɛʁ.se|verter,echar|pour
version|f|versions||vɛʁ.sjɔ̃|versión f|version
vert|a|verts|verte|vɛʁ|verde|green
veste|f|vestes||vɛst|chaqueta f|jacket
vêtement|m|vêtements||vɛt.mɑ̃|prenda f,ropa f|garment,item of clothing
vêtements|mp|||vɛt.mɑ̃|ropa f|clothes
vétérinaire|mf|vétérinaires||ve.te.ʁi.nɛʁ|veterinario m|vet,veterinarian
veuf|m|veufs|veuve|vœf|viudo m|widower
veuve|f|veuves|veuf|vœv|viuda f|widow
viande|f|viandes||vjɑ̃d|carne f|meat
victime|f|victimes||vik.tim|víctima f|victim
victoire|f|victoires||vik.twaʁ|victoria f|victory
vide|a|vides|vide|vid|vacío|empty
vide|m|||vid|vacío m|void,emptiness,vacuum
vidéo|f|vidéos||vi.de.o|vídeo m|video
vider|v|||vi.de|vaciar|empty
vie|f|vies||vi|vida f|life
vie quotidienne|f|||vi kɔ.ti.djɛn|vida cotidiana f|everyday life
vieillir|v|||vje.jiʁ|envejecer|grow old,age
vierge|a|vierges|vierge|vjɛʁʒ|virgen|virgin,blank
vierge|f|vierges||vjɛʁʒ|virgen f|virgin
vieux|a|vieux|vieille|vjø|viejo|old
vif|a|vifs|vive|vif|vivo|lively,bright,sharp
vilain|a|vilains|vilaine|vi.lɛ̃|feo,malo|ugly,nasty,naughty
village|m|villages||vi.laʒ|pueblo m,aldea f|village
ville|f|villes||vil|ciudad f|city,town
vin|m|vins||vɛ̃|vino m|wine
vin blanc|m|vins blancs||vɛ̃ blɑ̃|vino blanco m|white wine
vin rouge|m|vins rouges||vɛ̃ ʁuʒ|vino tinto m|red wine
vinaigre|m|||vi.nɛɡʁ|vinagre m|vinegar
vingt|n|||vɛ̃|veinte|twenty
vingt et un|n|||væ̃.te.œ̃|veintiuno|twenty-one
vingt-deux|n|||vɛ̃t.dø|veintidós|twenty-two
viol|m|viols||vjɔl|violación f|rape
violence|f|violences||vjɔ.lɑ̃s|violencia f|violence
violent|a|violents|violente|vjɔ.lɑ̃|violento|violent
violet|a|violets|violette|vjɔ.lɛ|violeta,morado|purple,violet
violette|f|violettes||vjɔ.lɛt|violeta f|violet
violon|m|violons||vjɔ.lɔ̃|violín m|violin
virer|v|||vi.ʁe|despedir,girar|fire,turn,transfer
virus|m|virus||vi.ʁys|virus m|virus
vis|f|vis||vis|tornillo m|screw
visage|m|visages||vi.zaʒ|cara f,rostro m|face
visible|a|visibles|visible|vi.zibl|visible|visible
vision|f|visions||vi.zjɔ̃|visión f|vision,sight
visite|f|visites||vi.zit|visita f|visit
visiter|v|||vi.zi.te|visitar|visit
visiteur|m|visiteurs|visiteuse|vi.zi.tœʁ|visitante m|visitor
visiteuse|f|visiteuses|visiteur|vi.zi.tøz|visitante f|visitor
vite|d|||vit|rápido,deprisa|quickly,fast
vitesse|f|vitesses||vi.tɛs|velocidad f,marcha f|speed,gear
vitrine|f|vitrines||vi.tʁin|escaparate m,vitrina f|shop window,display cabinet
vivant|a|vivants|vivante|vi.vɑ̃|vivo|alive,living
vivre|v|||vivʁ|vivir|live
vocabulaire|m|||vɔ.ka.by.lɛʁ|vocabulario m|vocabulary
voici|i|||vwa.si|aquí está|here is,here are
voie|f|voies||vwa|vía f,carril m|track,lane,way
voilà|i|||vwa.la|aquí está,ahí está|there is,here is,there you go
voile|m|voiles||vwal|velo m|veil
voile|f|voiles||vwal|vela f|sail,sailing
voir|v|||vwaʁ|ver|see
voisin|m|voisins|voisine|vwa.zɛ̃|vecino m|neighbor
voisine|f|voisines|voisin|vwa.zin|vecina f|neighbor
voiture|f|voitures||vwa.tyʁ|coche m|car
voix|f|voix||vwa|voz f,voto m|voice,vote
vol|m|vols||vɔl|vuelo m,robo m|flight,theft
volant|m|volants||vɔ.lɑ̃|volante m|steering wheel
volcan|m|volcans||vɔl.kɑ̃|volcán m|volcano
voler|v|||vɔ.le|volar,robar|fly,steal
voleur|m|voleurs|voleuse|vɔ.lœʁ|ladrón m|thief
voleuse|f|voleuses|voleur|vɔ.løz|ladrona f|thief
volley-ball|m|||vɔ.lɛ.bol|voleibol m|volleyball
volontaire|a|volontaires|volontaire|vɔ.lɔ̃.tɛʁ|voluntario|voluntary
volontaire|mf|volontaires||vɔ.lɔ̃.tɛʁ|voluntario m|volunteer
volonté|f|volontés||vɔ.lɔ̃.te|voluntad f|will,willingness
volontiers|d|||vɔ.lɔ̃.tje|con mucho gusto|gladly,with pleasure
vomir|v|||vɔ.miʁ|vomitar|vomit,throw up
vos|t|||vo|vuestros,sus|your
vote|m|votes||vɔt|voto m,votación f|vote
voter|v|||vɔ.te|votar|vote
votre|t|||vɔtʁ|vuestro,su|your
vôtre|r|||votʁ|vuestro,suyo|yours
vouloir|v|||vu.lwaʁ|querer|want
vous|r|||vu|usted,ustedes,vosotros|you
vous-même|r|||vu.mɛm|usted mismo|yourself
vouvoyer|v|||vu.vwa.je|tratar de usted|address as vous
voyage|m|voyages||vwa.jaʒ|viaje m|trip,journey,travel
voyager|v|||vwa.ja.ʒe|viajar|travel
voyageur|m|voyageurs|voyageuse|vwa.ja.ʒœʁ|viajero m|traveler
voyageuse|f|voyageuses|voyageur|vwa.ja.ʒøz|viajera f|traveler
voyant|m|voyants|voyante|vwa.jɑ̃|vidente m|fortune teller,clairvoyant
voyante|f|voyantes|voyant|vwa.jɑ̃t|vidente f|fortune teller,clairvoyant
vrai|a|vrais|vraie|vʁɛ|verdadero,cierto|true,real
vraiment|d|||vʁɛ.mɑ̃|de verdad,realmente|really,truly
vue|f|vues||vy|vista f|view,sight
week-end|m|week-ends||wi.kɛnd|fin de semana m|weekend
whisky|m|||wis.ki|whisky m|whiskey
wow|i|||waw|guau,hala|wow
y|r|||i|allí,ahí|there
yaourt|m|yaourts||ja.uʁt|yogur m|yogurt
yeux|mp|||jø|ojos m|eyes
zèbre|m|zèbres||zɛbʁ|cebra f|zebra
zéro|n|||ze.ʁo|cero|zero
zone|f|zones||zon|zona f|area,zone
zoo|m|zoos||zo|zoo m,zoológico m|zoo
zut|i|||zyt|vaya,caramba|darn,damn
`;
