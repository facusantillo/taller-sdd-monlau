import { describe, expect, it } from "vitest";
import { EVENT_LABELS, STATUS_FILTERS, statusLabel } from "../app/statuses";

// Spanish labels of statuses, filter options and history events (D-81).

describe("statusLabel", () => {
  it.each([
    ["PENDING", "Pendiente"],
    ["APPROVED", "Aprobado"],
    ["REJECTED", "Rechazado"],
  ] as const)("%s es %s", (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });
});

describe("STATUS_FILTERS", () => {
  it("ofrece Todos, Pendientes, Aprobados y Rechazados, en ese orden", () => {
    expect(STATUS_FILTERS).toEqual([
      { value: "ALL", label: "Todos" },
      { value: "PENDING", label: "Pendientes" },
      { value: "APPROVED", label: "Aprobados" },
      { value: "REJECTED", label: "Rechazados" },
    ]);
  });
});

describe("EVENT_LABELS", () => {
  it("nombra los cuatro eventos del historial", () => {
    expect(EVENT_LABELS).toEqual({
      CREATED: "Apuntado",
      APPROVED: "Aprobado",
      REJECTED: "Rechazado",
      REVERTED: "Devuelto a Pendiente",
    });
  });
});
