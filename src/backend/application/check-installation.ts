import type { InstallationRepository } from "../domain/installation.js";

export type InstallationStatus = "installed" | "pending";

export type CheckInstallation = () => Promise<InstallationStatus>;

/** Whether the installation is done: it is as soon as any account exists (RF-23). */
export function createCheckInstallation({ installations }: { installations: InstallationRepository }): CheckInstallation {
  return async () => ((await installations.hasAccounts()) ? "installed" : "pending");
}
