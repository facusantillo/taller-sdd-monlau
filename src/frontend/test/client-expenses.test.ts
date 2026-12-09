import { afterEach, describe, expect, it, vi } from "vitest";
import { registerExpense } from "../app/api/client";

// POST /api/v1/expenses through the only place that calls the API (D-49, D-75).

const DATA = { date: "2026-12-09", amountCents: 1250, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" };
const EXPENSE = {
  id: "e1",
  ...DATA,
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Ana López" },
  createdAt: "2026-12-09T10:00:00.000Z",
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string, details: unknown[] = []) => ({ error: { code, message: "mensaje", details } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("registerExpense", () => {
  it("201: ok con el gasto, enviando el gasto como JSON a POST /api/v1/expenses", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, EXPENSE));
    vi.stubGlobal("fetch", fetchMock);

    expect(await registerExpense(DATA)).toEqual({ kind: "ok", expense: EXPENSE });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/expenses",
      expect.objectContaining({ method: "POST", body: JSON.stringify(DATA) }),
    );
  });

  it("400: invalid con el campo y el código de cada detalle", async () => {
    const details = [
      { field: "date", code: "DATE_IN_FUTURE", message: "m" },
      { field: "amountCents", code: "AMOUNT_NOT_POSITIVE", message: "m" },
    ];
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(400, errorBody("VALIDATION_ERROR", details))));

    expect(await registerExpense(DATA)).toEqual({
      kind: "invalid",
      errors: [
        { field: "date", code: "DATE_IN_FUTURE" },
        { field: "amountCents", code: "AMOUNT_NOT_POSITIVE" },
      ],
    });
  });

  it("400 sin detalles legibles: invalid sin errores", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no es JSON", { status: 400 })));

    expect(await registerExpense(DATA)).toEqual({ kind: "invalid", errors: [] });
  });

  it("401: unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    expect(await registerExpense(DATA)).toEqual({ kind: "unauthenticated" });
  });

  it("403, 5xx o fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(403, errorBody("PASSWORD_CHANGE_REQUIRED"))));
    expect(await registerExpense(DATA)).toEqual({ kind: "unavailable" });

    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(500, errorBody("INTERNAL_ERROR"))));
    expect(await registerExpense(DATA)).toEqual({ kind: "unavailable" });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    expect(await registerExpense(DATA)).toEqual({ kind: "unavailable" });
  });
});
