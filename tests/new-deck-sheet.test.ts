import { createClient } from "@libsql/client";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { normalizeDeckIdentity } from "../src/lib/deck-colors";
import { DECK_ICON_KEYS, deckIconValue } from "../src/lib/deck-icons";

const ANA = "ana@example.com";
let repo: DeckRepo;

vi.mock("../src/lib/decks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/decks")>()),
  getDeckRepo: () => repo,
}));

beforeAll(async () => {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  await client.execute({
    sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
    args: [ANA, new Date().toISOString()],
  });
  repo = new DeckRepo(client);
});

async function post(body: BodyInit, contentType: string) {
  const { POST } = await import("../src/pages/api/decks/index");
  const request = new Request("http://localhost/api/decks", { method: "POST", headers: { "Content-Type": contentType }, body });
  return POST({ request, locals: { user: { email: ANA } } } as never) as Promise<Response>;
}

describe("the new-deck sheet's request", () => {
  it("offers only drawn icons, and every one is accepted as a deck identity", () => {
    expect(DECK_ICON_KEYS.length).toBeGreaterThanOrEqual(18);
    for (const key of DECK_ICON_KEYS) {
      const value = deckIconValue(key);
      expect(normalizeDeckIdentity({ emoji: value }).value.emoji).toBe(value);
    }
  });

  it("creates the deck with its emoji, colour and direction (JSON, as the sheet sends it)", async () => {
    const response = await post(
      JSON.stringify({ name: "Cocina", mode: "esfr", articleMode: "definite", emoji: "🍽️", color: "teal" }),
      "application/json",
    );
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const deck = await repo.getDeck(ANA, id);
    expect(deck).toMatchObject({ name: "Cocina", mode: "esfr", emoji: "🍽️", color: "teal" });
  });

  it("takes the same fields from the no-JavaScript form and redirects to the deck", async () => {
    const response = await post("name=Viaje&mode=fres&articleMode=none&emoji=%E2%9C%88%EF%B8%8F&color=olive", "application/x-www-form-urlencoded");
    expect(response.status).toBe(303);
    const id = response.headers.get("Location")!.split("/").pop()!;
    expect(await repo.getDeck(ANA, id)).toMatchObject({ emoji: "✈️", color: "olive" });
  });

  it("refuses text that is not a single emoji", async () => {
    const response = await post(JSON.stringify({ name: "X", mode: "fres", emoji: "ab" }), "application/json");
    expect(response.status).toBe(400);
  });
});
