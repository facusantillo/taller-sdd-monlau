import type { SessionRepository } from "../domain/sessions.js";

export type Logout = (tokenHash: string) => Promise<void>;

/** Ends one session; the person's other sessions stay open (RF-18). */
export function createLogout({ sessions }: { sessions: SessionRepository }): Logout {
  return async (tokenHash) => {
    await sessions.delete(tokenHash);
  };
}
