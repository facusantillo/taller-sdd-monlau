import type { DatabaseHealthProbe } from "../domain/health.js";

export type HealthStatus = { status: "ok" } | { status: "unavailable" };

export type CheckHealth = () => Promise<HealthStatus>;

/**
 * Says whether the service can work: today, whether its database answers.
 * The probe's error never leaves this service, so no internal detail reaches
 * the caller.
 */
export function createCheckHealth(probe: DatabaseHealthProbe): CheckHealth {
  return async () => {
    try {
      await probe.ping();
      return { status: "ok" };
    } catch {
      return { status: "unavailable" };
    }
  };
}
