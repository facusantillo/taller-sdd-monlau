import { afterEach, describe, expect, it, vi } from "vitest";
import { getProfile, login, logout } from "../app/api/client";
import { TEMPORARY_PASSWORD } from "./passwords";

// The only place that calls the API turns every answer into a typed result,
// so the screens never read HTTP codes (D-64).

const PROFILE = { id: "u1", name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: true };

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}
const errorBody = (code: string) => ({ error: { code, message: "mensaje", details: [] } });
const networkError = vi.fn(async () => {
  throw new TypeError("Failed to fetch");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getProfile", () => {
  it("200: ok con el perfil, pidiendo GET /api/v1/me", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, PROFILE));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getProfile()).toEqual({ kind: "ok", profile: PROFILE });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/me", expect.objectContaining({ method: "GET" }));
  });

  it("401: unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    expect(await getProfile()).toEqual({ kind: "unauthenticated" });
  });

  it("500 o fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(500, errorBody("INTERNAL_ERROR"))));
    expect(await getProfile()).toEqual({ kind: "unavailable" });

    vi.stubGlobal("fetch", networkError);
    expect(await getProfile()).toEqual({ kind: "unavailable" });
  });
});

describe("login", () => {
  it("200: ok con el perfil, enviando POST /api/v1/session con el correo y la contraseña en JSON", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, PROFILE));
    vi.stubGlobal("fetch", fetchMock);

    expect(await login({ email: "ana@ejemplo.es", password: TEMPORARY_PASSWORD })).toEqual({
      kind: "ok",
      profile: PROFILE,
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/session");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ email: "ana@ejemplo.es", password: TEMPORARY_PASSWORD });
  });

  it("401: invalid-credentials", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("INVALID_CREDENTIALS"))));

    expect(await login({ email: "a@b.es", password: "x" })).toEqual({ kind: "invalid-credentials" });
  });

  it("400: invalid-credentials (el servidor rechaza los datos)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(400, errorBody("VALIDATION_ERROR"))));

    expect(await login({ email: "a@b.es", password: "x" })).toEqual({ kind: "invalid-credentials" });
  });

  it("429: throttled con los segundos de Retry-After", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(429, errorBody("TOO_MANY_ATTEMPTS"), { "Retry-After": "600" })));

    expect(await login({ email: "a@b.es", password: "x" })).toEqual({ kind: "throttled", retryAfterSeconds: 600 });
  });

  it("429 sin Retry-After legible: throttled con los 15 minutos del bloqueo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(429, errorBody("TOO_MANY_ATTEMPTS"))));

    expect(await login({ email: "a@b.es", password: "x" })).toEqual({ kind: "throttled", retryAfterSeconds: 900 });
  });

  it("503 o fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(503, errorBody("DATABASE_UNAVAILABLE"))));
    expect(await login({ email: "a@b.es", password: "x" })).toEqual({ kind: "unavailable" });

    vi.stubGlobal("fetch", networkError);
    expect(await login({ email: "a@b.es", password: "x" })).toEqual({ kind: "unavailable" });
  });
});

describe("logout", () => {
  it("204: ok, pidiendo DELETE /api/v1/session", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await logout()).toEqual({ kind: "ok" });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/session", expect.objectContaining({ method: "DELETE" }));
  });

  it("401: unauthenticated", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    expect(await logout()).toEqual({ kind: "unauthenticated" });
  });

  it("fallo de red: unavailable", async () => {
    vi.stubGlobal("fetch", networkError);

    expect(await logout()).toEqual({ kind: "unavailable" });
  });
});
