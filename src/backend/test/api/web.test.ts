import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../api/app.js";
import { healthy, spyLogger } from "./support.js";

const INDEX = '<!doctype html><html lang="es"><body><div id="root"></div></body></html>';
const SCRIPT = 'console.log("app");';

describe("Interfaz servida desde el mismo origen", () => {
  let webDistDir: string;

  beforeAll(() => {
    webDistDir = mkdtempSync(join(tmpdir(), "expense-web-"));
    writeFileSync(join(webDistDir, "index.html"), INDEX);
    mkdirSync(join(webDistDir, "assets"));
    writeFileSync(join(webDistDir, "assets", "app.js"), SCRIPT);
  });

  afterAll(() => {
    rmSync(webDistDir, { recursive: true, force: true });
  });

  const app = () => createApp({ checkHealth: healthy, logger: spyLogger(), webDistDir });

  it("Abrir la aplicación: / responde 200 con la página HTML de la interfaz", async () => {
    const res = await request(app()).get("/");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toBe(INDEX);
  });

  it("Recargar una pantalla de la interfaz: /gastos/nuevo responde la misma página HTML", async () => {
    const res = await request(app()).get("/gastos/nuevo");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/);
    expect(res.text).toBe(INDEX);
  });

  it("Una ruta de la API desconocida no devuelve la interfaz: 404 NOT_FOUND en JSON", async () => {
    const res = await request(app()).get("/api/v1/pantalla");

    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body).toEqual({ error: { code: "NOT_FOUND", message: expect.any(String), details: [] } });
  });

  it("los ficheros de la interfaz se sirven tal cual", async () => {
    const res = await request(app()).get("/assets/app.js");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/javascript/);
    expect(res.text).toBe(SCRIPT);
  });

  it("la API sigue funcionando con la interfaz montada", async () => {
    const res = await request(app()).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("sin webDistDir no se sirve ninguna interfaz", async () => {
    const res = await request(createApp({ checkHealth: healthy, logger: spyLogger() })).get("/");

    expect(res.status).toBe(404);
    expect(res.text).not.toContain('<div id="root">');
  });
});
