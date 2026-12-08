import { type RequestHandler, Router } from "express";
import { z } from "zod";
import type { ChangePassword } from "../application/change-password.js";
import type { NewPasswordViolation } from "../domain/accounts.js";
import { sendError, sendTooManyAttempts } from "./errors.js";
import { currentSession } from "./require-session.js";
import { parseBody, sendValidationError } from "./validation.js";

/** The limit of 1024 avoids hashing huge bodies, as in POST /session (D-66). */
const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(1024),
  newPassword: z.string().min(1).max(1024),
});

const CHANGE_PASSWORD_MESSAGES = {
  currentPassword: { REQUIRED: "Escribe tu contraseña actual.", INVALID: "La contraseña actual no es válida." },
  newPassword: { REQUIRED: "Escribe la nueva contraseña.", INVALID: "La nueva contraseña no es válida." },
};

const POLICY_MESSAGES: Record<NewPasswordViolation, string> = {
  TOO_SHORT: "La nueva contraseña necesita al menos 12 caracteres.",
  SAME_AS_CURRENT: "La nueva contraseña debe ser distinta de la actual.",
};

export interface MePasswordRouterDependencies {
  changePassword: ChangePassword;
  /** The instance that lets a temporary password through (D-65). */
  requireSession: RequestHandler;
}

/**
 * PUT /api/v1/me/password: the person who owns the session changes their own
 * password (RF-19). Allowed with a temporary password; closes the other
 * sessions of that person and answers 204 (D-30, D-66).
 */
export function mePasswordRouter({ changePassword, requireSession }: MePasswordRouterDependencies): Router {
  const router = Router();

  router.put("/me/password", requireSession, async (req, res) => {
    const body = parseBody(changePasswordBody, req.body, CHANGE_PASSWORD_MESSAGES);
    if (!body.ok) {
      sendValidationError(res, body.details);
      return;
    }

    const { profile, tokenHash } = currentSession(res);
    const result = await changePassword({ userId: profile.id, tokenHash, ...body.data });
    switch (result.kind) {
      case "ok":
        res.status(204).end();
        return;
      case "invalid-new-password":
        sendValidationError(res, [
          { field: "newPassword", code: result.reason, message: POLICY_MESSAGES[result.reason] },
        ]);
        return;
      case "invalid-current-password":
        sendError(res, 403, "INVALID_CURRENT_PASSWORD", "La contraseña actual no es correcta.");
        return;
      case "throttled":
        sendTooManyAttempts(res, result.retryAfterSeconds);
        return;
    }
  });

  return router;
}
