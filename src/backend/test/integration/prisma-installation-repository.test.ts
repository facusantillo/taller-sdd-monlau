import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { NewManager } from "../../domain/installation.js";
import { PrismaInstallationRepository } from "../../infrastructure/prisma/installation-repository.js";
import { integrationClient, resetTables } from "./support.js";

const ANA: NewManager = { name: "Ana López", email: "ana@ejemplo.es", passwordHash: "hash-ana" };
const LUIS: NewManager = { name: "Luis Pérez", email: "luis@ejemplo.es", passwordHash: "hash-luis" };

describe("PrismaInstallationRepository (integración con PostgreSQL)", () => {
  const { prisma, schema } = integrationClient();
  const repository = new PrismaInstallationRepository(prisma);

  beforeEach(async () => {
    await resetTables(prisma, schema);
  });

  afterAll(async () => {
    await resetTables(prisma, schema);
    await prisma.$disconnect();
  });

  it("instala en vacío: dos responsables activos con contraseña temporal y la fila de instalación", async () => {
    expect(await repository.hasAccounts()).toBe(false);

    expect(await repository.install({ managers: [ANA, LUIS], startMonth: "2026-12" })).toBe("installed");

    const users = await prisma.user.findMany({ orderBy: { email: "asc" } });
    expect(users.map(({ name, email, passwordHash, role, active, mustChangePassword }) => ({
      name,
      email,
      passwordHash,
      role,
      active,
      mustChangePassword,
    }))).toEqual([
      { ...ANA, role: "MANAGER", active: true, mustChangePassword: true },
      { ...LUIS, role: "MANAGER", active: true, mustChangePassword: true },
    ]);
    expect(await prisma.installation.findMany()).toEqual([
      expect.objectContaining({ id: 1, startMonth: "2026-12" }),
    ]);
    expect(await repository.hasAccounts()).toBe(true);
  });

  it("Ya hay cuentas: devuelve already-installed y no cambia nada", async () => {
    await repository.install({ managers: [ANA, LUIS], startMonth: "2026-12" });

    const outcome = await repository.install({
      managers: [
        { name: "Otra", email: "otra@ejemplo.es", passwordHash: "hash-otra" },
        { name: "Otro", email: "otro@ejemplo.es", passwordHash: "hash-otro" },
      ],
      startMonth: "2026-11",
    });

    expect(outcome).toBe("already-installed");
    expect((await prisma.user.findMany()).map((u) => u.email).sort()).toEqual(["ana@ejemplo.es", "luis@ejemplo.es"]);
    expect((await prisma.installation.findUnique({ where: { id: 1 } }))?.startMonth).toBe("2026-12");
  });

  it("Ya hay cuentas aunque no haya fila de instalación: no instala", async () => {
    await prisma.user.create({ data: { name: "Suelta", email: "suelta@ejemplo.es", passwordHash: "x", role: "MEMBER" } });

    expect(await repository.install({ managers: [ANA, LUIS], startMonth: "2026-12" })).toBe("already-installed");
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.installation.count()).toBe(0);
  });

  it("Dos instalaciones a la vez: una se completa y la otra devuelve already-installed", async () => {
    const otherManagers: [NewManager, NewManager] = [
      { name: "Otra", email: "otra@ejemplo.es", passwordHash: "hash-otra" },
      { name: "Otro", email: "otro@ejemplo.es", passwordHash: "hash-otro" },
    ];

    const outcomes = await Promise.all([
      repository.install({ managers: [ANA, LUIS], startMonth: "2026-12" }),
      repository.install({ managers: otherManagers, startMonth: "2026-11" }),
    ]);

    expect([...outcomes].sort()).toEqual(["already-installed", "installed"]);
    expect(await prisma.user.count()).toBe(2);
    expect(await prisma.installation.count()).toBe(1);
    const winner = outcomes[0] === "installed" ? [ANA, LUIS] : otherManagers;
    expect((await prisma.user.findMany()).map((u) => u.email).sort()).toEqual(winner.map((m) => m.email).sort());
  });
});
