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

  it("state() devuelve el mes de inicio de la instalación y ningún mes cerrado", async () => {
    const state = await periods.state();

    expect(state.startMonth).toBe("2026-12");
    expect([...state.closedMonths]).toEqual([]);
  });
});
