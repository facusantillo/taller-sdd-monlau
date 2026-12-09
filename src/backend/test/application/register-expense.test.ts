import { beforeEach, describe, expect, it } from "vitest";
import { createRegisterExpense, type RegisterExpense } from "../../application/register-expense.js";
import type { Account } from "../../domain/accounts.js";
import { FixedClock } from "../support/fixed-clock.js";
import { InMemoryExpenseRepository, InMemoryPeriodRepository, InMemoryStore } from "../support/in-memory-repositories.js";

const MADRID = "Europe/Madrid";
const NOW = "2026-12-09T10:00:00Z";

const valid = { date: "2026-12-05", amountCents: 1250, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" };

describe("createRegisterExpense", () => {
  let store: InMemoryStore;
  let clock: FixedClock;
  let registerExpense: RegisterExpense;
  let marta: Account;

  beforeEach(() => {
    store = new InMemoryStore();
    store.installation = { startMonth: "2026-12" };
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    clock = new FixedClock(NOW);
    registerExpense = createRegisterExpense({
      expenses: new InMemoryExpenseRepository(store),
      periods: new InMemoryPeriodRepository(store),
      clock,
      timeZone: MADRID,
    });
  });

  it("Un miembro apunta un gasto: queda Pendiente, con su autora, su periodo y el instante del reloj", async () => {
    const result = await registerExpense({ authorId: marta.id, data: valid });

    expect(result).toEqual({
      kind: "ok",
      expense: {
        id: expect.any(String),
        ...valid,
        period: "2026-12",
        status: "PENDING",
        author: { id: marta.id, name: "Marta Ruiz" },
        createdAt: new Date(NOW),
      },
    });
    expect(store.expenses).toHaveLength(1);
    expect(store.expenses[0]).toMatchObject({ authorId: marta.id, status: "PENDING", period: "2026-12" });
  });

  it("La creación queda en el historial: un único evento CREATED con la autora y el mismo instante", async () => {
    const result = await registerExpense({ authorId: marta.id, data: valid });
    if (result.kind !== "ok") throw new Error("se esperaba ok");

    expect(store.expenseEvents).toEqual([
      { id: expect.any(String), expenseId: result.expense.id, type: "CREATED", actorId: marta.id, at: new Date(NOW), reason: null },
    ]);
  });

  it("Concepto sin espacios sobrantes", async () => {
    const result = await registerExpense({ authorId: marta.id, data: { ...valid, concept: "  Taxi al aeropuerto  " } });

    expect(result.kind === "ok" && result.expense.concept).toBe("Taxi al aeropuerto");
    expect(store.expenses[0]?.concept).toBe("Taxi al aeropuerto");
  });

  it("un gasto no válido devuelve sus violaciones y no guarda nada", async () => {
    const result = await registerExpense({ authorId: marta.id, data: { ...valid, amountCents: 0, category: "FUEL" } });

    expect(result).toEqual({
      kind: "invalid",
      violations: [
        { field: "amountCents", code: "AMOUNT_NOT_POSITIVE" },
        { field: "category", code: "UNKNOWN_CATEGORY" },
      ],
    });
    expect(store.expenses).toEqual([]);
    expect(store.expenseEvents).toEqual([]);
  });

  it("Fecha anterior al mes de inicio: va al mes de inicio y conserva su fecha", async () => {
    const result = await registerExpense({ authorId: marta.id, data: { ...valid, date: "2026-11-20" } });

    expect(result.kind === "ok" && [result.expense.date, result.expense.period]).toEqual(["2026-11-20", "2026-12"]);
  });

  it("Primer día del año en Madrid y último en UTC: 2027-01-01 no es futura y va a 2027-01", async () => {
    clock.set("2026-12-31T23:30:00Z");

    const result = await registerExpense({ authorId: marta.id, data: { ...valid, date: "2027-01-01" } });

    expect(result.kind === "ok" && result.expense.period).toBe("2027-01");
  });

  it("Último día del mes en Madrid y primero del siguiente en otra zona: 2027-01-01 es futura", async () => {
    clock.set("2026-12-31T22:30:00Z");

    const result = await registerExpense({ authorId: marta.id, data: { ...valid, date: "2027-01-01" } });

    expect(result).toEqual({ kind: "invalid", violations: [{ field: "date", code: "DATE_IN_FUTURE" }] });
  });
});
