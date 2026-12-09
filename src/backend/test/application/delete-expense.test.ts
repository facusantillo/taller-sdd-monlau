import { beforeEach, describe, expect, it } from "vitest";
import { createDeleteExpense, type DeleteExpense } from "../../application/delete-expense.js";
import type { Account } from "../../domain/accounts.js";
import type { ExpenseDetail } from "../../domain/expenses.js";
import { InMemoryExpenseRepository, InMemoryStore, type StoredExpense } from "../support/in-memory-repositories.js";

// Deleting a PENDING expense of one's own (RF-05, D-13, D-34, D-84): it goes
// with its whole history, and only while nobody has decided on it.

const DECIDED_AT = new Date("2026-12-06T10:00:00Z");

/** Another write lands between the read of the service and its write (D-36). */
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
      this.racingStore.addEvent({ expenseId: id, type: "APPROVED", actorId: this.managerId, at: DECIDED_AT });
    } else {
      this.racingStore.expenses = this.racingStore.expenses.filter((e) => e.id !== id);
      this.racingStore.expenseEvents = this.racingStore.expenseEvents.filter((ev) => ev.expenseId !== id);
    }
    return detail;
  }
}

describe("createDeleteExpense", () => {
  let store: InMemoryStore;
  let deleteExpense: DeleteExpense;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let expense: StoredExpense;

  const actor = (account: Account) => ({ id: account.id, role: account.role });
  const eventsOf = (id: string) => store.expenseEvents.filter((ev) => ev.expenseId === id);
  const stored = (id: string) => store.expenses.find((e) => e.id === id);

  beforeEach(() => {
    store = new InMemoryStore();
    store.installation = { startMonth: "2026-12" };
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    luis = store.addAccount({ name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    ana = store.addAccount({ name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    expense = store.addExpense({ authorId: marta.id });
    deleteExpense = createDeleteExpense({ expenses: new InMemoryExpenseRepository(store) });
  });

  describe("Borrar un gasto Pendiente propio", () => {
    it("Marta borra un gasto Pendiente: desaparecen el gasto y su historial", async () => {
      const other = store.addExpense({ authorId: marta.id, concept: "Parking" });

      expect(await deleteExpense({ actor: actor(marta), id: expense.id })).toEqual({ kind: "ok" });
      expect(stored(expense.id)).toBeUndefined();
      expect(eventsOf(expense.id)).toEqual([]);
      expect(stored(other.id)).toBeDefined();
      expect(eventsOf(other.id)).toHaveLength(1);
    });

    it("Un responsable borra su propio gasto", async () => {
      const own = store.addExpense({ authorId: ana.id });

      expect(await deleteExpense({ actor: actor(ana), id: own.id })).toEqual({ kind: "ok" });
      expect(stored(own.id)).toBeUndefined();
    });

    it("Borrar dos veces el mismo gasto: la segunda, not-found", async () => {
      await deleteExpense({ actor: actor(marta), id: expense.id });

      expect(await deleteExpense({ actor: actor(marta), id: expense.id })).toEqual({ kind: "not-found" });
    });
  });

  describe("Permisos y estado para borrar un gasto", () => {
    it("Un miembro borra un gasto ajeno: not-found, y el gasto sigue existiendo", async () => {
      expect(await deleteExpense({ actor: actor(luis), id: expense.id })).toEqual({ kind: "not-found" });
      expect(stored(expense.id)).toBeDefined();
    });

    it("Un id que no es de ningún gasto: not-found", async () => {
      const result = await deleteExpense({ actor: actor(marta), id: "00000000-0000-4000-8000-000000000000" });

      expect(result).toEqual({ kind: "not-found" });
    });

    it("Un responsable borra un gasto ajeno: not-author, y el gasto sigue existiendo", async () => {
      expect(await deleteExpense({ actor: actor(ana), id: expense.id })).toEqual({ kind: "not-author" });
      expect(stored(expense.id)).toBeDefined();
    });

    it("Borrar un gasto Aprobado o Rechazado: invalid-state, y los dos siguen con su historial", async () => {
      const approved = store.addExpense({ authorId: marta.id, status: "APPROVED" });
      store.addEvent({ expenseId: approved.id, type: "APPROVED", actorId: ana.id, at: DECIDED_AT });
      const rejected = store.addExpense({ authorId: marta.id, status: "REJECTED" });
      store.addEvent({ expenseId: rejected.id, type: "REJECTED", actorId: ana.id, at: DECIDED_AT, reason: "Falta el ticket" });

      expect(await deleteExpense({ actor: actor(marta), id: approved.id })).toEqual({ kind: "invalid-state" });
      expect(await deleteExpense({ actor: actor(marta), id: rejected.id })).toEqual({ kind: "invalid-state" });
      expect(stored(approved.id)).toBeDefined();
      expect(stored(rejected.id)).toBeDefined();
      expect(eventsOf(approved.id).map((ev) => ev.type)).toEqual(["CREATED", "APPROVED"]);
      expect(eventsOf(rejected.id).map((ev) => ev.type)).toEqual(["CREATED", "REJECTED"]);
    });
  });

  describe("Escrituras simultáneas (D-36)", () => {
    it("Si el gasto se aprueba entre la lectura y el borrado: invalid-state, sin borrar", async () => {
      const racing = createDeleteExpense({ expenses: new RacingExpenseRepository(store, "approve", ana.id) });

      expect(await racing({ actor: actor(marta), id: expense.id })).toEqual({ kind: "invalid-state" });
      expect(stored(expense.id)).toMatchObject({ status: "APPROVED" });
      expect(eventsOf(expense.id).map((ev) => ev.type)).toEqual(["CREATED", "APPROVED"]);
    });

    it("Si el gasto se borra entre la lectura y el borrado: not-found", async () => {
      const racing = createDeleteExpense({ expenses: new RacingExpenseRepository(store, "delete", ana.id) });

      expect(await racing({ actor: actor(marta), id: expense.id })).toEqual({ kind: "not-found" });
    });
  });
});
