import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// POST /api/v1/expenses (RF-01 to RF-03), with the clock fixed and the time
// zone of the installation Europe/Madrid.

const errorBody = (code: string, details: unknown[] = []) => ({
  error: { code, message: expect.any(String), details },
});
const fieldError = (field: string, code: string) => ({ field, code, message: expect.any(String) });

const valid = { date: "2026-12-05", amountCents: 1250, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" };

describe("POST /api/v1/expenses", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let token: string;

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const post = (body: unknown, as: string | null = token) => {
    const req = request(harness.app()).post("/api/v1/expenses");
    return (as === null ? req : req.set("Cookie", `session=${as}`)).send(body as object);
  };
  const expectField = async (body: unknown, field: string, code: string) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(errorBody("VALIDATION_ERROR", [fieldError(field, code)]));
  };

  beforeEach(async () => {
    harness = await authHarness();
    harness.clock.set("2026-12-09T10:00:00Z");
    harness.store.installation = { startMonth: "2026-12" };
    marta = await harness.addAccount("marta@ejemplo.es", CURRENT_PASSWORD, { name: "Marta Ruiz", role: "MEMBER" });
    token = await loginAs("marta@ejemplo.es", CURRENT_PASSWORD);
  });

  describe("Apuntar un gasto propio", () => {
    it("Un miembro apunta un gasto: 201 con el gasto completo, Pendiente y con ella como autora", async () => {
      const res = await post(valid);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(String),
        ...valid,
        period: "2026-12",
        status: "PENDING",
        author: { id: marta.id, name: "Marta Ruiz" },
        createdAt: "2026-12-09T10:00:00.000Z",
      });
      expect(harness.store.expenses.map((e) => e.id)).toEqual([res.body.id]);
    });

    it("Un responsable apunta un gasto: 201 con él como autor", async () => {
      const luis = await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_1, { name: "Luis Pérez", role: "MANAGER" });
      const luisToken = await loginAs("luis@ejemplo.es", OTHER_PASSWORD_1);

      const res = await post(valid, luisToken);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: "PENDING", author: { id: luis.id, name: "Luis Pérez" } });
    });

    it("Autor, periodo y estado los pone el sistema", async () => {
      const luis = await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_1, { role: "MANAGER" });

      const res = await post({ ...valid, authorId: luis.id, period: "2026-10", status: "APPROVED" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ author: { id: marta.id }, period: "2026-12", status: "PENDING" });
      expect(harness.store.expenses[0]).toMatchObject({ authorId: marta.id, period: "2026-12", status: "PENDING" });
    });

    it("Concepto sin espacios sobrantes", async () => {
      const res = await post({ ...valid, concept: "  Taxi al aeropuerto  " });

      expect(res.status).toBe(201);
      expect(res.body.concept).toBe("Taxi al aeropuerto");
    });

    it("La creación queda en el historial: un único evento de creación con la autora y el instante", async () => {
      const res = await post(valid);

      expect(harness.store.expenseEvents).toEqual([
        {
          id: expect.any(String),
          expenseId: res.body.id,
          type: "CREATED",
          actorId: marta.id,
          at: new Date("2026-12-09T10:00:00Z"),
          reason: null,
        },
      ]);
    });
  });

  describe("Validación de los datos del gasto", () => {
    it.each([0, -500])("Importe de cero o negativo (%d): AMOUNT_NOT_POSITIVE y no se crea nada", async (amountCents) => {
      await expectField({ ...valid, amountCents }, "amountCents", "AMOUNT_NOT_POSITIVE");
      expect(harness.store.expenses).toEqual([]);
    });

    it.each([12.5, "1250", 2147483648])("Importe que no es un entero de céntimos o es demasiado alto (%j): INVALID", async (amountCents) => {
      await expectField({ ...valid, amountCents }, "amountCents", "INVALID");
    });

    it("Importe máximo aceptado", async () => {
      expect((await post({ ...valid, amountCents: 2147483647 })).status).toBe(201);
    });

    it("Categoría fuera de la lista", async () => {
      await expectField({ ...valid, category: "FUEL" }, "category", "UNKNOWN_CATEGORY");
    });

    it.each(["MEALS_ALLOWANCE", "TRAVEL", "OFFICE_SUPPLIES", "CLIENT_MEALS", "OTHER"])(
      "Las cinco categorías se aceptan: %s",
      async (category) => {
        expect((await post({ ...valid, category })).status).toBe(201);
      },
    );

    it.each(["", "   "])("Concepto vacío o solo con espacios (%j): REQUIRED", async (concept) => {
      await expectField({ ...valid, concept }, "concept", "REQUIRED");
    });

    it("Concepto demasiado largo", async () => {
      await expectField({ ...valid, concept: "a".repeat(201) }, "concept", "CONCEPT_LENGTH");
    });

    it("Concepto de 200 caracteres, también rodeado de espacios", async () => {
      expect((await post({ ...valid, concept: "a".repeat(200) })).status).toBe(201);
      expect((await post({ ...valid, concept: `  ${"a".repeat(200)}  ` })).status).toBe(201);
    });

    it.each(["2026-02-30", "05/12/2026", "2026-12-05T10:00:00Z"])("Fecha con otra forma o que no existe (%j): INVALID", async (date) => {
      await expectField({ ...valid, date }, "date", "INVALID");
    });

    it("Campos que faltan: un REQUIRED para cada uno", async () => {
      const res = await post({});

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          fieldError("date", "REQUIRED"),
          fieldError("amountCents", "REQUIRED"),
          fieldError("category", "REQUIRED"),
          fieldError("concept", "REQUIRED"),
        ]),
      );
    });

    it("Varios datos no válidos a la vez: un detalle por cada campo", async () => {
      const res = await post({ date: "2026-12-10", amountCents: 0, category: "FUEL", concept: "a".repeat(201) });

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [
          fieldError("date", "DATE_IN_FUTURE"),
          fieldError("amountCents", "AMOUNT_NOT_POSITIVE"),
          fieldError("category", "UNKNOWN_CATEGORY"),
          fieldError("concept", "CONCEPT_LENGTH"),
        ]),
      );
      expect(harness.store.expenses).toEqual([]);
    });

    it("los mensajes de los detalles están en español y no repiten el valor enviado", async () => {
      const res = await post({ ...valid, category: "FUEL" });

      expect(res.body.error.details[0].message).toBe("La categoría no está en la lista.");
      expect(JSON.stringify(res.body)).not.toContain("FUEL");
    });
  });

  describe("Fecha del gasto contada desde hoy en la zona de la instalación", () => {
    it("Fecha de hoy", async () => {
      expect((await post({ ...valid, date: "2026-12-09" })).status).toBe(201);
    });

    it("Fecha de mañana", async () => {
      await expectField({ ...valid, date: "2026-12-10" }, "date", "DATE_IN_FUTURE");
    });

    it("Exactamente 90 días", async () => {
      expect((await post({ ...valid, date: "2026-09-10" })).status).toBe(201);
    });

    it("91 días", async () => {
      await expectField({ ...valid, date: "2026-09-09" }, "date", "DATE_TOO_OLD");
    });

    it("Primer día del año en Madrid y último en UTC", async () => {
      harness.clock.set("2026-12-31T23:30:00Z");

      const res = await post({ ...valid, date: "2027-01-01" });

      expect(res.status).toBe(201);
      expect(res.body.period).toBe("2027-01");
    });

    it("Último día del mes en Madrid y primero del siguiente en otra zona", async () => {
      harness.clock.set("2026-12-31T22:30:00Z");

      await expectField({ ...valid, date: "2027-01-01" }, "date", "DATE_IN_FUTURE");
    });
  });

  describe("Permisos para apuntar un gasto", () => {
    it("Sin sesión: 401 UNAUTHENTICATED y no se crea ningún gasto", async () => {
      const res = await post(valid, null);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
      expect(harness.store.expenses).toEqual([]);
    });

    it("Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED y no se crea ningún gasto", async () => {
      await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { role: "MANAGER", mustChangePassword: true });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await post(valid, temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
      expect(harness.store.expenses).toEqual([]);
    });
  });

  describe("Asignación del periodo contable al apuntar", () => {
    it("Fecha anterior al mes de inicio", async () => {
      const res = await post({ ...valid, date: "2026-11-20" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ period: "2026-12", date: "2026-11-20" });
    });

    it("Fecha en el mes de inicio", async () => {
      expect((await post({ ...valid, date: "2026-12-01" })).body.period).toBe("2026-12");
    });

    it("Fecha posterior al mes de inicio", async () => {
      harness.store.installation = { startMonth: "2026-11" };

      expect((await post({ ...valid, date: "2026-12-05" })).body.period).toBe("2026-12");
      expect((await post({ ...valid, date: "2026-11-30" })).body.period).toBe("2026-11");
    });

    it("Fecha del último día del mes anterior al inicio", async () => {
      harness.clock.set("2026-12-01T10:00:00Z");

      const res = await post({ ...valid, date: "2026-11-30" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ period: "2026-12", date: "2026-11-30" });
    });
  });
});
