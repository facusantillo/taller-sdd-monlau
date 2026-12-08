import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import type { Logger } from "./logger.js";

/**
 * Stable error codes of the API (D-37). The interface and the tests react to
 * the code, never to the message. Later changes add their own codes here.
 */
export type ErrorCode =
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "INTERNAL_ERROR"
  | "DATABASE_UNAVAILABLE"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "TOO_MANY_ATTEMPTS";

export interface ErrorBody {
  error: { code: ErrorCode; message: string; details: unknown[] };
}

/** Sends an error with the common format: { error: { code, message, details } }. */
export function sendError(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details: unknown[] = [],
): void {
  const body: ErrorBody = { error: { code, message, details } };
  res.status(status).json(body);
}

/** Last handler of /api/v1: any method or path that no route handles. */
export const notFound: RequestHandler = (_req, res) => {
  sendError(res, 404, "NOT_FOUND", "La ruta solicitada no existe.");
};

/**
 * Last handler of the application. A body that is not valid JSON is a
 * validation error. Anything else is unexpected: the client gets a generic
 * message and the full error goes to the server log, never to the response.
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (isJsonParseError(err)) {
      sendError(res, 400, "VALIDATION_ERROR", "El cuerpo de la petición no es un JSON válido.");
      return;
    }
    logger.error("Error no previsto al atender una petición:", err);
    sendError(res, 500, "INTERNAL_ERROR", "Se ha producido un error inesperado. Inténtalo de nuevo más tarde.");
  };
}

/** Error raised by express.json() when the body cannot be parsed. */
function isJsonParseError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { type?: unknown }).type === "entity.parse.failed";
}
