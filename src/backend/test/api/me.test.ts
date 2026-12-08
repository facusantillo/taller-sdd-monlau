import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { Account } from "../../domain/accounts.js";
import { DAY, MINUTE } from "../support/fixed-clock.js";
import { authHarness, sessionCookie } from "./auth-support.js";
import { TEMPORARY_PASSWORD_1 } from "../support/passwords.js";

const PASSWORD = TEMPORARY_PASSWORD_1;
const errorBody = (code: string) => ({ error: { code, message: expect.any(String), details: [] } });

describe("Rutas con sesión: GET /api/v1/me y DELETE /api/v1/session", () => {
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

  /** Logs Ana in and returns the value of her session cookie. */
  const loginAna = async (app = harness.app()) => {
    const res = await request(app).post("/api/v1/session").send({ email: "ana@ejemplo.es", password: PASSWORD });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  const me = (token?: string) => {
    const req = request(harness.app()).get("/api/v1/me");
    return token === undefined ? req : req.set("Cookie", `session=${token}`);
  };
  const logout = (token?: string) => {
    const req = request(harness.app()).delete("/api/v1/session");
    return token === undefined ? req : req.set("Cookie", `session=${token}`);
  };

  describe("Operaciones que exigen sesión", () => {
    it("Sin cookie: 401 UNAUTHENTICATED", async () => {
      const res = await me();

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });

    it("Cookie inventada: 401 UNAUTHENTICATED", async () => {
      await loginAna();

      const res = await me("inventada-1234567890");

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });

    it("una cookie vacía o con otro nombre cuenta como sin sesión", async () => {
      const token = await loginAna();

      expect((await request(harness.app()).get("/api/v1/me").set("Cookie", "session=")).status).toBe(401);
      expect((await request(harness.app()).get("/api/v1/me").set("Cookie", `otra=${token}`)).status).toBe(401);
    });
  });

  describe("Perfil de la persona con sesión", () => {
    it("Perfil de un responsable recién instalado: 200 con nombre, correo en minúsculas, MANAGER y mustChangePassword", async () => {
      const token = await loginAna();

      const res = await me(token);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: ana.id,
        name: "Ana López",
        email: "ana@ejemplo.es",
        role: "MANAGER",
        mustChangePassword: true,
      });
      expect(res.text).not.toContain(ana.passwordHash);
    });

    it("la cookie llega también entre otras cookies", async () => {
      const token = await loginAna();

      const res = await request(harness.app()).get("/api/v1/me").set("Cookie", `tema=oscuro; session=${token}; otra=1`);

      expect(res.status).toBe(200);
    });
  });

  describe("Contraseña temporal obligatoria", () => {
    it("Las tres operaciones permitidas: GET /me y DELETE /session con contraseña temporal no responden 403", async () => {
      const token = await loginAna();

      const profile = await me(token);
      expect(profile.status).toBe(200);
      expect(profile.body.mustChangePassword).toBe(true);

      expect((await logout(token)).status).toBe(204);
    });
  });

  describe("Caducidad de la sesión por falta de uso", () => {
    it("Sesión usada dentro del plazo: cada petición con sesión renueva la cookie otros 30 días", async () => {
      const token = await loginAna();
      harness.clock.advance(29 * DAY);

      const res = await me(token);

      expect(res.status).toBe(200);
      const header = (res.headers["set-cookie"] as unknown as string[]).find((h) => h.startsWith("session="))!;
      expect(sessionCookie(header)).toBe(token);
      expect(header).toMatch(/;\s*Max-Age=2592000/);
      expect(header).toMatch(/;\s*HttpOnly/i);
      expect(header).toMatch(/;\s*Secure/i);
      expect(header).toMatch(/;\s*SameSite=Lax/i);
      expect(harness.store.sessions[0]!.lastSeenAt).toEqual(harness.clock.now());
    });

    it("Sesión sin usar más de 30 días: 401 UNAUTHENTICATED", async () => {
      const token = await loginAna();
      harness.clock.advance(30 * DAY + MINUTE);

      const res = await me(token);

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });
  });

  describe("Cierre de sesión", () => {
    it("Cerrar la sesión: 204, borra la cookie y la misma cookie deja de valer", async () => {
      const token = await loginAna();

      const res = await logout(token);

      expect(res.status).toBe(204);
      const header = (res.headers["set-cookie"] as unknown as string[]).find((h) => h.startsWith("session="))!;
      expect(sessionCookie(header)).toBe("");
      expect(header).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect((await me(token)).status).toBe(401);
    });

    it("Otra sesión de la misma persona sigue abierta", async () => {
      const mobile = await loginAna();
      const desktop = await loginAna();

      expect((await logout(mobile)).status).toBe(204);

      expect((await me(desktop)).status).toBe(200);
      expect((await me(mobile)).status).toBe(401);
    });

    it("Cerrar sesión sin sesión: 401 UNAUTHENTICATED", async () => {
      const res = await logout();

      expect(res.status).toBe(401);
      expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    });
  });
});
