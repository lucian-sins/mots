import { describe, expect, it } from "vitest";
import { accuracyPercent, extraNickname, isPastDue, progressPercent, roleLine, todayInTimeZone } from "../src/components/teacher-ui";
import { es } from "../src/i18n/es";

describe("teacher page helpers", () => {
  it("computes today's YYYY-MM-DD in the viewer's time zone", () => {
    const late = new Date("2026-12-21T23:30:00.000Z");
    expect(todayInTimeZone("UTC", late)).toBe("2026-12-21");
    expect(todayInTimeZone("Europe/Madrid", late)).toBe("2026-12-22");
    expect(todayInTimeZone("America/New_York", late)).toBe("2026-12-21");
  });

  it("treats only dates before today as past due", () => {
    expect(isPastDue("2026-12-20", "2026-12-21")).toBe(true);
    expect(isPastDue("2026-12-21", "2026-12-21")).toBe(false);
    expect(isPastDue("2026-12-22", "2026-12-21")).toBe(false);
    expect(isPastDue("", "2026-12-21")).toBe(false);
    expect(isPastDue("next week", "2026-12-21")).toBe(false);
  });

  it("formats 7-day accuracy, with a dash when there are no reviews", () => {
    expect(accuracyPercent(null)).toBe("—");
    expect(accuracyPercent(0)).toBe("0%");
    expect(accuracyPercent(2 / 3)).toBe("67%");
    expect(accuracyPercent(1)).toBe("100%");
    expect(accuracyPercent(Number.NaN)).toBe("—");
  });

  it("says in one line who somebody is in a group", () => {
    const line = (role: "owner" | "moderator" | "member", teacher = false, level = "A2") => roleLine({ role, teacher, level }, es.groups);
    expect(line("member")).toBe("A2");
    expect(line("member", false, "")).toBe("");
    expect(line("owner")).toBe("Responsable · A2");
    expect(line("moderator")).toBe("Ayudante · A2");
    // A teacher's own level says nothing about the class, and whoever teaches it runs it.
    expect(line("owner", true)).toBe("Profe");
    expect(line("moderator", true)).toBe("Profe · Ayudante");
    expect(line("member", true)).toBe("Profe");
  });

  it("shows a nickname only when the real name does not already say it", () => {
    expect(extraNickname("Ana Gil", "Ana")).toBe("");
    expect(extraNickname("Ana Gil", "ana gil")).toBe("");
    expect(extraNickname("Ana Gil", "Lune")).toBe("Lune");
    expect(extraNickname("", "Ana")).toBe(""); // no real name: the nickname is the name
    expect(extraNickname("Ana Gil", " ")).toBe("");
  });

  it("clamps progress bar widths to 0..100", () => {
    expect(progressPercent(0, 3)).toBe(0);
    expect(progressPercent(2, 3)).toBe(67);
    expect(progressPercent(3, 3)).toBe(100);
    expect(progressPercent(5, 3)).toBe(100);
    expect(progressPercent(2, 0)).toBe(0);
    expect(progressPercent(-1, 3)).toBe(0);
  });
});
