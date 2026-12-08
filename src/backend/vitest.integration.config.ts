import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests: they talk to a real PostgreSQL through DATABASE_URL.
// Locally it comes from the root .env (loaded only if it exists); in CI the
// workflow sets it. A variable already in the environment wins over the file.
try {
  process.loadEnvFile(fileURLToPath(new URL("../../.env", import.meta.url)));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/integration/**/*.test.ts"],
    // Each run migrates and uses its own schema, never the developer's data (D-63).
    globalSetup: ["test/integration/global-setup.ts"],
    // The files share that schema and empty its tables, so they run one after another.
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
