import { describe, expect, it } from "vitest";
import { keyboardOver, scrollToShow } from "../src/lib/keyboard";

describe("keyboardOver", () => {
  const phone = 812;

  it("is the part of the page that is no longer seen", () => {
    expect(keyboardOver(phone, { height: 441, offsetTop: 0, scale: 1 })).toEqual({ keyboard: 371, panned: 0 });
    expect(keyboardOver(phone, { height: 440.6, offsetTop: 0, scale: 1 })).toEqual({ keyboard: 371, panned: 0 });
  });

  it("knows how far the browser moved the view to show the field", () => {
    expect(keyboardOver(phone, { height: 441, offsetTop: 180.4, scale: 1 })).toEqual({ keyboard: 371, panned: 180 });
    // Never further than the keyboard is high, and a bounce at the top counts as nothing.
    expect(keyboardOver(phone, { height: 441, offsetTop: 400, scale: 1 })).toEqual({ keyboard: 371, panned: 371 });
    expect(keyboardOver(phone, { height: 441, offsetTop: -12, scale: 1 })).toEqual({ keyboard: 371, panned: 0 });
  });

  it("is nothing without a keyboard, also when iOS 26 leaves 24px behind", () => {
    const none = { keyboard: 0, panned: 0 };
    expect(keyboardOver(phone, { height: phone, offsetTop: 0, scale: 1 })).toEqual(none);
    expect(keyboardOver(phone, { height: phone - 24, offsetTop: 24, scale: 1 })).toEqual(none);
    expect(keyboardOver(phone, { height: phone + 60, offsetTop: 0, scale: 1 })).toEqual(none);
  });

  it("does not take zooming in for a keyboard", () => {
    expect(keyboardOver(phone, { height: phone / 2, offsetTop: 100, scale: 2 })).toEqual({ keyboard: 0, panned: 0 });
    expect(keyboardOver(1300, { height: 1300 / 1.08, offsetTop: 0, scale: 1.08 })).toEqual({ keyboard: 0, panned: 0 });
  });

  it("finds the keyboard also while zoomed in: what is seen ends where it begins", () => {
    const seen = { height: 441 / 1.5, offsetTop: 100, scale: 1.5 };
    const { keyboard, panned } = keyboardOver(phone, seen);
    expect(phone - (keyboard - panned)).toBe(seen.offsetTop + seen.height);
  });
});

describe("scrollToShow", () => {
  const room = { top: 80, bottom: 430 };
  const field = (top: number, height = 48) => ({ top, bottom: top + height });
  /** Where the field is afterwards. Asking again must not move it any more. */
  const settled = (at: { top: number; bottom: number }, inside = room) => {
    const by = scrollToShow(at, inside);
    const now = { top: at.top - by, bottom: at.bottom - by };
    expect(scrollToShow(now, inside)).toBe(0);
    return now;
  };

  it("leaves a field alone that is seen", () => {
    expect(scrollToShow(field(112), room)).toBe(0);
    expect(scrollToShow(field(280), room)).toBe(0);
  });

  it("brings a field up from under the keyboard, clear of a button at the bottom", () => {
    expect(settled(field(600)).bottom).toBe(room.bottom - 96);
  });

  it("brings a field down with its label", () => {
    expect(settled(field(-40)).top).toBe(room.top + 32);
  });

  it("shows the whole field first when there is hardly any room", () => {
    const low = { top: 80, bottom: 153 };
    expect(settled(field(112), low)).toEqual({ top: 97, bottom: 145 });
    expect(settled(field(400), low)).toEqual({ top: 97, bottom: 145 });
  });

  it("shows the beginning of a field that is higher than the room, and then follows nobody", () => {
    const low = { top: 80, bottom: 153 };
    expect(settled(field(112, 140), low).top).toBe(88);
    // Writing its last lines: it stays where the browser put it.
    expect(scrollToShow({ top: 10, bottom: 150 }, low)).toBe(0);
  });
});
