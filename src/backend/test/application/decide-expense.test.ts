import { beforeEach, describe, expect, it } from "vitest";
import { createDecideExpense, type DecideExpense } from "../../application/decide-expense.js";
import type { Account } from "../../domain/accounts.js";
import type { ExpenseDetail } from "../../domain/expenses.js";
import { FixedClock } from "../support/fixed-clock.js";
import { InMemoryExpenseRepository, InMemoryStore, type StoredExpense } from "../support/in-memory-repositories.js";

// Approving or rejecting an expense of another person (RF-06, RF-07, D-12,
// D-20, D-33, D-36, D-92): the reason first, then who may, in which state and
// on which version, and a write that only happens if nothing changed since.

const CREATED_AT = new Date("2026-12-09T09:30:00.000Z");
const NOW = "2026-12-09T11:00:00.000Z";

/**
 * Another write lands between the read of the service and its write (D-36):
 * after findDetail answers, another manager decides, the author edits, or the
 * author deletes the expense.
 */
class RacingExpenseRepository extends InMemoryExpenseRepository {
  constructor(
    private readonly racingStore: InMemoryStore,
    private readonly race: "decided" | "edited" | "deleted",
    private readonly otherManagerId: string,
  ) {
    super(racingStore);
  }

  override async findDetail(id: string): Promise<ExpenseDetail | null> {
    const detail = await super.findDetail(id);
    const stored = this.racingStore.expenses.find((e) => e.id === id);
    if (this.race === "decided" && stored) {
      stored.status = "APPROVED";
      stored.updatedAt = new Date("2026-12-09T10:59:00.000Z");
      this.racingStore.addEvent({ expenseId: id, type: "APPROVED", actorId: this.otherManagerId, at: stored.updatedAt });
    } else if (this.race === "edited" && stored) {
      stored.amountCents = 12500;
      stored.updatedAt = new Date("2026-12-09T10:59:00.000Z");
    } else if (this.race === "deleted") {
      this.racingStore.expenses = this.racingStore.expenses.filter((e) => e.id !== id);
      this.racingStore.expenseEvents = this.racingStore.expenseEvents.filter((ev) => ev.expenseId !== id);
    }
    return detail;
  }
}

