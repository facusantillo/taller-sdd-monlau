import { inject } from "vitest";
import { createPrismaClient } from "../../infrastructure/prisma/index.js";
import type { PrismaClient } from "../../infrastructure/prisma/generated/client.js";

/**
 * A Prisma client on the schema of this run (global-setup.ts), never on the
 * developer's data. Fails, does not skip, without DATABASE_URL.
 */
export function integrationClient(): { prisma: PrismaClient; schema: string } {
  const databaseUrl = process.env.DATABASE_URL;
  const schema = inject("integrationSchema");
  if (!databaseUrl || !schema) {
    throw new Error("Define DATABASE_URL (en .env o en el entorno) para los tests de integración");
  }
  return { prisma: createPrismaClient(databaseUrl, { schema }), schema };
}

/** Empties every table of the run's schema, so each test starts from nothing. */
export async function resetTables(prisma: PrismaClient, schema: string): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE "${schema}"."expense_events", "${schema}"."expenses", "${schema}"."sessions", "${schema}"."users", "${schema}"."installation" CASCADE`,
  );
}
