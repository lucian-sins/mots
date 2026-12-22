import { describe, expect, it } from "vitest";
import {
  accessStatusKey,
  joinStatusKey,
  MAX_ADD_EMAILS,
  MAX_ASSIGN_CLASSES,
  MAX_DECK_NOTE,
  MAX_JOIN_USES,
  parseEmailList,
  parseMaxUses,
  shortJoinUrl,
} from "../src/components/teacher/class-access-ui";
import { MAX_ADD_PER_CALL } from "../src/lib/classes";
import { MAX_ASSIGN_CLASSES as LIB_MAX_ASSIGN_CLASSES, MAX_JOIN_USES as LIB_MAX_JOIN_USES } from "../src/lib/class-access";
import { MAX_FEATURED_NOTE } from "../src/lib/teacher";

describe("class access list helpers", () => {
  it("keeps the UI limits in sync with the server libraries", () => {
    expect(MAX_ADD_EMAILS).toBe(MAX_ADD_PER_CALL);
    expect(MAX_JOIN_USES).toBe(LIB_MAX_JOIN_USES);
    expect(MAX_ASSIGN_CLASSES).toBe(LIB_MAX_ASSIGN_CLASSES);
    expect(MAX_DECK_NOTE).toBe(MAX_FEATURED_NOTE);
  });

  it("parses emails separated by commas, spaces, tabs or new lines", () => {
    expect(parseEmailList(" A@x.com, b@x.com\n c@x.com  a@x.com ")).toEqual(["A@x.com", "b@x.com", "c@x.com"]);
    expect(parseEmailList("one@x.com\ttwo@x.com\r\nthree@x.com")).toEqual([
      "one@x.com",
      "two@x.com",
      "three@x.com",
    ]);
    expect(parseEmailList(" ,, \n ")).toEqual([]);
  });

  it("maps access entry statuses to their label keys", () => {
    expect(accessStatusKey("joined")).toBe("accessStatusJoined");
    expect(accessStatusKey("pending")).toBe("accessStatusPending");
    expect(accessStatusKey("blocked")).toBe("accessStatusBlocked");
  });

  it("maps join link statuses to their label keys", () => {
    expect(joinStatusKey("active")).toBe("joinStatusActive");
    expect(joinStatusKey("disabled")).toBe("joinStatusOff");
    expect(joinStatusKey("expired")).toBe("joinStatusExpired");
    expect(joinStatusKey("used-up")).toBe("joinStatusUsedUp");
  });

  it("shortens a join URL for the projector overlay", () => {
    expect(shortJoinUrl("https://mots.app/join/ABCDEFGH")).toBe("mots.app/join/ABCDEFGH");
    expect(shortJoinUrl("http://localhost:4321/join/ABCDEFGH/")).toBe("localhost:4321/join/ABCDEFGH");
  });

  it("parses the optional maximum uses field", () => {
    expect(parseMaxUses("")).toBe(0);
    expect(parseMaxUses(" 0 ")).toBe(0);
    expect(parseMaxUses("25")).toBe(25);
    expect(Number.isNaN(parseMaxUses("abc"))).toBe(true);
    expect(Number.isNaN(parseMaxUses("1.5"))).toBe(true);
  });
});
