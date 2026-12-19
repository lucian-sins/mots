import { describe, expect, it } from "vitest";
import {
  addDaysToKey,
  isValidTimeZone,
  startOfZonedDay,
  timeZoneOffsetMs,
  zonedDayKey,
} from "../src/lib/time";

describe("time zones", () => {
  it("validates IANA names", () => {
    expect(isValidTimeZone("Europe/Madrid")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(42)).toBe(false);
  });

  it("computes local day keys and offsets", () => {
    const late = new Date("2026-12-19T23:30:00.000Z");
    expect(zonedDayKey(late, "UTC")).toBe("2026-12-19");
    expect(zonedDayKey(late, "Europe/Madrid")).toBe("2026-12-20");
    expect(timeZoneOffsetMs(late, "Europe/Madrid")).toBe(3_600_000);
    expect(timeZoneOffsetMs(new Date("2026-07-01T12:00:00Z"), "Europe/Madrid")).toBe(7_200_000);
  });

  it("finds local midnight, including across DST", () => {
    expect(startOfZonedDay(new Date("2026-12-20T10:00:00Z"), "Europe/Madrid").toISOString()).toBe(
      "2026-12-19T23:00:00.000Z",
    );
    expect(startOfZonedDay(new Date("2026-07-01T10:00:00Z"), "Europe/Madrid").toISOString()).toBe(
      "2026-06-30T22:00:00.000Z",
    );
    // Day after the spring-forward change (29 March 2026)
    expect(startOfZonedDay(new Date("2026-03-29T12:00:00Z"), "Europe/Madrid").toISOString()).toBe(
      "2026-03-28T23:00:00.000Z",
    );
    expect(startOfZonedDay(new Date("2026-12-20T10:00:00Z"), "America/New_York").toISOString()).toBe(
      "2026-12-20T05:00:00.000Z",
    );
  });

  it("shifts day keys", () => {
    expect(addDaysToKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToKey("2026-03-01", -1)).toBe("2026-02-28");
  });
});
