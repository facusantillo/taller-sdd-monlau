import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import { authHarness, sessionCookie } from "./auth-support.js";
import { DEACTIVATED_ACCOUNT_PASSWORD, TEMPORARY_PASSWORD_1 } from "../support/passwords.js";

const PASSWORD = TEMPORARY_PASSWORD_1;
const errorBody = (code: string) => ({ error: { code, message: expect.any(String), details: [] } });

describe("POST /api/v1/session", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let ana: Account;

  beforeEach(async () => {
    harness = await authHarness();
    ana = await harness.addAccount("ana@ejemplo.es", PASSWORD, {
      name: "Ana López",
      role: "MANAGER",
      mustChangePassword: true,
    });
  });

  const login = (body: unknown) => request(harness.app()).post("/api/v1/session").send(body as object);

  describe("Inicio de sesión con correo y contraseña", () => {
    it("Credenciales correctas: 200 con el perfil, sin la contraseña ni su hash, y fija la cookie", async () => {
      const res = await login({ email: "ana@ejemplo.es", password: PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: ana.id,
        name: "Ana López",
        email: "ana@ejemplo.es",
        role: "MANAGER",
        mustChangePassword: true,
      });
      expect(res.text).not.toContain(PASSWORD);
      expect(res.text).not.toContain(ana.passwordHash);
      expect(sessionCookie(res.headers["set-cookie"])).toBeTruthy();
    });

    it("Correo con otras mayúsculas: 200 con el perfil de esa cuenta", async () => {
      const res = await login({ email: " Ana@Ejemplo.ES ", password: PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(ana.id);
    });

    it("Cuerpo incompleto: 400 VALIDATION_ERROR con un detalle para password y sin cookie", async () => {
      const res = await login({ email: "ana@ejemplo.es" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
      expect(res.body.error.details).toEqual([{ field: "password", code: "REQUIRED", message: expect.any(String) }]);
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("campos vacíos o de otro tipo: 400 con un detalle por campo", async () => {
      const res = await login({ email: "", password: 12345 });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([
        { field: "email", code: "REQUIRED", message: expect.any(String) },
        { field: "password", code: "INVALID", message: expect.any(String) },
      ]);
    });

    it("una contraseña de más de 1024 caracteres: 400 sin calcular el hash", async () => {
      const res = await login({ email: "ana@ejemplo.es", password: "x".repeat(1025) });

      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([{ field: "password", code: "INVALID", message: expect.any(String) }]);
    });

    it("un error de validación no cuenta como intento fallido", async () => {
      for (let i = 0; i < 6; i++) await login({ email: "ana@ejemplo.es" });

      expect((await login({ email: "ana@ejemplo.es", password: PASSWORD })).status).toBe(200);
    });
  });

  describe("Credenciales rechazadas sin revelar qué falla", () => {
    it("Contraseña incorrecta, Correo desconocido y Cuenta desactivada: el mismo 401 INVALID_CREDENTIALS, sin cookie", async () => {
      await harness.addAccount("luis@ejemplo.es", DEACTIVATED_ACCOUNT_PASSWORD, { active: false });

      const wrongPassword = await login({ email: "ana@ejemplo.es", password: "otra-contraseña" });
      const unknown = await login({ email: "nadie@ejemplo.es", password: PASSWORD });
      const deactivated = await login({ email: "luis@ejemplo.es", password: DEACTIVATED_ACCOUNT_PASSWORD });

      for (const res of [wrongPassword, unknown, deactivated]) {
        expect(res.status).toBe(401);
        expect(res.body).toEqual(errorBody("INVALID_CREDENTIALS"));
        expect(res.headers["set-cookie"]).toBeUndefined();
      }
      expect(unknown.body).toEqual(wrongPassword.body);
      expect(deactivated.body).toEqual(wrongPassword.body);
    });
  });

  describe("Cookie de sesión protegida", () => {
    it("Atributos de la cookie: HttpOnly, Secure, SameSite=Lax, Path=/ y 30 días", async () => {
      const res = await login({ email: "ana@ejemplo.es", password: PASSWORD });
      const header = (res.headers["set-cookie"] as unknown as string[]).find((h) => h.startsWith("session="))!;

      expect(header).toMatch(/;\s*HttpOnly/i);
      expect(header).toMatch(/;\s*Secure/i);
      expect(header).toMatch(/;\s*SameSite=Lax/i);
      expect(header).toMatch(/;\s*Path=\/(;|$)/);
      expect(header).toMatch(/;\s*Max-Age=2592000/);
    });

    it("El identificador no se guarda en claro y no contiene el correo ni el id de la cuenta", async () => {
      const res = await login({ email: "ana@ejemplo.es", password: PASSWORD });
      const token = sessionCookie(res.headers["set-cookie"])!;

      expect(harness.store.sessions).toHaveLength(1);
      expect(JSON.stringify(harness.store.sessions)).not.toContain(token);
      expect(harness.store.sessions[0]!.tokenHash).toBe(harness.tokens.hash(token));
      expect(token).not.toContain("ana");
      expect(token).not.toContain(ana.id);
    });
  });

  describe("Límite de intentos fallidos", () => {
    it("Sexto intento tras cinco fallos: 429 TOO_MANY_ATTEMPTS con Retry-After ≤ 900, aunque la contraseña sea correcta", async () => {
      for (let i = 0; i < 5; i++) expect((await login({ email: "ana@ejemplo.es", password: "mal" })).status).toBe(401);

      const res = await login({ email: "ana@ejemplo.es", password: PASSWORD });

      expect(res.status).toBe(429);
      expect(res.body).toEqual(errorBody("TOO_MANY_ATTEMPTS"));
      const retryAfter = Number(res.headers["retry-after"]);
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(900);
      expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("El bloqueo termina a los 15 minutos", async () => {
      for (let i = 0; i < 5; i++) await login({ email: "ana@ejemplo.es", password: "mal" });
      harness.clock.advance(15 * 60 * 1000);

      expect((await login({ email: "ana@ejemplo.es", password: PASSWORD })).status).toBe(200);
    });

    it("Un correo que no existe se bloquea igual", async () => {
      for (let i = 0; i < 5; i++) await login({ email: "nadie@ejemplo.es", password: "mal" });

      const res = await login({ email: "nadie@ejemplo.es", password: "mal" });

      expect(res.status).toBe(429);
      expect(res.body).toEqual(errorBody("TOO_MANY_ATTEMPTS"));
    });

    it("Muchos correos desde el mismo origen: tras 20 fallos, 429 también para un correo nuevo con su contraseña", async () => {
      await harness.addAccount("nueva@ejemplo.es", "Clave-Nueva-2026");
      for (let i = 0; i < 20; i++) await login({ email: `persona${i}@ejemplo.es`, password: "mal" });

      const res = await login({ email: "nueva@ejemplo.es", password: "Clave-Nueva-2026" });

      expect(res.status).toBe(429);
      expect(res.headers["retry-after"]).toBeDefined();
    });
  });
});
