import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import type { StoredExpense } from "../support/in-memory-repositories.js";
import { CURRENT_PASSWORD, OTHER_PASSWORD_1, OTHER_PASSWORD_2, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// POST /api/v1/expenses/{id}/approve and /reject (RF-06, RF-07, RF-12, D-12,
// D-20, D-33, D-36, D-37, D-90, D-93): deciding on an expense of another
// person, its validation, its permissions, the version reviewed and the order
// of its errors.

const errorBody = (code: string, message: string | unknown = expect.any(String), details: unknown[] = []) => ({
  error: { code, message, details },
});

const MESSAGES = {
  forbidden: "Esta operación es solo para responsables.",
  ownApprove: "No puedes aprobar un gasto tuyo.",
  ownReject: "No puedes rechazar un gasto tuyo.",
  stateApprove: "Solo se puede aprobar un gasto Pendiente.",
  stateReject: "Solo se puede rechazar un gasto Pendiente.",
  changed: "El gasto ha cambiado desde que lo revisaste. Vuelve a abrirlo antes de decidir.",
  updatedAtRequired: "Indica el updatedAt del gasto que has revisado.",
  updatedAtInvalid: "updatedAt debe ser un instante ISO 8601.",
  reasonRequired: "Escribe el motivo del rechazo.",
  reasonInvalid: "El motivo debe ser un texto.",
  reasonLength: "El motivo no puede tener más de 500 caracteres.",
};

const CREATED_AT = "2026-12-09T09:30:00.000Z";
const NOW = "2026-12-09T11:00:00.000Z";

describe("POST /api/v1/expenses/{id}/approve y /reject", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let marta: Account;
  let ana: Account;
  let luis: Account;
  let martaToken: string;
  let anaToken: string;
  let luisToken: string;
  let expense: StoredExpense;

  const loginAs = async (email: string, password: string) => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email, password });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  /** as: the session token to send; null sends no cookie at all. */
  const decide = (action: "approve" | "reject", id: string, body: unknown, as: string | null = anaToken) => {
    const req = request(harness.app()).post(`/api/v1/expenses/${id}/${action}`).send(body as object);
    return as === null ? req : req.set("Cookie", `session=${as}`);
  };
  const approve = (id: string, body: unknown, as?: string | null) => decide("approve", id, body, as);
  const reject = (id: string, body: unknown, as?: string | null) => decide("reject", id, body, as);
  const detail = (id: string, as: string = martaToken) =>
    request(harness.app()).get(`/api/v1/expenses/${id}`).set("Cookie", `session=${as}`);
  const stored = (id: string) => harness.store.expenses.find((e) => e.id === id)!;
  const eventsOf = (id: string) => harness.store.expenseEvents.filter((ev) => ev.expenseId === id);
  /** The expense as it is stored now, with its history, to check an error changed nothing. */
  const snapshot = (id: string) => ({ ...stored(id), events: eventsOf(id).map((ev) => ({ ...ev })) });
  const decided = (authorId: string, status: "APPROVED" | "REJECTED") => {
    const e = harness.store.addExpense({ authorId, status, createdAt: new Date(CREATED_AT) });
    harness.store.addEvent({
      expenseId: e.id,
      type: status,
      actorId: luis.id,
      at: new Date("2026-12-09T10:00:00.000Z"),
      reason: status === "REJECTED" ? "Falta el ticket" : null,
    });
    e.updatedAt = new Date("2026-12-09T10:00:00.000Z");
    return e;
  };

  beforeEach(async () => {
    harness = await authHarness();
    harness.clock.set(NOW);
    harness.store.installation = { startMonth: "2026-12" };
    marta = await harness.addAccount("marta@ejemplo.es", CURRENT_PASSWORD, { name: "Marta Ruiz", role: "MEMBER" });
    ana = await harness.addAccount("ana@ejemplo.es", OTHER_PASSWORD_1, { name: "Ana Pons", role: "MANAGER" });
    luis = await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_2, { name: "Luis Gil", role: "MANAGER" });
    martaToken = await loginAs("marta@ejemplo.es", CURRENT_PASSWORD);
    anaToken = await loginAs("ana@ejemplo.es", OTHER_PASSWORD_1);
    luisToken = await loginAs("luis@ejemplo.es", OTHER_PASSWORD_2);
    expense = harness.store.addExpense({
      authorId: marta.id,
      date: "2026-12-05",
      amountCents: 1250,
      category: "MEALS_ALLOWANCE",
      concept: "Comida en Zaragoza",
      createdAt: new Date(CREATED_AT),
    });
  });

  describe("Aprobar un gasto Pendiente de otra persona", () => {
    it("Ana aprueba el gasto de Marta: 200 con el detalle Aprobado y el evento APPROVED", async () => {
      const res = await approve(expense.id, { updatedAt: CREATED_AT });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: expense.id,
        date: "2026-12-05",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Comida en Zaragoza",
        period: "2026-12",
        status: "APPROVED",
        author: { id: marta.id, name: "Marta Ruiz" },
        createdAt: CREATED_AT,
        updatedAt: NOW,
        history: [
          { type: "CREATED", actor: { id: marta.id, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
          { type: "APPROVED", actor: { id: ana.id, name: "Ana Pons" }, at: NOW, reason: null },
        ],
      });
    });

    it("La aprobación queda guardada: el detalle y la lista de Marta la muestran", async () => {
      await approve(expense.id, { updatedAt: CREATED_AT });

      const shown = await detail(expense.id);
      const list = await request(harness.app()).get("/api/v1/expenses?period=2026-12").set("Cookie", `session=${martaToken}`);

      expect(shown.body.status).toBe("APPROVED");
      expect(shown.body.history.at(-1)).toEqual({ type: "APPROVED", actor: { id: ana.id, name: "Ana Pons" }, at: NOW, reason: null });
      expect(list.body.expenses).toEqual([expect.objectContaining({ id: expense.id, status: "APPROVED" })]);
    });

    it("Aprobar no cambia los datos del gasto", async () => {
      const res = await approve(expense.id, { updatedAt: CREATED_AT });

      expect(res.body).toMatchObject({
        date: "2026-12-05",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Comida en Zaragoza",
        period: "2026-12",
      });
    });

    it("Otros campos del cuerpo se ignoran", async () => {
      const res = await approve(expense.id, { updatedAt: CREATED_AT, reason: "Todo correcto", status: "REJECTED" });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("APPROVED");
      expect(res.body.history.at(-1)).toMatchObject({ type: "APPROVED", reason: null });
    });
  });

  describe("Rechazar un gasto Pendiente de otra persona con motivo", () => {
    it("Ana rechaza el gasto de Marta: 200 con el detalle Rechazado y el evento con el motivo", async () => {
      const res = await reject(expense.id, { reason: "Falta el ticket", updatedAt: CREATED_AT });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: expense.id, status: "REJECTED", updatedAt: NOW, createdAt: CREATED_AT });
      expect(res.body.history.at(-1)).toEqual({
        type: "REJECTED",
        actor: { id: ana.id, name: "Ana Pons" },
        at: NOW,
        reason: "Falta el ticket",
      });
    });

    it("El motivo se guarda recortado, también al pedir después el detalle", async () => {
      const res = await reject(expense.id, { reason: "  Falta el ticket  ", updatedAt: CREATED_AT });
      const shown = await detail(expense.id);

      expect(res.body.history.at(-1).reason).toBe("Falta el ticket");
      expect(shown.body.history.at(-1).reason).toBe("Falta el ticket");
    });

    it("Motivo de 500 caracteres", async () => {
      const reason = "a".repeat(500);

      const res = await reject(expense.id, { reason, updatedAt: CREATED_AT });

      expect(res.status).toBe(200);
      expect(res.body.history.at(-1).reason).toBe(reason);
    });
  });

  describe("Validación del cuerpo de una decisión", () => {
    it("Falta updatedAt: 400 REQUIRED al aprobar y al rechazar, sin decidir nada", async () => {
      const before = snapshot(expense.id);

      const approved = await approve(expense.id, {});
      const rejected = await reject(expense.id, { reason: "Falta el ticket" });

      const required = errorBody("VALIDATION_ERROR", expect.any(String), [
        { field: "updatedAt", code: "REQUIRED", message: MESSAGES.updatedAtRequired },
      ]);
      expect(approved.status).toBe(400);
      expect(approved.body).toEqual(required);
      expect(rejected.status).toBe(400);
      expect(rejected.body).toEqual(required);
      expect(snapshot(expense.id)).toEqual(before);
    });

    it.each(["ayer", "2026-12-09", 1765272600000])("updatedAt mal formado (%s): 400 INVALID", async (updatedAt) => {
      const res = await approve(expense.id, { updatedAt });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ field: "updatedAt", code: "INVALID", message: MESSAGES.updatedAtInvalid }]);
    });

    it.each([
      ["sin reason", {}],
      ["con reason vacío", { reason: "" }],
      ["con reason solo con espacios", { reason: "   " }],
    ])("Rechazar %s: 400 REQUIRED en reason y el gasto sigue Pendiente", async (_name, extra) => {
      const res = await reject(expense.id, { ...extra, updatedAt: CREATED_AT });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ field: "reason", code: "REQUIRED", message: MESSAGES.reasonRequired }]);
      expect(stored(expense.id).status).toBe("PENDING");
      expect(eventsOf(expense.id)).toHaveLength(1);
    });

    it("Motivo que no es texto: 400 INVALID en reason", async () => {
      const res = await reject(expense.id, { reason: 42, updatedAt: CREATED_AT });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ field: "reason", code: "INVALID", message: MESSAGES.reasonInvalid }]);
    });

    it("Motivo demasiado largo: 400 REASON_LENGTH", async () => {
      const res = await reject(expense.id, { reason: ` ${"a".repeat(501)} `, updatedAt: CREATED_AT });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ field: "reason", code: "REASON_LENGTH", message: MESSAGES.reasonLength }]);
      expect(stored(expense.id).status).toBe("PENDING");
    });

    it("Varios campos mal a la vez: un detalle para reason y otro para updatedAt", async () => {
      const res = await reject(expense.id, { reason: "", updatedAt: "ayer" });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { field: "reason", code: "REQUIRED", message: MESSAGES.reasonRequired },
        { field: "updatedAt", code: "INVALID", message: MESSAGES.updatedAtInvalid },
      ]);
    });

    it("Cuerpo que no es JSON: 400 VALIDATION_ERROR", async () => {
      const res = await request(harness.app())
        .post(`/api/v1/expenses/${expense.id}/approve`)
        .set("Cookie", `session=${anaToken}`)
        .set("Content-Type", "application/json")
        .send("{ no es json");

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(stored(expense.id).status).toBe("PENDING");
    });
  });

  describe("Permisos para decidir sobre un gasto", () => {
    it("Sin sesión: 401 UNAUTHENTICATED al aprobar y al rechazar", async () => {
      const approved = await approve(expense.id, { updatedAt: CREATED_AT }, null);
      const rejected = await reject(expense.id, { reason: "No", updatedAt: CREATED_AT }, null);

      expect(approved.status).toBe(401);
      expect(approved.body).toEqual(errorBody("UNAUTHENTICATED"));
      expect(rejected.status).toBe(401);
    });

    it("Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED", async () => {
      await harness.addAccount("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1, { role: "MANAGER", mustChangePassword: true });
      const temporary = await loginAs("nuevo@ejemplo.es", TEMPORARY_PASSWORD_1);

      const res = await approve(expense.id, { updatedAt: CREATED_AT }, temporary);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
    });

    it("Un miembro intenta decidir: 403 FORBIDDEN las cuatro veces, sin decidir nada", async () => {
      const luisExpense = harness.store.addExpense({ authorId: luis.id, createdAt: new Date(CREATED_AT) });
      const before = [snapshot(luisExpense.id), snapshot(expense.id)];

      const responses = [
        await approve(luisExpense.id, { updatedAt: CREATED_AT }, martaToken),
        await approve(expense.id, { updatedAt: CREATED_AT }, martaToken),
        await approve(randomUUID(), { updatedAt: CREATED_AT }, martaToken),
        await reject("abc", { reason: "No", updatedAt: CREATED_AT }, martaToken),
      ];

      for (const res of responses) {
        expect(res.status).toBe(403);
        expect(res.body).toEqual(errorBody("FORBIDDEN", MESSAGES.forbidden));
      }
      expect([snapshot(luisExpense.id), snapshot(expense.id)]).toEqual(before);
    });

    it("Un responsable intenta aprobar o rechazar su propio gasto: 403 OWN_EXPENSE (S-04-G1)", async () => {
      const own = harness.store.addExpense({ authorId: ana.id, createdAt: new Date(CREATED_AT) });

      const approved = await approve(own.id, { updatedAt: CREATED_AT });
      const rejected = await reject(own.id, { reason: "No", updatedAt: CREATED_AT });

      expect(approved.status).toBe(403);
      expect(approved.body).toEqual(errorBody("OWN_EXPENSE", MESSAGES.ownApprove));
      expect(rejected.status).toBe(403);
      expect(rejected.body).toEqual(errorBody("OWN_EXPENSE", MESSAGES.ownReject));
      expect(stored(own.id).status).toBe("PENDING");
      expect(eventsOf(own.id).map((ev) => ev.type)).toEqual(["CREATED"]);
    });

    it("Gasto que no existe o id mal formado: 404 NOT_FOUND con el mismo cuerpo", async () => {
      const missing = await approve(randomUUID(), { updatedAt: CREATED_AT });
      const malformed = await approve("abc", { updatedAt: CREATED_AT });

      expect(missing.status).toBe(404);
      expect(missing.body).toEqual(errorBody("NOT_FOUND", "El gasto no existe."));
      expect(malformed.status).toBe(404);
      expect(malformed.body).toEqual(missing.body);
    });
  });

  describe("Solo se decide sobre un gasto Pendiente", () => {
    it("Aprobar un gasto ya Aprobado: 409 INVALID_STATE, sin eventos nuevos", async () => {
      const approved = decided(marta.id, "APPROVED");

      const res = await approve(approved.id, { updatedAt: "2026-12-09T10:00:00.000Z" }, luisToken);

      expect(res.status).toBe(409);
      expect(res.body).toEqual(errorBody("INVALID_STATE", MESSAGES.stateApprove));
      expect(eventsOf(approved.id)).toHaveLength(2);
    });

    it("Rechazar un gasto ya Rechazado o Aprobado: 409 INVALID_STATE y conservan su estado", async () => {
      const rejectedOne = decided(marta.id, "REJECTED");
      const approvedOne = decided(marta.id, "APPROVED");

      for (const e of [rejectedOne, approvedOne]) {
        const res = await reject(e.id, { reason: "Otra vez", updatedAt: "2026-12-09T10:00:00.000Z" });
        expect(res.status).toBe(409);
        expect(res.body).toEqual(errorBody("INVALID_STATE", MESSAGES.stateReject));
      }
      expect(stored(rejectedOne.id).status).toBe("REJECTED");
      expect(stored(approvedOne.id).status).toBe("APPROVED");
    });
  });

  describe("Se decide sobre el gasto que se ha revisado", () => {
    it("Marta edita el gasto mientras Ana lo revisa: 409 EXPENSE_CHANGED, sigue Pendiente con el importe nuevo", async () => {
      const seen = (await detail(expense.id, anaToken)).body.updatedAt;
      harness.clock.set("2026-12-09T10:15:00.000Z");
      const edit = await request(harness.app())
        .put(`/api/v1/expenses/${expense.id}`)
        .set("Cookie", `session=${martaToken}`)
        .send({ date: "2026-12-05", amountCents: 12500, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" });
      expect(edit.status).toBe(200);
      harness.clock.set(NOW);

      const res = await approve(expense.id, { updatedAt: seen });

      expect(seen).toBe(CREATED_AT);
      expect(res.status).toBe(409);
      expect(res.body).toEqual(errorBody("EXPENSE_CHANGED", MESSAGES.changed));
      expect(stored(expense.id)).toMatchObject({ status: "PENDING", amountCents: 12500 });
      expect(eventsOf(expense.id)).toHaveLength(1);
    });

    it("Decidir con la versión actual tras la edición: 200 Rechazado", async () => {
      harness.clock.set("2026-12-09T10:15:00.000Z");
      await request(harness.app())
        .put(`/api/v1/expenses/${expense.id}`)
        .set("Cookie", `session=${martaToken}`)
        .send({ date: "2026-12-05", amountCents: 12500, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" });
      harness.clock.set(NOW);
      const current = (await detail(expense.id, anaToken)).body.updatedAt;

      const res = await reject(expense.id, { reason: "Importe excesivo", updatedAt: current });

      expect(current).toBe("2026-12-09T10:15:00.000Z");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("REJECTED");
    });

    it.each(["2026-12-09T09:29:59.999Z", "2026-12-09T09:30:00.001Z"])(
      "Un updatedAt que no es el del gasto (%s): 409 EXPENSE_CHANGED",
      async (updatedAt) => {
        const res = await approve(expense.id, { updatedAt });

        expect(res.status).toBe(409);
        expect(res.body.error.code).toBe("EXPENSE_CHANGED");
      },
    );

    it("El mismo instante con otra zona horaria es la misma versión", async () => {
      const res = await approve(expense.id, { updatedAt: "2026-12-09T10:30:00.000+01:00" });

      expect(res.status).toBe(200);
    });
  });

  describe("Orden de los errores al decidir", () => {
    it("Miembro con un cuerpo no válido: 403 FORBIDDEN", async () => {
      const luisExpense = harness.store.addExpense({ authorId: luis.id });

      const res = await reject(luisExpense.id, {}, martaToken);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    });

    it("Cuerpo no válido sobre un gasto propio: 400 VALIDATION_ERROR", async () => {
      const own = harness.store.addExpense({ authorId: ana.id, createdAt: new Date(CREATED_AT) });

      const res = await reject(own.id, { updatedAt: CREATED_AT });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("Gasto propio ya decidido: 403 OWN_EXPENSE", async () => {
      const own = harness.store.addExpense({ authorId: ana.id, status: "APPROVED", createdAt: new Date(CREATED_AT) });
      harness.store.addEvent({ expenseId: own.id, type: "APPROVED", actorId: luis.id, at: new Date(CREATED_AT) });

      const res = await approve(own.id, { updatedAt: CREATED_AT });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("OWN_EXPENSE");
    });

    it("Gasto ya decidido con otra versión: 409 INVALID_STATE, no EXPENSE_CHANGED", async () => {
      const seen = (await detail(expense.id, anaToken)).body.updatedAt;
      harness.clock.set("2026-12-09T10:45:00.000Z");
      expect((await approve(expense.id, { updatedAt: seen }, luisToken)).status).toBe(200);
      harness.clock.set(NOW);

      const res = await reject(expense.id, { reason: "Falta el ticket", updatedAt: seen });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("INVALID_STATE");
    });
  });
});
