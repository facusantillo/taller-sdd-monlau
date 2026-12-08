import { resolve } from "node:path";
import express, { type Express, type RequestHandler } from "express";
import type { CheckHealth } from "../application/check-health.js";
import { errorHandler, notFound } from "./errors.js";
import { healthRouter } from "./health.js";
import type { Logger } from "./logger.js";

export interface AppDependencies {
  checkHealth: CheckHealth;
  logger: Logger;
  /** Built interface to serve from the same origin as the API (D-30). None in development. */
  webDistDir?: string | undefined;
}

/**
 * Builds the HTTP application. It receives application services, never
 * infrastructure: main.ts wires the real pieces and the tests pass fakes.
 */
export function createApp({ checkHealth, logger, webDistDir }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");

  // The API goes first and ends in its own 404, so the interface never
  // answers a path under /api/v1.
  const api = express.Router();
  api.use(express.json());
  api.use(healthRouter(checkHealth));
  api.use(notFound);
  app.use("/api/v1", api);

  if (webDistDir) {
    app.use(express.static(webDistDir));
    app.use(interfaceFallback(webDistDir));
  }

  app.use(errorHandler(logger));
  return app;
}

/**
 * Any GET outside /api/ that is not a file of the interface gets its main
 * page, so the addresses of its screens work when reloaded (D-46).
 */
function interfaceFallback(webDistDir: string): RequestHandler {
  const indexHtml = resolve(webDistDir, "index.html");
  return (req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(indexHtml);
  };
}
