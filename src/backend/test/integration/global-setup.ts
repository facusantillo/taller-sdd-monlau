import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";
import { createPrismaClient } from "../../infrastructure/prisma/index.js";

// The integration tests write and delete data. They never run in the schema of
// DATABASE_URL (the developer's own data): each run gets its own schema
// it_<timestamp>, migrated from zero with `prisma migrate deploy` and dropped
// at the end (D-63).

declare module "vitest" {
  export interface ProvidedContext {
    /** Schema of this run, or "" without DATABASE_URL (the tests then fail on purpose). */
    integrationSchema: string;
  }
}

const SCHEMA_PREFIX = "it_";
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const BACKEND_DIR = fileURLToPath(new URL("../../", import.meta.url));

/** DATABASE_URL with ?schema=<name>, which `prisma migrate deploy` honours. */
export function urlWithSchema(databaseUrl: string, schema: string): string {
  const url = new URL(databaseUrl);
  url.searchParams.set("schema", schema);
  return url.toString();
}

function migrate(databaseUrl: string): void {
  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  // The variable in the environment wins over the root .env (prisma.config.ts).
  const result = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`prisma migrate deploy ha fallado en el esquema de los tests:\n${result.stdout}\n${result.stderr}`);
  }
}

export default async function setup(project: TestProject) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    project.provide("integrationSchema", "");
    return;
  }

  const now = Date.now();
  const schema = `${SCHEMA_PREFIX}${now}`;
  const admin = createPrismaClient(databaseUrl);
  try {
    // Leftovers of runs that died half-way.
    const existing = await admin.$queryRaw<Array<{ name: string }>>`
      SELECT schema_name AS name FROM information_schema.schemata WHERE schema_name LIKE 'it\\_%'`;
    for (const { name } of existing) {
      const createdAt = Number(name.slice(SCHEMA_PREFIX.length));
      if (/^it_\d+$/.test(name) && now - createdAt > STALE_AFTER_MS) {
        await admin.$executeRawUnsafe(`DROP SCHEMA "${name}" CASCADE`);
      }
    }
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  } finally {
    await admin.$disconnect();
  }

  migrate(urlWithSchema(databaseUrl, schema));
  project.provide("integrationSchema", schema);

  return async () => {
    const client = createPrismaClient(databaseUrl);
    try {
      await client.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await client.$disconnect();
    }
  };
}
