import { beforeEach, describe, expect, it } from "vitest";
import { type CountPendingForReview, createCountPendingForReview } from "../../application/count-pending-for-review.js";
import type { Account } from "../../domain/accounts.js";
import { InMemoryExpenseRepository, InMemoryStore } from "../support/in-memory-repositories.js";

// How many PENDING expenses of other people wait for a manager's decision
// (RF-11, D-20, D-99), with in-memory repositories.

describe("createCountPendingForReview", () => {
  let store: InMemoryStore;
  let repository: InMemoryExpenseRepository;
  let countPendingForReview: CountPendingForReview;
  let marta: Account;
  let luis: Account;
  let ana: Account;

  const viewer = (account: Account) => ({ id: account.id, role: account.role });

  beforeEach(() => {
    store = new InMemoryStore();
    store.installation = { startMonth: "2026-11" };
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    luis = store.addAccount({ name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    ana = store.addAccount({ name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    repository = new InMemoryExpenseRepository(store);
    countPendingForReview = createCountPendingForReview({ expenses: repository });
  });

  it("cuenta los Pendientes de otras personas de cualquier periodo", async () => {
    store.addExpense({ authorId: marta.id, period: "2026-11", date: "2026-11-20" });
    store.addExpense({ authorId: marta.id, period: "2026-12" });
    store.addExpense({ authorId: luis.id, period: "2026-12" });

    expect(await countPendingForReview({ viewer: viewer(ana) })).toEqual({ kind: "ok", count: 3 });
  });

  it("no cuenta los propios: otro responsable obtiene otro número con los mismos datos", async () => {
    store.addExpense({ authorId: ana.id });
    store.addExpense({ authorId: ana.id });
    store.addExpense({ authorId: marta.id });

    expect(await countPendingForReview({ viewer: viewer(ana) })).toEqual({ kind: "ok", count: 1 });
    expect(await countPendingForReview({ viewer: viewer(luis) })).toEqual({ kind: "ok", count: 3 });
  });

  it("no cuenta los Aprobados ni los Rechazados", async () => {
    store.addExpense({ authorId: marta.id, status: "PENDING" });
    store.addExpense({ authorId: marta.id, status: "APPROVED" });
    store.addExpense({ authorId: marta.id, status: "REJECTED" });

    expect(await countPendingForReview({ viewer: viewer(ana) })).toEqual({ kind: "ok", count: 1 });
  });

  it("da 0 si los únicos Pendientes son propios", async () => {
    store.addExpense({ authorId: ana.id });

    expect(await countPendingForReview({ viewer: viewer(ana) })).toEqual({ kind: "ok", count: 0 });
  });

  it("un miembro recibe forbidden sin consultar el repositorio", async () => {
    store.addExpense({ authorId: luis.id });
    let asked = false;
    repository.countPendingExcept = async () => {
      asked = true;
      return 0;
    };

    expect(await countPendingForReview({ viewer: viewer(marta) })).toEqual({ kind: "forbidden" });
    expect(asked).toBe(false);
  });
});
