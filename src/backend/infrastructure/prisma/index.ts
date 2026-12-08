import { PrismaPg } from "@prisma/adapter-pg";
import type { DatabaseHealthProbe } from "../../domain/health.js";
import { PrismaClient } from "./generated/client.js";

/**
 * Seconds to wait for a database connection. pg waits forever by default, so a
 * database that hangs would leave /api/v1/health without an answer (D-43).
 */
const CONNECTION_TIMEOUT_MS = 3_000;

export interface PrismaClientOptions {
  /** PostgreSQL schema for the generated queries. Only the integration tests set it (D-63). */
  schema?: string;
}

/** Prisma client over PostgreSQL through the driver adapter Prisma 7 requires (D-47). */
export function createPrismaClient(databaseUrl: string, options: PrismaClientOptions = {}): PrismaClient {
  const adapter = new PrismaPg(
    { connectionString: databaseUrl, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS },
    options.schema ? { schema: options.schema } : undefined,
  );
  return new PrismaClient({ adapter });
}

/** Implements the domain port with the smallest query that proves the database answers. */
export class PrismaDatabaseHealthProbe implements DatabaseHealthProbe {
  constructor(private readonly prisma: PrismaClient) {}

  async ping(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }
}
