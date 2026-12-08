import request from "supertest";
import { describe, expect, it } from "vitest";
import { healthy, INTERNAL_DETAILS, spyLogger, testApp, unavailable } from "./support.js";

describe("GET /api/v1/health", () => {
  it("Servicio y base de datos disponibles: 200 con { status: ok } y nada más, sin sesión", async () => {
    const app = testApp({ checkHealth: healthy, logger: spyLogger() });

    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("Base de datos caída: 503 DATABASE_UNAVAILABLE con el formato común y sin detalles internos", async () => {
    const app = testApp({ checkHealth: unavailable, logger: spyLogger() });

    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: { code: "DATABASE_UNAVAILABLE", message: expect.any(String), details: [] },
    });
    expect(res.body.error.message.length).toBeGreaterThan(0);
    for (const pattern of INTERNAL_DETAILS) expect(res.text).not.toMatch(pattern);
  });
});
