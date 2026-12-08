import type { ThrottleLimits } from "./failure-limiter.js";

/** Minimum length of every password, temporary ones included (D-40). */
export const PASSWORD_MIN_LENGTH = 12;

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/**
 * Wrong current passwords per account before the password change is blocked
 * (decided by the person, D-68). Separate from the login limit.
 */
export const PASSWORD_CHANGE_LIMITS: ThrottleLimits = {
  threshold: 5,
  windowMs: FIFTEEN_MINUTES,
  blockMs: FIFTEEN_MINUTES,
};

export type Role = "MEMBER" | "MANAGER";

/** An account of the team, as stored. Never deleted: deactivated instead (D-23). */
export interface Account {
  id: string;
  name: string;
  /** Always normalized (see normalizeEmail). */
  email: string;
  passwordHash: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
}

/** What the API shows of an account: never the password hash. */
export interface Profile {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

/**
 * E-mail addresses are compared regardless of case and of surrounding spaces
 * (RF-18), so they are stored and looked up in this form.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Why a new password breaks the policy (D-40, D-66). */
export type NewPasswordViolation = "TOO_SHORT" | "SAME_AS_CURRENT";

/**
 * Policy of a new password: at least PASSWORD_MIN_LENGTH characters, no
 * composition rules (D-40), and different from the current one. The current
 * password is compared as the caller sent it, so no hash is needed: if it is
 * the right one, equal text means equal password (D-66).
 */
export function checkNewPassword(currentPassword: string, newPassword: string): NewPasswordViolation | null {
  if (newPassword.length < PASSWORD_MIN_LENGTH) return "TOO_SHORT";
  if (newPassword === currentPassword) return "SAME_AS_CURRENT";
  return null;
}

export function toProfile({ id, name, email, role, mustChangePassword }: Account): Profile {
  return { id, name, email, role, mustChangePassword };
}

/** A password change as stored: the new hash and the only session that stays open. */
export interface PasswordChange {
  userId: string;
  passwordHash: string;
  keepTokenHash: string;
}

/** Port: reads and changes accounts. Implemented in infrastructure. */
export interface AccountRepository {
  /** `email` is already normalized. */
  findByEmail(email: string): Promise<Account | null>;
  findById(id: string): Promise<Account | null>;
  /**
   * Changing a password closes the other sessions of that person (D-30), so
   * this one business operation also writes to the sessions, in a single
   * transaction (D-67): it stores the new hash, clears mustChangePassword and
   * deletes every session of the account except `keepTokenHash`.
   */
  changePassword(change: PasswordChange): Promise<void>;
}

/**
 * Port: slow, salted password hashing (D-40). Implemented in infrastructure;
 * a plain password is never stored nor logged.
 */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  /** False, never an error, for a wrong password or a hash it cannot read. */
  verify(password: string, hash: string): Promise<boolean>;
}
