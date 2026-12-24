import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // A database of its own for every test file: they run at the same time, and would lock each other out of local.db.
    env: { TURSO_DATABASE_URL: ":memory:" },
  },
});
