import { beforeEach, describe, expect, it } from "vitest";
import { createListExpenses, type ListExpenses } from "../../application/list-expenses.js";
import type { Account } from "../../domain/accounts.js";
import type { ExpenseListFilter } from "../../domain/expenses.js";
import { InMemoryExpenseRepository, InMemoryStore } from "../support/in-memory-repositories.js";

// The list of one's own expenses (RF-10, D-78) and the team's list for managers (RF-11, D-97), with in-memory repositories.

describe("createListExpenses", () => {
  let store: InMemoryStore;
  let repository: InMemoryExpenseRepository;
  let listExpenses: ListExpenses;
  let marta: Account;
  let luis: Account;
  let ana: Account;

  const viewer = (account: Account) => ({ id: account.id, role: account.role });

  async function conceptsOf(input: Parameters<ListExpenses>[0]): Promise<string[]> {
    const result = await listExpenses(input);
    if (result.kind !== "ok") throw new Error(`se esperaba ok y llegó ${result.kind}`);
    return result.expenses.map((e) => e.concept);
  }

  beforeEach(() => {
    store = new InMemoryStore();
    store.installation = { startMonth: "2026-12" };
    marta = store.addAccount({ name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    luis = store.addAccount({ name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "x", role: "MEMBER" });
    ana = store.addAccount({ name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "x", role: "MANAGER" });
    repository = new InMemoryExpenseRepository(store);
    listExpenses = createListExpenses({ expenses: repository });
  });

  it("Mis gastos de un periodo: solo los de quien pide, de la fecha más reciente a la más antigua", async () => {
    store.addExpense({ authorId: marta.id, date: "2026-12-05", concept: "Cinco" });
    store.addExpense({ authorId: marta.id, date: "2026-12-08", concept: "Ocho" });
    store.addExpense({ authorId: marta.id, date: "2026-11-20", concept: "Noviembre", period: "2026-12" });
    store.addExpense({ authorId: luis.id, date: "2026-12-07", concept: "De Luis" });
    store.addExpense({ authorId: marta.id, date: "2026-11-30", concept: "Otro periodo", period: "2026-11" });

    const result = await listExpenses({ viewer: viewer(marta), scope: "mine", period: "2026-12" });

    expect(result).toEqual({
      kind: "ok",
      expenses: [
        expect.objectContaining({ concept: "Ocho", author: { id: marta.id, name: "Marta Ruiz" }, period: "2026-12" }),
        expect.objectContaining({ concept: "Cinco" }),
        expect.objectContaining({ concept: "Noviembre", date: "2026-11-20" }),
      ],
    });
  });

  it("Mismo día, el último apuntado primero", async () => {
    store.addExpense({ authorId: marta.id, date: "2026-12-05", concept: "Taxi", createdAt: new Date("2026-12-05T08:00:00Z") });
    store.addExpense({ authorId: marta.id, date: "2026-12-05", concept: "Parking", createdAt: new Date("2026-12-05T09:00:00Z") });

    expect(await conceptsOf({ viewer: viewer(marta), scope: "mine", period: "2026-12" })).toEqual(["Parking", "Taxi"]);
  });

  it("Un responsable solo ve los suyos", async () => {
    store.addExpense({ authorId: ana.id, concept: "De Ana" });
    store.addExpense({ authorId: marta.id, concept: "De Marta" });

    expect(await conceptsOf({ viewer: viewer(ana), scope: "mine", period: "2026-12" })).toEqual(["De Ana"]);
  });

  it("Filtrar por estado", async () => {
    store.addExpense({ authorId: marta.id, concept: "Pendiente", status: "PENDING" });
    store.addExpense({ authorId: marta.id, concept: "Aprobado", status: "APPROVED" });
    store.addExpense({ authorId: marta.id, concept: "Rechazado", status: "REJECTED" });

    expect(await conceptsOf({ viewer: viewer(marta), scope: "mine", period: "2026-12", status: "APPROVED" })).toEqual(["Aprobado"]);
  });

  it("Todos mis Pendientes sin periodo, de cualquier periodo", async () => {
    store.addExpense({ authorId: marta.id, concept: "Pendiente nov", period: "2026-11", date: "2026-11-10" });
    store.addExpense({ authorId: marta.id, concept: "Pendiente dic", period: "2026-12", date: "2026-12-02" });
    store.addExpense({ authorId: marta.id, concept: "Aprobado dic", status: "APPROVED" });
    store.addExpense({ authorId: luis.id, concept: "De Luis" });

    expect(await conceptsOf({ viewer: viewer(marta), scope: "mine", status: "PENDING" })).toEqual(["Pendiente dic", "Pendiente nov"]);
  });

  it("Periodo sin gastos", async () => {
    expect(await listExpenses({ viewer: viewer(marta), scope: "mine", period: "2026-10" })).toEqual({ kind: "ok", expenses: [] });
  });

  describe("la lista del equipo (scope all), solo para responsables (D-21, D-97)", () => {
    it("Todos los gastos de un periodo: también los del responsable, en el orden de la lista", async () => {
      store.addExpense({ authorId: marta.id, date: "2026-12-05", concept: "De Marta" });
      store.addExpense({ authorId: luis.id, date: "2026-12-08", concept: "De Luis" });
      store.addExpense({ authorId: ana.id, date: "2026-12-03", concept: "De Ana" });
      store.addExpense({ authorId: marta.id, date: "2026-11-20", concept: "Noviembre", period: "2026-11" });

      const result = await listExpenses({ viewer: viewer(ana), scope: "all", period: "2026-12" });

      expect(result).toEqual({
        kind: "ok",
        expenses: [
          expect.objectContaining({ concept: "De Luis", author: { id: luis.id, name: "Luis Gil" } }),
          expect.objectContaining({ concept: "De Marta", author: { id: marta.id, name: "Marta Ruiz" } }),
          expect.objectContaining({ concept: "De Ana", author: { id: ana.id, name: "Ana Pons" } }),
        ],
      });
    });

    it("Todos los gastos filtrados por estado", async () => {
      store.addExpense({ authorId: marta.id, concept: "Pendiente", status: "PENDING" });
      store.addExpense({ authorId: marta.id, concept: "Aprobado", status: "APPROVED" });
      store.addExpense({ authorId: luis.id, concept: "Rechazado", status: "REJECTED" });

      expect(await conceptsOf({ viewer: viewer(ana), scope: "all", period: "2026-12", status: "REJECTED" })).toEqual(["Rechazado"]);
    });

    it("Todos los Pendientes del equipo sin periodo", async () => {
      store.addExpense({ authorId: marta.id, concept: "Marta nov", period: "2026-11", date: "2026-11-10" });
      store.addExpense({ authorId: marta.id, concept: "Marta aprobado", status: "APPROVED" });
      store.addExpense({ authorId: luis.id, concept: "Luis dic", date: "2026-12-04" });
      store.addExpense({ authorId: ana.id, concept: "Ana dic", date: "2026-12-02" });

      expect(await conceptsOf({ viewer: viewer(ana), scope: "all", status: "PENDING" })).toEqual(["Luis dic", "Ana dic", "Marta nov"]);
    });

    it("Con authorId, solo los de esa persona, también si es el propio responsable", async () => {
      store.addExpense({ authorId: marta.id, concept: "Marta uno", date: "2026-12-05" });
      store.addExpense({ authorId: marta.id, concept: "Marta dos", date: "2026-12-04" });
      store.addExpense({ authorId: luis.id, concept: "De Luis" });
      store.addExpense({ authorId: ana.id, concept: "De Ana" });

      expect(await conceptsOf({ viewer: viewer(ana), scope: "all", authorId: marta.id, period: "2026-12" })).toEqual(["Marta uno", "Marta dos"]);
      expect(await conceptsOf({ viewer: viewer(ana), scope: "all", authorId: ana.id, period: "2026-12" })).toEqual(["De Ana"]);
    });

    it("Pendientes de una persona sin periodo", async () => {
      store.addExpense({ authorId: marta.id, concept: "Marta nov", period: "2026-11", date: "2026-11-10" });
      store.addExpense({ authorId: marta.id, concept: "Marta dic", date: "2026-12-02" });
      store.addExpense({ authorId: luis.id, concept: "Luis dic" });

      expect(await conceptsOf({ viewer: viewer(ana), scope: "all", authorId: marta.id, status: "PENDING" })).toEqual(["Marta dic", "Marta nov"]);
    });

    it("Un authorId que no es de ninguna cuenta da una lista vacía", async () => {
      store.addExpense({ authorId: marta.id, concept: "De Marta" });

      expect(
        await listExpenses({ viewer: viewer(ana), scope: "all", authorId: "00000000-0000-4000-8000-000000000000", period: "2026-12" }),
      ).toEqual({ kind: "ok", expenses: [] });
    });

    describe("un miembro: forbidden sin consultar el repositorio", () => {
      let calls: ExpenseListFilter[];

      beforeEach(() => {
        calls = [];
        const list = repository.list.bind(repository);
        repository.list = async (filter) => {
          calls.push(filter);
          return list(filter);
        };
      });

      it("con scope all", async () => {
        expect(await listExpenses({ viewer: viewer(marta), scope: "all", period: "2026-12" })).toEqual({ kind: "forbidden" });
        expect(calls).toEqual([]);
      });

      it("con scope all y authorId, ajeno o propio", async () => {
        for (const authorId of [luis.id, marta.id]) {
          expect(await listExpenses({ viewer: viewer(marta), scope: "all", authorId, period: "2026-12" })).toEqual({ kind: "forbidden" });
        }
        expect(calls).toEqual([]);
      });
    });
  });
});
