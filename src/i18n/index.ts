/**
 * Lightweight i18n: typed dictionaries (Spanish is the default and the source
 * of truth), `{placeholder}` formatting, plural forms, and translation of the
 * English messages produced by the framework-free libraries (auth flows, API
 * validation, TSV parser) so those stay unit-testable in one language.
 */

import { LEARNT_LANGS, type LearntLang } from "../lib/lang";
import { en, enForEnglish, enForPortuguese } from "./en";
import { type Changes, es, esForEnglish, esForPortuguese } from "./es";

export type Dict = typeof es;
export type Locale = "es" | "en";

export const LOCALES: readonly Locale[] = ["es", "en"];
export const DEFAULT_LOCALE: Locale = "es";
export const LOCALE_COOKIE = "lang";

const DICTS: Record<Locale, Dict> = { es, en };
/** What reads otherwise for whoever learns another language than French. */
const CHANGES: Record<Exclude<LearntLang, "fr">, Record<Locale, Changes<Dict>>> = {
  en: { es: esForEnglish, en: enForEnglish },
  pt: { es: esForPortuguese, en: enForPortuguese },
};
/** The texts with those changes, put together when they are asked for the first time. */
const CHANGED = new Map<string, Dict>();

function withChanges<T extends object>(texts: T, changes: Changes<T>): T {
  const changed = Object.entries(changes).map(([key, change]) => {
    const text = texts[key as keyof T];
    return [key, typeof change === "string" ? change : withChanges(text as object, change as object)];
  });
  return { ...texts, ...Object.fromEntries(changed) };
}

export function isLocale(value: unknown): value is Locale {
  return value === "es" || value === "en";
}

/** The texts of the app. Some of them name the language being learnt (`learnt`), or greet in it. */
export function getDict(locale: Locale, learnt: LearntLang = "fr"): Dict {
  const texts = DICTS[locale] ?? es;
  if (learnt === "fr") return texts;
  const key = `${locale}:${learnt}`;
  const known = CHANGED.get(key);
  if (known) return known;
  const changed = withChanges(texts, CHANGES[learnt][locale] ?? {});
  CHANGED.set(key, changed);
  return changed;
}

/** Some texts for each language that can be learnt, for the screens that show decks of all of them. */
export const perLearnt = <T>(locale: Locale, pick: (texts: Dict) => T): Record<LearntLang, T> =>
  Object.fromEntries(LEARNT_LANGS.map((lang) => [lang, pick(getDict(locale, lang))])) as Record<LearntLang, T>;

/** What there is to study in some decks, "12 pendientes · 3 nuevas". A zero is not said. */
export const waiting = (texts: Pick<Dict["plurals"], "due" | "fresh">, due: number, fresh: number): string =>
  [due > 0 && plural(texts.due, due), fresh > 0 && plural(texts.fresh, fresh)].filter(Boolean).join(" · ");

/** Fill `{name}` placeholders. Unknown placeholders are left as-is. */
export function fmt(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export interface PluralForms {
  one: string;
  other: string;
}

/** Pick the plural form for n (Spanish and English share the one/other rule). */
export function plural(forms: PluralForms, n: number): string {
  return fmt(n === 1 ? forms.one : forms.other, { n });
}

/** 12520 → "12.520" (es) or "12,520" (en). */
export function formatNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-GB").format(n);
}

const HALF_A_YEAR = 183 * 86_400_000;

/** Localized YYYY-MM-DD → readable short date. The year is only said when the day is more than half a year away. */
export function formatDate(iso: string, locale: Locale, timeZone = "UTC", now = Date.now()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const obvious = Math.abs(date.getTime() - now) < HALF_A_YEAR;
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-GB", {
    day: "numeric",
    month: "short",
    ...(obvious ? {} : { year: "numeric" }),
    timeZone,
  }).format(date);
}

// ---------------------------------------------------------------------------
// Translation of library messages (English → Spanish)
// ---------------------------------------------------------------------------

type Rule = [RegExp, (m: RegExpMatchArray) => string];

