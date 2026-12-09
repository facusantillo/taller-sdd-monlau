import type { RequestHandler, Response } from "express";
import { sendError } from "./errors.js";
import { currentSession } from "./require-session.js";

/** 403 FORBIDDEN of an operation only for managers (RF-12, D-90). */
export function sendManagersOnly(res: Response): void {
  sendError(res, 403, "FORBIDDEN", "Esta operación es solo para responsables.");
}

/**
 * Middleware for the routes only a manager may call (RF-12, D-90). Mount it
 * right after requireSession: a member gets 403 FORBIDDEN before the id, the
 * body or any data is looked at.
 */
export const requireManager: RequestHandler = (_req, res, next) => {
  if (currentSession(res).profile.role !== "MANAGER") {
    sendManagersOnly(res);
    return;
  }
  next();
};
