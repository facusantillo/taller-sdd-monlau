import { randomUUID } from "node:crypto";
import type { Account, AccountRepository, PasswordChange } from "../../domain/accounts.js";
import type { Expense, ExpenseRepository, ExpenseStatus, NewExpense } from "../../domain/expenses.js";
import type { InstallationRepository, NewManager } from "../../domain/installation.js";
import type { PeriodRepository, PeriodState } from "../../domain/periods.js";
import type { SessionRecord, SessionRepository, SessionTokens } from "../../domain/sessions.js";

/**
 * The data the in-memory repositories share, as the tables do in PostgreSQL.
 * Tests read it to check what was stored.
 */
/** A row of the expenses table: the author by id, as in PostgreSQL. */
export type StoredExpense = Omit<Expense, "author"> & { authorId: string; updatedAt: Date };

/** A row of the expense_events table (D-33). */
export interface StoredExpenseEvent {
  id: string;
  expenseId: string;
  type: "CREATED" | "APPROVED" | "REJECTED" | "REVERTED";
  actorId: string;
  at: Date;
  reason: string | null;
}

export class InMemoryStore {
  accounts: Account[] = [];
  sessions: SessionRecord[] = [];
  installation: { startMonth: string } | null = null;
  expenses: StoredExpense[] = [];
  expenseEvents: StoredExpenseEvent[] = [];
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

export class InMemoryExpenseRepository implements ExpenseRepository {
  constructor(private readonly store: InMemoryStore) {}

  /** The expense and its CREATED event together, as the transaction does (D-73). */
  async create({ authorId, createdAt, ...data }: NewExpense): Promise<Expense> {
    const author = this.store.accounts.find((a) => a.id === authorId);
    if (!author) throw new Error(`No existe la cuenta ${authorId}`);
    const status: ExpenseStatus = "PENDING";
    const stored: StoredExpense = { id: randomUUID(), ...data, authorId, status, createdAt, updatedAt: createdAt };
    this.store.expenses.push(stored);
    this.store.expenseEvents.push({ id: randomUUID(), expenseId: stored.id, type: "CREATED", actorId: authorId, at: createdAt, reason: null });
    const { authorId: _authorId, updatedAt: _updatedAt, ...expense } = stored;
    return { ...expense, author: { id: author.id, name: author.name } };
  }
}

export class InMemoryPeriodRepository implements PeriodRepository {
  constructor(private readonly store: InMemoryStore) {}

  /** No closures yet (S-07): only the start month of the installation. */
  async state(): Promise<PeriodState> {
    if (!this.store.installation) throw new Error("No hay instalación");
    return { startMonth: this.store.installation.startMonth, closedMonths: new Set() };
  }
}
