/**
 * The ready-made decks of the kiosk (src/lib/kiosk.ts): 20 words each, chosen and translated for Mots. Every pair is in the
 * word lists with its gender, its pronunciation and a sentence for this very meaning (tests/kiosk.test.ts checks them all).
 *
 * A deck starts with "= key|level|title in Spanish|title in English|backgrounds that go with it, the best one first"; the
 * levels are A, B and C. Its picture is public/icons/kiosk/<key>.webp (scripts/art/kiosk.mjs).
 */
import type { LearntLang, OwnLang } from "../lib/lang";

/** Topics for everybody, a column for each language: a new language to learn is a new column here. */
export const TOPIC_COLUMNS = ["es", "en", "fr", "pt"] as const;
export const TOPICS = `
= hello|A|Primeras palabras|First words|montmartre london rio cafe-matinal
hola|hello|bonjour|olá
buenas noches|good night|bonne nuit|boa noite
adiós|goodbye|au revoir|tchau
hasta luego|see you later|à plus tard|até logo
hasta mañana|see you tomorrow|à demain|até amanhã
por favor|please|s’il vous plaît|por favor
gracias|thank you|merci|obrigado
de nada|you’re welcome|de rien|de nada
perdón|sorry|pardon|desculpe
bienvenido|welcome|bienvenue|bem-vindo
encantado|nice to meet you|enchanté|prazer
felicidades|congratulations|félicitations|parabéns
sí|yes|oui|sim
no|no|non|não
vale|OK|d’accord|tudo bem
quizás|maybe|peut-être|talvez
bien|well|bien|bem
mal|badly|mal|mal
señor|sir|monsieur|senhor
señora|madam|madame|senhora
= calendar|A|Días y meses|Days and months|atelier moulin
lunes|Monday|lundi|segunda-feira
martes|Tuesday|mardi|terça-feira
miércoles|Wednesday|mercredi|quarta-feira
jueves|Thursday|jeudi|quinta-feira
viernes|Friday|vendredi|sexta-feira
sábado|Saturday|samedi|sábado
domingo|Sunday|dimanche|domingo
enero|January|janvier|janeiro
febrero|February|février|fevereiro
marzo|March|mars|março
abril|April|avril|abril
mayo|May|mai|maio
junio|June|juin|junho
julio|July|juillet|julho
agosto|August|août|agosto
septiembre|September|septembre|setembro
octubre|October|octobre|outubro
noviembre|November|novembre|novembro
diciembre|December|décembre|dezembro
hoy|today|aujourd’hui|hoje
= colours|A|Números y colores|Numbers and colours|marche junina
uno|one|un|um
dos|two|deux|dois
tres|three|trois|três
cuatro|four|quatre|quatro
cinco|five|cinq|cinco
seis|six|six|seis
siete|seven|sept|sete
ocho|eight|huit|oito
nueve|nine|neuf|nove
diez|ten|dix|dez
rojo|red|rouge|vermelho
azul|blue|bleu|azul
verde|green|vert|verde
amarillo|yellow|jaune|amarelo
negro|black|noir|preto
blanco|white|blanc|branco
gris|grey|gris|cinza
marrón|brown|marron|marrom
naranja|orange|orange|laranja
rosa|pink|rose|rosa
= family|A|La familia|Family|jardin
madre|mother|mère|mãe
padre|father|père|pai
hijo|son|fils|filho
hija|daughter|fille|filha
hermano|brother|frère|irmão
hermana|sister|sœur|irmã
abuelo|grandfather|grand-père|avô
abuela|grandmother|grand-mère|avó
nieto|grandson|petit-fils|neto
tío|uncle|oncle|tio
tía|aunt|tante|tia
primo|cousin|cousin|primo
sobrino|nephew|neveu|sobrinho
marido|husband|mari|marido
esposa|wife|femme|esposa
padres|parents|parents|pais
bebé|baby|bébé|bebê
niño|child|enfant|criança
amigo|friend|ami|amigo
novio|boyfriend|petit ami|namorado
= home|A|La casa|Around the house|fenetre tea salvador
casa|house|maison|casa
piso|flat|appartement|apartamento
puerta|door|porte|porta
ventana|window|fenêtre|janela
llave|key|clé|chave
cocina|kitchen|cuisine|cozinha
salón|living room|salon|sala
dormitorio|bedroom|chambre|quarto
cuarto de baño|bathroom|salle de bain|banheiro
cama|bed|lit|cama
mesa|table|table|mesa
silla|chair|chaise|cadeira
sofá|sofa|canapé|sofá
armario|wardrobe|armoire|armário
espejo|mirror|miroir|espelho
luz|light|lumière|luz
pared|wall|mur|parede
suelo|floor|sol|chão
jardín|garden|jardin|jardim
frigorífico|fridge|frigo|geladeira
= food|A|Comida y bebida|Food and drink|marche diner
pan|bread|pain|pão
agua|water|eau|água
leche|milk|lait|leite
café|coffee|café|café
té|tea|thé|chá
zumo|juice|jus|suco
queso|cheese|fromage|queijo
huevo|egg|œuf|ovo
carne|meat|viande|carne
pescado|fish|poisson|peixe
pollo|chicken|poulet|frango
arroz|rice|riz|arroz
fruta|fruit|fruit|fruta
manzana|apple|pomme|maçã
plátano|banana|banane|banana
tomate|tomato|tomate|tomate
patata|potato|pomme de terre|batata
azúcar|sugar|sucre|açúcar
sal|salt|sel|sal
mantequilla|butter|beurre|manteiga
= restaurant|A|En el restaurante|At the restaurant|cafe-matinal diner
carta|menu|carte|cardápio
camarero|waiter|serveur|garçom
desayuno|breakfast|petit-déjeuner|café da manhã
almuerzo|lunch|déjeuner|almoço
cena|dinner|dîner|jantar
sopa|soup|soupe|sopa
ensalada|salad|salade|salada
postre|dessert|dessert|sobremesa
helado|ice cream|glace|sorvete
cerveza|beer|bière|cerveja
vino|wine|vin|vinho
plato|plate|assiette|prato
vaso|glass|verre|copo
cuchillo|knife|couteau|faca
tenedor|fork|fourchette|garfo
cuchara|spoon|cuillère|colher
servilleta|napkin|serviette|guardanapo
cuenta|bill|addition|conta
propina|tip|pourboire|gorjeta
pedir|order|commander|pedir
= city|A|La ciudad|In town|montmartre newyork salvador
calle|street|rue|rua
plaza|square|place|praça
tienda|shop|magasin|loja
mercado|market|marché|mercado
supermercado|supermarket|supermarché|supermercado
banco|bank|banque|banco
farmacia|pharmacy|pharmacie|farmácia
hospital|hospital|hôpital|hospital
iglesia|church|église|igreja
museo|museum|musée|museu
puente|bridge|pont|ponte
parque|park|parc|parque
esquina|corner|coin|esquina
coche|car|voiture|carro
autobús|bus|bus|ônibus
metro|underground|métro|metrô
bicicleta|bicycle|vélo|bicicleta
ayuntamiento|town hall|mairie|prefeitura
derecha|right|droite|direita
izquierda|left|gauche|esquerda
= travel|A|De viaje|Travelling|train port
viaje|trip|voyage|viagem
vacaciones|holidays|vacances|férias
maleta|suitcase|valise|mala
mochila|backpack|sac à dos|mochila
pasaporte|passport|passeport|passaporte
billete|ticket|billet|passagem
tren|train|train|trem
avión|plane|avion|avião
barco|boat|bateau|barco
aeropuerto|airport|aéroport|aeroporto
estación|station|gare|estação
hotel|hotel|hôtel|hotel
taxi|taxi|taxi|táxi
llegada|arrival|arrivée|chegada
salida|departure|départ|partida
mapa|map|carte|mapa
turista|tourist|touriste|turista
playa|beach|plage|praia
foto|photo|photo|foto
viajar|travel|voyager|viajar
= clothes|A|La ropa|Clothes|
camisa|shirt|chemise|camisa
camiseta|T-shirt|tee-shirt|camiseta
pantalón|trousers|pantalon|calça
vaqueros|jeans|jean|jeans
falda|skirt|jupe|saia
vestido|dress|robe|vestido
chaqueta|jacket|veste|jaqueta
abrigo|coat|manteau|casaco
jersey|jumper|pull|suéter
zapato|shoe|chaussure|sapato
bota|boot|botte|bota
calcetín|sock|chaussette|meia
sombrero|hat|chapeau|chapéu
gorra|cap|casquette|boné
bufanda|scarf|écharpe|cachecol
guante|glove|gant|luva
cinturón|belt|ceinture|cinto
bolso|handbag|sac à main|bolsa
gafas|glasses|lunettes|óculos
reloj|watch|montre|relógio
= body|A|El cuerpo|The body|
cabeza|head|tête|cabeça
cara|face|visage|rosto
ojo|eye|œil|olho
nariz|nose|nez|nariz
boca|mouth|bouche|boca
oreja|ear|oreille|orelha
diente|tooth|dent|dente
pelo|hair|cheveux|cabelo
cuello|neck|cou|pescoço
hombro|shoulder|épaule|ombro
brazo|arm|bras|braço
mano|hand|main|mão
dedo|finger|doigt|dedo
espalda|back|dos|costas
barriga|belly|ventre|barriga
pierna|leg|jambe|perna
rodilla|knee|genou|joelho
pie|foot|pied|pé
corazón|heart|cœur|coração
piel|skin|peau|pele
= weather|A|El tiempo|The weather|montgolfiere pier moulin
tiempo|weather|temps|tempo
sol|sun|soleil|sol
lluvia|rain|pluie|chuva
nieve|snow|neige|neve
viento|wind|vent|vento
nube|cloud|nuage|nuvem
tormenta|storm|orage|tempestade
niebla|fog|brouillard|neblina
cielo|sky|ciel|céu
frío|cold|froid|frio
calor|heat|chaleur|calor
hielo|ice|glace|gelo
primavera|spring|printemps|primavera
verano|summer|été|verão
otoño|autumn|automne|outono
invierno|winter|hiver|inverno
paraguas|umbrella|parapluie|guarda-chuva
grado|degree|degré|grau
estrella|star|étoile|estrela
luna|moon|lune|lua
= class|A|En clase|In class|bibliotheque atelier
profesor|teacher|professeur|professor
alumno|pupil|élève|aluno
escuela|school|école|escola
clase|lesson|cours|aula
libro|book|livre|livro
cuaderno|exercise book|cahier|caderno
bolígrafo|pen|stylo|caneta
lápiz|pencil|crayon|lápis
papel|paper|papier|papel
página|page|page|página
palabra|word|mot|palavra
pregunta|question|question|pergunta
respuesta|answer|réponse|resposta
examen|exam|examen|prova
nota|mark|note|nota
leer|read|lire|ler
escribir|write|écrire|escrever
escuchar|listen|écouter|escutar
aprender|learn|apprendre|aprender
entender|understand|comprendre|entender
= animals|A|Los animales|Animals|amazonia jardin
perro|dog|chien|cachorro
gato|cat|chat|gato
pájaro|bird|oiseau|pássaro
pez|fish|poisson|peixe
caballo|horse|cheval|cavalo
vaca|cow|vache|vaca
oveja|sheep|mouton|ovelha
cerdo|pig|cochon|porco
gallina|hen|poule|galinha
conejo|rabbit|lapin|coelho
ratón|mouse|souris|rato
león|lion|lion|leão
elefante|elephant|éléphant|elefante
mono|monkey|singe|macaco
oso|bear|ours|urso
serpiente|snake|serpent|cobra
tortuga|tortoise|tortue|tartaruga
mariposa|butterfly|papillon|borboleta
abeja|bee|abeille|abelha
araña|spider|araignée|aranha
= verbs|A|Verbos de cada día|Everyday verbs|
ser|be|être|ser
tener|have|avoir|ter
ir|go|aller|ir
hacer|do|faire|fazer
querer|want|vouloir|querer
venir|come|venir|vir
decir|say|dire|dizer
ver|see|voir|ver
saber|know|savoir|saber
hablar|speak|parler|falar
comer|eat|manger|comer
beber|drink|boire|beber
dormir|sleep|dormir|dormir
vivir|live|vivre|viver
trabajar|work|travailler|trabalhar
comprar|buy|acheter|comprar
dar|give|donner|dar
encontrar|find|trouver|encontrar
abrir|open|ouvrir|abrir
cerrar|close|fermer|fechar
= describe|A|¿Cómo es?|What is it like?|
grande|big|grand|grande
pequeño|small|petit|pequeno
nuevo|new|nouveau|novo
viejo|old|vieux|velho
bueno|good|bon|bom
malo|bad|mauvais|ruim
bonito|pretty|joli|bonito
feo|ugly|laid|feio
fácil|easy|facile|fácil
difícil|difficult|difficile|difícil
rápido|fast|rapide|rápido
lento|slow|lent|lento
caro|expensive|cher|caro
joven|young|jeune|jovem
limpio|clean|propre|limpo
sucio|dirty|sale|sujo
lleno|full|plein|cheio
vacío|empty|vide|vazio
feliz|happy|heureux|feliz
triste|sad|triste|triste
= office|B|En la oficina|At the office|atelier
oficina|office|bureau|escritório
empresa|company|entreprise|empresa
jefe|boss|chef|chefe
colega|colleague|collègue|colega
cliente|customer|client|cliente
reunión|meeting|réunion|reunião
contrato|contract|contrat|contrato
sueldo|salary|salaire|salário
horario|timetable|horaire|horário
plazo|deadline|délai|prazo
informe|report|rapport|relatório
carpeta|folder|dossier|pasta
impresora|printer|imprimante|impressora
entrevista|interview|entretien|entrevista
currículum|CV|CV|currículo
puesto|position|poste|cargo
pausa|break|pause|pausa
teletrabajo|teleworking|télétravail|trabalho remoto
contratar|hire|embaucher|contratar
firmar|sign|signer|assinar
= trekking|B|Senderismo|Hiking|montagne
sendero|path|sentier|trilha
caminata|hike|randonnée|caminhada
montaña|mountain|montagne|montanha
cima|summit|sommet|cume
valle|valley|vallée|vale
bosque|forest|forêt|floresta
lago|lake|lac|lago
cascada|waterfall|cascade|cachoeira
roca|rock|rocher|rocha
subida|climb|montée|subida
bajada|descent|descente|descida
vista|view|vue|vista
tienda de campaña|tent|tente|barraca
saco de dormir|sleeping bag|sac de couchage|saco de dormir
linterna|torch|lampe de poche|lanterna
brújula|compass|boussole|bússola
cuerda|rope|corde|corda
ampolla|blister|ampoule|bolha
hoguera|campfire|feu de camp|fogueira
acampar|camp|camper|acampar
= airport|B|Aeropuerto y hotel|Airport and hotel|train port
vuelo|flight|vol|voo
tarjeta de embarque|boarding pass|carte d’embarquement|cartão de embarque
equipaje|luggage|bagages|bagagem
asiento|seat|siège|assento
pasillo|aisle|couloir|corredor
retraso|delay|retard|atraso
escala|stopover|escale|escala
aduana|customs|douane|alfândega
despegue|take-off|décollage|decolagem
aterrizaje|landing|atterrissage|pouso
cinturón de seguridad|seat belt|ceinture de sécurité|cinto de segurança
reserva|booking|réservation|reserva
recepción|reception|réception|recepção
ascensor|lift|ascenseur|elevador
planta|floor|étage|andar
habitación doble|double room|chambre double|quarto duplo
almohada|pillow|oreiller|travesseiro
manta|blanket|couverture|cobertor
toalla|towel|serviette|toalha
cancelar|cancel|annuler|cancelar
= cooking|B|Recetas y cocina|Cooking|marche boulangerie
receta|recipe|recette|receita
horno|oven|four|forno
sartén|frying pan|poêle|frigideira
cacerola|saucepan|casserole|panela
cuenco|bowl|bol|tigela
harina|flour|farine|farinha
aceite|oil|huile|óleo
vinagre|vinegar|vinaigre|vinagre
ajo|garlic|ail|alho
cebolla|onion|oignon|cebola
pimienta|pepper|poivre|pimenta-do-reino
salsa|sauce|sauce|molho
masa|dough|pâte|massa
cortar|cut|couper|cortar
pelar|peel|éplucher|descascar
mezclar|mix|mélanger|misturar
hervir|boil|bouillir|ferver
freír|fry|frire|fritar
crudo|raw|cru|cru
picante|spicy|épicé|picante
= doctor|B|En el médico|At the doctor’s|
médico|doctor|médecin|médico
enfermero|nurse|infirmier|enfermeiro
cita|appointment|rendez-vous|consulta
dolor|pain|douleur|dor
fiebre|fever|fièvre|febre
tos|cough|toux|tosse
resfriado|cold|rhume|resfriado
gripe|flu|grippe|gripe
alergia|allergy|allergie|alergia
pastilla|tablet|comprimé|comprimido
jarabe|syrup|sirop|xarope
receta|prescription|ordonnance|receita
herida|wound|blessure|ferida
venda|bandage|bandage|atadura
vacuna|vaccine|vaccin|vacina
dolor de cabeza|headache|mal de tête|dor de cabeça
enfermo|ill|malade|doente
embarazada|pregnant|enceinte|grávida
respirar|breathe|respirer|respirar
curar|cure|guérir|curar
= feelings|B|Emociones y carácter|Feelings and character|jardin
alegría|joy|joie|alegria
miedo|fear|peur|medo
enfado|anger|colère|raiva
tristeza|sadness|tristesse|tristeza
vergüenza|shame|honte|vergonha
orgullo|pride|fierté|orgulho
esperanza|hope|espoir|esperança
sonrisa|smile|sourire|sorriso
reír|laugh|rire|rir
llorar|cry|pleurer|chorar
preocupado|worried|inquiet|preocupado
nervioso|nervous|nerveux|nervoso
tranquilo|calm|calme|calmo
tímido|shy|timide|tímido
valiente|brave|courageux|corajoso
generoso|generous|généreux|generoso
egoísta|selfish|égoïste|egoísta
amable|kind|gentil|gentil
terco|stubborn|têtu|teimoso
perezoso|lazy|paresseux|preguiçoso
= technology|B|Tecnología|Technology|newyork
ordenador|computer|ordinateur|computador
portátil|laptop|ordinateur portable|notebook
móvil|mobile phone|portable|celular
pantalla|screen|écran|tela
teclado|keyboard|clavier|teclado
cargador|charger|chargeur|carregador
batería|battery|batterie|bateria
contraseña|password|mot de passe|senha
usuario|user|utilisateur|usuário
red|network|réseau|rede
mensaje|message|message|mensagem
correo electrónico|email|e-mail|e-mail
enlace|link|lien|link
aplicación|app|application|aplicativo
archivo|file|fichier|arquivo
datos|data|données|dados
auriculares|headphones|écouteurs|fone de ouvido
descargar|download|télécharger|baixar
guardar|save|enregistrer|salvar
borrar|delete|supprimer|apagar
= shopping|B|Compras y dinero|Shopping and money|marche london
dinero|money|argent|dinheiro
precio|price|prix|preço
moneda|coin|pièce|moeda
cambio|change|monnaie|troco
tarjeta|card|carte|cartão
efectivo|cash|liquide|dinheiro vivo
cajero automático|cash machine|distributeur|caixa eletrônico
cartera|wallet|portefeuille|carteira
recibo|receipt|reçu|recibo
descuento|discount|réduction|desconto
rebajas|sales|soldes|liquidação
cola|queue|queue|fila
probador|fitting room|cabine d’essayage|provador
talla|size|taille|tamanho
carrito|trolley|chariot|carrinho
regalo|present|cadeau|presente
marca|brand|marque|marca
gastar|spend|dépenser|gastar
ahorrar|save|économiser|economizar
gratis|free|gratuit|grátis
= sports|B|Deporte|Sport|plage rio
deporte|sport|sport|esporte
equipo|team|équipe|time
jugador|player|joueur|jogador
entrenador|coach|entraîneur|treinador
partido|match|match|jogo
balón|ball|ballon|bola
campo|pitch|terrain|campo
gol|goal|but|gol
árbitro|referee|arbitre|árbitro
piscina|swimming pool|piscine|piscina
natación|swimming|natation|natação
fútbol|football|football|futebol
baloncesto|basketball|basket|basquete
ciclismo|cycling|cyclisme|ciclismo
gimnasio|gym|salle de sport|academia
carrera|race|course|corrida
victoria|victory|victoire|vitória
ganar|win|gagner|ganhar
perder|lose|perdre|perder
entrenar|train|s’entraîner|treinar
= housework|B|Tareas y arreglos|Housework and repairs|
limpiar|clean|nettoyer|limpar
barrer|sweep|balayer|varrer
lavar|wash|laver|lavar
arreglar|repair|réparer|consertar
aspiradora|vacuum cleaner|aspirateur|aspirador
escoba|broom|balai|vassoura
lavadora|washing machine|lave-linge|máquina de lavar
lavavajillas|dishwasher|lave-vaisselle|lava-louças
basura|rubbish|ordures|lixo
polvo|dust|poussière|poeira
mancha|stain|tache|mancha
cubo|bucket|seau|balde
martillo|hammer|marteau|martelo
clavo|nail|clou|prego
tornillo|screw|vis|parafuso
destornillador|screwdriver|tournevis|chave de fenda
grifo|tap|robinet|torneira
enchufe|socket|prise|tomada
bombilla|light bulb|ampoule|lâmpada
fontanero|plumber|plombier|encanador
= nature|B|La naturaleza|Nature|montagne amazonia jardin
naturaleza|nature|nature|natureza
árbol|tree|arbre|árvore
flor|flower|fleur|flor
hoja|leaf|feuille|folha
hierba|grass|herbe|grama
raíz|root|racine|raiz
semilla|seed|graine|semente
campo|countryside|campagne|campo
mar|sea|mer|mar
ola|wave|vague|onda
isla|island|île|ilha
costa|coast|côte|costa
desierto|desert|désert|deserto
selva|jungle|jungle|selva
río|river|rivière|rio
arena|sand|sable|areia
piedra|stone|pierre|pedra
tierra|earth|terre|terra
fuego|fire|feu|fogo
aire|air|air|ar
= culture|B|Cine, música y ocio|Films, music and free time|cinema
película|film|film|filme
actor|actor|acteur|ator
director|director|réalisateur|diretor
entrada|ticket|place|ingresso
escenario|stage|scène|palco
obra de teatro|play|pièce de théâtre|peça de teatro
canción|song|chanson|canção
cantante|singer|chanteur|cantor
concierto|concert|concert|show
guitarra|guitar|guitare|violão
letra|lyrics|paroles|letra
novela|novel|roman|romance
personaje|character|personnage|personagem
cuadro|painting|tableau|quadro
exposición|exhibition|exposition|exposição
baile|dance|danse|dança
juego|game|jeu|jogo
público|audience|public|público
subtítulo|subtitle|sous-titre|legenda
divertirse|have fun|s’amuser|divertir-se
= business|C|Empresa y negocios|Business|newyork atelier
socio|partner|associé|sócio
accionista|shareholder|actionnaire|acionista
beneficio|profit|bénéfice|lucro
pérdida|loss|perte|prejuízo
factura|invoice|facture|fatura
presupuesto|budget|budget|orçamento
inversión|investment|investissement|investimento
emprendedor|entrepreneur|entrepreneur|empreendedor
proveedor|supplier|fournisseur|fornecedor
competencia|competition|concurrence|concorrência
ventas|sales|ventes|vendas
estrategia|strategy|stratégie|estratégia
acuerdo|agreement|accord|acordo
negociación|negotiation|négociation|negociação
quiebra|bankruptcy|faillite|falência
fusión|merger|fusion|fusão
sucursal|branch|succursale|filial
gestión|management|gestion|gestão
rentable|profitable|rentable|lucrativo
lanzar|launch|lancer|lançar
= economy|C|Economía|The economy|port
impuesto|tax|impôt|imposto
inflación|inflation|inflation|inflação
deuda|debt|dette|dívida
préstamo|loan|prêt|empréstimo
hipoteca|mortgage|hypothèque|hipoteca
bolsa|stock market|bourse|bolsa de valores
acción|share|action|ação
ahorros|savings|épargne|poupança
crecimiento|growth|croissance|crescimento
desempleo|unemployment|chômage|desemprego
crisis|crisis|crise|crise
riqueza|wealth|richesse|riqueza
pobreza|poverty|pauvreté|pobreza
gasto|expense|dépense|despesa
ingresos|income|revenu|renda
consumo|consumption|consommation|consumo
cuenta bancaria|bank account|compte bancaire|conta bancária
subvención|subsidy|subvention|subsídio
alquiler|rent|loyer|aluguel
invertir|invest|investir|investir
= politics|C|Política y sociedad|Politics and society|london bouquinistes
gobierno|government|gouvernement|governo
ley|law|loi|lei
elección|election|élection|eleição
voto|vote|vote|voto
partido|party|parti|partido
ministro|minister|ministre|ministro
alcalde|mayor|maire|prefeito
ciudadano|citizen|citoyen|cidadão
derecho|right|droit|direito
deber|duty|devoir|dever
igualdad|equality|égalité|igualdade
democracia|democracy|démocratie|democracia
manifestación|demonstration|manifestation|manifestação
discurso|speech|discours|discurso
poder|power|pouvoir|poder
frontera|border|frontière|fronteira
inmigrante|immigrant|immigré|imigrante
huelga|strike|grève|greve
mayoría|majority|majorité|maioria
encuesta|survey|sondage|pesquisa
= law|C|Justicia|Law and justice|bibliotheque
juez|judge|juge|juiz
abogado|lawyer|avocat|advogado
tribunal|court|tribunal|tribunal
juicio|trial|procès|julgamento
delito|crime|délit|crime
testigo|witness|témoin|testemunha
prueba|evidence|preuve|prova
culpable|guilty|coupable|culpado
inocente|innocent|innocent|inocente
cárcel|prison|prison|prisão
multa|fine|amende|multa
robo|theft|vol|roubo
ladrón|thief|voleur|ladrão
víctima|victim|victime|vítima
sospechoso|suspect|suspect|suspeito
condena|sentence|condamnation|condenação
denuncia|complaint|plainte|denúncia
herencia|inheritance|héritage|herança
acusar|accuse|accuser|acusar
defender|defend|défendre|defender
= science|C|Ciencia|Science|bibliotheque
investigador|researcher|chercheur|pesquisador
investigación|research|recherche|pesquisa
experimento|experiment|expérience|experimento
laboratorio|laboratory|laboratoire|laboratório
hipótesis|hypothesis|hypothèse|hipótese
teoría|theory|théorie|teoria
descubrimiento|discovery|découverte|descoberta
invento|invention|invention|invenção
átomo|atom|atome|átomo
célula|cell|cellule|célula
gen|gene|gène|gene
energía|energy|énergie|energia
fuerza|force|force|força
gravedad|gravity|gravité|gravidade
velocidad|speed|vitesse|velocidade
peso|weight|poids|peso
planeta|planet|planète|planeta
espacio|space|espace|espaço
conocimiento|knowledge|connaissance|conhecimento
medir|measure|mesurer|medir
= medicine|C|Medicina|Medicine|
cirugía|surgery|chirurgie|cirurgia
cirujano|surgeon|chirurgien|cirurgião
operación|operation|opération|operação
diagnóstico|diagnosis|diagnostic|diagnóstico
tratamiento|treatment|traitement|tratamento
síntoma|symptom|symptôme|sintoma
enfermedad|disease|maladie|doença
infección|infection|infection|infecção
virus|virus|virus|vírus
bacteria|bacterium|bactérie|bactéria
sangre|blood|sang|sangue
cerebro|brain|cerveau|cérebro
pulmón|lung|poumon|pulmão
riñón|kidney|rein|rim
hígado|liver|foie|fígado
estómago|stomach|estomac|estômago
músculo|muscle|muscle|músculo
cicatriz|scar|cicatrice|cicatriz
infarto|heart attack|crise cardiaque|infarto
trasplante|transplant|greffe|transplante
= climate|C|Clima y energía|Climate and energy|moulin
cambio climático|climate change|changement climatique|mudança climática
contaminación|pollution|pollution|poluição
sequía|drought|sécheresse|seca
inundación|flood|inondation|inundação
incendio|fire|incendie|incêndio
terremoto|earthquake|tremblement de terre|terremoto
huracán|hurricane|ouragan|furacão
ola de calor|heatwave|canicule|onda de calor
petróleo|oil|pétrole|petróleo
carbón|coal|charbon|carvão
combustible|fuel|carburant|combustível
energía renovable|renewable energy|énergie renouvelable|energia renovável
panel solar|solar panel|panneau solaire|painel solar
residuos|waste|déchets|resíduos
medio ambiente|environment|environnement|meio ambiente
especie|species|espèce|espécie
amenaza|threat|menace|ameaça
sostenible|sustainable|durable|sustentável
reciclar|recycle|recycler|reciclar
proteger|protect|protéger|proteger
= press|C|Prensa y medios|Press and media|cafe-matinal bouquinistes
periodista|journalist|journaliste|jornalista
periódico|newspaper|journal|jornal
revista|magazine|magazine|revista
noticia|news|nouvelle|notícia
titular|headline|titre|manchete
artículo|article|article|artigo
fuente|source|source|fonte
reportaje|report|reportage|reportagem
cadena|channel|chaîne|canal
presentador|presenter|présentateur|apresentador
opinión|opinion|opinion|opinião
rumor|rumour|rumeur|boato
bulo|fake news|infox|notícia falsa
censura|censorship|censure|censura
anuncio|advert|publicité|anúncio
suscripción|subscription|abonnement|assinatura
lector|reader|lecteur|leitor
en directo|live|en direct|ao vivo
publicar|publish|publier|publicar
informar|inform|informer|informar
= linking|C|Conectores|Linking words|atelier
sin embargo|however|cependant|no entanto
además|moreover|de plus|além disso
por lo tanto|therefore|donc|portanto
aunque|although|bien que|embora
a pesar de|despite|malgré|apesar de
por otro lado|on the other hand|d’un autre côté|por outro lado
es decir|that is|c’est-à-dire|ou seja
por ejemplo|for example|par exemple|por exemplo
en primer lugar|firstly|premièrement|em primeiro lugar
por último|lastly|enfin|por último
en resumen|in short|en résumé|em resumo
debido a|due to|en raison de|devido a
gracias a|thanks to|grâce à|graças a
mientras que|whereas|tandis que|enquanto
a menos que|unless|à moins que|a menos que
en lugar de|instead of|au lieu de|em vez de
de hecho|in fact|en fait|de fato
al fin y al cabo|after all|après tout|afinal
en cuanto a|as for|quant à|quanto a
ya que|since|puisque|já que
= arts|C|Arte y literatura|Art and literature|montmartre bibliotheque
escritor|writer|écrivain|escritor
autor|author|auteur|autor
poeta|poet|poète|poeta
poesía|poetry|poésie|poesia
capítulo|chapter|chapitre|capítulo
trama|plot|intrigue|enredo
narrador|narrator|narrateur|narrador
ensayo|essay|essai|ensaio
cuento|short story|nouvelle|conto
biografía|biography|biographie|biografia
editorial|publishing house|maison d’édition|editora
obra maestra|masterpiece|chef-d’œuvre|obra-prima
pintor|painter|peintre|pintor
retrato|portrait|portrait|retrato
paisaje|landscape|paysage|paisagem
boceto|sketch|esquisse|esboço
lienzo|canvas|toile|tela
marco|frame|cadre|moldura
escultura|sculpture|sculpture|escultura
belleza|beauty|beauté|beleza
= mind|C|La mente|The mind|
mente|mind|esprit|mente
memoria|memory|mémoire|memória
sueño|dream|rêve|sonho
pesadilla|nightmare|cauchemar|pesadelo
pensamiento|thought|pensée|pensamento
conciencia|conscience|conscience|consciência
ansiedad|anxiety|anxiété|ansiedade
estrés|stress|stress|estresse
confianza|trust|confiance|confiança
empatía|empathy|empathie|empatia
comportamiento|behaviour|comportement|comportamento
hábito|habit|habitude|hábito
personalidad|personality|personnalité|personalidade
voluntad|will|volonté|vontade
culpa|guilt|culpabilité|culpa
soledad|loneliness|solitude|solidão
terapia|therapy|thérapie|terapia
superar|overcome|surmonter|superar
imaginar|imagine|imaginer|imaginar
olvidar|forget|oublier|esquecer
= ideas|C|Ideas y valores|Ideas and values|bouquinistes bibliotheque
verdad|truth|vérité|verdade
mentira|lie|mensonge|mentira
libertad|freedom|liberté|liberdade
justicia|justice|justice|justiça
sabiduría|wisdom|sagesse|sabedoria
razón|reason|raison|razão
respeto|respect|respect|respeito
tolerancia|tolerance|tolérance|tolerância
solidaridad|solidarity|solidarité|solidariedade
dignidad|dignity|dignité|dignidade
creencia|belief|croyance|crença
fe|faith|foi|fé
alma|soul|âme|alma
destino|destiny|destin|destino
duda|doubt|doute|dúvida
prejuicio|prejudice|préjugé|preconceito
paz|peace|paix|paz
guerra|war|guerre|guerra
felicidad|happiness|bonheur|felicidade
punto de vista|point of view|point de vue|ponto de vista
`;

