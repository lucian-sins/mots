import { describe, expect, it } from "vitest";
import { accuracyPercent, isPastDue, progressPercent, todayInTimeZone } from "../src/components/teacher-ui";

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

  it("clamps progress bar widths to 0..100", () => {
    expect(progressPercent(0, 3)).toBe(0);
    expect(progressPercent(2, 3)).toBe(67);
    expect(progressPercent(3, 3)).toBe(100);
    expect(progressPercent(5, 3)).toBe(100);
    expect(progressPercent(2, 0)).toBe(0);
    expect(progressPercent(-1, 3)).toBe(0);
  });
});
