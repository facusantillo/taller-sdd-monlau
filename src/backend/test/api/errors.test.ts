import request from "supertest";
import { describe, expect, it } from "vitest";
import type { CheckHealth } from "../../application/check-health.js";
import { createApp } from "../../api/app.js";
import { healthy, spyLogger } from "./support.js";

const errorBody = (code: string) => ({ error: { code, message: expect.any(String), details: [] } });

describe("Formato de error común", () => {
  it("Ruta desconocida: 404 NOT_FOUND con el formato común y mensaje en español", async () => {
    const app = createApp({ checkHealth: healthy, logger: spyLogger() });

    const res = await request(app).get("/api/v1/no-existe");

    expect(res.status).toBe(404);
    expect(res.body).toEqual(errorBody("NOT_FOUND"));
    expect(res.body.error.message).toMatch(/no existe/i);
  });

  it("Método no soportado en una ruta existente: 404 NOT_FOUND", async () => {
    const app = createApp({ checkHealth: healthy, logger: spyLogger() });

    const res = await request(app).post("/api/v1/health");

    expect(res.status).toBe(404);
    expect(res.body).toEqual(errorBody("NOT_FOUND"));
  });

  it("Cuerpo JSON mal formado: 400 VALIDATION_ERROR sin el texto del analizador", async () => {
    const app = createApp({ checkHealth: healthy, logger: spyLogger() });

    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send('{"fecha":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual(errorBody("VALIDATION_ERROR"));
    expect(res.text).not.toMatch(/Unexpected|position|JSON\.parse|SyntaxError/i);
  });
});

describe("Fallos inesperados sin detalles internos", () => {
  const failure = new Error("connection string postgres://usuario:clave@db");
  const throwing: CheckHealth = async () => {
    throw failure;
  };

  it("Error no previsto en una ruta: 500 INTERNAL_ERROR con mensaje genérico, sin el mensaje original ni la traza", async () => {
    const app = createApp({ checkHealth: throwing, logger: spyLogger() });

    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(500);
    expect(res.body).toEqual(errorBody("INTERNAL_ERROR"));
    expect(res.text).not.toContain("postgres://");
    expect(res.text).not.toContain("clave");
    expect(res.text).not.toMatch(/\bat\s+\S+\s+\(/);
  });

  it("El detalle queda en el registro del servidor: mensaje original y traza", async () => {
    const logger = spyLogger();
    const app = createApp({ checkHealth: throwing, logger });

    await request(app).get("/api/v1/health");

    expect(logger.error).toHaveBeenCalledTimes(1);
    const logged = logger.error.mock.calls[0]!.find((arg: unknown) => arg instanceof Error) as Error;
    expect(logged.message).toContain("postgres://usuario:clave@db");
    expect(logged.stack).toBeTruthy();
  });
});

describe("Cabeceras", () => {
  it("no anuncia el framework del servidor", async () => {
    const app = createApp({ checkHealth: healthy, logger: spyLogger() });

    const res = await request(app).get("/api/v1/health");

    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
