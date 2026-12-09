import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import type { StoredExpense } from "../support/in-memory-repositories.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, OTHER_PASSWORD_2, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// DELETE /api/v1/expenses/{id} (RF-05, D-13, D-34, D-37, D-85): deleting a
// PENDING expense of one's own, with its whole history, and its permissions.

const errorBody = (code: string, details: unknown[] = []) => ({
  error: { code, message: expect.any(String), details },
});

describe("DELETE /api/v1/expenses/{id}", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let martaToken: string;
  let anaToken: string;
  let taxi: StoredExpense;
  let parking: StoredExpense;

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const del = (id: string, as: string | null = martaToken) => {
    const req = request(harness.app()).delete(`/api/v1/expenses/${id}`);
    return as === null ? req : req.set("Cookie", `session=${as}`);
  };
  const get = (path: string, as: string = martaToken) => request(harness.app()).get(path).set("Cookie", `session=${as}`);
  const concepts = (res: request.Response) => (res.body.expenses as { concept: string }[]).map((e) => e.concept);
  const stored = (id: string) => harness.store.expenses.find((e) => e.id === id);
  const eventsOf = (id: string) => harness.store.expenseEvents.filter((ev) => ev.expenseId === id);
  const decided = (authorId: string, status: "APPROVED" | "REJECTED") => {
    const e = harness.store.addExpense({ authorId, status });
    harness.store.addEvent({
      expenseId: e.id,
      type: status,
      actorId: ana.id,
      at: new Date("2026-12-06T10:00:00Z"),
      reason: status === "REJECTED" ? "Falta el ticket" : null,
    });
    return e;
  };

  beforeEach(async () => {
    harness = await authHarness();
    harness.clock.set("2026-12-09T10:00:00Z");
    harness.store.installation = { startMonth: "2026-12" };
    marta = await harness.addAccount("marta@ejemplo.es", CURRENT_PASSWORD, { name: "Marta Ruiz", role: "MEMBER" });
    luis = await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_1, { name: "Luis Gil", role: "MEMBER" });
    ana = await harness.addAccount("ana@ejemplo.es", OTHER_PASSWORD_2, { name: "Ana Pons", role: "MANAGER" });
    martaToken = await loginAs("marta@ejemplo.es", CURRENT_PASSWORD);
    anaToken = await loginAs("ana@ejemplo.es", OTHER_PASSWORD_2);
    taxi = harness.store.addExpense({ authorId: marta.id, concept: "Taxi", period: "2026-12" });
    parking = harness.store.addExpense({ authorId: marta.id, concept: "Parking", period: "2026-12" });
  });

  describe("Borrar un gasto Pendiente propio", () => {
    it("Marta borra un gasto Pendiente: 204 sin cuerpo, y no aparece en ninguna lista ni detalle (S-03-G3)", async () => {
      const res = await del(taxi.id);

      expect(res.status).toBe(204);
      expect(res.text).toBe("");
      expect(concepts(await get("/api/v1/expenses?period=2026-12"))).toEqual(["Parking"]);
      expect(concepts(await get("/api/v1/expenses?period=2026-12&status=PENDING"))).toEqual(["Parking"]);
      expect(concepts(await get("/api/v1/expenses?status=PENDING"))).toEqual(["Parking"]);
      const mine = await get(`/api/v1/expenses/${taxi.id}`);
      const manager = await get(`/api/v1/expenses/${taxi.id}`, anaToken);
      expect(mine.status).toBe(404);
      expect(manager.status).toBe(404);
      expect(eventsOf(taxi.id)).toEqual([]);
      expect(stored(parking.id)).toBeDefined();
    });

    it("Un responsable borra su propio gasto", async () => {
      const own = harness.store.addExpense({ authorId: ana.id, concept: "Suyo", period: "2026-12" });

      const res = await del(own.id, anaToken);

      expect(res.status).toBe(204);
      expect(concepts(await get("/api/v1/expenses?period=2026-12", anaToken))).toEqual([]);
    });

    it("Borrar dos veces el mismo gasto: la segunda, 404", async () => {
      await del(taxi.id);

      const again = await del(taxi.id);

      expect(again.status).toBe(404);
      expect(again.body).toEqual(errorBody("NOT_FOUND"));
    });
  });

  describe("Permisos y estado para borrar un gasto", () => {
    it("Sin sesión al borrar: 401 y el gasto sigue existiendo", async () => {
      const res = await del(taxi.id, null);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
      expect(stored(taxi.id)).toBeDefined();
    });

    it("Con contraseña temporal al borrar: 403 PASSWORD_CHANGE_REQUIRED y el gasto sigue existiendo", async () => {
      const nuevo = await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const own = harness.store.addExpense({ authorId: nuevo.id });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await del(own.id, temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
      expect(stored(own.id)).toBeDefined();
    });

    it("Un miembro borra un gasto ajeno: 404 con el mismo cuerpo que uno inexistente (S-03-G2)", async () => {
      const luisExpense = harness.store.addExpense({ authorId: luis.id });

      const foreign = await del(luisExpense.id);
      const missing = await del(randomUUID());

      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual({ error: { code: "NOT_FOUND", message: "El gasto no existe.", details: [] } });
      expect(foreign.body).toEqual(missing.body);
      expect(stored(luisExpense.id)).toBeDefined();
    });

    it("Un responsable borra un gasto ajeno: 403 NOT_AUTHOR y el gasto sigue existiendo (S-03-G2)", async () => {
      const res = await del(taxi.id, anaToken);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        error: { code: "NOT_AUTHOR", message: "Solo quien apuntó el gasto puede borrarlo.", details: [] },
      });
      expect(stored(taxi.id)).toBeDefined();
    });

    it("Borrar un gasto que no está Pendiente: 409 INVALID_STATE y los dos siguen con su historial (S-03-G2)", async () => {
      const approved = decided(marta.id, "APPROVED");
      const rejected = decided(marta.id, "REJECTED");

      for (const target of [approved, rejected]) {
        const res = await del(target.id);
        expect(res.status).toBe(409);
        expect(res.body).toEqual({
          error: { code: "INVALID_STATE", message: "Solo se puede borrar un gasto Pendiente.", details: [] },
        });
        expect(stored(target.id)).toBeDefined();
        expect(eventsOf(target.id)).toHaveLength(2);
      }
    });

    it.each([randomUUID(), "abc"])("Borrar un gasto que no existe o con id mal formado (%s): 404", async (id) => {
      const res = await del(id);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(errorBody("NOT_FOUND"));
    });
  });
});
