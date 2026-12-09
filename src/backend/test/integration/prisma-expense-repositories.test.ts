import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { NewExpense } from "../../domain/expenses.js";
import { PrismaExpenseRepository } from "../../infrastructure/prisma/expense-repository.js";
import { PrismaPeriodRepository } from "../../infrastructure/prisma/period-repository.js";
import { integrationClient, resetTables } from "./support.js";

const CREATED_AT = new Date("2026-12-09T10:00:00.123Z");

describe("PrismaExpenseRepository y PrismaPeriodRepository (integración con PostgreSQL)", () => {
  const { prisma, schema } = integrationClient();
  const expenses = new PrismaExpenseRepository(prisma);
  const periods = new PrismaPeriodRepository(prisma);
  let martaId: string;

  const newExpense = (data: Partial<NewExpense> = {}): NewExpense => ({
    authorId: martaId,
    date: "2026-12-05",
    amountCents: 1250,
    category: "MEALS_ALLOWANCE",
    concept: "Comida en Zaragoza",
    period: "2026-12",
    createdAt: CREATED_AT,
    ...data,
  });

  beforeEach(async () => {
    await resetTables(prisma, schema);
    await prisma.installation.create({ data: { id: 1, startMonth: "2026-12" } });
    const marta = await prisma.user.create({
      data: { name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "hash-marta", role: "MEMBER" },
    });
    martaId = marta.id;
  });

  afterAll(async () => {
    await resetTables(prisma, schema);
    await prisma.$disconnect();
  });

  it("create guarda el gasto Pendiente y devuelve el autor con su nombre", async () => {
    const created = await expenses.create(newExpense());

    expect(created).toEqual({
      id: expect.any(String),
      date: "2026-12-05",
      amountCents: 1250,
      category: "MEALS_ALLOWANCE",
      concept: "Comida en Zaragoza",
      period: "2026-12",
      status: "PENDING",
      author: { id: martaId, name: "Marta Ruiz" },
      createdAt: CREATED_AT,
    });
    const stored = await prisma.expense.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored).toMatchObject({ authorId: martaId, status: "PENDING", createdAt: CREATED_AT, updatedAt: CREATED_AT });
  });

  it("create guarda un único evento CREATED con la autora y el mismo instante que createdAt", async () => {
    const created = await expenses.create(newExpense());

    const events = await prisma.expenseEvent.findMany();
    expect(events).toEqual([
      { id: expect.any(String), expenseId: created.id, type: "CREATED", actorId: martaId, at: CREATED_AT, reason: null },
    ]);
  });

  it.each(["2026-11-30", "2026-12-01", "2027-01-01", "2026-12-31"])("el día %s se lee de vuelta igual", async (date) => {
    const created = await expenses.create(newExpense({ date }));

    expect(created.date).toBe(date);
    const raw = await prisma.$queryRawUnsafe<Array<{ date: string }>>(
      `SELECT to_char("date", 'YYYY-MM-DD') AS date FROM "${schema}"."expenses" WHERE id = $1::uuid`,
      created.id,
    );
    expect(raw[0]?.date).toBe(date);
  });

  it("si el autor no existe, no se guarda ni el gasto ni el evento", async () => {
    await expect(expenses.create(newExpense({ authorId: "00000000-0000-4000-8000-000000000000" }))).rejects.toThrow();

    expect(await prisma.expense.count()).toBe(0);
    expect(await prisma.expenseEvent.count()).toBe(0);
  });

  describe("list", () => {
    let luisId: string;

    beforeEach(async () => {
      const luis = await prisma.user.create({
        data: { name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "hash-luis", role: "MEMBER" },
      });
      luisId = luis.id;
    });

    const at = (iso: string) => new Date(iso);

    it("devuelve solo los gastos de la autora del periodo, por fecha descendente y createdAt descendente", async () => {
      await expenses.create(newExpense({ date: "2026-12-05", concept: "Taxi", createdAt: at("2026-12-05T08:00:00Z") }));
      await expenses.create(newExpense({ date: "2026-12-05", concept: "Parking", createdAt: at("2026-12-05T09:00:00Z") }));
      await expenses.create(newExpense({ date: "2026-12-08", concept: "Ocho" }));
      await expenses.create(newExpense({ date: "2026-11-20", concept: "Noviembre" }));
      await expenses.create(newExpense({ date: "2026-11-30", concept: "Otro periodo", period: "2026-11" }));
      await expenses.create(newExpense({ authorId: luisId, concept: "De Luis" }));

      const listed = await expenses.list({ authorId: martaId, period: "2026-12" });

      expect(listed.map((e) => e.concept)).toEqual(["Ocho", "Parking", "Taxi", "Noviembre"]);
      expect(listed[0]).toEqual({
        id: expect.any(String),
        date: "2026-12-08",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Ocho",
        period: "2026-12",
        status: "PENDING",
        author: { id: martaId, name: "Marta Ruiz" },
        createdAt: CREATED_AT,
      });
    });

    it("filtra por estado", async () => {
      const approved = await expenses.create(newExpense({ concept: "Aprobado" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });
      await expenses.create(newExpense({ concept: "Pendiente" }));

      expect((await expenses.list({ authorId: martaId, period: "2026-12", status: "APPROVED" })).map((e) => e.concept)).toEqual([
        "Aprobado",
      ]);
    });

    it("sin periodo y con PENDING devuelve los Pendientes de varios periodos", async () => {
      await expenses.create(newExpense({ date: "2026-11-10", concept: "Pendiente nov", period: "2026-11" }));
      await expenses.create(newExpense({ date: "2026-12-02", concept: "Pendiente dic" }));
      const approved = await expenses.create(newExpense({ concept: "Aprobado" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });

      expect((await expenses.list({ authorId: martaId, status: "PENDING" })).map((e) => e.concept)).toEqual([
        "Pendiente dic",
        "Pendiente nov",
      ]);
    });

    it.each(["2026-11-30", "2027-01-01"])("el día %s se lee igual en la lista", async (date) => {
      await expenses.create(newExpense({ date }));

      expect((await expenses.list({ authorId: martaId, period: "2026-12" })).map((e) => e.date)).toEqual([date]);
    });
  });

  describe("findDetail", () => {
    it("devuelve el gasto con su autor y los eventos en orden, con su actor y su motivo", async () => {
      const ana = await prisma.user.create({
        data: { name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "hash-ana", role: "MANAGER" },
      });
      const created = await expenses.create(newExpense({ date: "2027-01-01" }));
      const rejectedAt = new Date("2026-12-09T11:00:00.456Z");
      await prisma.expenseEvent.create({
        data: { expenseId: created.id, type: "REJECTED", actorId: ana.id, at: rejectedAt, reason: "Falta el ticket" },
      });

      const detail = await expenses.findDetail(created.id);

      expect(detail).toEqual({
        ...created,
        date: "2027-01-01",
        history: [
          { type: "CREATED", actor: { id: martaId, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
          { type: "REJECTED", actor: { id: ana.id, name: "Ana Pons" }, at: rejectedAt, reason: "Falta el ticket" },
        ],
      });
    });

    it("devuelve null para un UUID que no es de ningún gasto", async () => {
      expect(await expenses.findDetail("00000000-0000-4000-8000-000000000000")).toBeNull();
    });
  });

  it("state() devuelve el mes de inicio de la instalación y ningún mes cerrado", async () => {
    const state = await periods.state();

    expect(state.startMonth).toBe("2026-12");
    expect([...state.closedMonths]).toEqual([]);
  });
});
