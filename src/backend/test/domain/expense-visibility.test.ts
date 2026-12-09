import { describe, expect, it } from "vitest";
import { canSeeExpense } from "../../domain/expenses.js";

// Who can see an expense (D-21, D-76): its author, and any manager.

const marta = { id: "marta", role: "MEMBER" as const };
const luis = { id: "luis", role: "MEMBER" as const };
const ana = { id: "ana", role: "MANAGER" as const };
const pablo = { id: "pablo", role: "MANAGER" as const };

const expenseOf = (author: { id: string }) => ({ author: { id: author.id, name: "Persona" } });

describe("canSeeExpense", () => {
  it("la autora miembro ve su gasto", () => {
    expect(canSeeExpense(expenseOf(marta), marta)).toBe(true);
  });

  it("el autor responsable ve su gasto", () => {
    expect(canSeeExpense(expenseOf(ana), ana)).toBe(true);
  });

  it("otro miembro no ve el gasto", () => {
    expect(canSeeExpense(expenseOf(marta), luis)).toBe(false);
  });

  it("otro responsable sí ve el gasto", () => {
    expect(canSeeExpense(expenseOf(marta), ana)).toBe(true);
    expect(canSeeExpense(expenseOf(ana), pablo)).toBe(true);
  });
});
