import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { plural } from "../src/i18n";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("UX surface fixes", () => {
  it("#2 announcements live only in the Chat tab and are compact on phones", () => {
    const page = read("src/pages/app/groups/[id].astro");
    const chatStart = page.indexOf('id="panel-chat"');
    const announcements = page.indexOf('class="announcements"');
    const chatComponent = page.indexOf("<GroupChat");
    expect(chatStart).toBeGreaterThan(-1);
    expect(announcements).toBeGreaterThan(chatStart);
    expect(chatComponent).toBeGreaterThan(announcements);
    expect(page).toContain("announcement-composer-mobile");
    expect(page).toContain("announcement-pinned-mobile");
    expect(page).toContain("t.groups.announcementsSeeAll");
    expect(page).toContain("t.groups.announcementNew");
    const css = read("src/styles/global.css");
    expect(css).toMatch(/@media \(max-width: 639px\) \{[\s\S]*\.announcement-composer-desktop[\s\S]*display: none/);
    expect(es.groups.announcementNew).toBe("Nuevo anuncio");
    expect(en.groups.announcementNew).toBe("New announcement");
    expect(es.groups.announcementsSeeAll).toBe("Ver todos");
    expect(en.groups.announcementsSeeAll).toBe("See all");
  });

  it("#10 roster and class tables become stacked cards under 640px", () => {
    const roster = read("src/components/teacher/TeacherRoster.tsx");
    for (const label of ["labels.classes", "labels.teacherLevel", "labels.selfLevel", "labels.tags", "labels.lastActive", "labels.reviews7", "labels.accuracy7"]) {
      expect(roster).toContain(`data-label={${label}}`);
    }
    const group = read("src/pages/app/groups/[id].astro");
    for (const label of ["t.groups.classTeacherLevel", "t.groups.classTags", "t.groups.classLastActive", "t.groups.classReviews7", "t.groups.classAccuracy7", "deck.name"]) {
      expect(group).toContain(`data-label={${label}}`);
    }
    const css = read("src/styles/global.css");
    const mobile = css.slice(css.lastIndexOf("@media (max-width: 639px)"));
    expect(mobile).toContain(".class-progress-table thead");
    expect(mobile).toContain("display: none");
    expect(mobile).toContain("td::before");
    expect(mobile).toContain("content: attr(data-label)");
  });

  it("#11 chat words have 40px targets, non-colour cues, and a focus-managed popover", () => {
    const chat = read("src/components/GroupChat.tsx");
    expect(chat).toContain('role="dialog"');
    expect(chat).toContain("tabIndex={-1}");
    expect(chat).toContain('event.key === "Escape"');
    expect(chat).toContain('addEventListener("pointerdown"');
    expect(chat).toContain("button.focus()");
    expect(chat).toContain("popRef.current?.focus()");
    const css = read("src/styles/global.css");
    const wordBlock = css.slice(css.indexOf(".chat-word {"), css.indexOf(".word-popover {"));
    expect(wordBlock).toContain("min-height: 40px");
    // Calm style: no underlines at all (red is reserved for misspellings).
    expect(wordBlock).not.toContain("text-decoration");
    expect("legend" in es.chat).toBe(false);
    expect(es.chat.typoLabel).toBe("Posible error");
    expect(es.chat.typoNotFound).toBe("No encontramos esta palabra");
  });

  it("#15 challenge form uses the create label and the /reto error is split", () => {
    const page = read("src/pages/app/groups/[id].astro");
    expect(page).toContain("{t.challenges.create}");
    expect(page).toContain("{t.challenges.name}");
    expect(page).not.toContain("+ {t.challenges.title}");
    const chat = read("src/components/GroupChat.tsx");
    expect(chat).toContain("t.challengeNeedWords");
    expect(chat).toContain("t.challengeNeedPermission");
    expect(es.chat.challengeNeedWords).not.toBe(es.chat.challengeNeedPermission);
    expect(en.chat.challengeNeedWords).not.toBe(en.chat.challengeNeedPermission);
    expect(es.challenges.howTo).toContain("/reto");
    expect(en.challenges.howTo).toContain("/reto");
  });

  it("#16 the register confirmation field has a real label", () => {
    const login = read("src/pages/login.astro");
    expect(login).toMatch(/<label[^>]*for="confirm"[^>]*>\{t\.login\.confirm\}<\/label>/);
    expect(login).toContain('id="confirm"');
  });

  it("#18 avatar editor tabs wrap on phones so all categories are visible", () => {
    const css = read("src/styles/global.css");
    const mobile = css.slice(css.lastIndexOf("@media (max-width: 639px)"));
    expect(mobile).toMatch(/\.avatar-editor-tabs \{[^}]*flex-wrap: wrap/);
  });

  it("#19 own decks say 'tu mazo', hide the read-only chip, and challenges have a verb", () => {
    expect(es.groups.yours).toBe("tu mazo");
    expect(en.groups.yours).toBe("your deck");
    const card = read("src/components/GroupDeckCard.astro");
    expect(card).toContain("t.groups.yours");
    expect(card).not.toContain("t.groups.by, { name: mine ? t.groups.you : owner }");
    expect(card).toMatch(/\{!mine && \([\s\S]*?t\.groups\.viewOnly/);
    const page = read("src/pages/app/groups/[id].astro");
    expect(page).toContain("templates.challenge_created");
    expect(page).not.toContain("${name} 🏆 ${detail}");
    expect(es.groups.activity.challenge_created).toContain("{name}");
    expect(es.groups.activity.challenge_created).toContain("{detail}");
    expect(en.groups.activity.challenge_created).toContain("started a challenge");
  });

  it("#20 mini readings show a calm coming-soon card to learners and env var names only to admins", () => {
    for (const locale of [es, en]) {
      expect(locale.reading.comingSoonHint).not.toMatch(/Vercel|Gemini|Groq|IA|AI/i);
      expect(locale.reading.noAiAdmin).toContain("GEMINI_API_KEY");
      expect(locale.reading.noAiAdmin).toContain("GROQ_API_KEY");
      expect(locale.reading.noAiAdmin).not.toMatch(/Vercel|IA|AI/i);
    }
    const page = read("src/pages/app/read.astro");
    expect(page).toContain("t.reading.comingSoon");
    expect(page).toContain("canManageSettings ? t.reading.noAiAdmin : t.reading.comingSoonHint");
  });

  it("#21 (and other counts) use the plural helper", () => {
    expect(plural(es.statsPage.misses, 1)).toBe("1 fallo");
    expect(plural(es.statsPage.misses, 3)).toBe("3 fallos");
    expect(plural(en.statsPage.misses, 1)).toBe("1 miss");
    expect(plural(es.statsPage.freezes, 1)).toBe("Congelador de racha: 1");
    expect(plural(es.groups.classWeeklyGoal, 1)).toBe("Objetivo semanal: 1 repaso por alumno");
    expect(plural(es.groups.announcementsEarlier, 1)).toBe("Ver anterior (1)");
    const stats = read("src/pages/app/stats.astro");
    expect(stats).toContain("plural(t.statsPage.misses, h.misses)");
    expect(stats).toContain("plural(t.statsPage.freezes, progress.freezesLeft)");
  });

  it("#23 interactive chips and buttons have a 40px touch target", () => {
    const css = read("src/styles/global.css");
    const block = (selector: string) => {
      const start = css.indexOf(`${selector} {`);
      return css.slice(start, css.indexOf("}", start));
    };
    expect(block(".chip-btn")).toContain("min-height: 40px");
    expect(block(".word-chip")).toContain("min-height: 40px");
    expect(block(".chip-audio")).toContain("min-height: 40px");
    expect(block(".qa-remove")).toContain("height: 40px");
    expect(block(".chat-word")).toContain("min-height: 40px");
  });

  it("#24 chat placeholder is short and /reto is visible outside it", () => {
    expect(es.chat.placeholder).toBe("Escribe un mensaje…");
    expect(en.chat.placeholder).toBe("Write a message…");
    expect(es.chat.placeholder).not.toContain("/reto");
    expect(es.chat.retoHint).toContain("/reto");
    expect(en.chat.retoHint).toContain("/reto");
    const chat = read("src/components/GroupChat.tsx");
    expect(chat).toContain("{t.retoHint}");
  });

  it("#27 share sheet rows disambiguate identically named groups", () => {
    const sheet = read("src/components/ShareSheet.tsx");
    expect(sheet).toContain("memberCount");
    expect(sheet).toContain("plural(sharing.members, g.memberCount)");
    expect(sheet).toContain("sharing.groupClass");
    expect(sheet).toContain("sharing.groupGroup");
    const deck = read("src/pages/app/decks/[id].astro");
    expect(deck).toContain("memberCount: g.memberCount");
    expect(deck).toContain("kind: g.kind");
    expect(es.sharing.groupClass).toBe("Clase");
    expect(en.sharing.groupClass).toBe("Class");
  });

  it("#28 quick-add folds secondary senses behind 'More senses'", () => {
    const quick = read("src/components/QuickAdd.tsx");
    expect(quick).toContain("row.options.slice(0, 3)");
    expect(quick).toContain("row.options.slice(3)");
    expect(quick).toContain("t.moreSenses");
    expect(quick).toContain('<details class="qa-more">');
    expect(es.quickAdd.moreSenses).toBe("Más sentidos");
    expect(en.quickAdd.moreSenses).toBe("More senses");
  });

  it("#29 the Tú hub has a level-1 heading", () => {
    const page = read("src/pages/app/me.astro");
    expect(page).toMatch(/<h1[^>]*>\{t\.shell\.me\}<\/h1>/);
  });

  it("#30 the RECOMENDADO eyebrow uses the AA-contrast token", () => {
    const css = read("src/styles/global.css");
    const start = css.indexOf(".mix-card-label {");
    const label = css.slice(start, css.indexOf("}", start));
    expect(label).toContain("var(--color-terracotta-deep)");
    expect(label).not.toMatch(/color: var\(--color-terracotta\);/);
  });
});
