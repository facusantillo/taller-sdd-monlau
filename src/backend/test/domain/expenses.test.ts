import { describe, expect, it } from "vitest";
import { CATEGORIES, checkExpenseData } from "../../domain/expenses.js";

// Rules of an expense's data (D-71), with "today" fixed (G-05).

const TODAY = "2026-12-09";

const valid = { date: "2026-12-05", amountCents: 1250, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" };

function violationsOf(data: Partial<typeof valid> & Record<string, unknown>) {
  const result = checkExpenseData({ ...valid, ...data } as typeof valid, TODAY);
  return result.ok ? [] : result.violations;
}

describe("checkExpenseData", () => {
  it("acepta un gasto válido y lo devuelve normalizado", () => {
    expect(checkExpenseData(valid, TODAY)).toEqual({ ok: true, value: valid });
  });

  describe("fecha", () => {
    it("acepta la fecha de hoy", () => {
      expect(violationsOf({ date: "2026-12-09" })).toEqual([]);
    });

    it("rechaza mañana con DATE_IN_FUTURE", () => {
      expect(violationsOf({ date: "2026-12-10" })).toEqual([{ field: "date", code: "DATE_IN_FUTURE" }]);
    });

    it("acepta exactamente 90 días", () => {
      expect(violationsOf({ date: "2026-09-10" })).toEqual([]);
    });

    it("rechaza 91 días con DATE_TOO_OLD", () => {
      expect(violationsOf({ date: "2026-09-09" })).toEqual([{ field: "date", code: "DATE_TOO_OLD" }]);
    });

    it.each(["2026-02-30", "05/12/2026", "2026-12-05T10:00:00Z"])("rechaza %j con INVALID", (date) => {
      expect(violationsOf({ date })).toEqual([{ field: "date", code: "INVALID" }]);
    });
  });

  describe("importe", () => {
    it.each([0, -500])("rechaza %d con AMOUNT_NOT_POSITIVE", (amountCents) => {
      expect(violationsOf({ amountCents })).toEqual([{ field: "amountCents", code: "AMOUNT_NOT_POSITIVE" }]);
    });

    it.each([12.5, 2147483648, Number.NaN, Number.POSITIVE_INFINITY])("rechaza %d con INVALID", (amountCents) => {
      expect(violationsOf({ amountCents })).toEqual([{ field: "amountCents", code: "INVALID" }]);
    });

    it("acepta el máximo, 2147483647", () => {
      expect(violationsOf({ amountCents: 2147483647 })).toEqual([]);
    });
  });

  describe("categoría", () => {
    it("tiene las cinco categorías en el orden del PRD", () => {
      expect(CATEGORIES).toEqual(["MEALS_ALLOWANCE", "TRAVEL", "OFFICE_SUPPLIES", "CLIENT_MEALS", "OTHER"]);
    });

    it.each([...CATEGORIES])("acepta %s", (category) => {
      expect(violationsOf({ category })).toEqual([]);
    });

    it.each(["FUEL", "meals_allowance", "Dietas"])("rechaza %j con UNKNOWN_CATEGORY", (category) => {
      expect(violationsOf({ category })).toEqual([{ field: "category", code: "UNKNOWN_CATEGORY" }]);
    });
  });

  describe("concepto", () => {
    it.each(["", "   "])("rechaza %j con REQUIRED", (concept) => {
      expect(violationsOf({ concept })).toEqual([{ field: "concept", code: "REQUIRED" }]);
    });

    it("rechaza 201 caracteres con CONCEPT_LENGTH", () => {
      expect(violationsOf({ concept: "a".repeat(201) })).toEqual([{ field: "concept", code: "CONCEPT_LENGTH" }]);
    });

    it("acepta 200 caracteres", () => {
      expect(violationsOf({ concept: "a".repeat(200) })).toEqual([]);
    });

    it("acepta 200 caracteres rodeados de espacios y los devuelve recortados", () => {
      const result = checkExpenseData({ ...valid, concept: `  ${"a".repeat(200)}  ` }, TODAY);

      expect(result).toEqual({ ok: true, value: { ...valid, concept: "a".repeat(200) } });
    });
  });

  it("devuelve las cuatro violaciones a la vez, en el orden date, amountCents, category, concept", () => {
    expect(violationsOf({ date: "2026-12-10", amountCents: 0, category: "FUEL", concept: "a".repeat(201) })).toEqual([
      { field: "date", code: "DATE_IN_FUTURE" },
      { field: "amountCents", code: "AMOUNT_NOT_POSITIVE" },
      { field: "category", code: "UNKNOWN_CATEGORY" },
      { field: "concept", code: "CONCEPT_LENGTH" },
    ]);
  });
});
