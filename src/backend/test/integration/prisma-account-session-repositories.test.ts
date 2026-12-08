import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaAccountRepository } from "../../infrastructure/prisma/account-repository.js";
import { PrismaSessionRepository } from "../../infrastructure/prisma/session-repository.js";
import { integrationClient, resetTables } from "./support.js";

describe("PrismaAccountRepository y PrismaSessionRepository (integración con PostgreSQL)", () => {
  const { prisma, schema } = integrationClient();
  const accounts = new PrismaAccountRepository(prisma);
  const sessions = new PrismaSessionRepository(prisma);
  let anaId: string;

  beforeEach(async () => {
    await resetTables(prisma, schema);
    const ana = await prisma.user.create({
      data: {
        name: "Ana López",
        email: "ana@ejemplo.es",
        passwordHash: "hash-ana",
        role: "MANAGER",
        mustChangePassword: true,
      },
    });
    anaId = ana.id;
  });

  afterAll(async () => {
    await resetTables(prisma, schema);
    await prisma.$disconnect();
  });

  describe("cuentas", () => {
    it("busca por correo normalizado y por id, con todos los campos del dominio", async () => {
      const expected = {
        id: anaId,
        name: "Ana López",
        email: "ana@ejemplo.es",
        passwordHash: "hash-ana",
        role: "MANAGER",
        active: true,
        mustChangePassword: true,
      };

      expect(await accounts.findByEmail("ana@ejemplo.es")).toEqual(expected);
      expect(await accounts.findById(anaId)).toEqual(expected);
    });

    it("devuelve null para un correo o un id que no existen", async () => {
      expect(await accounts.findByEmail("nadie@ejemplo.es")).toBeNull();
      expect(await accounts.findById("00000000-0000-4000-8000-000000000000")).toBeNull();
    });

    it("el correo es único en la base de datos", async () => {
      await expect(
        prisma.user.create({ data: { name: "Otra", email: "ana@ejemplo.es", passwordHash: "x", role: "MEMBER" } }),
      ).rejects.toThrow();
    });
  });

  describe("sesiones", () => {
    const at = new Date("2026-12-08T10:00:00.000Z");

    it("crea, busca, actualiza lastSeenAt y borra una sesión", async () => {
      await sessions.create({ tokenHash: "a".repeat(64), userId: anaId, createdAt: at, lastSeenAt: at });

      expect(await sessions.findByTokenHash("a".repeat(64))).toEqual({
        tokenHash: "a".repeat(64),
        userId: anaId,
        createdAt: at,
        lastSeenAt: at,
      });

      const later = new Date("2026-12-20T08:30:00.000Z");
      await sessions.touch("a".repeat(64), later);
      expect((await sessions.findByTokenHash("a".repeat(64)))?.lastSeenAt).toEqual(later);

      await sessions.delete("a".repeat(64));
      expect(await sessions.findByTokenHash("a".repeat(64))).toBeNull();
    });

    it("la fila guarda el hash que recibe y nada más del identificador", async () => {
      await sessions.create({ tokenHash: "b".repeat(64), userId: anaId, createdAt: at, lastSeenAt: at });

      const rows = await prisma.session.findMany();
      expect(rows).toEqual([{ tokenHash: "b".repeat(64), userId: anaId, createdAt: at, lastSeenAt: at }]);
    });

    it("borrar una sesión no toca las demás de la misma cuenta", async () => {
      await sessions.create({ tokenHash: "c".repeat(64), userId: anaId, createdAt: at, lastSeenAt: at });
      await sessions.create({ tokenHash: "d".repeat(64), userId: anaId, createdAt: at, lastSeenAt: at });

      await sessions.delete("c".repeat(64));

      expect((await prisma.session.findMany()).map((s) => s.tokenHash)).toEqual(["d".repeat(64)]);
    });

    it("borrar o actualizar una sesión que ya no existe no falla", async () => {
      await expect(sessions.delete("e".repeat(64))).resolves.toBeUndefined();
      await expect(sessions.touch("e".repeat(64), at)).resolves.toBeUndefined();
    });
  });

  describe("cambio de contraseña (D-67)", () => {
    const at = new Date("2026-12-08T10:00:00.000Z");
    const keep = "f".repeat(64);
    const other = "0".repeat(64);

    beforeEach(async () => {
      await sessions.create({ tokenHash: keep, userId: anaId, createdAt: at, lastSeenAt: at });
      await sessions.create({ tokenHash: other, userId: anaId, createdAt: at, lastSeenAt: at });
    });

    it("guarda el hash nuevo y quita la contraseña temporal", async () => {
      await accounts.changePassword({ userId: anaId, passwordHash: "hash-nuevo", keepTokenHash: keep });

      const ana = await accounts.findById(anaId);
      expect(ana?.passwordHash).toBe("hash-nuevo");
      expect(ana?.mustChangePassword).toBe(false);
    });

    it("borra las demás sesiones de la cuenta y conserva la indicada", async () => {
      await accounts.changePassword({ userId: anaId, passwordHash: "hash-nuevo", keepTokenHash: keep });

      expect((await prisma.session.findMany()).map((s) => s.tokenHash)).toEqual([keep]);
    });

    it("no toca las sesiones ni los datos de otras cuentas", async () => {
      const luis = await prisma.user.create({
        data: { name: "Luis", email: "luis@ejemplo.es", passwordHash: "hash-luis", role: "MEMBER", mustChangePassword: true },
      });
      const luisSession = "1".repeat(64);
      await sessions.create({ tokenHash: luisSession, userId: luis.id, createdAt: at, lastSeenAt: at });

      await accounts.changePassword({ userId: anaId, passwordHash: "hash-nuevo", keepTokenHash: keep });

      expect((await prisma.session.findMany({ orderBy: { tokenHash: "asc" } })).map((s) => s.tokenHash)).toEqual([
        luisSession,
        keep,
      ]);
      const luisNow = await accounts.findById(luis.id);
      expect(luisNow?.passwordHash).toBe("hash-luis");
      expect(luisNow?.mustChangePassword).toBe(true);
    });
  });
});
