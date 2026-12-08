import { type RequestHandler, Router } from "express";
import { currentSession } from "./require-session.js";

/** GET /api/v1/me: the profile of the person who owns the session (RF-18, RF-19). */
export function meRouter({ requireSession }: { requireSession: RequestHandler }): Router {
  const router = Router();
  router.get("/me", requireSession, (_req, res) => {
    res.status(200).json(currentSession(res).profile);
  });
  return router;
}
