import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { articleChoice } from "../src/components/deck-directions";
import { formatDate, translateMessage, waiting } from "../src/i18n";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { MODES } from "../src/lib/lang";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");

/** Every text of a dictionary, with its name. */
function* texts(dict: object, path = ""): Generator<[string, string]> {
  for (const [key, value] of Object.entries(dict)) {
    if (typeof value === "string") yield [path + key, value];
    else if (value && typeof value === "object") yield* texts(value, `${path}${key}.`);
  }
}

describe("what the screens say, and what they leave out", () => {
  it("counts what there is to study without zeros", () => {
    expect(waiting(es.plurals, 12, 3)).toBe("12 pendientes · 3 nuevas");
    expect(waiting(es.plurals, 1, 0)).toBe("1 pendiente");
    expect(waiting(en.plurals, 0, 3)).toBe("3 new");
    expect(waiting(en.plurals, 0, 0)).toBe("");
  });

  it("says the year of a day only when it is more than half a year away", () => {
    const now = Date.parse("2026-12-26T10:00:00.000Z");
    const day = (iso: string, locale: "es" | "en" = "es") => formatDate(iso, locale, "UTC", now);
    expect(day("2026-12-28")).toBe("28 dic");
    expect(day("2027-01-04", "en")).toBe("4 Jan");
    expect(day("2026-08-01")).toBe("1 ago");
    expect(day("2026-03-01")).toBe("1 mar 2026");
    expect(day("2027-09-15", "en")).toMatch(/^15 Sept? 2027$/);
    expect(day("tomorrow")).toBe("tomorrow");
    // The day is the one of the person's own clock.
    expect(formatDate("2026-12-27T23:30:00.000Z", "es", "Europe/Madrid", now)).toBe("28 dic");
  });

  it("shows the articles of the two languages of a deck, the learnt one first", () => {
    expect(articleChoice(es.articles, "definite", "fres")).toBe("Definidos (le/la · el/la)");
    expect(articleChoice(es.articles, "definite", "esfr")).toBe("Definidos (le/la · el/la)");
    expect(articleChoice(es.articles, "indefinite", "esen")).toBe("Indefinidos (a/an · un/una)");
    expect(articleChoice(en.articles, "definite", "enpt")).toBe("Definite (o/a · the)");
    for (const mode of MODES) {
      expect(articleChoice(es.articles, "none", mode)).toBe(es.articles.none);
      expect(articleChoice(en.articles, "indefinite", mode)).toMatch(/^Indefinite \([a-z/]+ · [a-z/]+\)$/);
    }
  });

  it("tells what went wrong in the words of the app, not in those of its makers", () => {
    const spanish = (message: string) => translateMessage(message, "es");
    for (const message of [
      "Only the deck owner can do that.",
      "Only the deck owner can share it.",
      "Only the group owner can do that.",
      "Only the owner or a moderator can invite.",
      "Only the owner or a moderator can do that.",
      "The owner cannot leave the group. Delete it or make someone else owner first.",
      "The owner cannot be removed.",
      "You already own this group.",
      "Only the owner or a moderator can start a challenge, and the group needs shared words.",
      "Paste a list or choose a file first.",
      "The word could not be looked up. Try again in a moment.",
    ]) {
      expect(spanish(message), message).not.toBe(message);
      expect(spanish(message), message).not.toMatch(/dueño|moderador|TSV|Wiktionary/i);
    }
    // The server sends exactly the sentences that have a translation.
    expect(read("src/pages/api/lookup.ts")).toContain('"The word could not be looked up. Try again in a moment."');
    expect(read("src/pages/api/translations.ts")).toContain('"The word could not be looked up. Try again in a moment."');
    expect(read("src/pages/api/decks/[id]/import.ts")).toContain('"Paste a list or choose a file first."');
    // The chat explains the refusal of a challenge: it knows it in both languages.
    const chat = read("src/components/GroupChat.tsx");
    const refusal = "Only the owner or a moderator can start a challenge, and the group needs shared words.";
    expect(chat).toContain(JSON.stringify(refusal));
    expect(chat).toContain(JSON.stringify(spanish(refusal)));
  });

  it("calls whoever runs a group and their helpers the same everywhere", () => {
    expect(es.groups.roles).toEqual({ owner: "Responsable", moderator: "Ayudante", member: "Miembro" });
    for (const [name, text] of texts(es)) expect(text, name).not.toMatch(/dueñ|moderador/i);
  });

  it("a class card counts answers, like the teacher's goal, and has no line that says nothing", () => {
    expect(es.classes.weeklyGoal).toBe("Esta semana: {n} de {goal} repasos");
    expect(en.classes.weeklyGoal).not.toContain("XP");
    const page = read("src/pages/app/classes/index.astro");
    expect(page).toContain("{item.nextDue && (");
    expect(page).toContain("{item.weeklyGoal > 0 && (");
    expect("noNextDue" in es.classes || "noWeeklyGoal" in es.classes).toBe(false);
  });

  it("a shared deck opens from its whole card; copying it and leaving it are behind the menu", () => {
    const card = read("src/components/GroupDeckCard.astro");
    expect(card).toContain('class="group-deck-name font-display text-xl"');
    expect(read("src/styles/global.css")).toMatch(/\.group-deck-name::after \{[^}]*inset: 0/);
    const menu = card.slice(card.indexOf('<details class="member-menu">'), card.indexOf("</details>"));
    expect(menu).toContain('name="op" value="copy"');
    expect(menu).toContain('name="studying" value="off"');
    // One filled button at most: only for whoever does not study it yet.
    expect(card.match(/btn-primary/g)).toHaveLength(1);
    expect(card).toMatch(/!mine && !deck\.studying && \(\s*<form[\s\S]*btn-primary/);
    // Whoever adds or leaves a deck stays with the decks: without the section, the page would open on the chat.
    expect(card.match(/name="redirect" value=\{`\$\{here\}#decks`\}/g)).toHaveLength(2);
    // The teacher's name is not repeated on each deck of the class.
    expect(card).toContain("(mine || deck.ownerId !== host) &&");
  });

  it("an open menu of that kind closes on a click outside and on Escape", () => {
    const nav = read("src/scripts/nav.ts");
    expect(nav).toContain('"details:is(.user-menu, .member-menu)[open]"');
    expect(nav.match(/querySelectorAll<HTMLDetailsElement>\(OPEN_MENUS\)/g)).toHaveLength(2);
  });

  it("the progress of a class lists the people who learn in it, not its teacher", () => {
    const page = read("src/pages/app/groups/[id].astro");
    expect(page).toContain('classProgress?.members.filter((member) => member.role === "member")');
    expect(page).not.toMatch(/classProgress\.members\.map/);
  });

  it("the teacher's filters apply by themselves, and with a button where there are no scripts", () => {
    const page = read("src/pages/app/teach/index.astro");
    expect(page).toMatch(/<form method="get" action="\/app\/teach"[^>]*data-filters>/);
    expect(page).toMatch(/<button[^>]*type="submit" data-filters-apply>/);
    expect(page).toContain('form.addEventListener("change", () => form.requestSubmit())');
  });

  it("the class link shows what a teacher uses; changing it or turning it off is among its options", () => {
    const card = read("src/components/teacher/JoinLinkCard.tsx");
    const shown = card.slice(card.indexOf('<div class="join-link-display">'));
    const options = shown.slice(shown.indexOf('<details class="more-options">'), shown.indexOf("</details>"));
    for (const seldom of ["{labels.joinRegenerate}", "{labels.joinTurnOff}"]) {
      expect(options).toContain(seldom);
      expect(shown.indexOf(seldom)).toBeGreaterThan(shown.indexOf('<details class="more-options">'));
    }
    // A link that is off can be turned on without looking for it.
    expect(shown.slice(0, shown.indexOf('<details class="more-options">'))).toMatch(/!link\.enabled && \([\s\S]*\{labels\.joinTurnOn\}/);
    // Nothing is said about what has not happened: never used, never expires.
    expect(card).toContain("{link.lastUsedAt && ");
    expect(card).toContain("{link.expiresAt && ");
  });

  it("an open reading says that its sentences can be tapped", () => {
    expect(es.reading.tapHint).toBe("Toca una frase para ver su traducción.");
    const page = read("src/pages/app/read.astro");
    expect(page.indexOf("{t.reading.tapHint}")).toBeGreaterThan(0);
    expect(page.indexOf("{t.reading.tapHint}")).toBeLessThan(page.indexOf('class="reading-text'));
  });
});
