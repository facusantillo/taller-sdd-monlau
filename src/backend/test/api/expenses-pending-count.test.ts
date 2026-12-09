import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, OTHER_PASSWORD_2, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// GET /api/v1/expenses/pending-count (RF-11, RF-12, D-05, D-20, D-99, D-100):
// how many PENDING expenses of other people wait for a manager's decision,
// never their own (gate S-04-G1, the counter part).

const errorBody = (code: string, message: unknown = expect.any(String)) => ({ error: { code, message, details: [] } });

describe("GET /api/v1/expenses/pending-count", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let martaToken: string;
  let luisToken: string;
  let anaToken: string;

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const count = (as: string | null = anaToken, query = "") => {
    const req = request(harness.app()).get(`/api/v1/expenses/pending-count${query}`);
    return as === null ? req : req.set("Cookie", `session=${as}`);
  };
  const expectCount = async (expected: number, as: string = anaToken, query = "") => {
    const res = await count(as, query);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ count: expected });
  };

  beforeEach(async () => {
    harness = await authHarness();
    harness.clock.set("2026-12-09T11:00:00Z");
    harness.store.installation = { startMonth: "2026-11" };
    marta = await harness.addAccount("marta@ejemplo.es", CURRENT_PASSWORD, { name: "Marta Ruiz", role: "MEMBER" });
    luis = await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_1, { name: "Luis Gil", role: "MANAGER" });
    ana = await harness.addAccount("ana@ejemplo.es", OTHER_PASSWORD_2, { name: "Ana Pons", role: "MANAGER" });
    martaToken = await loginAs("marta@ejemplo.es", CURRENT_PASSWORD);
    luisToken = await loginAs("luis@ejemplo.es", OTHER_PASSWORD_1);
    anaToken = await loginAs("ana@ejemplo.es", OTHER_PASSWORD_2);
  });

  describe("Cuántos gastos esperan decisión", () => {
    it("Ana tiene tres gastos por decidir, de dos periodos", async () => {
      harness.store.addExpense({ authorId: marta.id, period: "2026-11", date: "2026-11-20" });
      harness.store.addExpense({ authorId: marta.id, period: "2026-12" });
      harness.store.addExpense({ authorId: luis.id, period: "2026-12" });

      await expectCount(3);
    });

    it("Los gastos propios no cuentan: Ana ve 1 y Luis 3 (S-04-G1)", async () => {
      harness.store.addExpense({ authorId: ana.id });
      harness.store.addExpense({ authorId: ana.id });
      harness.store.addExpense({ authorId: marta.id });

      await expectCount(1, anaToken);
      await expectCount(3, luisToken);
    });

    it("Los gastos decididos no cuentan", async () => {
      harness.store.addExpense({ authorId: marta.id, status: "PENDING" });
      harness.store.addExpense({ authorId: marta.id, status: "APPROVED" });
      harness.store.addExpense({ authorId: marta.id, status: "REJECTED" });

      await expectCount(1);
    });

    it("El recuento cambia al decidir", async () => {
      const first = harness.store.addExpense({ authorId: marta.id, createdAt: new Date("2026-12-09T09:30:00Z") });
      harness.store.addExpense({ authorId: marta.id });
      await expectCount(2);

      const approved = await request(harness.app())
        .post(`/api/v1/expenses/${first.id}/approve`)
        .set("Cookie", `session=${anaToken}`)
        .send({ updatedAt: "2026-12-09T09:30:00.000Z" });
      expect(approved.status).toBe(200);

      await expectCount(1);
    });

    it("Nada por decidir: 0", async () => {
      harness.store.addExpense({ authorId: ana.id });

      await expectCount(0);
    });

    it("Los parámetros se ignoran", async () => {
      harness.store.addExpense({ authorId: marta.id, period: "2026-11", date: "2026-11-20" });
      harness.store.addExpense({ authorId: marta.id, period: "2026-12" });

      await expectCount(2, anaToken, "?period=2026-12&authorId=abc");
    });
  });

  describe("Permisos del recuento de gastos por decidir", () => {
    it("Sin sesión: 401 UNAUTHENTICATED", async () => {
      const res = await count(null);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });

    it("Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED", async () => {
      await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { role: "MANAGER", mustChangePassword: true });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await count(temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
    });

    it("Un miembro pide el recuento: 403 FORBIDDEN sin count", async () => {
      harness.store.addExpense({ authorId: luis.id });
      harness.store.addExpense({ authorId: marta.id });

      const res = await count(martaToken);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("FORBIDDEN", "Esta operación es solo para responsables."));
      expect(res.body).not.toHaveProperty("count");
    });
  });
});
