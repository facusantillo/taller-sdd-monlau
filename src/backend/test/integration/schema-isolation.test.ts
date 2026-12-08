import { afterAll, describe, expect, it } from "vitest";
import { integrationClient, resetTables } from "./support.js";

// Guards D-63: the integration tests write in their own schema, migrated from
// zero, and never touch the schema of DATABASE_URL (the developer's data).

describe("Esquema propio de los tests de integración", () => {
  const { prisma, schema } = integrationClient();

  afterAll(async () => {
    await resetTables(prisma, schema);
    await prisma.$disconnect();
  });

  const countIn = async (target: string) => {
    const rows = await prisma.$queryRawUnsafe<Array<{ n: bigint }>>(`SELECT count(*) AS n FROM "${target}"."users"`);
    return Number(rows[0]!.n);
  };

  it("usa un esquema it_<marca de tiempo> con las migraciones aplicadas", () => {
    expect(schema).toMatch(/^it_\d+$/);
  });

  it("lo que escribe un test queda en su esquema y no en public", async () => {
    await resetTables(prisma, schema);
    const publicBefore = await countIn("public");

    await prisma.user.create({
      data: { name: "Prueba", email: "aislamiento@ejemplo.es", passwordHash: "x", role: "MEMBER" },
    });

    expect(await countIn(schema)).toBe(1);
    expect(await countIn("public")).toBe(publicBefore);
  });
});
