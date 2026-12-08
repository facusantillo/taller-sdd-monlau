import express, { type Express } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { requireSession } from "../../api/require-session.js";
import type { Account } from "../../domain/accounts.js";
import { TEMPORARY_PASSWORD_1 } from "../support/passwords.js";
import { authHarness, sessionCookie } from "./auth-support.js";

// Contraseña temporal obligatoria (D-65). No route that the rule blocks exists
// yet, so it is tested on a probe route mounted on a minimal Express app, with
// the real authenticate service. From S-02, every new endpoint tests its own
// 403 with a temporary password (G-04).

const PASSWORD = TEMPORARY_PASSWORD_1;
const errorBody = (code: string) => ({ error: { code, message: expect.any(String), details: [] } });

describe("requireSession y la contraseña temporal", () => {
  let harness: Awaited<ReturnType<typeof authHarness>>;
  let ana: Account;
  let probe: Express;
  let reached: number;

  beforeEach(async () => {
    harness = await authHarness();
    ana = await harness.addAccount("ana@ejemplo.es", PASSWORD, { role: "MANAGER", mustChangePassword: true });
    reached = 0;
    probe = express();
    probe.get("/probe", requireSession(harness.authenticate), (_req, res) => {
      reached += 1;
      res.status(200).json({ ok: true });
    });
    probe.get("/probe-temporal", requireSession(harness.authenticate, { allowTemporaryPassword: true }), (_req, res) => {
      reached += 1;
      res.status(200).json({ ok: true });
    });
  });

  const loginAna = async () => {
    const res = await request(harness.app()).post("/api/v1/session").send({ email: "ana@ejemplo.es", password: PASSWORD });
    expect(res.status).toBe(200);
    return sessionCookie(res.headers["set-cookie"])!;
  };
  const get = (path: string, token?: string) => {
    const req = request(probe).get(path);
    return token === undefined ? req : req.set("Cookie", `session=${token}`);
  };

  it("Otra operación con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED sin llegar a la operación", async () => {
    const token = await loginAna();

    const res = await get("/probe", token);

    expect(res.status).toBe(403);
    expect(res.body).toEqual(errorBody("PASSWORD_CHANGE_REQUIRED"));
    expect(reached).toBe(0);
  });

  it("la misma operación sin contraseña temporal: 200", async () => {
    harness.store.accounts.find((a) => a.id === ana.id)!.mustChangePassword = false;
    const token = await loginAna();

    const res = await get("/probe", token);

    expect(res.status).toBe(200);
    expect(reached).toBe(1);
  });

  it("Después del cambio ya no se bloquea: la misma sesión pasa en cuanto la cuenta deja de tener contraseña temporal", async () => {
    const token = await loginAna();
    expect((await get("/probe", token)).status).toBe(403);

    harness.store.accounts.find((a) => a.id === ana.id)!.mustChangePassword = false;

    expect((await get("/probe", token)).status).toBe(200);
  });

  it("Sin sesión manda el 401: 401 UNAUTHENTICATED, no 403", async () => {
    const res = await get("/probe");

    expect(res.status).toBe(401);
    expect(res.body).toEqual(errorBody("UNAUTHENTICATED"));
    expect(reached).toBe(0);
  });

  it("una ruta que permite la contraseña temporal responde 200 con ella", async () => {
    const token = await loginAna();

    const res = await get("/probe-temporal", token);

    expect(res.status).toBe(200);
    expect(reached).toBe(1);
  });
});
