import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient, PrismaDatabaseHealthProbe } from "../../infrastructure/prisma/index.js";

// Needs a real PostgreSQL. Without DATABASE_URL these tests fail on purpose:
// an integration suite that silently skips proves nothing.
const databaseUrl = process.env.DATABASE_URL;

describe("PrismaDatabaseHealthProbe (integración con PostgreSQL)", () => {
  const clients: Array<{ $disconnect(): Promise<void> }> = [];
  const probeFor = (url: string) => {
    const prisma = createPrismaClient(url);
    clients.push(prisma);
    return new PrismaDatabaseHealthProbe(prisma);
  };

  afterAll(async () => {
    await Promise.all(clients.map((c) => c.$disconnect()));
  });

  it("necesita DATABASE_URL para ejecutarse", () => {
    expect(databaseUrl, "Define DATABASE_URL (en .env o en el entorno) para los tests de integración").toBeTruthy();
  });

  it("ping se resuelve contra la base de datos de DATABASE_URL", async () => {
    expect(databaseUrl).toBeTruthy();

    await expect(probeFor(databaseUrl!).ping()).resolves.toBeUndefined();
  });

  it("ping se rechaza en menos de 5 s si nadie escucha en el puerto", async () => {
    const started = Date.now();

    await expect(probeFor("postgresql://x:y@127.0.0.1:1/z").ping()).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
