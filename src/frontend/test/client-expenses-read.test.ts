import { afterEach, describe, expect, it, vi } from "vitest";
import { getExpense, listExpenses } from "../app/api/client";

// GET /api/v1/expenses and GET /api/v1/expenses/{id} through the only place
// that calls the API (D-49, D-81).

const EXPENSE = {
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Marta Ruiz" },
  createdAt: "2026-12-09T09:30:00.000Z",
};
const DETAIL = {
  ...EXPENSE,
  history: [{ type: "CREATED", actor: { id: "u1", name: "Marta Ruiz" }, at: "2026-12-09T09:30:00.000Z", reason: null }],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string) => ({ error: { code, message: "mensaje", details: [] } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("listExpenses", () => {
  it("200: ok con los gastos, pidiendo el periodo (sin scope, la URL de «Mis gastos»)", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { expenses: [EXPENSE] }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await listExpenses({ period: "2026-12" })).toEqual({ kind: "ok", expenses: [EXPENSE] });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses?period=2026-12", expect.objectContaining({ method: "GET" }));
  });

  it("con estado, lo añade a la consulta", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { expenses: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await listExpenses({ period: "2026-11", status: "PENDING" });

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses?period=2026-11&status=PENDING", expect.anything());
  });

  it("la lista del equipo: scope=all y status=PENDING sin periodo (D-101)", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { expenses: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await listExpenses({ scope: "all", status: "PENDING" });

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses?status=PENDING&scope=all", expect.anything());
  });

  it("con authorId, lo añade a la consulta después del ámbito", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { expenses: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await listExpenses({ scope: "all", period: "2026-12", status: "APPROVED", authorId: "u1" });

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses?period=2026-12&status=APPROVED&scope=all&authorId=u1", expect.anything());
  });

  it("pasa la señal para poder cancelar la petición", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { expenses: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await listExpenses({ period: "2026-12" }, controller.signal);

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ signal: controller.signal }));
  });

  it("401: unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    expect(await listExpenses({ period: "2026-12" })).toEqual({ kind: "unauthenticated" });
  });

  it.each([
    [403, "FORBIDDEN"],
    [500, "INTERNAL_ERROR"],
    [503, "DATABASE_UNAVAILABLE"],
  ])("%s: unavailable", async (status, code) => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, errorBody(code))));

    expect(await listExpenses({ period: "2026-12" })).toEqual({ kind: "unavailable" });
  });

  it("fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    expect(await listExpenses({ period: "2026-12" })).toEqual({ kind: "unavailable" });
  });
});

describe("getExpense", () => {
  it("200: ok con el detalle, pidiendo su id", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, DETAIL));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getExpense("e1")).toEqual({ kind: "ok", expense: DETAIL });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses/e1", expect.objectContaining({ method: "GET" }));
  });

  it("404: not-found", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(404, errorBody("NOT_FOUND"))));

    expect(await getExpense("e1")).toEqual({ kind: "not-found" });
  });

  it("401: unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    expect(await getExpense("e1")).toEqual({ kind: "unauthenticated" });
  });

  it.each([403, 500])("%s: unavailable", async (status) => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, errorBody("X"))));

    expect(await getExpense("e1")).toEqual({ kind: "unavailable" });
  });

  it("fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    expect(await getExpense("e1")).toEqual({ kind: "unavailable" });
  });
});
