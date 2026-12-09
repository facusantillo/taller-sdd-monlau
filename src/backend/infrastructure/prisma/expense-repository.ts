import type { LocalDate } from "../../domain/calendar.js";
import type {
  ConditionalWrite,
  DecisionWrite,
  Expense,
  ExpenseChange,
  ExpenseDecision,
  ExpenseDetail,
  ExpenseListFilter,
  ExpenseRepository,
  ExpenseStatus,
  NewExpense,
} from "../../domain/expenses.js";
import type { ExpenseCategory, Prisma, PrismaClient } from "./generated/client.js";

/** A calendar day as the Date Prisma writes to a DATE column: midnight UTC, never the process time zone (D-73). */
function toDbDate(date: LocalDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** The calendar day of a DATE column, read back in UTC. */
function fromDbDate(date: Date): LocalDate {
  return date.toISOString().slice(0, 10);
}

const AUTHOR = { select: { id: true, name: true } } as const;

/** A row of the expenses table with its author, as every query here reads it. */
interface ExpenseRow {
  id: string;
  date: Date;
  amountCents: number;
  category: ExpenseCategory;
  concept: string;
  period: string;
  status: ExpenseStatus;
  author: { id: string; name: string };
  createdAt: Date;
}

function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    date: fromDbDate(row.date),
    amountCents: row.amountCents,
    category: row.category,
    concept: row.concept,
    period: row.period,
    status: row.status,
    author: row.author,
    createdAt: row.createdAt,
  };
}

export class PrismaExpenseRepository implements ExpenseRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * One nested write, which Prisma runs in a single transaction: the expense
   * and its CREATED event exist together or not at all (D-33, D-73).
   */
  async create({ authorId, date, amountCents, category, concept, period, createdAt }: NewExpense): Promise<Expense> {
    const row = await this.prisma.expense.create({
      data: {
        authorId,
        date: toDbDate(date),
        amountCents,
        category,
        concept,
        period,
        status: "PENDING",
        createdAt,
        updatedAt: createdAt,
        events: { create: { type: "CREATED", actorId: authorId, at: createdAt } },
      },
      include: { author: AUTHOR },
    });
    return toExpense(row);
  }

  /**
   * One query with the author's name (D-79). The index (authorId, period)
   * serves one author's list, with and without a period; (period, status), the
   * team's list of a period (D-96). The id only makes the order total.
   */
  async list({ authorId, period, status }: ExpenseListFilter): Promise<Expense[]> {
    const rows = await this.prisma.expense.findMany({
      where: {
        ...(authorId !== undefined && { authorId }),
        ...(period !== undefined && { period }),
        ...(status !== undefined && { status }),
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      include: { author: AUTHOR },
    });
    return rows.map(toExpense);
  }

  /** One COUNT, with no rows read (D-99): PENDING expenses of any period by other authors. */
  async countPendingExcept(authorId: string): Promise<number> {
    return this.prisma.expense.count({ where: { status: "PENDING", authorId: { not: authorId } } });
  }

  /** One query with the author and each actor's name; the history by instant (D-33, D-79). The id must be a UUID. */
  async findDetail(id: string): Promise<ExpenseDetail | null> {
    return readDetail(this.prisma, id);
  }

  /**
   * One conditional UPDATE … WHERE status = 'PENDING' (D-36, D-83): PostgreSQL
   * locks the row and, if another transaction changed it first, evaluates the
   * condition again on the committed value, so a write that comes too late
   * changes no row. createdAt, the author, the status and the events stay.
   */
  async update(id: string, { date, amountCents, category, concept, period, updatedAt }: ExpenseChange): Promise<ConditionalWrite<Expense>> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.expense.updateMany({
        where: { id, status: "PENDING" },
        data: { date: toDbDate(date), amountCents, category, concept, period, updatedAt },
      });
      if (count === 0) return missedWrite(tx, id);
      const row = await tx.expense.findUniqueOrThrow({ where: { id }, include: { author: AUTHOR } });
      return { kind: "done", value: toExpense(row) };
    });
  }

  /**
   * One conditional UPDATE … WHERE status = 'PENDING' AND "updatedAt" = seen, and
   * its event, in one transaction (D-33, D-36, D-91). As in update, PostgreSQL
   * evaluates the condition again on the committed row if another transaction
   * changed it first: a second decision sees it no longer PENDING, a decision
   * after an edit sees another updatedAt. The status and the event exist
   * together or not at all.
   */
  async decide(id: string, { type, actorId, at, reason, seenUpdatedAt }: ExpenseDecision): Promise<DecisionWrite> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.expense.updateMany({
        where: { id, status: "PENDING", updatedAt: seenUpdatedAt },
        data: { status: type, updatedAt: at },
      });
      if (count === 0) return missedDecision(tx, id);
      await tx.expenseEvent.create({ data: { expenseId: id, type, actorId, at, reason } });
      return { kind: "done", value: (await readDetail(tx, id))! };
    });
  }

  /** The same conditional write as update; the events go through the cascade of their key (D-34). */
  async delete(id: string): Promise<ConditionalWrite<void>> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.expense.deleteMany({ where: { id, status: "PENDING" } });
      if (count === 0) return missedWrite(tx, id);
      return { kind: "done", value: undefined };
    });
  }
}

/** The expense with its author and its history by instant, or null; inside a transaction or not. */
async function readDetail(db: PrismaClient | Prisma.TransactionClient, id: string): Promise<ExpenseDetail | null> {
  const row = await db.expense.findUnique({
    where: { id },
    include: {
      author: AUTHOR,
      events: { orderBy: [{ at: "asc" }, { id: "asc" }], include: { actor: AUTHOR } },
    },
  });
  if (!row) return null;
  return {
    ...toExpense(row),
    updatedAt: row.updatedAt,
    history: row.events.map(({ type, actor, at, reason }) => ({ type, actor, at, reason })),
  };
}

/** Why a decision changed no row (D-91): the expense is gone, no longer PENDING, or no longer the version reviewed. */
async function missedDecision(tx: Prisma.TransactionClient, id: string): Promise<DecisionWrite> {
  const row = await tx.expense.findUnique({ where: { id }, select: { status: true } });
  if (!row) return { kind: "gone" };
  return row.status === "PENDING" ? { kind: "changed" } : { kind: "not-pending" };
}

/** Why a conditional write changed no row: the expense is gone, or it is no longer PENDING. */
async function missedWrite(tx: Prisma.TransactionClient, id: string): Promise<{ kind: "gone" } | { kind: "not-pending" }> {
  const row = await tx.expense.findUnique({ where: { id }, select: { id: true } });
  return row ? { kind: "not-pending" } : { kind: "gone" };
}
