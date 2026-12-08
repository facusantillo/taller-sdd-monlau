import { Router } from "express";
import type { CheckHealth } from "../application/check-health.js";
import { sendError } from "./errors.js";

/** GET /api/v1/health: public, says whether the service and its database answer. */
export function healthRouter(checkHealth: CheckHealth): Router {
  const router = Router();
  router.get("/health", async (_req, res) => {
    const health = await checkHealth();
    if (health.status === "ok") {
      res.status(200).json({ status: "ok" });
      return;
    }
    sendError(res, 503, "DATABASE_UNAVAILABLE", "El servicio no está disponible: la base de datos no responde.");
  });
  return router;
}
