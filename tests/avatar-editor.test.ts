import { describe, expect, it } from "vitest";
import { BODIES, facialsFor, hairsFor, serializeAvatar, type BodyKey } from "../src/lib/avatar";
import {
  AVATAR_TABS,
  canRandomizeAvatar,
  canSaveAvatar,
  randomizeAvatar,
  storedAvatarHasGender,
  tabIsLocked,
} from "../src/lib/avatar-editor";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

const EXISTING = JSON.stringify({
  v: 1,
  body: "f",
  skin: 2,
  hair: "bob",
  hairColor: 2,
  eyes: "dot",
  brows: "soft",
  mouth: "smile",
  facial: "none",
  extras: ["blush"],
  glasses: "none",
  earrings: "none",
  head: "none",
  neck: "none",
  top: "stripes",
  topColor: 1,
  accColor: 0,
  bg: 0,
});

describe("avatar editor lock rule", () => {
  it("keeps gender first and unlocked, and locks every other tab until gender is chosen", () => {
    expect(AVATAR_TABS[0]).toBe("gender");
    for (const tab of AVATAR_TABS) {
      if (tab === "gender") {
        expect(tabIsLocked(tab, false)).toBe(false);
        expect(tabIsLocked(tab, true)).toBe(false);
      } else {
        expect(tabIsLocked(tab, false)).toBe(true);
        expect(tabIsLocked(tab, true)).toBe(false);
      }
    }
  });

  it("disables save and randomize until gender is chosen", () => {
    expect(canSaveAvatar(false)).toBe(false);
    expect(canRandomizeAvatar(false)).toBe(false);
    expect(canSaveAvatar(true)).toBe(true);
    expect(canRandomizeAvatar(true)).toBe(true);
  });

  it("treats stored avatars as already gendered and empty or legacy values as undecided", () => {
    expect(storedAvatarHasGender(EXISTING)).toBe(true);
    for (const raw of ["", null, undefined, "junk", "data:image/webp;base64,UklGRhIAAABXRUJQVlA4IAYAAAAwAQCdASo="]) {
      expect(storedAvatarHasGender(raw)).toBe(false);
    }
  });
});

describe("randomize within the chosen gender", () => {
  it("keeps the body and only picks options valid for it", () => {
    for (const { key: body } of BODIES) {
      const hairs = new Set(hairsFor(body).map((h) => h.key));
      const facials = new Set(facialsFor(body).map((f) => f.key));
      const seenHairs = new Set<string>();
      for (let i = 0; i < 150; i++) {
        const config = randomizeAvatar(body, `random-${body}-${i}`);
        expect(config.body).toBe(body);
        expect(hairs.has(config.hair)).toBe(true);
        expect(facials.has(config.facial)).toBe(true);
        if (body === "f") expect(config.facial).toBe("none");
        seenHairs.add(config.hair);
        expect(serializeAvatar(config)).toBe(serializeAvatar(randomizeAvatar(body, `random-${body}-${i}`)));
      }
      expect(seenHairs.size).toBeGreaterThan(1);
    }
  });

  it("varies across seeds without ever changing the chosen gender", () => {
    for (const body of BODIES.map((b) => b.key) as BodyKey[]) {
      const looks = new Set(
        Array.from({ length: 20 }, (_, i) => serializeAvatar(randomizeAvatar(body, `seed-${body}-${i}`))),
      );
      expect(looks.size).toBeGreaterThan(1);
      for (const text of looks) expect(JSON.parse(text).body).toBe(body);
    }
  });

  it("labels the gender step in Spanish and English", () => {
    expect(es.avatar.tabs.gender).toBe("Género");
    expect(en.avatar.tabs.gender).toBe("Gender");
    expect(es.avatar.body).toEqual({ f: "Mujer", m: "Hombre" });
    expect(en.avatar.body).toEqual({ f: "Woman", m: "Man" });
    expect(es.avatar.lockedHint).toBeTruthy();
    expect(en.avatar.lockedHint).toBeTruthy();
  });
});
