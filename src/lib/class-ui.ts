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

/** Desktop top-nav order: Decks, Groups, Classes (study is reached from the home call to action and each deck). */
export function desktopTabs(): DesktopTabKey[] {
  return ["decks", "groups", "classes"];
}

const TAB_HREF: Record<ShellTabKey, string> = {
  decks: "/app",
  study: "/app/study",
  groups: "/app/groups",
  classes: "/app/classes",
  me: "/app/me",
};

/** Phone bottom bar: Decks · Groups · Classes · Tú. */
export function phoneTabs(): { key: ShellTabKey; href: string }[] {
  const keys: ShellTabKey[] = ["decks", "groups", "classes", "me"];
  return keys.map((key) => ({ key, href: TAB_HREF[key] }));
}

/** Which phone tab lights up for a page: its own tab, or none (the study screens have no tab of their own). */
export function phoneTabActive(active: ShellTabKey): ShellTabKey | null {
  return phoneTabs().some((tab) => tab.key === active) ? active : null;
}
