import { useEffect, useState } from "react";
import { type Expense, listMyExpenses } from "./api/client";
import { categoryLabel } from "./categories";
import { currentMonthInBrowser, dateLabel, monthLabel, nextMonth, previousMonth } from "./dates";
import { formatEuros } from "./money";
import { STATUS_FILTERS, type StatusFilter, statusLabel } from "./statuses";

/** Where the list is: a month and a status filter. App keeps it to come back from the detail or the form (D-81). */
export interface ListPlace {
  month: string;
  status: StatusFilter;
}

type Load = { kind: "loading" } | { kind: "ok"; expenses: Expense[] } | { kind: "failed" };

/**
 * "Mis gastos" (RF-10, D-81): the person's own expenses of one month, with a
 * status filter. A controlled screen: App owns the place, and the screen asks
 * the API for the list of every new place (or again with Reintentar).
 */
export function MyExpensesScreen({
  place,
  notice,
  onChangePlace,
  onOpen,
  onNewExpense,
  onHome,
  onLoggedOut,
}: {
  place: ListPlace;
  notice?: string | undefined;
  onChangePlace: (place: ListPlace) => void;
  onOpen: (id: string) => void;
  onNewExpense: () => void;
  onHome: () => void;
  onLoggedOut: () => void;
}) {
  const { month, status } = place;
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const isCurrentMonth = month >= currentMonthInBrowser();

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ kind: "loading" });
    void (async () => {
      const result = await listMyExpenses({ period: month, status: status === "ALL" ? undefined : status }, controller.signal);
      if (controller.signal.aborted) return;
      if (result.kind === "ok") setLoad({ kind: "ok", expenses: result.expenses });
      else if (result.kind === "unauthenticated") onLoggedOut();
      else setLoad({ kind: "failed" });
    })();
    return () => controller.abort();
    // Asks again only for a new place or Reintentar: a new onLoggedOut from App
    // (a new render) is no reason to ask the API again.
  }, [month, status, attempt]);

  const empty =
    status === "ALL"
      ? `No tienes gastos en ${monthLabel(month)}.`
      : `No tienes gastos con ese estado en ${monthLabel(month)}.`;

  return (
    <main className="page">
      <h1 className="page__title">Mis gastos</h1>
      {notice && (
        <p className="notice notice--success" role="status">
          {notice}
        </p>
      )}
      <div className="month-nav">
        <button className="button button--secondary" type="button" onClick={() => onChangePlace({ month: previousMonth(month), status })}>
          Mes anterior
        </button>
        <h2 className="month-nav__title">{monthLabel(month)}</h2>
        <button
          className="button button--secondary"
          type="button"
          disabled={isCurrentMonth}
          onClick={() => onChangePlace({ month: nextMonth(month), status })}
        >
          Mes siguiente
        </button>
      </div>
      <div className="field expenses__filter">
        <label className="field__label" htmlFor="expenses-status">
          Estado
        </label>
        <select
          id="expenses-status"
          className="field__input"
          value={status}
          onChange={(event) => onChangePlace({ month, status: event.target.value as StatusFilter })}
        >
          {STATUS_FILTERS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {load.kind === "loading" && (
        <p className="status" role="status" aria-live="polite">
          Cargando tus gastos…
        </p>
      )}
      {load.kind === "failed" && (
        <div className="expenses__failure">
          <p className="alert" role="alert">
            No se han podido cargar tus gastos.
          </p>
          <button className="button button--secondary" type="button" onClick={() => setAttempt((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {load.kind === "ok" && load.expenses.length === 0 && <p className="expenses__empty">{empty}</p>}
      {load.kind === "ok" && load.expenses.length > 0 && (
        <ul className="expenses">
          {load.expenses.map((expense) => (
            <li key={expense.id}>
              <button className="expense" type="button" onClick={() => onOpen(expense.id)}>
                <span className="expense__concept">{expense.concept}</span>
                <span className="expense__amount">{formatEuros(expense.amountCents)}</span>
                <span className="expense__meta">
                  <span>{dateLabel(expense.date)}</span>
                  <span>{categoryLabel(expense.category)}</span>
                  <span className={`expense__status expense__status--${expense.status.toLowerCase()}`}>
                    {statusLabel(expense.status)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="page__actions">
        <button className="button" type="button" onClick={onNewExpense}>
          Apuntar gasto
        </button>
        <button className="button button--secondary" type="button" onClick={onHome}>
          Volver al inicio
        </button>
      </div>
    </main>
  );
}
