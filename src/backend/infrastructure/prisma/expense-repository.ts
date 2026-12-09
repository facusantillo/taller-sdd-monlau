import type { LocalDate } from "../../domain/calendar.js";
import type { Expense, ExpenseRepository, NewExpense } from "../../domain/expenses.js";
import type { PrismaClient } from "./generated/client.js";

/** A calendar day as the Date Prisma writes to a DATE column: midnight UTC, never the process time zone (D-73). */
function toDbDate(date: LocalDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** The calendar day of a DATE column, read back in UTC. */
function fromDbDate(date: Date): LocalDate {
  return date.toISOString().slice(0, 10);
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
      include: { author: { select: { id: true, name: true } } },
    });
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
}
