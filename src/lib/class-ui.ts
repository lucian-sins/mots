/**
 * Pure helpers for the student Classes screens: join-code normalisation and the
 * phone/desktop tab rules. Kept framework-free and browser-safe (no DB imports).
 */
import type { TabKey } from "./nav";

export type ShellTabKey = TabKey | "classes";
export type DesktopTabKey = "decks" | "classes" | "groups";

const CODE_LENGTH = 8;

/**
 * Accepts a class code as shown ("ABCD-EFGH") or plain ("abcdefgh"), with
 * optional spaces/hyphens and any case. Returns the normalised 8 uppercase
 * characters, or null when it is not a valid code.
 */
export function normalizeClassCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s-]+/g, "").toUpperCase();
  return /^[A-Z0-9]{8}$/.test(cleaned) ? cleaned : null;
}

/** Display form XXXX-XXXX, or null for an invalid code. */
export function formatClassCode(raw: unknown): string | null {
  const code = normalizeClassCode(raw);
  return code ? `${code.slice(0, CODE_LENGTH / 2)}-${code.slice(CODE_LENGTH / 2)}` : null;
}

/** Classes only appear in navigation once the user belongs to at least one class. */
export function shouldShowClassesTab(hasClasses: boolean): boolean {
  return hasClasses;
}

/** Desktop top-nav order; the Classes tab is injected only when relevant. */
export function desktopTabs(hasClasses: boolean): DesktopTabKey[] {
  return shouldShowClassesTab(hasClasses) ? ["decks", "classes", "groups"] : ["decks", "groups"];
}

const TAB_HREF: Record<ShellTabKey, string> = {
  decks: "/app",
  study: "/app/study",
  groups: "/app/groups",
  classes: "/app/classes",
  me: "/app/me",
};

/**
 * Phone bottom bar: four slots. With classes, Classes takes the Groups slot
 * (Groups lives behind the segmented switch on the Classes/Groups pages).
 */
export function phoneTabs(hasClasses: boolean): { key: ShellTabKey; href: string }[] {
  const keys: ShellTabKey[] = hasClasses
    ? ["decks", "study", "classes", "me"]
    : ["decks", "study", "groups", "me"];
  return keys.map((key) => ({ key, href: TAB_HREF[key] }));
}

/** Which phone tab lights up for a page (Groups shares the Classes slot when classes exist). */
export function phoneTabActive(active: ShellTabKey, hasClasses: boolean): ShellTabKey {
  if (hasClasses && active === "groups") return "classes";
  if (!hasClasses && active === "classes") return "groups";
  return active;
}
