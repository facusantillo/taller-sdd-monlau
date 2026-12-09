import { afterEach, describe, expect, it, vi } from "vitest";
import { getPendingCount } from "../app/api/client";

// GET /api/v1/expenses/pending-count through the only place that calls the API (D-49, D-101).

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string) => ({ error: { code, message: "mensaje", details: [] } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getPendingCount", () => {
  it("200: ok con count, pidiendo la ruta del recuento", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { count: 3 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getPendingCount()).toEqual({ kind: "ok", count: 3 });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses/pending-count", expect.objectContaining({ method: "GET" }));
  });

  it("pasa la señal para poder cancelar la petición", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { count: 0 }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await getPendingCount(controller.signal);

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ signal: controller.signal }));
  });

  it("401: unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    expect(await getPendingCount()).toEqual({ kind: "unauthenticated" });
  });

  it.each([
    [403, "FORBIDDEN"],
    [500, "INTERNAL_ERROR"],
    [503, "DATABASE_UNAVAILABLE"],
  ])("%s: unavailable", async (status, code) => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, errorBody(code))));

    expect(await getPendingCount()).toEqual({ kind: "unavailable" });
  });

  it("fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    expect(await getPendingCount()).toEqual({ kind: "unavailable" });
  });
});
