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

describe("Gemini request body", () => {
  it("asks for a small thinking budget, and can be sent without it", async () => {
    const { geminiBody, GEMINI_THINKING_BUDGET } = await import("../src/lib/ai");
    const withThinking = JSON.parse(geminiBody("hola", true));
    expect(withThinking.generationConfig.thinkingConfig.thinkingBudget).toBe(GEMINI_THINKING_BUDGET);
    expect(withThinking.generationConfig.responseMimeType).toBe("application/json");
    const plain = JSON.parse(geminiBody("hola", false));
    expect(plain.generationConfig.thinkingConfig).toBeUndefined();
    expect(plain.contents[0].parts[0].text).toBe("hola");
  });
});

describe("Groq request body", () => {
  it("uses a current production model with light reasoning, and can drop the setting", async () => {
    const { groqBody, GROQ_DEFAULT_MODEL } = await import("../src/lib/ai");
    expect(GROQ_DEFAULT_MODEL).toBe("openai/gpt-oss-120b");
    const light = JSON.parse(groqBody("hola", GROQ_DEFAULT_MODEL, true));
    expect(light).toMatchObject({ model: "openai/gpt-oss-120b", reasoning_effort: "low", response_format: { type: "json_object" } });
    expect(JSON.parse(groqBody("hola", "x", false)).reasoning_effort).toBeUndefined();
  });
});
