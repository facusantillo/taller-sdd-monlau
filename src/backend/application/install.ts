import { normalizeEmail, type PasswordHasher } from "../domain/accounts.js";
import type { Clock } from "../domain/clock.js";
import { type InstallationRepository, resolveStartMonth } from "../domain/installation.js";

export interface InstallManagerInput {
  name: string;
  email: string;
  password: string;
}

export interface InstallInput {
  managers: [InstallManagerInput, InstallManagerInput];
  /** Requested start month, `YYYY-MM`; the current month when undefined. */
  startMonth: string | undefined;
}

export type InstallResult =
  | { kind: "installed"; managers: Array<{ name: string; email: string }>; startMonth: string }
  | { kind: "duplicate-email" }
  | { kind: "invalid-start-month"; allowed: [string, string] }
  | { kind: "already-installed" };

export type Install = (input: InstallInput) => Promise<InstallResult>;

export interface InstallDependencies {
  installations: InstallationRepository;
  hasher: PasswordHasher;
  clock: Clock;
  timeZone: string;
}

/**
 * Creates the two first managers with a temporary password and fixes the
 * start month (RF-23, D-28, D-38). Nothing is created unless everything is
 * valid; the repository refuses if any account already exists.
 */
export function createInstall({ installations, hasher, clock, timeZone }: InstallDependencies): Install {
  return async ({ managers, startMonth }) => {
    const emails = managers.map((m) => normalizeEmail(m.email));
    if (emails[0] === emails[1]) return { kind: "duplicate-email" };

    const month = resolveStartMonth(startMonth, clock.now(), timeZone);
    if (!month.ok) return { kind: "invalid-start-month", allowed: month.allowed };

    const [first, second] = await Promise.all(
      managers.map(async (m, i) => ({ name: m.name, email: emails[i]!, passwordHash: await hasher.hash(m.password) })),
    );
    const outcome = await installations.install({ managers: [first!, second!], startMonth: month.month });
    if (outcome === "already-installed") return { kind: "already-installed" };

    return {
      kind: "installed",
      managers: [first!, second!].map(({ name, email }) => ({ name, email })),
      startMonth: month.month,
    };
  };
}