describe("createDecideExpense", () => {
  let store: InMemoryStore;
  let clock: FixedClock;
  let decideExpense: DecideExpense;
  let marta: Account;
  let ana: Account;
  let luis: Account;
  let expense: StoredExpense;

  const actor = (account: Account) => ({ id: account.id, role: account.role });
  const approve = { kind: "approve" } as const;
  const reject = (reason: string) => ({ kind: "reject", reason }) as const;
  const stored = (id: string) => store.expenses.find((e) => e.id === id);
  const eventsOf = (id: string) => store.expenseEvents.filter((ev) => ev.expenseId === id);

  /** G-07: the stored status is always the result of the last event of the history. */
  const expectStatusMatchesLastEvent = (id: string) => {
    const events = [...eventsOf(id)].sort((a, b) => a.at.getTime() - b.at.getTime());
    const last = events.at(-1)!.type;
    const expected = last === "APPROVED" ? "APPROVED" : last === "REJECTED" ? "REJECTED" : "PENDING";
    expect(stored(id)!.status).toBe(expected);
  };

  beforeEach(() => {
    store = new InMemoryStore();
    store.installation = { startMonth: "2026-12" };
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    ana = store.addAccount({ name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    luis = store.addAccount({ name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    expense = store.addExpense({ authorId: marta.id, createdAt: CREATED_AT });
    clock = new FixedClock(NOW);
    decideExpense = createDecideExpense({ expenses: new InMemoryExpenseRepository(store), clock });
  });

  describe("Aprobar", () => {
    it("Ana aprueba el gasto de Marta: Aprobado, updatedAt del reloj, datos sin cambiar y el evento APPROVED al final", async () => {
      const result = await decideExpense({ actor: actor(ana), id: expense.id, decision: approve, seenUpdatedAt: CREATED_AT });

      expect(result).toEqual({
        kind: "ok",
        expense: {
          id: expense.id,
          date: "2026-12-05",
          amountCents: 1250,
          category: "MEALS_ALLOWANCE",
          concept: "Comida en Zaragoza",
          period: "2026-12",
          status: "APPROVED",
          author: { id: marta.id, name: "Marta Ruiz" },
          createdAt: CREATED_AT,
          updatedAt: new Date(NOW),
          history: [
            { type: "CREATED", actor: { id: marta.id, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
            { type: "APPROVED", actor: { id: ana.id, name: "Ana Pons" }, at: new Date(NOW), reason: null },
          ],
        },
      });
      expect(stored(expense.id)).toMatchObject({ status: "APPROVED", updatedAt: new Date(NOW) });
      expectStatusMatchesLastEvent(expense.id);
    });
  });

  describe("Rechazar", () => {
    it("Ana rechaza el gasto de Marta: Rechazado y el evento REJECTED con el motivo recortado", async () => {
      const result = await decideExpense({
        actor: actor(ana),
        id: expense.id,
        decision: reject("  Falta el ticket  "),
        seenUpdatedAt: CREATED_AT,
      });

      expect(result.kind).toBe("ok");
      if (result.kind !== "ok") return;
      expect(result.expense.status).toBe("REJECTED");
      expect(result.expense.updatedAt).toEqual(new Date(NOW));
      expect(result.expense.history.at(-1)).toEqual({
        type: "REJECTED",
        actor: { id: ana.id, name: "Ana Pons" },
        at: new Date(NOW),
        reason: "Falta el ticket",
      });
      expectStatusMatchesLastEvent(expense.id);
    });
  });

  describe("Motivo, antes que el gasto", () => {
    it.each([
      ["vacío", "", "REQUIRED"],
      ["solo con espacios", "   ", "REQUIRED"],
      ["de 501 caracteres", "a".repeat(501), "REASON_LENGTH"],
    ])("un motivo %s es invalid", async (_name, reason, code) => {
      const result = await decideExpense({ actor: actor(ana), id: expense.id, decision: reject(reason), seenUpdatedAt: CREATED_AT });
      expect(result).toEqual({ kind: "invalid", violations: [{ field: "reason", code }] });
      expect(stored(expense.id)!.status).toBe("PENDING");
      expect(eventsOf(expense.id)).toHaveLength(1);
    });

    it("el motivo se comprueba antes de mirar el gasto: propio, inexistente o ya decidido", async () => {
      const own = store.addExpense({ authorId: ana.id, createdAt: CREATED_AT });
      const decided = store.addExpense({ authorId: marta.id, createdAt: CREATED_AT, status: "APPROVED" });
      store.addEvent({ expenseId: decided.id, type: "APPROVED", actorId: luis.id, at: CREATED_AT });
      const invalid = { kind: "invalid", violations: [{ field: "reason", code: "REQUIRED" }] };

      for (const id of [own.id, "6f1c2a7e-0000-4000-8000-000000000000", decided.id]) {
        expect(await decideExpense({ actor: actor(ana), id, decision: reject(""), seenUpdatedAt: CREATED_AT })).toEqual(invalid);
      }
    });
  });

  describe("Quién, en qué estado y sobre qué versión", () => {
    it("un miembro: forbidden, sin decidir nada", async () => {
      const other = store.addExpense({ authorId: ana.id, createdAt: CREATED_AT });
      expect(await decideExpense({ actor: actor(marta), id: other.id, decision: approve, seenUpdatedAt: CREATED_AT })).toEqual({
        kind: "forbidden",
      });
      expect(stored(other.id)!.status).toBe("PENDING");
    });

    it("un id que no es de ningún gasto: not-found", async () => {
      const result = await decideExpense({
        actor: actor(ana),
        id: "6f1c2a7e-0000-4000-8000-000000000000",
        decision: approve,
        seenUpdatedAt: CREATED_AT,
      });
      expect(result).toEqual({ kind: "not-found" });
    });

    it("el responsable autor: own-expense, al aprobar y al rechazar", async () => {
      const own = store.addExpense({ authorId: ana.id, createdAt: CREATED_AT });
      expect(await decideExpense({ actor: actor(ana), id: own.id, decision: approve, seenUpdatedAt: CREATED_AT })).toEqual({
        kind: "own-expense",
      });
      expect(
        await decideExpense({ actor: actor(ana), id: own.id, decision: reject("No"), seenUpdatedAt: CREATED_AT }),
      ).toEqual({ kind: "own-expense" });
      expect(eventsOf(own.id)).toHaveLength(1);
    });

    it.each(["APPROVED", "REJECTED"] as const)("un gasto %s: invalid-state, sin eventos nuevos", async (status) => {
      const decided = store.addExpense({ authorId: marta.id, createdAt: CREATED_AT, status });
      store.addEvent({ expenseId: decided.id, type: status, actorId: luis.id, at: CREATED_AT, reason: status === "REJECTED" ? "No" : null });

      expect(await decideExpense({ actor: actor(ana), id: decided.id, decision: approve, seenUpdatedAt: CREATED_AT })).toEqual({
        kind: "invalid-state",
      });
      expect(
        await decideExpense({ actor: actor(ana), id: decided.id, decision: reject("Falta el ticket"), seenUpdatedAt: CREATED_AT }),
      ).toEqual({ kind: "invalid-state" });
      expect(eventsOf(decided.id)).toHaveLength(2);
      expectStatusMatchesLastEvent(decided.id);
    });

    it("con un seenUpdatedAt distinto del gasto: changed, sin decidir nada", async () => {
      for (const seen of [new Date(CREATED_AT.getTime() - 1), new Date(CREATED_AT.getTime() + 1)]) {
        expect(await decideExpense({ actor: actor(ana), id: expense.id, decision: approve, seenUpdatedAt: seen })).toEqual({
          kind: "changed",
        });
      }
      expect(stored(expense.id)!.status).toBe("PENDING");
      expect(eventsOf(expense.id)).toHaveLength(1);
    });

    it("un gasto ya decidido con otra versión: invalid-state antes que changed", async () => {
      const later = new Date("2026-12-09T10:30:00.000Z");
      const decided = store.addExpense({ authorId: marta.id, createdAt: CREATED_AT, status: "APPROVED", updatedAt: later });
      store.addEvent({ expenseId: decided.id, type: "APPROVED", actorId: luis.id, at: later });

      expect(
        await decideExpense({ actor: actor(ana), id: decided.id, decision: reject("Falta el ticket"), seenUpdatedAt: CREATED_AT }),
      ).toEqual({ kind: "invalid-state" });
    });
  });

  describe("Otra escritura llega entre la lectura y la escritura (D-36, D-91)", () => {
    const racing = (race: "decided" | "edited" | "deleted") =>
      createDecideExpense({ expenses: new RacingExpenseRepository(store, race, luis.id), clock });

    it("otro responsable decidió antes: invalid-state, con un único evento de decisión", async () => {
      const result = await racing("decided")({ actor: actor(ana), id: expense.id, decision: reject("No"), seenUpdatedAt: CREATED_AT });
      expect(result).toEqual({ kind: "invalid-state" });
      expect(eventsOf(expense.id).map((ev) => ev.type)).toEqual(["CREATED", "APPROVED"]);
      expectStatusMatchesLastEvent(expense.id);
    });

    it("la autora editó antes: changed, sin decidir nada", async () => {
      const result = await racing("edited")({ actor: actor(ana), id: expense.id, decision: approve, seenUpdatedAt: CREATED_AT });
      expect(result).toEqual({ kind: "changed" });
      expect(stored(expense.id)).toMatchObject({ status: "PENDING", amountCents: 12500 });
      expect(eventsOf(expense.id)).toHaveLength(1);
      expectStatusMatchesLastEvent(expense.id);
    });

    it("la autora lo borró antes: not-found, sin eventos", async () => {
      const result = await racing("deleted")({ actor: actor(ana), id: expense.id, decision: approve, seenUpdatedAt: CREATED_AT });
      expect(result).toEqual({ kind: "not-found" });
      expect(stored(expense.id)).toBeUndefined();
      expect(eventsOf(expense.id)).toHaveLength(0);
    });
  });
});
