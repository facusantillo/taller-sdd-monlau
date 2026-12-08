import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { requireSession } from "../../api/require-session.js";
import type { Account } from "../../domain/accounts.js";
import { MINUTE } from "../support/fixed-clock.js";
import {
  CURRENT_PASSWORD,
  NEW_PASSWORD,
  NO_COMPOSITION_PASSWORD,
  OTHER_PASSWORD_1,
  SHORT_PASSWORD,
  TEMPORARY_PASSWORD_1,
  WRONG_PASSWORD,
} from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

const errorBody = (code: string, details: unknown[] = []) => ({
  error: { code, message: expect.any(String), details },
});
const fieldError = (field: string, code: string) => ({ field, code, message: expect.any(String) });

describe("PUT /api/v1/me/password", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let ana: Account;

  beforeEach(async () => {
    harness = await authHarness();
    ana = await harness.addAccount("ana@ejemplo.es", CURRENT_PASSWORD, { name: "Ana López", role: "MANAGER" });
  });

  const stored = () => harness.store.accounts.find((a) => a.id === ana.id)!;
  const login = (email: string, password: string) =>
    request(harness.app()).post("/api/v1/session").send({ email, password });
  const loginAs = async (email: string, password: string) => {
    const res = await login(email, password);
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  const me = (token: string) => request(harness.app()).get("/api/v1/me").set("Cookie", `session=${token}`);
  const change = (token: string | undefined, body: unknown) => {
    const req = request(harness.app()).put("/api/v1/me/password");
    return (token === undefined ? req : req.set("Cookie", `session=${token}`)).send(body as object);
  };
  const changeOwn = (token: string, currentPassword: string, newPassword: string) =>
    change(token, { currentPassword, newPassword });

  describe("Cambio de la propia contraseña", () => {
    it("Cambio voluntario: 204, después entra con la nueva y la antigua da 401 INVALID_CREDENTIALS", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      const res = await changeOwn(token, CURRENT_PASSWORD, NEW_PASSWORD);

      expect(res.status).toBe(204);
      expect(res.text).toBe("");
      expect((await login("ana@ejemplo.es", NEW_PASSWORD)).status).toBe(200);
      const old = await login("ana@ejemplo.es", CURRENT_PASSWORD);
      expect(old.status).toBe(401);
      expect(old.body).toEqual(errorBody("INVALID_CREDENTIALS"));
    });

    it("Cambio de la contraseña temporal: 204 y GET /me con la misma sesión da mustChangePassword false", async () => {
      const luis = await harness.addAccount("luis@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const token = await loginAs(luis.email, TEMPORARY_PASSWORD_1);

      const res = await changeOwn(token, TEMPORARY_PASSWORD_1, NEW_PASSWORD);

      expect(res.status).toBe(204);
      const profile = await me(token);
      expect(profile.status).toBe(200);
      expect(profile.body.mustChangePassword).toBe(false);
    });

    it("la respuesta 204 renueva la cookie de la sesión actual", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      const res = await changeOwn(token, CURRENT_PASSWORD, NEW_PASSWORD);

      const header = (res.headers["set-cookie"] as unknown as string[]).find((h) => h.startsWith("session="))!;
      expect(sessionCookie(header)).toBe(token);
      expect(header).toMatch(/;\s*Max-Age=2592000/);
    });

    it("Contraseña actual incorrecta: 403 INVALID_CURRENT_PASSWORD, la contraseña no cambia y no se cierra ninguna sesión", async () => {
      const desktop = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      const mobile = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      const res = await changeOwn(desktop, WRONG_PASSWORD, NEW_PASSWORD);

      expect(res.status).toBe(403);
      expect(res.body).toEqual(errorBody("INVALID_CURRENT_PASSWORD"));
      expect((await login("ana@ejemplo.es", CURRENT_PASSWORD)).status).toBe(200);
      expect((await me(mobile)).status).toBe(200);
    });

    it("Sin sesión: 401 UNAUTHENTICATED y no cambia ninguna contraseña", async () => {
      const before = stored().passwordHash;

      const res = await change(undefined, { currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD });

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
      expect(stored().passwordHash).toBe(before);
    });
  });

  describe("Política de la nueva contraseña", () => {
    it("Nueva demasiado corta: 400 VALIDATION_ERROR con TOO_SHORT en newPassword y la contraseña no cambia", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      const res = await changeOwn(token, CURRENT_PASSWORD, SHORT_PASSWORD);

      expect(res.status).toBe(400);
      expect(res.body).toEqual(errorBody("VALIDATION_ERROR", [fieldError("newPassword", "TOO_SHORT")]));
      expect((await login("ana@ejemplo.es", CURRENT_PASSWORD)).status).toBe(200);
    });

    it("Sin reglas de composición: una nueva de solo minúsculas da 204", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      expect((await changeOwn(token, CURRENT_PASSWORD, NO_COMPOSITION_PASSWORD)).status).toBe(204);
    });

    it("Nueva igual a la actual: 400 con SAME_AS_CURRENT y la contraseña sigue siendo temporal", async () => {
      const luis = await harness.addAccount("luis@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const token = await loginAs(luis.email, TEMPORARY_PASSWORD_1);

      const res = await changeOwn(token, TEMPORARY_PASSWORD_1, TEMPORARY_PASSWORD_1);

      expect(res.status).toBe(400);
      expect(res.body).toEqual(errorBody("VALIDATION_ERROR", [fieldError("newPassword", "SAME_AS_CURRENT")]));
      expect((await me(token)).body.mustChangePassword).toBe(true);
    });

    it("Campos que faltan: 400 con REQUIRED para currentPassword y para newPassword", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      const res = await change(token, {});

      expect(res.status).toBe(400);
      expect(res.body).toEqual(
        errorBody("VALIDATION_ERROR", [fieldError("currentPassword", "REQUIRED"), fieldError("newPassword", "REQUIRED")]),
      );
    });

    it("una nueva de más de 1024 caracteres o de otro tipo: 400 INVALID", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      const long = await changeOwn(token, CURRENT_PASSWORD, "x".repeat(1025));
      expect(long.status).toBe(400);
      expect(long.body).toEqual(errorBody("VALIDATION_ERROR", [fieldError("newPassword", "INVALID")]));

      const wrongType = await change(token, { currentPassword: 12345, newPassword: NEW_PASSWORD });
      expect(wrongType.body).toEqual(errorBody("VALIDATION_ERROR", [fieldError("currentPassword", "INVALID")]));
    });

    it("un error de validación no cuenta como intento fallido", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      for (let i = 0; i < 5; i++) expect((await changeOwn(token, CURRENT_PASSWORD, SHORT_PASSWORD)).status).toBe(400);

      expect((await changeOwn(token, CURRENT_PASSWORD, NEW_PASSWORD)).status).toBe(204);
    });
  });

  describe("Cambiar la contraseña cierra las demás sesiones", () => {
    it("La sesión de otro dispositivo deja de valer: el móvil da 401 y el ordenador 200", async () => {
      const mobile = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      const desktop = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      expect((await changeOwn(desktop, CURRENT_PASSWORD, NEW_PASSWORD)).status).toBe(204);

      const mobileRes = await me(mobile);
      expect(mobileRes.status).toBe(401);
      expect(mobileRes.body).toEqual(errorBody("UNAUTHENTICATED"));
      expect((await me(desktop)).status).toBe(200);
    });

    it("Las sesiones de otras personas siguen abiertas", async () => {
      await harness.addAccount("luis@ejemplo.es", OTHER_PASSWORD_1);
      const luisToken = await loginAs("luis@ejemplo.es", OTHER_PASSWORD_1);
      const anaToken = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);

      expect((await changeOwn(anaToken, CURRENT_PASSWORD, NEW_PASSWORD)).status).toBe(204);

      expect((await me(luisToken)).status).toBe(200);
    });
  });

  describe("Límite de intentos fallidos al cambiar la contraseña", () => {
    const failTimes = async (token: string, n: number) => {
      for (let i = 0; i < n; i++) expect((await changeOwn(token, WRONG_PASSWORD, NEW_PASSWORD)).status).toBe(403);
    };

    it("Sexto intento tras cinco fallos: 429 TOO_MANY_ATTEMPTS con Retry-After ≤ 900 y la contraseña no cambia", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      await failTimes(token, 5);

      const res = await changeOwn(token, CURRENT_PASSWORD, NEW_PASSWORD);

      expect(res.status).toBe(429);
      expect(res.body).toEqual(errorBody("TOO_MANY_ATTEMPTS"));
      const retryAfter = Number(res.headers["retry-after"]);
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(900);
      expect((await login("ana@ejemplo.es", NEW_PASSWORD)).status).toBe(401);
    });

    it("Cuatro fallos no bloquean", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      await failTimes(token, 4);

      expect((await changeOwn(token, CURRENT_PASSWORD, NEW_PASSWORD)).status).toBe(204);
    });

    it("El bloqueo termina a los 15 minutos del quinto fallo", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      await failTimes(token, 5);
      harness.clock.advance(15 * MINUTE);

      expect((await changeOwn(token, CURRENT_PASSWORD, NEW_PASSWORD)).status).toBe(204);
    });

    it("El bloqueo no afecta al inicio de sesión: el login y GET /me responden 200", async () => {
      const token = await loginAs("ana@ejemplo.es", CURRENT_PASSWORD);
      await failTimes(token, 5);

      expect((await login("ana@ejemplo.es", CURRENT_PASSWORD)).status).toBe(200);
      expect((await me(token)).status).toBe(200);
    });
  });

  describe("Contraseña temporal obligatoria", () => {
    it("Las tres operaciones permitidas: PUT /me/password con contraseña temporal no responde 403 PASSWORD_CHANGE_REQUIRED", async () => {
      const luis = await harness.addAccount("luis@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const token = await loginAs(luis.email, TEMPORARY_PASSWORD_1);

      const res = await changeOwn(token, WRONG_PASSWORD, NEW_PASSWORD);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
    });

    it("Después del cambio ya no se bloquea: tras cambiar la temporal, la misma sesión pasa por una ruta protegida", async () => {
      const probe = express();
      probe.get("/probe", requireSession(harness.authenticate), (_req, res) => {
        res.status(200).json({ ok: true });
      });
      const luis = await harness.addAccount("luis@ejemplo.es", TEMPORARY_PASSWORD_1, { mustChangePassword: true });
      const token = await loginAs(luis.email, TEMPORARY_PASSWORD_1);
      expect((await request(probe).get("/probe").set("Cookie", `session=${token}`)).status).toBe(403);

      expect((await changeOwn(token, TEMPORARY_PASSWORD_1, NEW_PASSWORD)).status).toBe(204);

      expect((await request(probe).get("/probe").set("Cookie", `session=${token}`)).status).toBe(200);
    });
  });
});
