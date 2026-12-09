import { beforeEach, describe, expect, it } from "vitest";
import { createUpdateExpense, type UpdateExpense } from "../../application/update-expense.js";
import type { Account } from "../../domain/accounts.js";
import type { ExpenseDetail } from "../../domain/expenses.js";
import { FixedClock } from "../support/fixed-clock.js";
import {
  InMemoryExpenseRepository,
  InMemoryPeriodRepository,
  InMemoryStore,
  type StoredExpense,
} from "../support/in-memory-repositories.js";

// Editing a PENDING expense of one's own (RF-04, D-11, D-13, D-16, D-84): the
// rules counted from the day of the edit, the period recalculated, and the
// order of the errors chosen by the person.

const MADRID = "Europe/Madrid";
const NOW = "2026-12-09T10:00:00Z";
const CREATED_AT = new Date("2026-12-05T09:30:00Z");

const edited = { date: "2026-12-05", amountCents: 1520, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza con Luis" };

/**
 * Another write lands between the read of the service and its write (D-36):
 * after findDetail answers, the expense is approved, or deleted.
 */
class RacingExpenseRepository extends InMemoryExpenseRepository {
  constructor(
    private readonly racingStore: InMemoryStore,
    private readonly race: "approve" | "delete",
    private readonly managerId: string,
  ) {
    super(racingStore);
  }

  override async findDetail(id: string): Promise<ExpenseDetail | null> {
    const detail = await super.findDetail(id);
    if (this.race === "approve") {
      const stored = this.racingStore.expenses.find((e) => e.id === id);
      if (stored) stored.status = "APPROVED";
      this.racingStore.addEvent({ expenseId: id, type: "APPROVED", actorId: this.managerId, at: new Date(NOW) });
    } else {
      this.racingStore.expenses = this.racingStore.expenses.filter((e) => e.id !== id);
      this.racingStore.expenseEvents = this.racingStore.expenseEvents.filter((ev) => ev.expenseId !== id);
    }
    return detail;
  }
}

describe("createUpdateExpense", () => {
  let store: InMemoryStore;
  let clock: FixedClock;
  let updateExpense: UpdateExpense;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let expense: StoredExpense;

  const actor = (account: Account) => ({ id: account.id, role: account.role });

  const build = (expenses = new InMemoryExpenseRepository(store)) =>
    createUpdateExpense({ expenses, periods: new InMemoryPeriodRepository(store), clock, timeZone: MADRID });

  /** The stored expense as it is now, to check what did (or did not) change. */
  const stored = (id: string) => store.expenses.find((e) => e.id === id);

  beforeEach(() => {
    store = new InMemoryStore();
    store.installation = { startMonth: "2026-12" };
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    luis = store.addAccount({ name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    ana = store.addAccount({ name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    expense = store.addExpense({ authorId: marta.id, createdAt: CREATED_AT });
    clock = new FixedClock(NOW);
    updateExpense = build();
  });

  describe("Editar un gasto Pendiente propio", () => {
    it("Marta corrige el importe y el concepto: mismo id, autora y createdAt, Pendiente y updatedAt del reloj", async () => {
      const result = await updateExpense({ actor: actor(marta), id: expense.id, data: edited });

      expect(result).toEqual({
        kind: "ok",
        expense: {
          id: expense.id,
          ...edited,
          period: "2026-12",
          status: "PENDING",
          author: { id: marta.id, name: "Marta Ruiz" },
          createdAt: CREATED_AT,
        },
      });
      expect(stored(expense.id)).toMatchObject({ ...edited, period: "2026-12", status: "PENDING", updatedAt: new Date(NOW) });
    });

    it("La edición no se anota en el historial: sigue un único evento CREATED", async () => {
      await updateExpense({ actor: actor(marta), id: expense.id, data: edited });
      await updateExpense({ actor: actor(marta), id: expense.id, data: { ...edited, concept: "Otra vez" } });

      expect(store.expenseEvents).toEqual([
        { id: expect.any(String), expenseId: expense.id, type: "CREATED", actorId: marta.id, at: CREATED_AT, reason: null },
      ]);
    });

    it("Concepto sin espacios sobrantes al editar", async () => {
      const result = await updateExpense({
        actor: actor(marta),
        id: expense.id,
        data: { ...edited, concept: "  Taxi al aeropuerto  " },
      });

      expect(result).toMatchObject({ kind: "ok", expense: { concept: "Taxi al aeropuerto" } });
    });

    it("Un responsable edita su propio gasto", async () => {
      const own = store.addExpense({ authorId: ana.id });

      const result = await updateExpense({ actor: actor(ana), id: own.id, data: edited });

      expect(result).toMatchObject({ kind: "ok", expense: { id: own.id, author: { id: ana.id, name: "Ana Pons" } } });
    });
  });

  describe("Recalcular el periodo contable al editar", () => {
    it("La fecha pasa a un mes abierto anterior", async () => {
      store.installation = { startMonth: "2026-11" };

      const result = await updateExpense({ actor: actor(marta), id: expense.id, data: { ...edited, date: "2026-11-28" } });

      expect(result).toMatchObject({ kind: "ok", expense: { date: "2026-11-28", period: "2026-11" } });
    });

    it("La fecha pasa a un mes anterior al de inicio", async () => {
      const result = await updateExpense({ actor: actor(marta), id: expense.id, data: { ...edited, date: "2026-11-20" } });

      expect(result).toMatchObject({ kind: "ok", expense: { date: "2026-11-20", period: "2026-12" } });
    });

    it("La fecha vuelve a su mes", async () => {
      store.installation = { startMonth: "2026-11" };
      const november = store.addExpense({ authorId: marta.id, date: "2026-11-28", period: "2026-11" });

      const result = await updateExpense({ actor: actor(marta), id: november.id, data: { ...edited, date: "2026-12-02" } });

      expect(result).toMatchObject({ kind: "ok", expense: { period: "2026-12" } });
    });

    it("Sin cambiar la fecha, el periodo no cambia", async () => {
      const older = store.addExpense({ authorId: marta.id, date: "2026-11-20", period: "2026-12" });

      const result = await updateExpense({
        actor: actor(marta),
        id: older.id,
        data: { date: "2026-11-20", amountCents: older.amountCents, category: older.category, concept: "Otro concepto" },
      });

      expect(result).toMatchObject({ kind: "ok", expense: { date: "2026-11-20", period: "2026-12" } });
    });
  });

  describe("Validación de los datos al editar", () => {
    it("La antigüedad se cuenta desde el día de la edición", async () => {
      // Recorded on 2026-12-01, when 2026-09-05 was 87 days old; on 2026-12-09 it is 95.
      const old = store.addExpense({ authorId: marta.id, date: "2026-09-05", createdAt: new Date("2026-12-01T09:00:00Z") });

      const result = await updateExpense({
        actor: actor(marta),
        id: old.id,
        data: { date: "2026-09-05", amountCents: 999, category: old.category, concept: old.concept },
      });

      expect(result).toEqual({ kind: "invalid", violations: [{ field: "date", code: "DATE_TOO_OLD" }] });
      expect(stored(old.id)).toMatchObject({ amountCents: 1250 });
    });

    it("Exactamente 90 días el día de la edición", async () => {
      const result = await updateExpense({ actor: actor(marta), id: expense.id, data: { ...edited, date: "2026-09-10" } });

      expect(result.kind).toBe("ok");
    });

    it("Fecha posterior al día de la edición", async () => {
      const result = await updateExpense({ actor: actor(marta), id: expense.id, data: { ...edited, date: "2026-12-10" } });

      expect(result).toEqual({ kind: "invalid", violations: [{ field: "date", code: "DATE_IN_FUTURE" }] });
    });

    it("Importe de cero: el gasto queda como estaba", async () => {
      const before = { ...stored(expense.id) };

      const result = await updateExpense({ actor: actor(marta), id: expense.id, data: { ...edited, amountCents: 0 } });

      expect(result).toEqual({ kind: "invalid", violations: [{ field: "amountCents", code: "AMOUNT_NOT_POSITIVE" }] });
      expect(stored(expense.id)).toEqual(before);
    });
  });

  describe("Permisos y estado para editar un gasto", () => {
    it("Un miembro edita un gasto ajeno: not-found, y el gasto no cambia", async () => {
      const before = { ...stored(expense.id) };

      expect(await updateExpense({ actor: actor(luis), id: expense.id, data: edited })).toEqual({ kind: "not-found" });
      expect(stored(expense.id)).toEqual(before);
    });

    it("Un id que no es de ningún gasto: not-found", async () => {
      const result = await updateExpense({ actor: actor(marta), id: "00000000-0000-4000-8000-000000000000", data: edited });

      expect(result).toEqual({ kind: "not-found" });
    });

    it("Un responsable edita un gasto ajeno: not-author", async () => {
      expect(await updateExpense({ actor: actor(ana), id: expense.id, data: edited })).toEqual({ kind: "not-author" });
      expect(stored(expense.id)).toMatchObject({ amountCents: 1250 });
    });

    it("Editar un gasto Aprobado o Rechazado: invalid-state, y ninguno cambia", async () => {
      const approved = store.addExpense({ authorId: marta.id, status: "APPROVED" });
      store.addEvent({ expenseId: approved.id, type: "APPROVED", actorId: ana.id, at: new Date("2026-12-06T10:00:00Z") });
      const rejected = store.addExpense({ authorId: marta.id, status: "REJECTED" });
      store.addEvent({
        expenseId: rejected.id,
        type: "REJECTED",
        actorId: ana.id,
        at: new Date("2026-12-06T10:00:00Z"),
        reason: "Falta el ticket",
      });

      expect(await updateExpense({ actor: actor(marta), id: approved.id, data: edited })).toEqual({ kind: "invalid-state" });
      expect(await updateExpense({ actor: actor(marta), id: rejected.id, data: edited })).toEqual({ kind: "invalid-state" });
      expect(stored(approved.id)).toMatchObject({ amountCents: 1250, status: "APPROVED" });
      expect(stored(rejected.id)).toMatchObject({ amountCents: 1250, status: "REJECTED" });
    });
  });

  describe("Orden de los errores al editar", () => {
    it("Gasto Aprobado con una fecha de mañana: invalid-state", async () => {
      const approved = store.addExpense({ authorId: marta.id, status: "APPROVED" });
      store.addEvent({ expenseId: approved.id, type: "APPROVED", actorId: ana.id, at: new Date("2026-12-06T10:00:00Z") });

      const result = await updateExpense({ actor: actor(marta), id: approved.id, data: { ...edited, date: "2026-12-10" } });

      expect(result).toEqual({ kind: "invalid-state" });
    });

    it("Un responsable con datos que incumplen las reglas sobre un gasto ajeno: not-author", async () => {
      const result = await updateExpense({ actor: actor(ana), id: expense.id, data: { ...edited, amountCents: 0 } });

      expect(result).toEqual({ kind: "not-author" });
    });
  });

  describe("Escrituras simultáneas (D-36)", () => {
    it("Si el gasto se aprueba entre la lectura y la escritura: invalid-state, sin escribir", async () => {
      const racing = build(new RacingExpenseRepository(store, "approve", ana.id));

      const result = await racing({ actor: actor(marta), id: expense.id, data: edited });

      expect(result).toEqual({ kind: "invalid-state" });
      expect(stored(expense.id)).toMatchObject({ amountCents: 1250, status: "APPROVED" });
      // The stored status still matches the last event (G-07).
      const events = store.expenseEvents.filter((ev) => ev.expenseId === expense.id);
      expect(events.at(-1)?.type).toBe("APPROVED");
    });

    it("Si el gasto se borra entre la lectura y la escritura: not-found, sin recrearlo", async () => {
      const racing = build(new RacingExpenseRepository(store, "delete", ana.id));

      const result = await racing({ actor: actor(marta), id: expense.id, data: edited });

      expect(result).toEqual({ kind: "not-found" });
      expect(stored(expense.id)).toBeUndefined();
      expect(store.expenseEvents.filter((ev) => ev.expenseId === expense.id)).toEqual([]);
    });
  });
});
