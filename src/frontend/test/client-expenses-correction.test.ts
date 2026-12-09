import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteExpense, updateExpense } from "../app/api/client";

// PUT and DELETE /api/v1/expenses/{id} through the only place that calls the API (D-49, D-86).

const ID = "3f6c1d2e-8a4b-4c5d-9e6f-7a8b9c0d1e2f";
const DATA = { date: "2026-12-05", amountCents: 1520, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" };
const EXPENSE = {
  id: ID,
  ...DATA,
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Marta Ruiz" },
  createdAt: "2026-12-05T09:30:00.000Z",
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string, details: unknown[] = []) => ({ error: { code, message: "mensaje", details } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("updateExpense", () => {
  it("200: ok con el gasto, enviando los cuatro datos como JSON a PUT /api/v1/expenses/{id}", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, EXPENSE));
    vi.stubGlobal("fetch", fetchMock);

    expect(await updateExpense(ID, DATA)).toEqual({ kind: "ok", expense: EXPENSE });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/expenses/${ID}`,
      expect.objectContaining({ method: "PUT", body: JSON.stringify(DATA) }),
    );
  });

  it("400: invalid con el campo y el código de cada detalle", async () => {
    const details = [{ field: "date", code: "DATE_TOO_OLD", message: "m" }];
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(400, errorBody("VALIDATION_ERROR", details))));

    expect(await updateExpense(ID, DATA)).toEqual({ kind: "invalid", errors: [{ field: "date", code: "DATE_TOO_OLD" }] });
  });

  it.each([
    [409, "INVALID_STATE", { kind: "invalid-state" }],
    [404, "NOT_FOUND", { kind: "not-found" }],
    [401, "UNAUTHENTICATED", { kind: "unauthenticated" }],
    [403, "NOT_AUTHOR", { kind: "unavailable" }],
    [500, "INTERNAL_ERROR", { kind: "unavailable" }],
  ])("%d %s: %j", async (status, code, expected) => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, errorBody(code))));

    expect(await updateExpense(ID, DATA)).toEqual(expected);
  });

  it("sin respuesta: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    expect(await updateExpense(ID, DATA)).toEqual({ kind: "unavailable" });
  });
});

describe("deleteExpense", () => {
  it("204: ok, con DELETE /api/v1/expenses/{id}", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await deleteExpense(ID)).toEqual({ kind: "ok" });
    expect(fetchMock).toHaveBeenCalledWith(`/api/v1/expenses/${ID}`, expect.objectContaining({ method: "DELETE" }));
  });

  it.each([
    [409, "INVALID_STATE", { kind: "invalid-state" }],
    [404, "NOT_FOUND", { kind: "not-found" }],
    [401, "UNAUTHENTICATED", { kind: "unauthenticated" }],
    [403, "NOT_AUTHOR", { kind: "unavailable" }],
    [503, "DATABASE_UNAVAILABLE", { kind: "unavailable" }],
  ])("%d %s: %j", async (status, code, expected) => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, errorBody(code))));

    expect(await deleteExpense(ID)).toEqual(expected);
  });

  it("sin respuesta: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    expect(await deleteExpense(ID)).toEqual({ kind: "unavailable" });
  });
});
