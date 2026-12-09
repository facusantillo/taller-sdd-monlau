import type { Response } from "express";
import type { z } from "zod";
import type { NewPasswordViolation } from "../domain/accounts.js";
import type { ExpenseViolation } from "../domain/expenses.js";
import { sendError } from "./errors.js";

/** One detail of a 400 VALIDATION_ERROR, per field (D-37, D-56). */
export interface FieldError {
  field: string;
  /**
   * REQUIRED: missing or empty. INVALID: wrong type, length or format.
   * TOO_SHORT and SAME_AS_CURRENT: only for newPassword, from the password
   * policy (D-40, D-66). The codes of ExpenseViolation: only for the fields
   * of an expense, from its rules (D-71). REASON_LENGTH: only for the reason
   * of a rejection (D-89).
   */
  code: "REQUIRED" | "INVALID" | NewPasswordViolation | ExpenseViolation["code"] | "REASON_LENGTH";
  message: string;
}

export type FieldMessages = Record<string, { REQUIRED: string; INVALID: string }>;

export type ParsedBody<T> = { ok: true; data: T } | { ok: false; details: FieldError[] };

const isMissing = (value: unknown) => value === undefined || value === null || value === "";

/**
 * Validates a request body with a Zod object schema. Every failing field gets
 * one detail, in the order of `messages`, with its own Spanish message: no
 * Zod text nor input value reaches the response.
 */
export function parseBody<T>(schema: z.ZodType<T>, body: unknown, messages: FieldMessages): ParsedBody<T> {
  const input = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };

  const failing = new Set(parsed.error.issues.map((issue) => String(issue.path[0])));
  const details = Object.entries(messages)
    .filter(([field]) => failing.has(field))
    .map(([field, text]): FieldError => {
      const code = isMissing(input[field]) ? "REQUIRED" : "INVALID";
      return { field, code, message: text[code] };
    });
  return { ok: false, details };
}

export function sendValidationError(res: Response, details: FieldError[]): void {
  sendError(res, 400, "VALIDATION_ERROR", "Hay datos que no son válidos. Revisa los campos indicados.", details);
}
