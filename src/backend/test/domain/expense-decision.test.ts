import { describe, expect, it } from "vitest";
import { checkDecision, checkReason, type ExpenseStatus } from "../../domain/expenses.js";

// Who may approve or reject an expense, in which state and on which version
// (D-12, D-20, D-36, D-89): only a manager, never on their own expense, only
// on a PENDING one, and only on the version they reviewed.

const marta = { id: "marta", role: "MEMBER" as const };
const luis = { id: "luis", role: "MEMBER" as const };
const ana = { id: "ana", role: "MANAGER" as const };
const pablo = { id: "pablo", role: "MANAGER" as const };

const seen = new Date("2026-12-09T09:30:00.000Z");

const expenseOf = (author: { id: string }, status: ExpenseStatus = "PENDING", updatedAt: Date = seen) => ({
  author: { id: author.id, name: "Persona" },
  status,
  updatedAt,
});

describe("checkDecision", () => {
  it("un responsable decide sobre el gasto Pendiente de otra persona con la versión que revisó", () => {
    expect(checkDecision(expenseOf(marta), ana, seen)).toBe("allowed");
    expect(checkDecision(expenseOf(ana), pablo, seen)).toBe("allowed");
  });

  it("un miembro nunca decide, ni sobre un gasto propio ni sobre uno ajeno", () => {
    expect(checkDecision(expenseOf(marta), marta, seen)).toBe("forbidden");
    expect(checkDecision(expenseOf(luis), marta, seen)).toBe("forbidden");
    expect(checkDecision(expenseOf(ana, "APPROVED"), marta, seen)).toBe("forbidden");
  });

  it("un responsable no decide sobre su propio gasto, tampoco si ya está decidido", () => {
    expect(checkDecision(expenseOf(ana), ana, seen)).toBe("own-expense");
    expect(checkDecision(expenseOf(ana, "APPROVED"), ana, seen)).toBe("own-expense");
    expect(checkDecision(expenseOf(ana, "PENDING", new Date("2026-12-09T10:00:00.000Z")), ana, seen)).toBe("own-expense");
  });

  it("solo se decide sobre un gasto Pendiente", () => {
    expect(checkDecision(expenseOf(marta, "APPROVED"), ana, seen)).toBe("not-pending");
    expect(checkDecision(expenseOf(marta, "REJECTED"), ana, seen)).toBe("not-pending");
  });

  it("un gasto ya decidido con otra versión es not-pending, no changed", () => {
    const later = new Date("2026-12-09T11:00:00.000Z");
    expect(checkDecision(expenseOf(marta, "APPROVED", later), ana, seen)).toBe("not-pending");
  });

  it("un gasto Pendiente con otra versión, anterior o posterior por un milisegundo, ha cambiado", () => {
    const before = new Date(seen.getTime() - 1);
    const after = new Date(seen.getTime() + 1);
    expect(checkDecision(expenseOf(marta, "PENDING", before), ana, seen)).toBe("changed");
    expect(checkDecision(expenseOf(marta, "PENDING", after), ana, seen)).toBe("changed");
  });

  it("compara instantes, no objetos", () => {
    expect(checkDecision(expenseOf(marta, "PENDING", new Date(seen)), ana, new Date(seen))).toBe("allowed");
  });
});

describe("checkReason", () => {
  it("devuelve el motivo recortado", () => {
    expect(checkReason("Falta el ticket")).toEqual({ ok: true, value: "Falta el ticket" });
    expect(checkReason("  Falta el ticket  ")).toEqual({ ok: true, value: "Falta el ticket" });
  });

  it("un motivo vacío o solo con espacios es REQUIRED", () => {
    expect(checkReason("")).toEqual({ ok: false, code: "REQUIRED" });
    expect(checkReason("   ")).toEqual({ ok: false, code: "REQUIRED" });
  });

  it("admite exactamente 500 caracteres, también con espacios alrededor", () => {
    const reason = "a".repeat(500);
    expect(checkReason(reason)).toEqual({ ok: true, value: reason });
    expect(checkReason(`  ${reason}  `)).toEqual({ ok: true, value: reason });
  });

  it("501 caracteres después de recortar es REASON_LENGTH", () => {
    expect(checkReason("a".repeat(501))).toEqual({ ok: false, code: "REASON_LENGTH" });
    expect(checkReason(` ${"a".repeat(501)} `)).toEqual({ ok: false, code: "REASON_LENGTH" });
  });
});
