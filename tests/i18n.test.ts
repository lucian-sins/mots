import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { fmt, getDict, isLocale, plural, translateMessage } from "../src/i18n";

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

function walk(a: unknown, b: unknown, path: string, issues: string[]): void {
  if (typeof a === "string") {
    if (typeof b !== "string") issues.push(`${path}: type`);
    else if (placeholders(a).join() !== placeholders(b).join()) issues.push(`${path}: placeholders`);
    else if (!b.trim()) issues.push(`${path}: empty`);
    return;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) issues.push(`${path}: array length`);
    return;
  }
  for (const key of Object.keys(a as object)) {
    walk((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`, issues);
  }
}

describe("i18n dictionaries", () => {
  it("English matches Spanish keys and placeholders", () => {
    const issues: string[] = [];
    walk(es, en, "root", issues);
    expect(issues).toEqual([]);
  });

  it("defaults to Spanish and validates locales", () => {
    expect(isLocale("es")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(getDict("es").common.signOut).toBe("Cerrar sesión");
    expect(getDict("en").common.signOut).toBe("Sign out");
  });

  it("formats placeholders and plurals", () => {
    expect(fmt("{a} y {b}", { a: 1, b: "dos" })).toBe("1 y dos");
    expect(fmt("{missing}", {})).toBe("{missing}");
    expect(plural(es.plurals.cards, 1)).toBe("1 tarjeta");
    expect(plural(es.plurals.cards, 3)).toBe("3 tarjetas");
    expect(plural(en.plurals.cards, 0)).toBe("0 cards");
  });

  it("agrees due/new counts with the number (1 nueva, 4 nuevas, 1 pendiente)", () => {
    expect(plural(es.plurals.fresh, 1)).toBe("1 nueva");
    expect(plural(es.plurals.fresh, 4)).toBe("4 nuevas");
    expect(plural(es.plurals.due, 1)).toBe("1 pendiente");
    expect(plural(es.plurals.due, 0)).toBe("0 pendientes");
    expect(plural(en.plurals.fresh, 1)).toBe("1 new");
    expect(plural(en.plurals.due, 3)).toBe("3 due");
  });

  it("localises the landing tagline, invite placeholder and XP label", () => {
    expect(es.home.taglineEm).toBe("recuerdas");
    expect(en.home.taglineEm).toBe("remember");
    expect(es.groups.emailPlaceholder).toBe("nombre@ejemplo.com");
    expect(en.groups.emailPlaceholder).toBe("name@example.com");
    expect(fmt(es.shell.xp, { xp: 12 })).toBe("12 XP");
    expect(fmt(en.shell.xp, { xp: 12 })).toBe("12 XP");
  });

  it("keeps the offline page and manifest bilingual", () => {
    const offline = readFileSync(new URL("../public/offline.html", import.meta.url), "utf8");
    expect(offline).toContain("Sin conexión");
    expect(offline).toContain("Offline");
    expect(offline).toContain('lang="en"');
    const manifest = readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8");
    expect(manifest).toContain("francés e inglés");
    expect(manifest).toContain("French and English vocabulary");
  });

  it("translates library messages into Spanish and leaves English alone", () => {
    expect(translateMessage("Deck not found.", "es")).toBe("Mazo no encontrado.");
    expect(translateMessage("Too many rows at once (max 2000).", "es")).toBe(
      "Demasiadas filas a la vez (máx. 2000).",
    );
    expect(
      translateMessage("Too many attempts. Please wait 1 minute and try again.", "es"),
    ).toBe("Demasiados intentos. Espera 1 minuto y vuelve a intentarlo.");
    expect(
      translateMessage("Password must be at least 12 characters, passwords must match.", "es"),
    ).toBe("La contraseña debe tener al menos 12 caracteres; las contraseñas no coinciden.");
    expect(translateMessage("Password must be passwords must match.", "es")).toBe("Las contraseñas no coinciden.");
    expect(translateMessage("Password must be passwords must match.", "en")).toBe("Passwords do not match.");
    expect(
      translateMessage("Password must be at least 12 characters, passwords must match.", "en"),
    ).toBe("Password must be at least 12 characters, and both passwords must match.");
    expect(translateMessage("duplicate of line 3 (ignored)", "es")).toBe(
      "duplicada de la línea 3 (ignorada)",
    );
    expect(translateMessage("text is too long (max 200 characters)", "es")).toBe(
      "el texto es demasiado largo (máx. 200 caracteres)",
    );
    expect(translateMessage("Deck not found.", "en")).toBe("Deck not found.");
    expect(translateMessage("Something new.", "es")).toBe("Something new.");
  });
});
