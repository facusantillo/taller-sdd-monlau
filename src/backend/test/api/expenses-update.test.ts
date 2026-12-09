import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import type { StoredExpense } from "../support/in-memory-repositories.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, OTHER_PASSWORD_2, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// PUT /api/v1/expenses/{id} (RF-04, D-11, D-13, D-37, D-85): editing a PENDING
// expense of one's own, its validation, its permissions and the order of its
// errors.

const errorBody = (code: string, details: unknown[] = []) => ({
  error: { code, message: expect.any(String), details },
});

const CREATED_AT = "2026-12-05T09:30:00.000Z";

const edited = { date: "2026-12-05", amountCents: 1520, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza con Luis" };

describe("PUT /api/v1/expenses/{id}", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let martaToken: string;
  let anaToken: string;
  let expense: StoredExpense;

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const put = (id: string, body: unknown, as: string | null = martaToken) => {
    const req = request(harness.app()).put(`/api/v1/expenses/${id}`).send(body as object);
    return as === null ? req : req.set("Cookie", `session=${as}`);
  };
  const detail = (id: string, as: string = martaToken) =>
    request(harness.app()).get(`/api/v1/expenses/${id}`).set("Cookie", `session=${as}`);
  const stored = (id: string) => harness.store.expenses.find((e) => e.id === id);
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
    expense = harness.store.addExpense({
      authorId: marta.id,
      date: "2026-12-05",
      amountCents: 1250,
      category: "MEALS_ALLOWANCE",
      concept: "Comida en Zaragoza",
      createdAt: new Date(CREATED_AT),
    });
  });

  describe("Editar un gasto Pendiente propio", () => {
    it("Marta corrige el importe y el concepto: 200 con la forma completa, y el detalle lo muestra", async () => {
      const res = await put(expense.id, edited);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: expense.id,
        ...edited,
        period: "2026-12",
        status: "PENDING",
        author: { id: marta.id, name: "Marta Ruiz" },
        createdAt: CREATED_AT,
      });
      const after = await detail(expense.id);
      expect(after.body).toMatchObject({ ...edited, period: "2026-12", status: "PENDING", createdAt: CREATED_AT });
    });

    it("La edición no se anota en el historial", async () => {
      await put(expense.id, edited);
      await put(expense.id, { ...edited, concept: "Segunda edición" });

      const after = await detail(expense.id);
      expect(after.body.history).toEqual([
        { type: "CREATED", actor: { id: marta.id, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
      ]);
    });

    it("Autor, periodo y estado los sigue poniendo el sistema", async () => {
      const res = await put(expense.id, { ...edited, authorId: luis.id, period: "2026-10", status: "APPROVED" });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ author: { id: marta.id, name: "Marta Ruiz" }, period: "2026-12", status: "PENDING" });
    });

    it("Concepto sin espacios sobrantes al editar", async () => {
      const res = await put(expense.id, { ...edited, concept: "  Taxi al aeropuerto  " });

      expect(res.status).toBe(200);
      expect(res.body.concept).toBe("Taxi al aeropuerto");
    });

    it("Un responsable edita su propio gasto", async () => {
      const own = harness.store.addExpense({ authorId: ana.id });

      const res = await put(own.id, edited, anaToken);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: own.id, author: { id: ana.id, name: "Ana Pons" }, status: "PENDING" });
    });

    it("Dos ediciones seguidas, queda la última", async () => {
      const taxi = harness.store.addExpense({ authorId: marta.id, concept: "Taxi" });
      const base = { date: taxi.date, amountCents: taxi.amountCents, category: taxi.category };

      const first = await put(taxi.id, { ...base, concept: "Taxi al aeropuerto" });
      const second = await put(taxi.id, { ...base, concept: "Taxi a la estación" });

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect((await detail(taxi.id)).body.concept).toBe("Taxi a la estación");
    });
  });

  describe("Recalcular el periodo contable al editar", () => {
    it("La fecha pasa a un mes abierto anterior", async () => {
      harness.store.installation = { startMonth: "2026-11" };

      const res = await put(expense.id, { ...edited, date: "2026-11-28" });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ date: "2026-11-28", period: "2026-11" });
    });

    it("La fecha pasa a un mes anterior al de inicio", async () => {
      const res = await put(expense.id, { ...edited, date: "2026-11-20" });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ date: "2026-11-20", period: "2026-12" });
    });

    it("La fecha vuelve a su mes", async () => {
      harness.store.installation = { startMonth: "2026-11" };
      const november = harness.store.addExpense({ authorId: marta.id, date: "2026-11-28", period: "2026-11" });

      const res = await put(november.id, { ...edited, date: "2026-12-02" });

      expect(res.status).toBe(200);
      expect(res.body.period).toBe("2026-12");
    });

    it("Sin cambiar la fecha, el periodo no cambia", async () => {
      const older = harness.store.addExpense({ authorId: marta.id, date: "2026-11-20", period: "2026-12" });

      const res = await put(older.id, { date: "2026-11-20", amountCents: 1250, category: "MEALS_ALLOWANCE", concept: "Otro" });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ date: "2026-11-20", period: "2026-12" });
    });
  });

  describe("Validación de los datos al editar", () => {
    it("Importe de cero al editar: 400 y el gasto como estaba", async () => {
      const res = await put(expense.id, { ...edited, amountCents: 0 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          { field: "amountCents", code: "AMOUNT_NOT_POSITIVE", message: "El importe tiene que ser mayor que cero." },
        ]),
      );
      expect((await detail(expense.id)).body).toMatchObject({ amountCents: 1250, concept: "Comida en Zaragoza" });
    });

    it("Falta un campo al editar: REQUIRED para cada uno, y el gasto no cambia", async () => {
      const res = await put(expense.id, { amountCents: 1520 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          { field: "date", code: "REQUIRED", message: "Indica la fecha del gasto." },
          { field: "category", code: "REQUIRED", message: "Elige una categoría." },
          { field: "concept", code: "REQUIRED", message: "Escribe el concepto." },
        ]),
      );
      expect(stored(expense.id)).toMatchObject({ amountCents: 1250 });
    });

    it("La antigüedad se cuenta desde el día de la edición", async () => {
      const old = harness.store.addExpense({ authorId: marta.id, date: "2026-09-05", createdAt: new Date("2026-12-01T09:00:00Z") });

      const res = await put(old.id, { date: "2026-09-05", amountCents: 999, category: "MEALS_ALLOWANCE", concept: "Comida" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          { field: "date", code: "DATE_TOO_OLD", message: "La fecha no puede tener más de 90 días." },
        ]),
      );
    });

    it("Exactamente 90 días el día de la edición: 200", async () => {
      const res = await put(expense.id, { ...edited, date: "2026-09-10" });

      expect(res.status).toBe(200);
    });

    it("Fecha posterior al día de la edición", async () => {
      const res = await put(expense.id, { ...edited, date: "2026-12-10" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          { field: "date", code: "DATE_IN_FUTURE", message: "La fecha no puede ser posterior a hoy." },
        ]),
      );
    });

    it("Varios datos no válidos a la vez al editar", async () => {
      const res = await put(expense.id, { date: "2026-12-10", amountCents: 0, category: "FUEL", concept: "x".repeat(201) });

      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { field: string; code: string }) => [d.field, d.code])).toEqual([
        ["date", "DATE_IN_FUTURE"],
        ["amountCents", "AMOUNT_NOT_POSITIVE"],
        ["category", "UNKNOWN_CATEGORY"],
        ["concept", "CONCEPT_LENGTH"],
      ]);
    });
  });

  describe("Permisos y estado para editar un gasto", () => {
    it("Sin sesión al editar: 401 y el gasto no cambia", async () => {
      const res = await put(expense.id, edited, null);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
      expect(stored(expense.id)).toMatchObject({ amountCents: 1250 });
    });

    it("Con contraseña temporal al editar: 403 PASSWORD_CHANGE_REQUIRED y el gasto no cambia", async () => {
      const nuevo = await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const own = harness.store.addExpense({ authorId: nuevo.id });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await put(own.id, edited, temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
      expect(stored(own.id)).toMatchObject({ amountCents: 1250 });
    });

    it("Un miembro edita un gasto ajeno: 404 con el mismo cuerpo que uno inexistente (S-03-G2)", async () => {
      const luisExpense = harness.store.addExpense({ authorId: luis.id });

      const foreign = await put(luisExpense.id, edited);
      const missing = await put(randomUUID(), edited);

      expect(foreign.status).toBe(404);
      expect(foreign.body).toEqual({ error: { code: "NOT_FOUND", message: "El gasto no existe.", details: [] } });
      expect(foreign.body).toEqual(missing.body);
      expect(stored(luisExpense.id)).toMatchObject({ amountCents: 1250 });
    });

    it("Un responsable edita un gasto ajeno: 403 NOT_AUTHOR y el gasto no cambia (S-03-G2)", async () => {
      const res = await put(expense.id, edited, anaToken);

      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        error: { code: "NOT_AUTHOR", message: "Solo quien apuntó el gasto puede editarlo.", details: [] },
      });
      expect(stored(expense.id)).toMatchObject({ amountCents: 1250 });
    });

    it("Editar un gasto que no está Pendiente: 409 INVALID_STATE y ninguno cambia (S-03-G2)", async () => {
      const approved = decided(marta.id, "APPROVED");
      const rejected = decided(marta.id, "REJECTED");

      for (const target of [approved, rejected]) {
        const res = await put(target.id, edited);
        expect(res.status).toBe(409);
        expect(res.body).toEqual({
          error: { code: "INVALID_STATE", message: "Solo se puede editar un gasto Pendiente.", details: [] },
        });
        expect(stored(target.id)).toMatchObject({ amountCents: 1250 });
      }
    });

    it.each([randomUUID(), "abc"])("Editar un gasto que no existe o con id mal formado (%s): 404", async (id) => {
      const res = await put(id, edited);

      expect(res.status).toBe(404);
      expect(res.body).toEqual(errorBody("NOT_FOUND"));
    });
  });

  describe("Orden de los errores al editar", () => {
    it("Gasto Aprobado con una fecha de mañana: 409 INVALID_STATE", async () => {
      const approved = decided(marta.id, "APPROVED");

      const res = await put(approved.id, { ...edited, date: "2026-12-10" });

      expect(res.status).toBe(409);
      expect(res.body).toEqual(errorBody("INVALID_STATE"));
    });

    it("Gasto Rechazado con un cuerpo vacío: 400 REQUIRED para los cuatro campos", async () => {
      const rejected = decided(marta.id, "REJECTED");

      const res = await put(rejected.id, {});

      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d: { field: string; code: string }) => [d.field, d.code])).toEqual([
        ["date", "REQUIRED"],
        ["amountCents", "REQUIRED"],
        ["category", "REQUIRED"],
        ["concept", "REQUIRED"],
      ]);
    });

    it("Un responsable con datos que incumplen las reglas sobre un gasto ajeno: 403 NOT_AUTHOR", async () => {
      const res = await put(expense.id, { ...edited, amountCents: 0 }, anaToken);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("NOT_AUTHOR"));
    });

    it("Un miembro con un cuerpo mal formado sobre un gasto ajeno: 400 INVALID", async () => {
      const luisExpense = harness.store.addExpense({ authorId: luis.id });

      const res = await put(luisExpense.id, { ...edited, amountCents: "1250" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          {
            field: "amountCents",
            code: "INVALID",
            message: "El importe debe ser un número entero de céntimos no mayor que 2147483647.",
          },
        ]),
      );
    });
  });
});