const ES_RULES: Rule[] = [
  [/^Not signed in\.$/, () => "No has iniciado sesión."],
  // the language being learnt
  [/^Choose the language you want to learn\.$/, () => "Elige qué quieres aprender."],
  [/^Choose a language\.$/, () => "Elige un idioma."],
  [/^That deck is for another language than the class or group\.$/, () => "Ese mazo es de otro idioma que la clase o el grupo."],
  [/^Some of those words are for a class of another language\.$/, () => "Algunas de esas palabras son para una clase de otro idioma."],
  [/^This class already has work in its language\. Create another class for the other language\.$/, () => "Esta clase ya tiene trabajo en su idioma. Crea otra clase para el otro idioma."],
  // profiles and shared streaks
  [/^That person is not in any of your classes or groups\.$/, () => "Esa persona no está en ninguna de tus clases o grupos."],
  [/^You do not share a streak with that person\.$/, () => "No tienes una racha compartida con esa persona."],
  [/^That person has already practised today\.$/, () => "Esa persona ya ha practicado hoy."],
  [/^Practise first today\.$/, () => "Hoy practica tú primero."],
  [/^You can have at most (\d+) shared streaks\.$/, (m) => `Puedes tener como máximo ${m[1]} rachas compartidas.`],
  [/^That person already has (\d+) shared streaks\.$/, (m) => `Esa persona ya tiene ${m[1]} rachas compartidas.`],
  [/^You have sent too many invitations today\.$/, () => "Hoy has enviado demasiadas invitaciones."],
  [/^That invitation is no longer there\.$/, () => "Esa invitación ya no está."],
  [/^Something went wrong\. Try again\.$/, () => "Algo ha fallado. Inténtalo de nuevo."],
  // admin: copies of the database
  [/^There is no storage for the copies\.$/, () => "No hay ningún almacén conectado para las copias."],
  [/^The copy could not be made\.$/, () => "No se ha podido hacer la copia. Inténtalo de nuevo más tarde."],
  [/^Invalid request origin\..*$/, () => "Origen de la petición no válido. Inténtalo de nuevo."],
  [/^Enter a word to look up\.$/, () => "Escribe una palabra para buscar."],
  [/^Unknown direction\.$/, () => "Dirección desconocida."],
  [/^The word could not be looked up\. Try again in a moment\.$/, () => "No se ha podido buscar la palabra. Inténtalo de nuevo en un momento."],
  [/^Lookup failed unexpectedly\.$/, () => "La búsqueda falló de forma inesperada."],
  [/^Deck not found\.$/, () => "Mazo no encontrado."],
  [/^That deck is not in the kiosk\.$/, () => "Ese mazo no está en el quiosco."],
  [/^Card not found\.$/, () => "Tarjeta no encontrada."],
  [/^Reading not found\.$/, () => "Lectura no encontrada."],
  [/^Deck name is required\.$/, () => "El nombre del mazo es obligatorio."],
  [/^Choose a valid direction\.$/, () => "Elige una dirección válida."],
  [/^Choose a valid article mode\.$/, () => "Elige un modo de artículos válido."],
  [/^Paste a list or choose a file first\.$/, () => "Pega una lista o elige un archivo."],
  [/^File too large \(max ~500 KB\)\.$/, () => "Archivo demasiado grande (máx. ~500 KB)."],
  [/^Too many rows at once \(max (\d+)\)\.$/, (m) => `Demasiadas filas a la vez (máx. ${m[1]}).`],
  [/^Invalid gender value\.$/, () => "Valor de género no válido."],
  [/^Front and answer are required\.$/, () => "La palabra y su traducción son obligatorias."],
  [/^Nothing to add\.$/, () => "No hay nada que añadir."],
  [
    /^Only single words can be added\. Phrases are not supported(?:: (.*))?$/,
    (m) => `En el mazo solo se pueden añadir palabras sueltas, no frases${m[1] ? `: ${m[1]}` : ""}`,
  ],
  [/^Too many cards at once \(max (\d+)\)\.$/, (m) => `Demasiadas tarjetas a la vez (máx. ${m[1]}).`],
  [/^Answer cannot be empty\.$/, () => "La respuesta no puede estar vacía."],
  [/^That card is already in the deck\.$/, () => "Esa tarjeta ya está en el mazo."],
  [/^Missing cardId\.$/, () => "Falta cardId."],
  [
    /^Rating must be 1 \(again\), 2 \(hard\), 3 \(good\) or 4 \(easy\)\.$/,
    () => "La nota debe ser 1 (otra vez), 2 (difícil), 3 (bien) o 4 (fácil).",
  ],
  // decks, groups, profiles
  [/^You can only view this deck\.$/, () => "Solo puedes ver este mazo, no editarlo."],
  [/^You can only change the words you added\.$/, () => "Solo puedes cambiar las palabras que has añadido tú."],
  [/^Only the deck owner can do that\.$/, () => "Este mazo es de otra persona: solo ella puede hacer eso."],
  [/^Only the deck owner can share it\.$/, () => "Este mazo es de otra persona: solo ella puede compartirlo."],
  [/^Group name is required\.$/, () => "El nombre del grupo es obligatorio."],
  [/^You can be in at most (\d+) groups\.$/, (m) => `Puedes estar como máximo en ${m[1]} grupos.`],
  [/^Could not create the group\.$/, () => "No se pudo crear el grupo."],
  [/^Group not found\.$/, () => "Grupo no encontrado."],
  [/^Only the group owner can do that\.$/, () => "Eso solo lo puede hacer la persona responsable del grupo."],
  [/^Only the owner or a moderator can invite\.$/, () => "Solo pueden invitar la persona responsable y sus ayudantes."],
  [/^Only the owner or a moderator can do that\.$/, () => "Eso solo lo pueden hacer la persona responsable y sus ayudantes."],
  [/^A group can have at most (\d+) people\.$/, (m) => `Un grupo puede tener como máximo ${m[1]} personas.`],
  [/^That person is already in the group\.$/, () => "Esa persona ya está en el grupo."],
  [/^That person is not in the group\.$/, () => "Esa persona no está en el grupo."],
  [
    /^The owner cannot leave the group\. Delete it or make someone else owner first\.$/,
    () => "Eres responsable del grupo: para salir, elimínalo o deja antes el grupo a cargo de otra persona.",
  ],
  [/^The owner cannot be removed\.$/, () => "No se puede quitar a la persona responsable."],
  [/^You already own this group\.$/, () => "Ya eres responsable de este grupo."],
  [/^Unknown action\.$/, () => "Acción desconocida."],
  [/^Link not found\.$/, () => "Enlace no encontrado."],
  [/^Choose when the link expires\.$/, () => "Elige cuándo caduca el enlace."],
  [/^Pick a date and time in the future, within a year\.$/, () => "Elige una fecha y hora futuras, dentro de un año."],
  [/^Enter a whole number of hours between 1 and (\d+)\.$/, (m) => `Escribe un número entero de horas entre 1 y ${m[1]}.`],
  [/^Max uses must be a whole number between 1 and (\d+)\.$/, (m) => `El máximo de registros debe ser un número entero entre 1 y ${m[1]}.`],
  [/^The label can have at most (\d+) characters\.$/, (m) => `La etiqueta puede tener como máximo ${m[1]} caracteres.`],
  // deck identity and bulk actions
  [/^Choose a single emoji\.$/, () => "Elige un solo emoji."],
  [/^Nothing selected\.$/, () => "No hay nada seleccionado."],
  [
    /^Select at most (\d+) items at once\.$/,
    (m) => `Selecciona como máximo ${m[1]} elementos a la vez.`,
  ],
  [/^Choose a target deck\.$/, () => "Elige un mazo de destino."],
  [/^Choose a group\.$/, () => "Elige un grupo."],
  [
    /^The picture must be a small PNG, JPEG or WebP image\.$/,
    () => "La imagen debe ser un PNG, JPEG o WebP pequeño.",
  ],
  [/^Choose a valid level\.$/, () => "Elige un nivel válido."],
  [/^Nickname must be (\d+)–(\d+) characters\.$/, (m) => `El apodo debe tener entre ${m[1]} y ${m[2]} caracteres.`],
  [/^Nickname can only use letters, numbers, spaces and \. _ -$/, () => "El apodo solo puede llevar letras, números, espacios y . _ -"],
  [/^That nickname is already taken\.$/, () => "Ese apodo ya está en uso."],
  [/^AI is not configured\.$/, () => "La IA no está configurada en esta instalación."],
  [/^Daily AI limit reached\. Try again tomorrow\.$/, () => "Has llegado al límite diario de IA. Vuelve mañana."],
  [/^The AI did not answer\. Try again later\.$/, () => "La IA no respondió. Inténtalo más tarde."],
  [/^Challenge not found\.$/, () => "Reto no encontrado."],
  [/^Too many messages\. Wait a moment\.$/, () => "Demasiados mensajes. Espera un momento."],
  [/^Too many requests\. Wait a moment\.$/, () => "Demasiadas peticiones. Espera un momento."],
  [/^Request body too large\.$/, () => "La petición es demasiado grande."],
  [/^This was saved for another account\.$/, () => "Esto se guardó para otra cuenta."],
  [
    /^Only the owner or a moderator can start a challenge, and the group needs shared words\.$/,
    () => "Los retos los lanzan responsables y ayudantes, y el grupo necesita palabras compartidas.",
  ],
  [/^Study a few words first\.$/, () => "Estudia unas cuantas palabras primero."],
  [/^Unknown icon\.$/, () => "Icono desconocido."],
  [/^Unknown cover\.$/, () => "Portada desconocida."],
  [/^Study a few words of this deck first\.$/, () => "Estudia primero unas cuantas palabras de este mazo."],
  // auth flows
  [/^That does not look like a valid email address\.$/, () => "Eso no parece un email válido."],
  [/^This email is not on the access list yet\.$/, () => "Este email aún no está en la lista de acceso."],
  [
    /^An account already exists for this email\. Sign in instead\.$/,
    () => "Ya existe una cuenta con este email. Inicia sesión.",
  ],
  [/^The current password is not correct\.$/, () => "La contraseña actual no es correcta."],
  [/^The main administrator's account cannot be deleted\.$/, () => "La cuenta del administrador principal no se puede eliminar."],
  [/^Hand over or delete your classes first: (.*)\.$/, (m) => `Antes elimina tus clases o pásalas a otra persona: ${m[1]}.`],
  [/^Incorrect email or password\.$/, () => "Email o contraseña incorrectos."],
  [
    /^Too many attempts\. Please wait (\d+) minutes? and try again\.$/,
    (m) => `Demasiados intentos. Espera ${m[1]} minuto${m[1] === "1" ? "" : "s"} y vuelve a intentarlo.`,
  ],
  [
    /^Password must be (.*)\.$/,
    (m) =>
      "La contraseña debe tener " +
      m[1]
        .replace(/at least (\d+) characters/, "al menos $1 caracteres")
        .replace(/at most (\d+) characters/, "como máximo $1 caracteres") +
      ".",
  ],
  // admin panel
  [/^Forbidden\.$/, () => "No tienes permiso para hacer eso."],
  [/^Too many items at once \(max (\d+)\)\.$/, (m) => `Demasiados elementos a la vez (máx. ${m[1]}).`],
  [/^User not found\.$/, () => "Usuario no encontrado."],
  [/^You cannot do that to this account\.$/, () => "No puedes hacer eso con esta cuenta."],
  [/^Only the superuser can change roles\.$/, () => "Solo el superusuario puede cambiar roles."],
  [/^Invalid setting value\.$/, () => "Valor de ajuste no válido."],
  [/^This account cannot sign in right now\.$/, () => "Esta cuenta no puede iniciar sesión ahora mismo."],
  // real names and teachers/classes
  [/^Enter your first and last name\.$/, () => "Escribe tu nombre y tus apellidos."],
  [/^First and last name must be 1–(\d+) characters\.$/, (m) => `El nombre y los apellidos deben tener entre 1 y ${m[1]} caracteres.`],
  [/^Names can only use letters, spaces, hyphens and apostrophes\.$/, () => "Los nombres solo pueden llevar letras, espacios, guiones y apóstrofes."],
  [/^Choose how many questions\.$/, () => "Elige cuántas preguntas."],
  [/^Choose a day that has not passed\.$/, () => "Elige un día que no haya pasado."],
  [/^That deck needs at least 4 different words\.$/, () => "Ese mazo necesita al menos 4 palabras distintas."],
  [/^A class can have at most (\d+) tests\. Delete an old one first\.$/, (m) => `Una clase puede tener como máximo ${m[1]} exámenes. Elimina antes uno antiguo.`],
  [/^Test not found\.$/, () => "Examen no encontrado."],
  [/^This test is closed\.$/, () => "Este examen ya está cerrado."],
  [/^Start the test first\.$/, () => "Empieza primero el examen."],
  [/^That student has not done this test\.$/, () => "Ese estudiante no ha hecho este examen."],
  [/^Game not found\.$/, () => "Juego no encontrado."],
  [/^You are hosting this game\.$/, () => "Este juego lo diriges tú."],
  [/^Only the host can do that\.$/, () => "Solo quien dirige el juego puede hacer eso."],
  [/^Too late for that question\.$/, () => "Esa pregunta ya ha terminado."],
  [/^Choose an answer\.$/, () => "Elige una respuesta."],
  [/^Choose at least one word\.$/, () => "Elige al menos una palabra."],
  [/^Only (\d+) emails are left for today and this needs (\d+)\.$/, (m) => `Hoy solo quedan ${m[1]} correos y este necesita ${m[2]}. Prueba mañana o publícalo solo como anuncio.`],
  [/^The email could not be sent\. Try again in a moment\.$/, () => "No se pudo enviar el correo. Inténtalo de nuevo en un momento."],
  [/^The notification could not be sent\. Try again in a moment\.$/, () => "No se pudo enviar la notificación. Inténtalo de nuevo en un momento."],
  [/^This browser cannot get notifications\.$/, () => "Este navegador no puede recibir notificaciones."],
  [/^That student does not have notifications on\.$/, () => "Ese alumno no tiene activadas las notificaciones."],
  [/^You have sent too many notifications today\.$/, () => "Hoy ya has enviado demasiadas notificaciones. Prueba mañana."],
  [/^Email is not set up on this server\.$/, () => "El correo no está activado en este servidor."],
  [/^Write a message\.$/, () => "Escribe un mensaje."],
  [/^Write a subject and a message\.$/, () => "Escribe un asunto y un mensaje."],
  [/^The subject can have at most (\d+) characters\.$/, (m) => `El asunto puede tener como máximo ${m[1]} caracteres.`],
  [/^The message can have at most (\d+) characters\.$/, (m) => `El mensaje puede tener como máximo ${m[1]} caracteres.`],
  [/^Choose who gets the email\.$/, () => "Elige quién recibe el correo."],
  [/^There are no students in that class yet\.$/, () => "Todavía no hay estudiantes en esa clase."],
  [/^They have turned class emails off\.$/, () => "Tiene desactivados los correos de clase."],
  [/^Everybody has started already\.$/, () => "Ya ha empezado todo el mundo."],
  [/^You have already reminded them today\.$/, () => "Ya se lo has recordado hoy."],
  [/^Only teachers can do that\.$/, () => "Solo los profesores pueden hacer eso."],
  [/^Class not found\.$/, () => "Clase no encontrada."],
  [/^Announcement not found\.$/, () => "Anuncio no encontrado."],
  [/^The announcement cannot be empty\.$/, () => "El anuncio no puede estar vacío."],
  [/^An announcement can have at most (\d+) characters\.$/, (m) => `Un anuncio puede tener como máximo ${m[1]} caracteres.`],
  [/^Only a teacher of this group can do that\.$/, () => "Solo un profesor de este grupo puede hacer eso."],
  [/^That deck is not shared with this group\.$/, () => "Ese mazo no está compartido con este grupo."],
  [/^That account is not a teacher\.$/, () => "Esa cuenta no es de profesor."],
  [/^This class has room for (\d+) more \((\d+) people at most\)\.$/, (m) => `En esta clase caben ${m[1]} más (máximo ${m[2]} personas).`],
  [/^Only single words can be added\. Phrases are not supported\.$/, () => "Solo se pueden añadir palabras sueltas, no frases."],
  [/^Wiktionary was unavailable for “(.*)” — saved without gender\/IPA\.$/, (m) => `Wiktionary no respondió para «${m[1]}»: se ha guardado sin género ni pronunciación.`],
  [/^Only a teacher of this class can do that\.$/, () => "Solo un profesor de esta clase puede hacer eso."],
  [/^Class name is required\.$/, () => "El nombre de la clase es obligatorio."],
  [/^The class name can have at most (\d+) characters\.$/, (m) => `El nombre de la clase puede tener como máximo ${m[1]} caracteres.`],
  [/^Invalid emoji\.$/, () => "Emoji no válido."],
  [/^Invalid color\.$/, () => "Color no válido."],
  [/^Level must be A1, A2, B1, B2, C1 or C2\.$/, () => "El nivel debe ser A1, A2, B1, B2, C1 o C2."],
  [/^The schedule must be text\.$/, () => "El horario debe ser texto."],
  [/^The schedule can have at most (\d+) characters\.$/, (m) => `El horario puede tener como máximo ${m[1]} caracteres.`],
  [/^The term must be text\.$/, () => "El curso debe ser texto."],
  [/^The term can have at most (\d+) characters\.$/, (m) => `El curso puede tener como máximo ${m[1]} caracteres.`],
  [/^The description must be text\.$/, () => "La descripción debe ser texto."],
  [/^The description can have at most (\d+) characters\.$/, (m) => `La descripción puede tener como máximo ${m[1]} caracteres.`],
  [/^The weekly goal must be a whole number from 0 to (\d+)\.$/, (m) => `El objetivo semanal debe ser un número entero de 0 a ${m[1]}.`],
  [/^Type at least (\d+) characters to search\.$/, (m) => `Escribe al menos ${m[1]} caracteres para buscar.`],
  [/^Choose at least one person to add\.$/, () => "Elige al menos una persona para añadir."],
  [/^You can add at most (\d+) people at a time\.$/, (m) => `Puedes añadir como máximo ${m[1]} personas a la vez.`],
  [/^This class is archived\. Restore it to add students\.$/, () => "Esta clase está archivada. Restáurala para añadir alumnos."],
  [/^That student is not in any of your classes\.$/, () => "Ese alumno no está en ninguna de tus clases."],
  [/^Tags must be a list\.$/, () => "Las etiquetas deben ser una lista."],
  [/^Tags must be text\.$/, () => "Las etiquetas deben ser texto."],
  [/^A tag can have at most (\d+) characters\.$/, (m) => `Una etiqueta puede tener como máximo ${m[1]} caracteres.`],
  [/^A student can have at most (\d+) tags\.$/, (m) => `Un alumno puede tener como máximo ${m[1]} etiquetas.`],
  [/^The note must be text\.$/, () => "La nota debe ser texto."],
  [/^The note can have at most (\d+) characters\.$/, (m) => `La nota puede tener como máximo ${m[1]} caracteres.`],
  [/^Unknown operation\.$/, () => "Operación desconocida."],
  // join links, access list, moving and assigning
  [/^This join link is invalid or has expired\.$/, () => "Este enlace no es válido o ha caducado."],
  [/^This join link has expired\.$/, () => "Este enlace ha caducado."],
  [/^This join link is turned off\.$/, () => "Este enlace está desactivado."],
  [/^This join link has reached its limit\.$/, () => "Este enlace ha alcanzado su límite de usos."],
  [/^This class is no longer active\.$/, () => "Esta clase ya no está activa."],
  [/^This class is full \((\d+) people\)\.$/, (m) => `Esta clase está completa (${m[1]} personas).`],
  [/^This link is only for people the teacher has added\.$/, () => "Este enlace es solo para las personas que ha añadido el profesor."],
  [/^This account cannot join classes right now\.$/, () => "Esta cuenta no puede unirse a clases ahora mismo."],
  [/^Too many join attempts\. Try again later\.$/, () => "Demasiados intentos. Inténtalo más tarde."],
  [/^You are not in this class\.$/, () => "No estás en esta clase."],
  [/^Teachers cannot leave their own class\.$/, () => "Los profesores no pueden salir de su propia clase."],
  [/^Invalid link option\.$/, () => "Opción del enlace no válida."],
  [/^The expiry must be 7d, 30d or never\.$/, () => "La caducidad debe ser 7d, 30d o nunca."],
  [/^The maximum uses must be a whole number from 0 to (\d+)\.$/, (m) => `El máximo de usos debe ser un número entero de 0 a ${m[1]}.`],
  [/^This class already has a join link\.$/, () => "Esta clase ya tiene un enlace."],
  [/^This class has no join link yet\.$/, () => "Esta clase aún no tiene enlace."],
  [/^Could not create the join link\.$/, () => "No se pudo crear el enlace."],
  [/^This class is archived\. Restore it first\.$/, () => "Esta clase está archivada. Restáurala primero."],
  [/^That person is not on the access list\.$/, () => "Esa persona no está en la lista de acceso."],
  [/^Choose at least one class\.$/, () => "Elige al menos una clase."],
  [/^You can choose at most (\d+) classes\.$/, (m) => `Puedes elegir como máximo ${m[1]} clases.`],
  [/^Choose two different classes\.$/, () => "Elige dos clases distintas."],
  [/^That student is not in the first class\.$/, () => "Ese alumno no está en la primera clase."],
  [/^That student is already in the other class\.$/, () => "Ese alumno ya está en la otra clase."],
  [/^The due date must be YYYY-MM-DD\.$/, () => "La fecha de entrega debe ser AAAA-MM-DD."],
  // TSV parser reasons
  [/^file is empty$/, () => "el archivo está vacío"],
  [/^text is empty$/, () => "el texto está vacío"],
  [/^answer is empty$/, () => "la respuesta está vacía"],
  [/^text is too long \(max 200 characters\)$/, () => "el texto es demasiado largo (máx. 200 caracteres)"],
  [/^answer is too long \(max 200 characters\)$/, () => "la respuesta es demasiado larga (máx. 200 caracteres)"],
  [/^Text cannot be empty\.$/, () => "El texto no puede estar vacío."],
  [/^invalid gender \(use m, f, or leave it empty\)$/, () => "género no válido (usa m, f o déjalo vacío)"],
  [
    /^expected 2 to 5 columns \(text, answer, source gender, target gender, IPA\), found (\d+)$/,
    (m) => `se esperaban de 2 a 5 columnas (palabra, traducción, género de cada una y pronunciación); hay ${m[1]}`,
  ],
  [
    /^expected 3 or 4 tab-separated columns, found (\d+)$/,
    (m) => `se esperaban 3 o 4 columnas separadas por tabuladores; hay ${m[1]}`,
  ],
  [
    /^invalid header: expected 'text<TAB>answer' or 'text<TAB>type<TAB>mode<TAB>translation'$/,
    () => "cabecera no válida: se esperaba 'text<TAB>answer' o 'text<TAB>type<TAB>mode<TAB>translation'",
  ],
  [/^invalid type '(.*)' \(use 'w' or 'p'\)$/, (m) => `tipo no válido '${m[1]}' (usa 'w' o 'p')`],
  [/^invalid mode '(.*)' \(use 'esfr', 'fres', 'enfr' or 'fren'\)$/, (m) => `modo no válido '${m[1]}' (usa 'esfr', 'fres', 'enfr' o 'fren')`],
  [
    /^row is for mode '(.*)', but this deck is '(.*)'$/,
    (m) => `la fila es del modo '${m[1]}', pero este mazo es '${m[2]}'`,
  ],
  [
    /^translation is empty \(fill the translation column\)$/,
    () => "la traducción está vacía (rellena la columna translation)",
  ],
  [/^duplicate of line (\d+) \(ignored\)$/, (m) => `duplicada de la línea ${m[1]} (ignorada)`],
];

/** "Password must be …" with a confirmation mismatch, written as a real sentence in both languages. */
function passwordMismatchMessage(problems: string, locale: Locale): string {
  const parts = problems.split(",").map((part) => part.trim()).filter(Boolean);
  const others = parts.filter((part) => part !== "passwords must match");
  if (locale === "en") {
    if (others.length === 0) return "Passwords do not match.";
    return `Password must be ${others.join(", ")}, and both passwords must match.`;
  }
  if (others.length === 0) return "Las contraseñas no coinciden.";
  const translated = others.map((part) =>
    part
      .replace(/at least (\d+) characters/, "al menos $1 caracteres")
      .replace(/at most (\d+) characters/, "como máximo $1 caracteres"),
  );
  return `La contraseña debe tener ${translated.join(" y ")}; las contraseñas no coinciden.`;
}

/** Translate a library message into the UI language (unknown messages pass through). */
export function translateMessage(message: string, locale: Locale): string {
  if (!message) return message;
  const password = message.match(/^Password must be (.*)\.$/);
  if (password && password[1].includes("passwords must match")) {
    return passwordMismatchMessage(password[1], locale);
  }
  if (locale === "en") return message;
  for (const [pattern, render] of ES_RULES) {
    const match = message.match(pattern);
    if (match) return render(match);
  }
  return message;
}
