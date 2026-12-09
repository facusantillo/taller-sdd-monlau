import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, OTHER_PASSWORD_2, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// GET /api/v1/expenses (RF-10, RF-11, D-77, D-78, D-97, D-98): the list of
// one's own expenses, and the team's list for managers.

const errorBody = (code: string, details: unknown[] = []) => ({
  error: { code, message: expect.any(String), details },
});
/** A detail of a 400 with its Spanish message (D-77). */
const fieldError = (field: string, code: string, message: string) => ({ field, code, message });

const PERIOD_REQUIRED = fieldError("period", "REQUIRED", "Indica el periodo con la forma AAAA-MM.");
const PERIOD_INVALID = fieldError("period", "INVALID", "El periodo debe ser un mes con la forma AAAA-MM.");
const STATUS_INVALID = fieldError("status", "INVALID", "El estado debe ser PENDING, APPROVED o REJECTED.");
const SCOPE_INVALID = fieldError("scope", "INVALID", "El ámbito debe ser mine o all.");
const AUTHOR_INVALID = fieldError("authorId", "INVALID", "authorId debe ser el id de una persona y no se combina con scope=mine.");
const NO_ACCOUNT = "00000000-0000-4000-8000-000000000000";

describe("GET /api/v1/expenses", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let luis: Account;
  let ana: Account;
  let martaToken: string;
  let anaToken: string;

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const list = (query: string, as: string | null = martaToken) => {
    const req = request(harness.app()).get(`/api/v1/expenses${query}`);
    return as === null ? req : req.set("Cookie", `session=${as}`);
  };
  const conceptsOf = async (query: string, as?: string) => {
    const res = await list(query, as);
    expect(res.status).toBe(200);
    return (res.body.expenses as { concept: string }[]).map((e) => e.concept);
  };
  const expectValidation = async (query: string, details: unknown[]) => {
    const res = await list(query);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(errorBody("VALIDATION_ERROR", details));
  };
  const expectForbidden = async (query: string, as: string) => {
    const res = await list(query, as);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(errorBody("FORBIDDEN"));
    expect(res.body).not.toHaveProperty("expenses");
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
  });

  describe("Lista de mis gastos de un periodo", () => {
    it("Mis gastos de un periodo: 200 con los suyos, en orden y con la forma completa", async () => {
      const cinco = harness.store.addExpense({
        authorId: marta.id,
        date: "2026-12-05",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Cinco",
        createdAt: new Date("2026-12-05T10:00:00Z"),
      });
      harness.store.addExpense({ authorId: marta.id, date: "2026-12-08", concept: "Ocho" });
      harness.store.addExpense({ authorId: marta.id, date: "2026-11-20", concept: "Noviembre", period: "2026-12" });
      harness.store.addExpense({ authorId: luis.id, date: "2026-12-07", concept: "De Luis" });

      const res = await list("?period=2026-12");

      expect(res.status).toBe(200);
      expect(res.body.expenses.map((e: { concept: string }) => e.concept)).toEqual(["Ocho", "Cinco", "Noviembre"]);
      expect(res.body).toEqual({ expenses: expect.any(Array) });
      expect(res.body.expenses[1]).toEqual({
        id: cinco.id,
        date: "2026-12-05",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Cinco",
        period: "2026-12",
        status: "PENDING",
        author: { id: marta.id, name: "Marta Ruiz" },
        createdAt: "2026-12-05T10:00:00.000Z",
      });
    });

    it("Mismo día, el último apuntado primero", async () => {
      harness.store.addExpense({ authorId: marta.id, concept: "Taxi", createdAt: new Date("2026-12-05T08:00:00Z") });
      harness.store.addExpense({ authorId: marta.id, concept: "Parking", createdAt: new Date("2026-12-05T09:00:00Z") });

      expect(await conceptsOf("?period=2026-12")).toEqual(["Parking", "Taxi"]);
    });

    it("Un responsable solo ve los suyos, con y sin scope=mine", async () => {
      harness.store.addExpense({ authorId: ana.id, concept: "De Ana" });
      harness.store.addExpense({ authorId: marta.id, concept: "De Marta" });

      expect(await conceptsOf("?period=2026-12", anaToken)).toEqual(["De Ana"]);
      expect(await conceptsOf("?period=2026-12&scope=mine", anaToken)).toEqual(["De Ana"]);
    });

    it("Filtrar por estado", async () => {
      harness.store.addExpense({ authorId: marta.id, concept: "Pendiente", status: "PENDING" });
      harness.store.addExpense({ authorId: marta.id, concept: "Aprobado", status: "APPROVED" });
      harness.store.addExpense({ authorId: marta.id, concept: "Rechazado", status: "REJECTED" });

      expect(await conceptsOf("?period=2026-12&status=APPROVED")).toEqual(["Aprobado"]);
    });

    it("Todos mis Pendientes sin periodo", async () => {
      harness.store.addExpense({ authorId: marta.id, concept: "Pendiente nov", period: "2026-11", date: "2026-11-10" });
      harness.store.addExpense({ authorId: marta.id, concept: "Pendiente dic", date: "2026-12-02" });
      harness.store.addExpense({ authorId: marta.id, concept: "Aprobado dic", status: "APPROVED" });
      harness.store.addExpense({ authorId: luis.id, concept: "De Luis" });

      expect(await conceptsOf("?status=PENDING")).toEqual(["Pendiente dic", "Pendiente nov"]);
    });

    it("Periodo sin gastos: 200 { expenses: [] }", async () => {
      const res = await list("?period=2026-10");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ expenses: [] });
    });
  });

  describe("Validación de la consulta de la lista", () => {
    it("Falta el periodo", async () => {
      await expectValidation("", [PERIOD_REQUIRED]);
      await expectValidation("?status=APPROVED", [PERIOD_REQUIRED]);
    });

    it.each(["2026-13", "2026-1", "diciembre"])("Periodo mal formado: %s", async (period) => {
      await expectValidation(`?period=${period}`, [PERIOD_INVALID]);
    });

    it("Estado desconocido", async () => {
      await expectValidation("?period=2026-12&status=DRAFT", [STATUS_INVALID]);
    });

    it("Ámbito desconocido", async () => {
      await expectValidation("?period=2026-12&scope=team", [SCOPE_INVALID]);
    });

    it("Un valor repetido no es válido", async () => {
      await expectValidation("?period=2026-12&status=PENDING&status=APPROVED", [STATUS_INVALID]);
    });

    it("Varios campos a la vez, en el orden period, status, scope", async () => {
      await expectValidation("?period=2026-13&status=DRAFT&scope=team", [PERIOD_INVALID, STATUS_INVALID, SCOPE_INVALID]);
    });

    it("authorId que no es un UUID", async () => {
      const res = await list("?period=2026-12&scope=all&authorId=abc", anaToken);

      expect(res.status).toBe(400);
      expect(res.body).toEqual(errorBody("VALIDATION_ERROR", [AUTHOR_INVALID]));
    });

    it("authorId con scope=mine", async () => {
      const res = await list(`?period=2026-12&scope=mine&authorId=${marta.id}`, anaToken);

      expect(res.status).toBe(400);
      expect(res.body).toEqual(errorBody("VALIDATION_ERROR", [AUTHOR_INVALID]));
    });

    it("La forma va antes que el rol: un miembro con authorId=abc recibe 400, no 403", async () => {
      await expectValidation("?period=2026-12&authorId=abc", [AUTHOR_INVALID]);
    });
  });

  describe("Lista de todos los gastos para responsables", () => {
    it("Todos los gastos de un periodo: los del equipo y los suyos, en orden y con su autor", async () => {
      harness.store.addExpense({ authorId: marta.id, date: "2026-12-05", concept: "De Marta" });
      harness.store.addExpense({ authorId: luis.id, date: "2026-12-08", concept: "De Luis" });
      harness.store.addExpense({ authorId: ana.id, date: "2026-12-03", concept: "De Ana" });
      harness.store.addExpense({ authorId: marta.id, date: "2026-11-20", concept: "Noviembre", period: "2026-11" });

      const res = await list("?period=2026-12&scope=all", anaToken);

      expect(res.status).toBe(200);
      expect(res.body.expenses.map((e: { concept: string; author: { name: string } }) => [e.concept, e.author.name])).toEqual([
        ["De Luis", "Luis Gil"],
        ["De Marta", "Marta Ruiz"],
        ["De Ana", "Ana Pons"],
      ]);
    });

    it("Todos los gastos filtrados por estado", async () => {
      harness.store.addExpense({ authorId: marta.id, concept: "Pendiente", status: "PENDING" });
      harness.store.addExpense({ authorId: marta.id, concept: "Aprobado", status: "APPROVED" });
      harness.store.addExpense({ authorId: luis.id, concept: "Rechazado", status: "REJECTED" });

      expect(await conceptsOf("?period=2026-12&scope=all&status=REJECTED", anaToken)).toEqual(["Rechazado"]);
    });

    it("Todos los Pendientes del equipo sin periodo, también los del responsable", async () => {
      harness.store.addExpense({ authorId: marta.id, concept: "Marta nov", period: "2026-11", date: "2026-11-10" });
      harness.store.addExpense({ authorId: marta.id, concept: "Marta aprobado", status: "APPROVED" });
      harness.store.addExpense({ authorId: luis.id, concept: "Luis dic", date: "2026-12-04" });
      harness.store.addExpense({ authorId: ana.id, concept: "Ana dic", date: "2026-12-02" });

      expect(await conceptsOf("?status=PENDING&scope=all", anaToken)).toEqual(["Luis dic", "Ana dic", "Marta nov"]);
    });

    it("Periodo sin gastos en el equipo: 200 { expenses: [] }", async () => {
      const res = await list("?period=2026-10&scope=all", anaToken);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ expenses: [] });
    });
  });

  describe("Filtrar la lista del equipo por persona", () => {
    beforeEach(() => {
      harness.store.addExpense({ authorId: marta.id, concept: "Marta uno", date: "2026-12-05" });
      harness.store.addExpense({ authorId: marta.id, concept: "Marta dos", date: "2026-12-04" });
      harness.store.addExpense({ authorId: luis.id, concept: "De Luis" });
      harness.store.addExpense({ authorId: ana.id, concept: "De Ana" });
    });

    it("Los gastos de Marta", async () => {
      expect(await conceptsOf(`?period=2026-12&scope=all&authorId=${marta.id}`, anaToken)).toEqual(["Marta uno", "Marta dos"]);
    });

    it("authorId sin scope: lo mismo que con scope=all", async () => {
      expect(await conceptsOf(`?period=2026-12&authorId=${marta.id}`, anaToken)).toEqual(["Marta uno", "Marta dos"]);
    });

    it("Un responsable se filtra a sí mismo", async () => {
      expect(await conceptsOf(`?period=2026-12&scope=all&authorId=${ana.id}`, anaToken)).toEqual(["De Ana"]);
    });

    it("Pendientes de una persona sin periodo", async () => {
      harness.store.addExpense({ authorId: marta.id, concept: "Marta nov", period: "2026-11", date: "2026-11-10" });

      expect(await conceptsOf(`?status=PENDING&authorId=${marta.id}`, anaToken)).toEqual(["Marta uno", "Marta dos", "Marta nov"]);
    });

    it("authorId que no es de ninguna cuenta: 200 { expenses: [] }", async () => {
      const res = await list(`?period=2026-12&scope=all&authorId=${NO_ACCOUNT}`, anaToken);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ expenses: [] });
    });
  });

  describe("Permisos de la lista propia y la del equipo", () => {
    it("Sin sesión: 401 UNAUTHENTICATED", async () => {
      const res = await list("?period=2026-12", null);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });

    it("Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED", async () => {
      await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { role: "MANAGER", mustChangePassword: true });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await list("?period=2026-12", temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
    });

    it("Un miembro pide todos los gastos: 403 FORBIDDEN (S-02-G2)", async () => {
      harness.store.addExpense({ authorId: luis.id, concept: "De Luis" });
      await expectForbidden("?period=2026-12&scope=all", martaToken);
    });

    it("Un miembro pide los gastos de otra persona, o los suyos con authorId: 403 FORBIDDEN", async () => {
      harness.store.addExpense({ authorId: luis.id, concept: "De Luis" });
      harness.store.addExpense({ authorId: marta.id, concept: "De Marta" });
      await expectForbidden(`?period=2026-12&authorId=${luis.id}`, martaToken);
      await expectForbidden(`?period=2026-12&authorId=${marta.id}`, martaToken);
    });

    it("Un responsable pide todos los gastos: 200 con la lista del equipo, y con authorId solo los de esa persona", async () => {
      harness.store.addExpense({ authorId: luis.id, concept: "De Luis" });
      harness.store.addExpense({ authorId: marta.id, concept: "De Marta" });

      expect(await conceptsOf("?period=2026-12&scope=all", anaToken)).toEqual(expect.arrayContaining(["De Luis", "De Marta"]));
      expect(await conceptsOf(`?period=2026-12&authorId=${marta.id}`, anaToken)).toEqual(["De Marta"]);
    });
  });
});
