import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import type { StoredExpense } from "../support/in-memory-repositories.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, OTHER_PASSWORD_2, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// GET /api/v1/expenses/{id} (RF-09, RF-12, D-79, D-80): the detail of an
// expense with its history.

const errorBody = (code: string, details: unknown[] = []) => ({
  error: { code, message: expect.any(String), details },
});

describe("GET /api/v1/expenses/{id}", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let martaToken: string;
  let expense: StoredExpense;

  const CREATED_AT = "2026-12-09T09:30:00.000Z";

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const detail = (id: string, as: string | null = martaToken) => {
    const req = request(harness.app()).get(`/api/v1/expenses/${id}`);
    return as === null ? req : req.set("Cookie", `session=${as}`);
  };

  beforeEach(async () => {
    harness = await authHarness();
    harness.clock.set("2026-12-09T12:00:00Z");
    harness.store.installation = { startMonth: "2026-12" };
    marta = await harness.addAccount("marta@ejemplo.es", CURRENT_PASSWORD, { name: "Marta Ruiz", role: "MEMBER" });
    luis = await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_1, { name: "Luis Gil", role: "MEMBER" });
    ana = await harness.addAccount("ana@ejemplo.es", OTHER_PASSWORD_2, { name: "Ana Pons", role: "MANAGER" });
    martaToken = await loginAs("marta@ejemplo.es", CURRENT_PASSWORD);
    expense = harness.store.addExpense({
      authorId: marta.id,
      date: "2026-12-05",
      amountCents: 1250,
      category: "MEALS_ALLOWANCE",
      concept: "Comida en Zaragoza",
      createdAt: new Date(CREATED_AT),
    });
  });

  describe("Detalle de un gasto con su historial", () => {
    it("Quien lo apuntó ve su gasto: 200 con la forma completa y un único evento CREATED", async () => {
      const res = await detail(expense.id);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: expense.id,
        date: "2026-12-05",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Comida en Zaragoza",
        period: "2026-12",
        status: "PENDING",
        author: { id: marta.id, name: "Marta Ruiz" },
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
        history: [{ type: "CREATED", actor: { id: marta.id, name: "Marta Ruiz" }, at: CREATED_AT, reason: null }],
      });
    });

    it("Un responsable ve un gasto ajeno", async () => {
      const anaToken = await loginAs("ana@ejemplo.es", OTHER_PASSWORD_2);

      const res = await detail(expense.id, anaToken);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: expense.id, author: { id: marta.id, name: "Marta Ruiz" }, updatedAt: CREATED_AT });
      expect(res.body.history).toHaveLength(1);
    });

    it("updatedAt tras una edición: el instante de la edición, con el mismo createdAt", async () => {
      harness.clock.set("2026-12-09T10:15:00.000Z");
      const edit = await request(harness.app())
        .put(`/api/v1/expenses/${expense.id}`)
        .set("Cookie", `session=${martaToken}`)
        .send({ date: "2026-12-05", amountCents: 1520, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" });
      expect(edit.status).toBe(200);

      const res = await detail(expense.id);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ createdAt: CREATED_AT, updatedAt: "2026-12-09T10:15:00.000Z" });
    });

    it("updatedAt solo en el detalle: ni la lista, ni el alta, ni la edición lo traen", async () => {
      const as = (req: request.Test) => req.set("Cookie", `session=${martaToken}`);
      const data = { date: "2026-12-05", amountCents: 990, category: "TRAVEL", concept: "Taxi" };

      const list = await as(request(harness.app()).get("/api/v1/expenses?period=2026-12"));
      const created = await as(request(harness.app()).post("/api/v1/expenses")).send(data);
      const edited = await as(request(harness.app()).put(`/api/v1/expenses/${expense.id}`)).send(data);

      expect(list.status).toBe(200);
      expect(list.body.expenses.length).toBeGreaterThan(0);
      for (const item of list.body.expenses) expect(item).not.toHaveProperty("updatedAt");
      expect(created.status).toBe(201);
      expect(created.body).not.toHaveProperty("updatedAt");
      expect(edited.status).toBe(200);
      expect(edited.body).not.toHaveProperty("updatedAt");
    });

    it("Historial en orden cronológico", async () => {
      expense.status = "REJECTED";
      harness.store.addEvent({
        expenseId: expense.id,
        type: "REJECTED",
        actorId: ana.id,
        at: new Date("2026-12-09T11:00:00Z"),
        reason: "Falta el ticket",
      });

      const res = await detail(expense.id);

      expect(res.status).toBe(200);
      expect(res.body.history).toEqual([
        { type: "CREATED", actor: { id: marta.id, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
        { type: "REJECTED", actor: { id: ana.id, name: "Ana Pons" }, at: "2026-12-09T11:00:00.000Z", reason: "Falta el ticket" },
      ]);
    });
  });

  describe("Permisos del detalle de un gasto", () => {
    it("Un miembro pide un gasto ajeno: 404 NOT_FOUND, con el mismo cuerpo que uno inexistente (S-02-G2)", async () => {
      const luisExpense = harness.store.addExpense({ authorId: luis.id });

      const foreign = await detail(luisExpense.id);
      const missing = await detail(randomUUID());

      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual(errorBody("NOT_FOUND"));
      expect(missing.status).toBe(404);
      expect(foreign.body).toEqual(missing.body);
    });

    it.each([randomUUID(), "abc"])("Gasto que no existe o id mal formado (%s): 404 NOT_FOUND", async (id) => {
      const res = await detail(id);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(errorBody("NOT_FOUND"));
    });

    it("Sin sesión: 401 UNAUTHENTICATED", async () => {
      const res = await detail(expense.id, null);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });

    it("Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED", async () => {
      const nuevo = await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const own = harness.store.addExpense({ authorId: nuevo.id });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await detail(own.id, temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
    });
  });
});
