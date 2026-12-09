import type { ExpenseEvent, ExpenseStatus } from "./api/client";

/** Spanish labels of the statuses of an expense (D-12), as the list and the detail show them. */
const STATUS_LABELS: Record<ExpenseStatus, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobado",
  REJECTED: "Rechazado",
};

export function statusLabel(status: ExpenseStatus): string {
  return STATUS_LABELS[status];
}

/** The status filter of "Mis gastos": ALL asks the API without status. */
export type StatusFilter = ExpenseStatus | "ALL";

export const STATUS_FILTERS: readonly { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Todos" },
  { value: "PENDING", label: "Pendientes" },
  { value: "APPROVED", label: "Aprobados" },
  { value: "REJECTED", label: "Rechazados" },
];

/** What each event of the history says (D-33). */
export const EVENT_LABELS: Record<ExpenseEvent["type"], string> = {
  CREATED: "Apuntado",
  APPROVED: "Aprobado",
  REJECTED: "Rechazado",
  REVERTED: "Devuelto a Pendiente",
};
