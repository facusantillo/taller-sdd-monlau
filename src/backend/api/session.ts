import { type RequestHandler, Router } from "express";
import { z } from "zod";
import type { Login } from "../application/login.js";
import type { Logout } from "../application/logout.js";
import { clearSessionCookie, setSessionCookie } from "./cookies.js";
import { sendError } from "./errors.js";
import { currentSession } from "./require-session.js";
import { parseBody, sendValidationError } from "./validation.js";

/** The password limit avoids hashing huge bodies (D-56). */
const loginBody = z.object({
  email: z.string().min(1).max(254),
  password: z.string().min(1).max(1024),
});

const LOGIN_MESSAGES = {
  email: { REQUIRED: "Escribe tu correo.", INVALID: "El correo no es válido." },
  password: { REQUIRED: "Escribe tu contraseña.", INVALID: "La contraseña no es válida." },
};

export interface SessionRouterDependencies {
  login: Login;
  logout: Logout;
  requireSession: RequestHandler;
}

/**
 * POST /api/v1/session: public, logs in (RF-18). With /health, the only route
 * that does not require a session.
 * DELETE /api/v1/session: requires a session, ends it and clears the cookie.
 */
export function sessionRouter({ login, logout, requireSession }: SessionRouterDependencies): Router {
  const router = Router();

  router.post("/session", async (req, res) => {
    const body = parseBody(loginBody, req.body, LOGIN_MESSAGES);
    if (!body.ok) {
      sendValidationError(res, body.details);
      return;
    }

    const result = await login({ ...body.data, ip: req.ip ?? "desconocida" });
    switch (result.kind) {
      case "ok":
        setSessionCookie(res, result.token);
        res.status(200).json(result.profile);
        return;
      case "invalid-credentials":
        sendError(res, 401, "INVALID_CREDENTIALS", "El correo o la contraseña no son correctos.");
        return;
      case "throttled":
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        sendError(res, 429, "TOO_MANY_ATTEMPTS", "Demasiados intentos fallidos. Vuelve a intentarlo más tarde.");
        return;
    }
  });

  router.delete("/session", requireSession, async (_req, res) => {
    await logout(currentSession(res).tokenHash);
    // requireSession renewed the cookie; the response must clear it instead.
    res.removeHeader("Set-Cookie");
    clearSessionCookie(res);
    res.status(204).end();
  });

  return router;
}