/** The ones of a single language: the word, in Spanish, in English (whoever learns English speaks Spanish). */
export const OWN_DECKS: Record<LearntLang, string> = {
  fr: `
= bakery|A|En la panadería|At the bakery|boulangerie
boulangerie|panadería|bakery
boulanger|panadero|baker
baguette|barra de pan|baguette
croissant|cruasán|croissant
pain complet|pan integral|wholemeal bread
tranche|rebanada|slice
croûte|corteza|crust
miette|miga|crumb
farine|harina|flour
levure|levadura|yeast
pâte|masa|dough
tarte|tarta|tart
gâteau|pastel|cake
biscuit|galleta|biscuit
crêpe|crepe|pancake
confiture|mermelada|jam
miel|miel|honey
sucré|dulce|sweet
salé|salado|salty
frais|fresco|fresh
= bistro|B|En el bistró|At the bistro|cafe-matinal
entrée|entrante|starter
plat principal|plato principal|main course
plat du jour|plato del día|dish of the day
apéritif|aperitivo|aperitif
steak|filete|steak
saignant|poco hecho|rare
bien cuit|muy hecho|well done
frites|patatas fritas|chips
moule|mejillón|mussel
huître|ostra|oyster
escargot|caracol|snail
canard|pato|duck
crème|nata|cream
vin rouge|vino tinto|red wine
vin blanc|vino blanco|white wine
bouchon|corcho|cork
tire-bouchon|sacacorchos|corkscrew
terrasse|terraza|terrace
bon appétit|buen provecho|enjoy your meal
santé|salud|cheers
= paris|B|Un paseo por París|A walk in Paris|fenetre bouquinistes montmartre
quartier|barrio|neighbourhood
tour|torre|tower
cathédrale|catedral|cathedral
statue|estatua|statue
fontaine|fuente|fountain
colline|colina|hill
toit|tejado|roof
balcon|balcón|balcony
cour|patio|courtyard
trottoir|acera|pavement
piéton|peatón|pedestrian
quai|muelle|quay
rive|orilla|bank
péniche|barcaza|barge
kiosque|quiosco|kiosk
marché aux puces|mercadillo|flea market
banlieue|afueras|suburbs
carrefour|cruce|crossroads
plan|plano|map
se promener|pasear|go for a walk
`,
  en: `
= phrasal|B|Phrasal verbs|Phrasal verbs|london
wake up|despertarse
get up|levantarse
go out|salir
come back|volver
sit down|sentarse
turn on|encender
turn off|apagar
put on|ponerse
take off|quitarse
look for|buscar
look after|cuidar
find out|averiguar
pick up|recoger
throw away|tirar
fill in|rellenar
give up|rendirse
grow up|crecer
carry on|continuar
put off|aplazar
break down|averiarse
= british|B|Vida británica|British life|tea london pier
king|rey
queen|reina
crown|corona
castle|castillo
pound|libra
queue|cola
pub|pub
pint|pinta
teapot|tetera
kettle|hervidor
biscuit|galleta
jam|mermelada
raincoat|impermeable
cottage|casa de campo
chimney|chimenea
lawn|césped
hedge|seto
roundabout|rotonda
postbox|buzón
bank holiday|día festivo
= america|B|Por Estados Unidos|Across the USA|diner newyork
highway|autopista
truck|camión
gas station|gasolinera
license plate|matrícula
driver’s license|carné de conducir
speed limit|límite de velocidad
motel|motel
desert|desierto
canyon|cañón
national park|parque nacional
sunset|atardecer
skyscraper|rascacielos
sidewalk|acera
subway|metro
apartment|piso
elevator|ascensor
fries|patatas fritas
cookie|galleta
restroom|baño
cowboy|vaquero
`,
  pt: `
= beach|A|En la playa|At the beach|quiosque plage
praia|playa|beach
areia|arena|sand
onda|ola|wave
maré|marea|tide
concha|concha|shell
guarda-sol|sombrilla|beach umbrella
protetor solar|protector solar|sun cream
biquíni|bikini|bikini
canga|pareo|sarong
sunga|bañador|swimming trunks
chinelo|chancla|flip-flop
óculos de sol|gafas de sol|sunglasses
quiosque|quiosco|kiosk
água de coco|agua de coco|coconut water
calçadão|paseo marítimo|promenade
prancha|tabla|surfboard
surfista|surfista|surfer
salva-vidas|socorrista|lifeguard
mergulhar|bucear|dive
pôr do sol|puesta de sol|sunset
= brazilfood|A|Comida de Brasil|Food of Brazil|salvador quiosque
feijão|judía|bean
mandioca|yuca|cassava
milho|maíz|corn
abóbora|calabaza|pumpkin
churrasco|barbacoa|barbecue
camarão|gamba|prawn
pão de queijo|pan de queso|cheese bread
salgadinho|aperitivo salado|savoury snack
abacaxi|piña|pineapple
mamão|papaya|papaya
goiaba|guayaba|guava
maracujá|maracuyá|passion fruit
manga|mango|mango
melancia|sandía|watermelon
castanha de caju|anacardo|cashew nut
amendoim|cacahuete|peanut
leite condensado|leche condensada|condensed milk
cachaça|cachaza|cachaça
lanchonete|cafetería|snack bar
padaria|panadería|bakery
= carnival|B|Fútbol y carnaval|Football and carnival|rio junina
torcedor|hincha|fan
torcida|hinchada|fans
goleiro|portero|goalkeeper
zagueiro|defensa|defender
atacante|delantero|striker
juiz|árbitro|referee
pênalti|penalti|penalty
impedimento|fuera de juego|offside
chutar|chutar|shoot
estádio|estadio|stadium
campeonato|campeonato|championship
seleção|selección|national team
carnaval|carnaval|carnival
fantasia|disfraz|costume
desfile|desfile|parade
escola de samba|escuela de samba|samba school
tambor|tambor|drum
pandeiro|pandereta|tambourine
máscara|máscara|mask
confete|confeti|confetti
`,
};

