import { type Mock, vi } from "vitest";
import type { CheckHealth } from "../../application/check-health.js";
import type { Logger } from "../../api/logger.js";

type LogFn = (...args: unknown[]) => void;

/** A logger that records calls, so tests can check what reached the server log. */
export function spyLogger(): { error: Mock<LogFn>; info: Mock<LogFn> } & Logger {
  return { error: vi.fn<LogFn>(), info: vi.fn<LogFn>() };
}

export const healthy: CheckHealth = async () => ({ status: "ok" });
export const unavailable: CheckHealth = async () => ({ status: "unavailable" });

/** Text that must never appear in a response: internal details of the server. */
export const INTERNAL_DETAILS = [/postgres/i, /ECONNREFUSED/, /5432/, /stack/i, /\bat\s+\S+\s+\(/];
