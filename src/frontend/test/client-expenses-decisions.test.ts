import { afterEach, describe, expect, it, vi } from "vitest";
import { approveExpense, getExpense, rejectExpense } from "../app/api/client";

// POST /api/v1/expenses/{id}/approve and /reject through the only place that calls the API (D-49, D-94).

const ID = "3f6c1d2e-8a4b-4c5d-9e6f-7a8b9c0d1e2f";
const UPDATED_AT = "2026-12-09T09:30:00.000Z";
const DETAIL = {
  id: ID,
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "APPROVED",
  author: { id: "u1", name: "Marta Ruiz" },
  createdAt: UPDATED_AT,
  updatedAt: "2026-12-09T11:00:00.000Z",
  history: [
    { type: "CREATED", actor: { id: "u1", name: "Marta Ruiz" }, at: UPDATED_AT, reason: null },
    { type: "APPROVED", actor: { id: "u2", name: "Ana Pons" }, at: "2026-12-09T11:00:00.000Z", reason: null },
  ],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string, details: unknown[] = []) => ({ error: { code, message: "mensaje", details } });

afterEach(() => {
  vi.unstubAllGlobals();
});

const decisions = [
  ["approveExpense", () => approveExpense(ID, UPDATED_AT)],
  ["rejectExpense", () => rejectExpense(ID, { reason: "Falta el ticket", updatedAt: UPDATED_AT })],
] as const;

describe("approveExpense", () => {
  it("200: ok con el detalle, enviando { updatedAt } a POST /api/v1/expenses/{id}/approve", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, DETAIL));
    vi.stubGlobal("fetch", fetchMock);

    expect(await approveExpense(ID, UPDATED_AT)).toEqual({ kind: "ok", expense: DETAIL });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/expenses/${ID}/approve`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ updatedAt: UPDATED_AT }) }),
    );
  });
});

describe("rejectExpense", () => {
  it("200: ok con el detalle, enviando { reason, updatedAt } a POST /api/v1/expenses/{id}/reject", async () => {
    const rejected = { ...DETAIL, status: "REJECTED" };
    const fetchMock = vi.fn(async () => jsonResponse(200, rejected));
    vi.stubGlobal("fetch", fetchMock);

    expect(await rejectExpense(ID, { reason: "Falta el ticket", updatedAt: UPDATED_AT })).toEqual({ kind: "ok", expense: rejected });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/expenses/${ID}/reject`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ reason: "Falta el ticket", updatedAt: UPDATED_AT }) }),
    );
  });
});

describe.each(decisions)("%s: cada respuesta de la API", (_name, call) => {
  it("400: invalid con el campo y el código de cada detalle", async () => {
    const details = [{ field: "reason", code: "REASON_LENGTH", message: "m" }];
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(400, errorBody("VALIDATION_ERROR", details))));

    expect(await call()).toEqual({ kind: "invalid", errors: [{ field: "reason", code: "REASON_LENGTH" }] });
  });

  it.each([
    [409, "INVALID_STATE", { kind: "invalid-state" }],
    [409, "EXPENSE_CHANGED", { kind: "changed" }],
    [404, "NOT_FOUND", { kind: "not-found" }],
    [401, "UNAUTHENTICATED", { kind: "unauthenticated" }],
    [403, "OWN_EXPENSE", { kind: "unavailable" }],
    [403, "FORBIDDEN", { kind: "unavailable" }],
    [500, "INTERNAL_ERROR", { kind: "unavailable" }],
    [503, "DATABASE_UNAVAILABLE", { kind: "unavailable" }],
  ])("%d %s: %j", async (status, code, expected) => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, errorBody(code))));

    expect(await call()).toEqual(expected);
  });

  it("409 con un cuerpo que no se puede leer: invalid-state", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no es json", { status: 409 })));

    expect(await call()).toEqual({ kind: "invalid-state" });
  });

  it("sin respuesta: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    expect(await call()).toEqual({ kind: "unavailable" });
  });
});

describe("getExpense", () => {
  it("el detalle trae updatedAt", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(200, DETAIL)));

    const result = await getExpense(ID);

    expect(result.kind === "ok" && result.expense.updatedAt).toBe("2026-12-09T11:00:00.000Z");
  });
});