/** False friends of each pair of languages: the word and what it means. What it does not mean is said by false-friends.ts. */
export const FRIENDS: Record<LearntLang, Partial<Record<OwnLang, string>>> = {
  fr: {
    es: `
entendre|oír
quitter|dejar
nombre|número
gâteau|pastel
large|ancho
sol|suelo
constipé|estreñido
subir|sufrir
salir|ensuciar
depuis|desde
dos|espalda
rester|quedarse
robe|vestido
sable|arena
succès|éxito
timbre|sello
vase|jarrón
embrasser|besar
équipage|tripulación
costume|traje
`,
    en: `
actuellement|currently
attendre|wait
blesser|hurt
coin|corner
pain|bread
main|hand
librairie|bookshop
monnaie|change
journée|day
rester|stay
sensible|sensitive
travailler|work
raisin|grape
déception|disappointment
demander|ask
magasin|shop
four|oven
large|wide
sale|dirty
location|rental
`,
  },
  en: {
    es: `
actually|en realidad
embarrassed|avergonzado
library|biblioteca
exit|salida
constipated|estreñido
carpet|alfombra
sensible|sensato
success|éxito
rope|cuerda
soap|jabón
attend|asistir a
realise|darse cuenta de
parents|padres
large|grande
lecture|conferencia
sympathetic|comprensivo
costume|disfraz
record|grabar
introduce|presentar
fabric|tela
`,
  },
  pt: {
    es: `
esquisito|raro
oficina|taller
polvo|pulpo
borracha|goma
copo|vaso
apelido|apodo
largo|ancho
escritório|oficina
puxar|tirar
pegar|coger
presunto|jamón
balcão|mostrador
taça|copa
roxo|morado
fechar|cerrar
escova|cepillo
cachorro|perro
sobremesa|postre
acordar|despertarse
brincar|jugar
`,
    en: `
puxar|pull
pretender|intend
parente|relative
livraria|bookshop
assistir|watch
atualmente|currently
colégio|school
costume|habit
data|date
educado|polite
esquisito|strange
êxito|success
fábrica|factory
jornal|newspaper
lanche|snack
novela|soap opera
pasta|folder
receita|recipe
roupa|clothes
sorte|luck
`,
  },
};
