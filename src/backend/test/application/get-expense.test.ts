import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createGetExpense, type GetExpense } from "../../application/get-expense.js";
import type { Account } from "../../domain/accounts.js";
import type { StoredExpense } from "../support/in-memory-repositories.js";
import { InMemoryExpenseRepository, InMemoryStore } from "../support/in-memory-repositories.js";

// The detail of an expense with its history (RF-09, RF-12, D-78).

describe("createGetExpense", () => {
  let store: InMemoryStore;
  let getExpense: GetExpense;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let expense: StoredExpense;

  const viewer = (account: Account) => ({ id: account.id, role: account.role });
  const CREATED_AT = new Date("2026-12-09T09:30:00Z");
  const REJECTED_AT = new Date("2026-12-09T11:00:00Z");

  beforeEach(() => {
    store = new InMemoryStore();
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    luis = store.addAccount({ name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    ana = store.addAccount({ name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    // The REJECTED event is seeded first in the store, to show the history is sorted by instant.
    expense = store.addExpense({ authorId: marta.id, status: "REJECTED", createdAt: CREATED_AT });
    store.expenseEvents.unshift({
      id: randomUUID(),
      expenseId: expense.id,
      type: "REJECTED",
      actorId: ana.id,
      at: REJECTED_AT,
      reason: "Falta el ticket",
    });
    getExpense = createGetExpense({ expenses: new InMemoryExpenseRepository(store) });
  });

  const expectedDetail = () => ({
    kind: "ok",
    expense: {
      id: expense.id,
      date: expense.date,
      amountCents: expense.amountCents,
      category: expense.category,
      concept: expense.concept,
      period: expense.period,
      status: "REJECTED",
      author: { id: marta.id, name: "Marta Ruiz" },
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      history: [
        { type: "CREATED", actor: { id: marta.id, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
        { type: "REJECTED", actor: { id: ana.id, name: "Ana Pons" }, at: REJECTED_AT, reason: "Falta el ticket" },
      ],
    },
  });

  it("Quien lo apuntó ve su gasto con el historial en orden cronológico", async () => {
    expect(await getExpense({ viewer: viewer(marta), id: expense.id })).toEqual(expectedDetail());
  });

  it("Un responsable ve un gasto ajeno", async () => {
    expect(await getExpense({ viewer: viewer(ana), id: expense.id })).toEqual(expectedDetail());
  });

  it("Un miembro que pide un gasto ajeno: not-found", async () => {
    expect(await getExpense({ viewer: viewer(luis), id: expense.id })).toEqual({ kind: "not-found" });
  });

  it("Gasto que no existe: not-found", async () => {
    expect(await getExpense({ viewer: viewer(ana), id: randomUUID() })).toEqual({ kind: "not-found" });
  });
});
