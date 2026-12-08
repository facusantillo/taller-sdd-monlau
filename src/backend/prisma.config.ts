import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

// The Prisma CLI reads DATABASE_URL from the environment. Locally it comes
// from the root .env (created by each person from .env.example), loaded here
// only if it exists; in CI it is set by the workflow. A variable already in
// the environment always wins over the file.
try {
  process.loadEnvFile(fileURLToPath(new URL("../../.env", import.meta.url)));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
}

const url = process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Generating the client needs no database; migrating does.
  ...(url ? { datasource: { url } } : {}),
});
