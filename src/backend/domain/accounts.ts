/** Minimum length of every password, temporary ones included (D-40). */
export const PASSWORD_MIN_LENGTH = 12;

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

export function toProfile({ id, name, email, role, mustChangePassword }: Account): Profile {
  return { id, name, email, role, mustChangePassword };
}

/** Port: reads accounts. Implemented in infrastructure. */
export interface AccountRepository {
  /** `email` is already normalized. */
  findByEmail(email: string): Promise<Account | null>;
  findById(id: string): Promise<Account | null>;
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
