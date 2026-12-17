import { describe, expect, it } from "vitest";
import {
  LOGIN_MAX_ATTEMPTS,
  LOGIN_WINDOW_MS,
  clearLoginFailures,
  loginBlocked,
  recordLoginFailure,
} from "../src/lib/rate-limit";
import { MemoryAuthStore } from "../src/lib/store";

const NOW = 1_800_000_000_000; // fixed epoch ms

describe("login rate limiting", () => {
  it("blocks after the maximum number of failures and clears on success", async () => {
    const store = new MemoryAuthStore();
    expect(await loginBlocked(store, "a@b.co", NOW)).toBeNull();

    for (let i = 0; i < LOGIN_MAX_ATTEMPTS - 1; i++) {
      await recordLoginFailure(store, "a@b.co", NOW);
    }
    expect(await loginBlocked(store, "a@b.co", NOW)).toBeNull();

    await recordLoginFailure(store, "a@b.co", NOW);
    const wait = await loginBlocked(store, "a@b.co", NOW);
    expect(wait).not.toBeNull();
    expect(wait!).toBeGreaterThan(0);
    expect(wait!).toBeLessThanOrEqual(LOGIN_WINDOW_MS);

    await clearLoginFailures(store, "a@b.co", NOW);
    expect(await loginBlocked(store, "a@b.co", NOW)).toBeNull();
  });

  it("does not affect other emails or later windows", async () => {
    const store = new MemoryAuthStore();
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) {
      await recordLoginFailure(store, "a@b.co", NOW);
    }
    expect(await loginBlocked(store, "b@b.co", NOW)).toBeNull();

    const later = NOW + LOGIN_WINDOW_MS + 1;
    expect(await loginBlocked(store, "a@b.co", later)).toBeNull();
  });
});
