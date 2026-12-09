import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { NewExpense } from "../../domain/expenses.js";
import { PrismaExpenseRepository } from "../../infrastructure/prisma/expense-repository.js";
import { PrismaPeriodRepository } from "../../infrastructure/prisma/period-repository.js";
import { integrationClient, resetTables } from "./support.js";

const CREATED_AT = new Date("2026-12-09T10:00:00.123Z");

describe("PrismaExpenseRepository y PrismaPeriodRepository (integración con PostgreSQL)", () => {
  const { prisma, schema } = integrationClient();
  const expenses = new PrismaExpenseRepository(prisma);
  const periods = new PrismaPeriodRepository(prisma);
  let martaId: string;

  const newExpense = (data: Partial<NewExpense> = {}): NewExpense => ({
    authorId: martaId,
    date: "2026-12-05",
    amountCents: 1250,
    category: "MEALS_ALLOWANCE",
    concept: "Comida en Zaragoza",
    period: "2026-12",
    createdAt: CREATED_AT,
    ...data,
  });

  beforeEach(async () => {
    await resetTables(prisma, schema);
    await prisma.installation.create({ data: { id: 1, startMonth: "2026-12" } });
    const marta = await prisma.user.create({
      data: { name: "Marta Ruiz", email: "marta@ejemplo.es", passwordHash: "hash-marta", role: "MEMBER" },
    });
    martaId = marta.id;
  });

  afterAll(async () => {
    await resetTables(prisma, schema);
    await prisma.$disconnect();
  });

  it("create guarda el gasto Pendiente y devuelve el autor con su nombre", async () => {
    const created = await expenses.create(newExpense());

    expect(created).toEqual({
      id: expect.any(String),
      date: "2026-12-05",
      amountCents: 1250,
      category: "MEALS_ALLOWANCE",
      concept: "Comida en Zaragoza",
      period: "2026-12",
      status: "PENDING",
      author: { id: martaId, name: "Marta Ruiz" },
      createdAt: CREATED_AT,
    });
    const stored = await prisma.expense.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored).toMatchObject({ authorId: martaId, status: "PENDING", createdAt: CREATED_AT, updatedAt: CREATED_AT });
  });

  it("create guarda un único evento CREATED con la autora y el mismo instante que createdAt", async () => {
    const created = await expenses.create(newExpense());

    const events = await prisma.expenseEvent.findMany();
    expect(events).toEqual([
      { id: expect.any(String), expenseId: created.id, type: "CREATED", actorId: martaId, at: CREATED_AT, reason: null },
    ]);
  });

  it.each(["2026-11-30", "2026-12-01", "2027-01-01", "2026-12-31"])("el día %s se lee de vuelta igual", async (date) => {
    const created = await expenses.create(newExpense({ date }));

    expect(created.date).toBe(date);
    const raw = await prisma.$queryRawUnsafe<Array<{ date: string }>>(
      `SELECT to_char("date", 'YYYY-MM-DD') AS date FROM "${schema}"."expenses" WHERE id = $1::uuid`,
      created.id,
    );
    expect(raw[0]?.date).toBe(date);
  });

  it("si el autor no existe, no se guarda ni el gasto ni el evento", async () => {
    await expect(expenses.create(newExpense({ authorId: "00000000-0000-4000-8000-000000000000" }))).rejects.toThrow();

    expect(await prisma.expense.count()).toBe(0);
    expect(await prisma.expenseEvent.count()).toBe(0);
  });

  describe("list", () => {
    let luisId: string;

    beforeEach(async () => {
      const luis = await prisma.user.create({
        data: { name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "hash-luis", role: "MEMBER" },
      });
      luisId = luis.id;
    });

    const at = (iso: string) => new Date(iso);

    it("devuelve solo los gastos de la autora del periodo, por fecha descendente y createdAt descendente", async () => {
      await expenses.create(newExpense({ date: "2026-12-05", concept: "Taxi", createdAt: at("2026-12-05T08:00:00Z") }));
      await expenses.create(newExpense({ date: "2026-12-05", concept: "Parking", createdAt: at("2026-12-05T09:00:00Z") }));
      await expenses.create(newExpense({ date: "2026-12-08", concept: "Ocho" }));
      await expenses.create(newExpense({ date: "2026-11-20", concept: "Noviembre" }));
      await expenses.create(newExpense({ date: "2026-11-30", concept: "Otro periodo", period: "2026-11" }));
      await expenses.create(newExpense({ authorId: luisId, concept: "De Luis" }));

      const listed = await expenses.list({ authorId: martaId, period: "2026-12" });

      expect(listed.map((e) => e.concept)).toEqual(["Ocho", "Parking", "Taxi", "Noviembre"]);
      expect(listed[0]).toEqual({
        id: expect.any(String),
        date: "2026-12-08",
        amountCents: 1250,
        category: "MEALS_ALLOWANCE",
        concept: "Ocho",
        period: "2026-12",
        status: "PENDING",
        author: { id: martaId, name: "Marta Ruiz" },
        createdAt: CREATED_AT,
      });
    });

    it("filtra por estado", async () => {
      const approved = await expenses.create(newExpense({ concept: "Aprobado" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });
      await expenses.create(newExpense({ concept: "Pendiente" }));

      expect((await expenses.list({ authorId: martaId, period: "2026-12", status: "APPROVED" })).map((e) => e.concept)).toEqual([
        "Aprobado",
      ]);
    });

    it("sin periodo y con PENDING devuelve los Pendientes de varios periodos", async () => {
      await expenses.create(newExpense({ date: "2026-11-10", concept: "Pendiente nov", period: "2026-11" }));
      await expenses.create(newExpense({ date: "2026-12-02", concept: "Pendiente dic" }));
      const approved = await expenses.create(newExpense({ concept: "Aprobado" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });

      expect((await expenses.list({ authorId: martaId, status: "PENDING" })).map((e) => e.concept)).toEqual([
        "Pendiente dic",
        "Pendiente nov",
      ]);
    });

    it.each(["2026-11-30", "2027-01-01"])("el día %s se lee igual en la lista", async (date) => {
      await expenses.create(newExpense({ date }));

      expect((await expenses.list({ authorId: martaId, period: "2026-12" })).map((e) => e.date)).toEqual([date]);
    });

    it("sin authorId devuelve los gastos de todos los autores del periodo, en el mismo orden (D-96)", async () => {
      await expenses.create(newExpense({ date: "2026-12-05", concept: "Marta cinco" }));
      await expenses.create(newExpense({ authorId: luisId, date: "2026-12-08", concept: "Luis ocho" }));
      await expenses.create(newExpense({ authorId: luisId, date: "2026-12-05", concept: "Luis cinco", createdAt: at("2026-12-09T11:00:00Z") }));
      await expenses.create(newExpense({ date: "2026-11-30", concept: "Otro periodo", period: "2026-11" }));

      const listed = await expenses.list({ period: "2026-12" });

      expect(listed.map((e) => [e.concept, e.author.name])).toEqual([
        ["Luis ocho", "Luis Gil"],
        ["Luis cinco", "Luis Gil"],
        ["Marta cinco", "Marta Ruiz"],
      ]);
    });

    it("sin authorId ni periodo y con PENDING devuelve los Pendientes de todos los autores", async () => {
      await expenses.create(newExpense({ date: "2026-11-10", concept: "Marta nov", period: "2026-11" }));
      await expenses.create(newExpense({ authorId: luisId, date: "2026-12-02", concept: "Luis dic" }));
      const approved = await expenses.create(newExpense({ concept: "Aprobado" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });

      expect((await expenses.list({ status: "PENDING" })).map((e) => e.concept)).toEqual(["Luis dic", "Marta nov"]);
    });
  });

  describe("countPendingExcept (D-99)", () => {
    it("cuenta los Pendientes de otros autores de cualquier periodo, y no los del autor indicado ni los decididos", async () => {
      const ana = await prisma.user.create({
        data: { name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "hash-ana", role: "MANAGER" },
      });
      await expenses.create(newExpense({ date: "2026-11-10", period: "2026-11" }));
      await expenses.create(newExpense({ date: "2026-12-02" }));
      const approved = await expenses.create(newExpense({ concept: "Aprobado" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });
      const rejected = await expenses.create(newExpense({ concept: "Rechazado" }));
      await prisma.expense.update({ where: { id: rejected.id }, data: { status: "REJECTED" } });
      await expenses.create(newExpense({ authorId: ana.id, concept: "De Ana" }));

      expect(await expenses.countPendingExcept(ana.id)).toBe(2);
      expect(await expenses.countPendingExcept(martaId)).toBe(1);
    });

    it("da 0 si no hay Pendientes de otros autores", async () => {
      await expenses.create(newExpense());

      expect(await expenses.countPendingExcept(martaId)).toBe(0);
    });
  });

  describe("findDetail", () => {
    it("devuelve el gasto con su autor y los eventos en orden, con su actor y su motivo", async () => {
      const ana = await prisma.user.create({
        data: { name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "hash-ana", role: "MANAGER" },
      });
      const created = await expenses.create(newExpense({ date: "2027-01-01" }));
      const rejectedAt = new Date("2026-12-09T11:00:00.456Z");
      await prisma.expenseEvent.create({
        data: { expenseId: created.id, type: "REJECTED", actorId: ana.id, at: rejectedAt, reason: "Falta el ticket" },
      });

      const detail = await expenses.findDetail(created.id);

      expect(detail).toEqual({
        ...created,
        date: "2027-01-01",
        updatedAt: CREATED_AT,
        history: [
          { type: "CREATED", actor: { id: martaId, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
          { type: "REJECTED", actor: { id: ana.id, name: "Ana Pons" }, at: rejectedAt, reason: "Falta el ticket" },
        ],
      });
    });

    it("devuelve null para un UUID que no es de ningún gasto", async () => {
      expect(await expenses.findDetail("00000000-0000-4000-8000-000000000000")).toBeNull();
    });
  });

  describe("update y delete (escrituras condicionales, D-83)", () => {
    const MISSING = "00000000-0000-4000-8000-000000000000";
    const EDITED_AT = new Date("2026-12-10T08:15:00.789Z");
    const change = (data: Partial<Parameters<typeof expenses.update>[1]> = {}) => ({
      date: "2026-11-30",
      amountCents: 1520,
      category: "TRAVEL" as const,
      concept: "Taxi al aeropuerto",
      period: "2026-12",
      updatedAt: EDITED_AT,
      ...data,
    });

    /** An expense already approved by Ana, with its event, as S-04 will leave it. */
    const approvedExpense = async () => {
      const ana = await prisma.user.create({
        data: { name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "hash-ana", role: "MANAGER" },
      });
      const created = await expenses.create(newExpense());
      await prisma.expense.update({ where: { id: created.id }, data: { status: "APPROVED" } });
      await prisma.expenseEvent.create({
        data: { expenseId: created.id, type: "APPROVED", actorId: ana.id, at: new Date("2026-12-09T11:00:00Z") },
      });
      return created;
    };

    it("update cambia los datos, el periodo y updatedAt, y conserva createdAt, autor, estado y eventos", async () => {
      const created = await expenses.create(newExpense());

      const written = await expenses.update(created.id, change());

      expect(written).toEqual({
        kind: "done",
        value: {
          id: created.id,
          date: "2026-11-30",
          amountCents: 1520,
          category: "TRAVEL",
          concept: "Taxi al aeropuerto",
          period: "2026-12",
          status: "PENDING",
          author: { id: martaId, name: "Marta Ruiz" },
          createdAt: CREATED_AT,
        },
      });
      const stored = await prisma.expense.findUniqueOrThrow({ where: { id: created.id } });
      expect(stored).toMatchObject({ authorId: martaId, status: "PENDING", createdAt: CREATED_AT, updatedAt: EDITED_AT });
      const events = await prisma.expenseEvent.findMany({ where: { expenseId: created.id } });
      expect(events.map((e) => e.type)).toEqual(["CREATED"]);
    });

    it.each(["2026-11-30", "2027-01-01"])("update guarda el día %s y se lee de vuelta igual", async (date) => {
      const created = await expenses.create(newExpense());

      const written = await expenses.update(created.id, change({ date }));

      expect(written.kind === "done" && written.value.date).toBe(date);
      const raw = await prisma.$queryRawUnsafe<Array<{ date: string }>>(
        `SELECT to_char("date", 'YYYY-MM-DD') AS date FROM "${schema}"."expenses" WHERE id = $1::uuid`,
        created.id,
      );
      expect(raw[0]?.date).toBe(date);
    });

    it("update y delete sobre un gasto Aprobado dan not-pending sin cambiar nada", async () => {
      const approved = await approvedExpense();

      expect(await expenses.update(approved.id, change())).toEqual({ kind: "not-pending" });
      expect(await expenses.delete(approved.id)).toEqual({ kind: "not-pending" });
      const stored = await prisma.expense.findUniqueOrThrow({ where: { id: approved.id } });
      expect(stored).toMatchObject({ amountCents: 1250, status: "APPROVED", updatedAt: CREATED_AT });
      expect(await prisma.expenseEvent.count({ where: { expenseId: approved.id } })).toBe(2);
    });

    it("update y delete sobre un UUID que no es de ningún gasto dan gone", async () => {
      expect(await expenses.update(MISSING, change())).toEqual({ kind: "gone" });
      expect(await expenses.delete(MISSING)).toEqual({ kind: "gone" });
    });

    it("delete de un Pendiente lo borra con sus eventos y deja los demás gastos", async () => {
      const taxi = await expenses.create(newExpense({ concept: "Taxi" }));
      const parking = await expenses.create(newExpense({ concept: "Parking" }));

      expect(await expenses.delete(taxi.id)).toEqual({ kind: "done", value: undefined });
      expect(await prisma.expense.findUnique({ where: { id: taxi.id } })).toBeNull();
      expect(await prisma.expenseEvent.count({ where: { expenseId: taxi.id } })).toBe(0);
      expect(await prisma.expenseEvent.count({ where: { expenseId: parking.id } })).toBe(1);
    });

    it("dos delete simultáneos: uno done y otro gone", async () => {
      const created = await expenses.create(newExpense());

      const results = await Promise.all([expenses.delete(created.id), expenses.delete(created.id)]);

      expect(results.map((r) => r.kind).sort()).toEqual(["done", "gone"]);
    });

    it("un update y un delete simultáneos nunca dejan el gasto ni sus eventos en la tabla", async () => {
      const created = await expenses.create(newExpense());

      const [updated, deleted] = await Promise.all([expenses.update(created.id, change()), expenses.delete(created.id)]);

      expect(deleted.kind).toBe("done");
      expect(["done", "gone"]).toContain(updated.kind);
      expect(await prisma.expense.findUnique({ where: { id: created.id } })).toBeNull();
      expect(await prisma.expenseEvent.count({ where: { expenseId: created.id } })).toBe(0);
    });
  });

  describe("decide (escritura condicional de una decisión, D-91)", () => {
    const MISSING = "00000000-0000-4000-8000-000000000000";
    const DECIDED_AT = new Date("2026-12-09T11:00:00.456Z");
    let anaId: string;
    let luisId: string;

    beforeEach(async () => {
      anaId = (await prisma.user.create({ data: { name: "Ana Pons", email: "ana@ejemplo.es", passwordHash: "h", role: "MANAGER" } })).id;
      luisId = (await prisma.user.create({ data: { name: "Luis Gil", email: "luis@ejemplo.es", passwordHash: "h", role: "MANAGER" } })).id;
    });

    const approveBy = (actorId: string, data: Partial<Parameters<typeof expenses.decide>[1]> = {}) => ({
      type: "APPROVED" as const,
      actorId,
      at: DECIDED_AT,
      reason: null,
      seenUpdatedAt: CREATED_AT,
      ...data,
    });
    const eventsOf = (id: string) => prisma.expenseEvent.findMany({ where: { expenseId: id }, orderBy: [{ at: "asc" }, { id: "asc" }] });
    /** G-07: the stored status is the result of the last event. */
    const expectStatusMatchesLastEvent = async (id: string) => {
      const events = await eventsOf(id);
      const last = events.at(-1)!.type;
      const stored = await prisma.expense.findUniqueOrThrow({ where: { id } });
      expect(stored.status).toBe(last === "CREATED" || last === "REVERTED" ? "PENDING" : last);
    };

    it("findDetail devuelve updatedAt con milisegundos", async () => {
      const created = await expenses.create(newExpense());

      expect((await expenses.findDetail(created.id))?.updatedAt).toEqual(CREATED_AT);
    });

    it("decide cambia el estado y updatedAt, añade el evento y devuelve el detalle con el evento al final", async () => {
      const created = await expenses.create(newExpense());

      const written = await expenses.decide(created.id, approveBy(anaId, { type: "REJECTED", reason: "Falta el ticket" }));

      expect(written).toEqual({
        kind: "done",
        value: {
          ...created,
          status: "REJECTED",
          updatedAt: DECIDED_AT,
          history: [
            { type: "CREATED", actor: { id: martaId, name: "Marta Ruiz" }, at: CREATED_AT, reason: null },
            { type: "REJECTED", actor: { id: anaId, name: "Ana Pons" }, at: DECIDED_AT, reason: "Falta el ticket" },
          ],
        },
      });
      const stored = await prisma.expense.findUniqueOrThrow({ where: { id: created.id } });
      expect(stored).toMatchObject({ status: "REJECTED", updatedAt: DECIDED_AT, amountCents: 1250, createdAt: CREATED_AT });
      await expectStatusMatchesLastEvent(created.id);
    });

    it("sobre un gasto Aprobado da not-pending; con otra versión, changed; sobre un UUID inexistente, gone; sin cambiar nada", async () => {
      const approved = await expenses.create(newExpense({ concept: "Taxi" }));
      await prisma.expense.update({ where: { id: approved.id }, data: { status: "APPROVED" } });
      await prisma.expenseEvent.create({ data: { expenseId: approved.id, type: "APPROVED", actorId: luisId, at: DECIDED_AT } });
      const pending = await expenses.create(newExpense({ concept: "Parking" }));

      expect(await expenses.decide(approved.id, approveBy(anaId))).toEqual({ kind: "not-pending" });
      expect(await expenses.decide(pending.id, approveBy(anaId, { seenUpdatedAt: new Date(CREATED_AT.getTime() + 1) }))).toEqual({
        kind: "changed",
      });
      expect(await expenses.decide(MISSING, approveBy(anaId))).toEqual({ kind: "gone" });

      expect(await prisma.expense.findUniqueOrThrow({ where: { id: approved.id } })).toMatchObject({ status: "APPROVED", updatedAt: CREATED_AT });
      expect(await prisma.expense.findUniqueOrThrow({ where: { id: pending.id } })).toMatchObject({ status: "PENDING", updatedAt: CREATED_AT });
      expect(await prisma.expenseEvent.count({ where: { expenseId: approved.id } })).toBe(2);
      expect(await prisma.expenseEvent.count({ where: { expenseId: pending.id } })).toBe(1);
    });

    it("dos decisiones simultáneas: una done y otra not-pending, con un único evento de decisión (S-04-G2)", async () => {
      const created = await expenses.create(newExpense());

      const results = await Promise.all([
        expenses.decide(created.id, approveBy(anaId)),
        expenses.decide(created.id, approveBy(luisId, { type: "REJECTED", reason: "Falta el ticket" })),
      ]);

      expect(results.map((r) => r.kind).sort()).toEqual(["done", "not-pending"]);
      const winner = results.find((r) => r.kind === "done")!;
      const events = await eventsOf(created.id);
      expect(events.map((e) => e.type)).toHaveLength(2);
      expect(events[1]!.type).toBe(winner.kind === "done" ? winner.value.status : "");
      await expectStatusMatchesLastEvent(created.id);
    });

    it("dos aprobaciones simultáneas: una done y otra not-pending, con un único evento APPROVED", async () => {
      const created = await expenses.create(newExpense());

      const results = await Promise.all([expenses.decide(created.id, approveBy(anaId)), expenses.decide(created.id, approveBy(luisId))]);

      expect(results.map((r) => r.kind).sort()).toEqual(["done", "not-pending"]);
      const events = await eventsOf(created.id);
      expect(events.map((e) => e.type)).toEqual(["CREATED", "APPROVED"]);
      await expectStatusMatchesLastEvent(created.id);
    });

    it("una decisión y una edición simultáneas: nunca queda Aprobado un gasto con datos posteriores a lo revisado", async () => {
      const created = await expenses.create(newExpense());
      const EDITED_AT = new Date("2026-12-09T10:59:00.000Z");

      const [decided, edited] = await Promise.all([
        expenses.decide(created.id, approveBy(anaId)),
        expenses.update(created.id, {
          date: "2026-12-05",
          amountCents: 12500,
          category: "MEALS_ALLOWANCE",
          concept: "Comida en Zaragoza",
          period: "2026-12",
          updatedAt: EDITED_AT,
        }),
      ]);

      const outcome = [decided.kind, edited.kind];
      expect([["done", "not-pending"], ["changed", "done"]]).toContainEqual(outcome);
      const stored = await prisma.expense.findUniqueOrThrow({ where: { id: created.id } });
      if (decided.kind === "done") {
        expect(stored).toMatchObject({ status: "APPROVED", amountCents: 1250 });
      } else {
        expect(stored).toMatchObject({ status: "PENDING", amountCents: 12500 });
        expect(await prisma.expenseEvent.count({ where: { expenseId: created.id } })).toBe(1);
      }
      await expectStatusMatchesLastEvent(created.id);
    });
  });

  it("state() devuelve el mes de inicio de la instalación y ningún mes cerrado", async () => {
    const state = await periods.state();

    expect(state.startMonth).toBe("2026-12");
    expect([...state.closedMonths]).toEqual([]);
  });
});
