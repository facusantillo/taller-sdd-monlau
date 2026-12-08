import { configDefaults, defineConfig } from "vitest/config";

// Unit, endpoint and process tests: no database needed.
// Integration tests (test/integration) run with vitest.integration.config.ts.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    exclude: [...configDefaults.exclude, "test/integration/**"],
  },
});
