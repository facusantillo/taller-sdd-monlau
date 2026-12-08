import { randomUUID } from "node:crypto";
import type { Account, AccountRepository, PasswordChange } from "../../domain/accounts.js";
import type { InstallationRepository, NewManager } from "../../domain/installation.js";
import type { SessionRecord, SessionRepository, SessionTokens } from "../../domain/sessions.js";

/**
 * The data the in-memory repositories share, as the tables do in PostgreSQL.
 * Tests read it to check what was stored.
 */
export class InMemoryStore {
  accounts: Account[] = [];
  sessions: SessionRecord[] = [];
  installation: { startMonth: string } | null = null;
  /** Calls to InstallationRepository.install, to check it was (or was not) reached. */
  installCalls = 0;

  addAccount(data: Partial<Account> & Pick<Account, "email" | "passwordHash">): Account {
    const account: Account = {
      id: randomUUID(),
      name: "Persona de prueba",
      role: "MEMBER",
      active: true,
      mustChangePassword: false,
      ...data,
    };
    this.accounts.push(account);
    return account;
  }
}

export class InMemoryAccountRepository implements AccountRepository {
  /** Calls to findByEmail, to check a blocked login never reaches the accounts. */
  lookups = 0;

  constructor(private readonly store: InMemoryStore) {}

  async findByEmail(email: string): Promise<Account | null> {
    this.lookups += 1;
    return this.store.accounts.find((a) => a.email === email) ?? null;
  }

  async findById(id: string): Promise<Account | null> {
    return this.store.accounts.find((a) => a.id === id) ?? null;
  }

  async changePassword({ userId, passwordHash, keepTokenHash }: PasswordChange): Promise<void> {
    const account = this.store.accounts.find((a) => a.id === userId);
    if (!account) throw new Error(`No existe la cuenta ${userId}`);
    account.passwordHash = passwordHash;
    account.mustChangePassword = false;
    this.store.sessions = this.store.sessions.filter((s) => s.userId !== userId || s.tokenHash === keepTokenHash);
  }
}

export class InMemorySessionRepository implements SessionRepository {
  constructor(private readonly store: InMemoryStore) {}

  async create(record: SessionRecord): Promise<void> {
    this.store.sessions.push({ ...record });
  }

  async findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const found = this.store.sessions.find((s) => s.tokenHash === tokenHash);
    return found ? { ...found } : null;
  }

  async touch(tokenHash: string, at: Date): Promise<void> {
    const found = this.store.sessions.find((s) => s.tokenHash === tokenHash);
    if (found) found.lastSeenAt = at;
  }

  async delete(tokenHash: string): Promise<void> {
    this.store.sessions = this.store.sessions.filter((s) => s.tokenHash !== tokenHash);
  }
}

/** Predictable tokens: token-1, token-2…, whose "hash" is visibly different from the token. */
export class SequentialSessionTokens implements SessionTokens {
  private next = 1;

  generate(): { token: string; tokenHash: string } {
    const token = `token-${this.next++}`;
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return `hash(${token})`;
  }
}

export class InMemoryInstallationRepository implements InstallationRepository {
  constructor(private readonly store: InMemoryStore) {}

  async hasAccounts(): Promise<boolean> {
    return this.store.accounts.length > 0;
  }

  async install({ managers, startMonth }: { managers: [NewManager, NewManager]; startMonth: string }) {
    this.store.installCalls += 1;
    if (this.store.accounts.length > 0 || this.store.installation) return "already-installed" as const;
    for (const manager of managers) {
      this.store.addAccount({ ...manager, role: "MANAGER", active: true, mustChangePassword: true });
    }
    this.store.installation = { startMonth };
    return "installed" as const;
  }
}
