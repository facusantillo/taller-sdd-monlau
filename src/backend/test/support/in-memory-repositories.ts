import { randomUUID } from "node:crypto";
import type { Account, AccountRepository, PasswordChange } from "../../domain/accounts.js";
import type {
  ConditionalWrite,
  DecisionWrite,
  Expense,
  ExpenseChange,
  ExpenseDecision,
  ExpenseDetail,
  ExpenseEventType,
  ExpenseListFilter,
  ExpenseRepository,
  ExpenseStatus,
  NewExpense,
} from "../../domain/expenses.js";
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
  type: ExpenseEventType;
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

  /**
   * Seeds a stored expense, with any status, and its CREATED event at
   * createdAt, as if it had been recorded (and decided) earlier.
   */
  addExpense(data: Partial<StoredExpense> & Pick<StoredExpense, "authorId">): StoredExpense {
    const createdAt = data.createdAt ?? new Date("2026-12-09T09:00:00Z");
    const expense: StoredExpense = {
      id: randomUUID(),
      date: "2026-12-05",
      amountCents: 1250,
      category: "MEALS_ALLOWANCE",
      concept: "Comida en Zaragoza",
      period: "2026-12",
      status: "PENDING",
      updatedAt: createdAt,
      ...data,
      createdAt,
    };
    this.expenses.push(expense);
    this.addEvent({ expenseId: expense.id, type: "CREATED", actorId: expense.authorId, at: createdAt });
    return expense;
  }

  /** Seeds one more event of an expense's history. */
  addEvent(data: Omit<StoredExpenseEvent, "id" | "reason"> & { reason?: string | null }): StoredExpenseEvent {
    const event: StoredExpenseEvent = { id: randomUUID(), reason: null, ...data };
    this.expenseEvents.push(event);
    return event;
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
    return this.toExpense(stored);
  }

  /** Same order as the Prisma query (D-79): date desc, createdAt desc, id asc. */
  async list({ authorId, period, status }: ExpenseListFilter): Promise<Expense[]> {
    return this.store.expenses
      .filter((e) => (authorId === undefined || e.authorId === authorId) && (period === undefined || e.period === period) && (status === undefined || e.status === status))
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id),
      )
      .map((e) => this.toExpense(e));
  }

  async countPendingExcept(authorId: string): Promise<number> {
    return this.store.expenses.filter((e) => e.status === "PENDING" && e.authorId !== authorId).length;
  }

  async findDetail(id: string): Promise<ExpenseDetail | null> {
    const stored = this.store.expenses.find((e) => e.id === id);
    if (!stored) return null;
    const history = this.store.expenseEvents
      .filter((ev) => ev.expenseId === id)
      .sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id))
      .map(({ type, actorId, at, reason }) => ({ type, actor: this.person(actorId), at, reason }));
    return { ...this.toExpense(stored), updatedAt: stored.updatedAt, history };
  }

  /** The same condition as the Prisma write (D-83): only a PENDING expense changes; nothing else does. */
  async update(id: string, { date, amountCents, category, concept, period, updatedAt }: ExpenseChange): Promise<ConditionalWrite<Expense>> {
    const stored = this.store.expenses.find((e) => e.id === id);
    if (!stored) return { kind: "gone" };
    if (stored.status !== "PENDING") return { kind: "not-pending" };
    Object.assign(stored, { date, amountCents, category, concept, period, updatedAt });
    return { kind: "done", value: this.toExpense(stored) };
  }

  /** The same condition as the Prisma write (D-83); the events go too, as the cascade does (D-34). */
  async delete(id: string): Promise<ConditionalWrite<void>> {
    const stored = this.store.expenses.find((e) => e.id === id);
    if (!stored) return { kind: "gone" };
    if (stored.status !== "PENDING") return { kind: "not-pending" };
    this.store.expenses = this.store.expenses.filter((e) => e.id !== id);
    this.store.expenseEvents = this.store.expenseEvents.filter((ev) => ev.expenseId !== id);
    return { kind: "done", value: undefined };
  }

  /** The same conditions as the Prisma write (D-91), in its order: the status and its event together. */
  async decide(id: string, { type, actorId, at, reason, seenUpdatedAt }: ExpenseDecision): Promise<DecisionWrite> {
    const stored = this.store.expenses.find((e) => e.id === id);
    if (!stored) return { kind: "gone" };
    if (stored.status !== "PENDING") return { kind: "not-pending" };
    if (stored.updatedAt.getTime() !== seenUpdatedAt.getTime()) return { kind: "changed" };
    Object.assign(stored, { status: type, updatedAt: at });
    this.store.addEvent({ expenseId: id, type, actorId, at, reason });
    return { kind: "done", value: (await this.findDetail(id))! };
  }

  private person(id: string): { id: string; name: string } {
    const account = this.store.accounts.find((a) => a.id === id);
    if (!account) throw new Error(`No existe la cuenta ${id}`);
    return { id: account.id, name: account.name };
  }

  private toExpense(stored: StoredExpense): Expense {
    const { authorId, updatedAt: _updatedAt, ...expense } = stored;
    return { ...expense, author: this.person(authorId) };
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
