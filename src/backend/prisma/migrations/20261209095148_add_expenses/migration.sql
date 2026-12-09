-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('MEALS_ALLOWANCE', 'TRAVEL', 'OFFICE_SUPPLIES', 'CLIENT_MEALS', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ExpenseEventType" AS ENUM ('CREATED', 'APPROVED', 'REJECTED', 'REVERTED');

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "concept" VARCHAR(200) NOT NULL,
    "period" CHAR(7) NOT NULL,
    "status" "ExpenseStatus" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_events" (
    "id" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "type" "ExpenseEventType" NOT NULL,
    "actorId" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "reason" VARCHAR(500),

    CONSTRAINT "expense_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expenses_authorId_period_idx" ON "expenses"("authorId", "period");

-- CreateIndex
CREATE INDEX "expenses_period_status_idx" ON "expenses"("period", "status");

-- CreateIndex
CREATE INDEX "expense_events_expenseId_at_idx" ON "expense_events"("expenseId", "at");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_events" ADD CONSTRAINT "expense_events_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_events" ADD CONSTRAINT "expense_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
