import { afterEach, describe, expect, it } from "vitest";
import { aiAvailable, envKey } from "../src/lib/ai";

const saved = { g: process.env.GEMINI_API_KEY, q: process.env.GROQ_API_KEY };

afterEach(() => {
  if (saved.g === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = saved.g;
  if (saved.q === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = saved.q;
});

describe("AI key placeholders", () => {
  it("treats a replace-me placeholder as unset", () => {
    process.env.GEMINI_API_KEY = "replace-me";
    process.env.GROQ_API_KEY = " REPLACE_ME ";
    expect(envKey("GEMINI_API_KEY")).toBe("");
    expect(aiAvailable()).toBe(false);
  });

  it("accepts a real-looking key", () => {
    process.env.GEMINI_API_KEY = "AIzaExampleKey123";
    delete process.env.GROQ_API_KEY;
    expect(aiAvailable()).toBe(true);
  });
});
