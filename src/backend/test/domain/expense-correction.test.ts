import { describe, expect, it } from "vitest";
import { checkCorrection, type ExpenseStatus } from "../../domain/expenses.js";

// Who may edit or delete an expense, and in which state (D-13, D-37, D-82):
// someone who may not see it gets not-found, a manager who is not the author
// gets not-author, and only a PENDING expense may change.

const marta = { id: "marta", role: "MEMBER" as const };
const luis = { id: "luis", role: "MEMBER" as const };
const ana = { id: "ana", role: "MANAGER" as const };
const pablo = { id: "pablo", role: "MANAGER" as const };

const expenseOf = (author: { id: string }, status: ExpenseStatus = "PENDING") => ({
  author: { id: author.id, name: "Persona" },
  status,
});

describe("checkCorrection", () => {
  it("la autora miembro puede corregir su gasto Pendiente", () => {
    expect(checkCorrection(expenseOf(marta), marta)).toBe("allowed");
  });

  it("el autor responsable puede corregir su gasto Pendiente", () => {
    expect(checkCorrection(expenseOf(ana), ana)).toBe("allowed");
  });

  it("otro miembro no encuentra el gasto", () => {
    expect(checkCorrection(expenseOf(marta), luis)).toBe("not-found");
  });

  it("otro responsable lo ve pero no es el autor", () => {
    expect(checkCorrection(expenseOf(marta), ana)).toBe("not-author");
    expect(checkCorrection(expenseOf(ana), pablo)).toBe("not-author");
  });

  it("la autora no puede corregir un gasto Aprobado ni uno Rechazado", () => {
    expect(checkCorrection(expenseOf(marta, "APPROVED"), marta)).toBe("not-pending");
    expect(checkCorrection(expenseOf(marta, "REJECTED"), marta)).toBe("not-pending");
  });

  it("otro miembro con un gasto Aprobado sigue sin encontrarlo", () => {
    expect(checkCorrection(expenseOf(marta, "APPROVED"), luis)).toBe("not-found");
  });

  it("otro responsable con un gasto Aprobado recibe not-author antes que el estado", () => {
    expect(checkCorrection(expenseOf(marta, "APPROVED"), ana)).toBe("not-author");
  });
});
