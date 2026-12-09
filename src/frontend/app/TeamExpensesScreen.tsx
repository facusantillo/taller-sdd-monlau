import { useEffect, useState } from "react";
import { type Expense, listExpenses } from "./api/client";
import { categoryLabel } from "./categories";
import { currentMonthInBrowser, dateLabel, monthLabel, nextMonth, previousMonth } from "./dates";
import { formatEuros } from "./money";
import { STATUS_FILTERS, type StatusFilter, statusLabel } from "./statuses";

/** A person who recorded an expense of the list, an option of the "Persona" filter. */
export interface Person {
  id: string;
  name: string;
}

/**
 * The "Persona" filter (D-102): everyone, or one person with the options the
 * list had with everyone, kept so they survive the filtered list and the way
 * back from the detail.
 */
export type PersonFilter = { authorId: undefined } | { authorId: string; people: Person[] };

/** Where "Gastos del equipo" is (D-102). App keeps it to come back from the detail or the form. */
export type TeamPlace =
  | { mode: "pending-all"; person: PersonFilter }
  | { mode: "month"; month: string; status: StatusFilter; person: PersonFilter };

const EVERYONE: PersonFilter = { authorId: undefined };

type Load = { kind: "loading" } | { kind: "ok"; expenses: Expense[] } | { kind: "failed" };

/** The authors of a list, once each, by name (D-102). */
function peopleOf(expenses: Expense[]): Person[] {
  const byId = new Map(expenses.map(({ author }) => [author.id, author]));
  return [...byId.values()].map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** What the list says when it has no expense (D-103). */
function emptyText(place: TeamPlace): string {
  const filtered = place.person.authorId !== undefined;
  if (place.mode === "pending-all") return filtered ? "No hay gastos con esos filtros." : "No hay gastos Pendientes en el equipo.";
  return filtered || place.status !== "ALL"
    ? `No hay gastos con esos filtros en ${monthLabel(place.month)}.`
    : `No hay gastos del equipo en ${monthLabel(place.month)}.`;
}

/**
 * "Gastos del equipo" (RF-11, D-102, D-103): a manager's list of the team's
 * expenses, their own marked "Tuyo". Two modes: every PENDING expense of any
 * month, each with its period; or one month, with the same month navigation
 * and status filter as "Mis gastos". Both filter by person. A controlled
 * screen: App owns the place, and the screen asks the API for the list of
 * every new place (or again with Reintentar).
 */
export function TeamExpensesScreen({
  place,
  viewerId,
  notice,
  onChangePlace,
  onOpen,
  onHome,
  onLoggedOut,
}: {
  place: TeamPlace;
  viewerId: string;
  /** A notice to show, such as an expense just deleted from its detail. */
  notice?: string | undefined;
  onChangePlace: (place: TeamPlace) => void;
  onOpen: (id: string) => void;
  onHome: () => void;
  onLoggedOut: () => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const month = place.mode === "month" ? place.month : undefined;
  const status: StatusFilter = place.mode === "month" ? place.status : "PENDING";
  const { authorId } = place.person;

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ kind: "loading" });
    void (async () => {
      const result = await listExpenses(
        { scope: "all", period: month, status: status === "ALL" ? undefined : status, authorId },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (result.kind === "ok") setLoad({ kind: "ok", expenses: result.expenses });
      else if (result.kind === "unauthenticated") onLoggedOut();
      else setLoad({ kind: "failed" });
    })();
    return () => controller.abort();
    // Asks again only for a new place or Reintentar: a new onLoggedOut from App
    // (a new render) is no reason to ask the API again.
  }, [month, status, authorId, attempt]);

  // With everyone, the options come from the list just loaded; with one person, from the place.
  const people = place.person.authorId !== undefined ? place.person.people : load.kind === "ok" ? peopleOf(load.expenses) : [];

  const chooseStatus = (next: StatusFilter) => {
    if (place.mode === "month") onChangePlace({ mode: "month", month: place.month, status: next, person: EVERYONE });
    else if (next !== "PENDING") onChangePlace({ mode: "month", month: currentMonthInBrowser(), status: next, person: EVERYONE });
  };
  const choosePerson = (id: string) => {
    const person: PersonFilter = id === "" ? EVERYONE : { authorId: id, people };
    onChangePlace({ ...place, person });
  };
  const goToMonth = (next: string) => onChangePlace({ mode: "month", month: next, status, person: EVERYONE });

  return (
    <main className="page">
      <h1 className="page__title">Gastos del equipo</h1>
      {notice && (
        <p className="notice notice--success" role="status">
          {notice}
        </p>
      )}
      {place.mode === "pending-all" ? (
        <h2 className="month-nav__title team__mode">Pendientes de todos los meses</h2>
      ) : (
        <div className="month-nav">
          <button className="button button--secondary" type="button" onClick={() => goToMonth(previousMonth(place.month))}>
            Mes anterior
          </button>
          <h2 className="month-nav__title">{monthLabel(place.month)}</h2>
          <button
            className="button button--secondary"
            type="button"
            disabled={place.month >= currentMonthInBrowser()}
            onClick={() => goToMonth(nextMonth(place.month))}
          >
            Mes siguiente
          </button>
        </div>
      )}
      <div className="team__filters">
        <div className="field expenses__filter">
          <label className="field__label" htmlFor="team-status">
            Estado
          </label>
          <select
            id="team-status"
            className="field__input"
            value={status}
            onChange={(event) => chooseStatus(event.target.value as StatusFilter)}
          >
            {STATUS_FILTERS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field expenses__filter">
          <label className="field__label" htmlFor="team-person">
            Persona
          </label>
          <select id="team-person" className="field__input" value={authorId ?? ""} onChange={(event) => choosePerson(event.target.value)}>
            <option value="">Todas</option>
            {people.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {place.mode === "month" && (
        <div className="page__actions team__back">
          <button className="button button--secondary" type="button" onClick={() => onChangePlace({ mode: "pending-all", person: EVERYONE })}>
            Pendientes de todos los meses
          </button>
        </div>
      )}
      {load.kind === "loading" && (
        <p className="status" role="status" aria-live="polite">
          Cargando los gastos del equipo…
        </p>
      )}
      {load.kind === "failed" && (
        <div className="expenses__failure">
          <p className="alert" role="alert">
            No se han podido cargar los gastos del equipo.
          </p>
          <button className="button button--secondary" type="button" onClick={() => setAttempt((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {load.kind === "ok" && load.expenses.length === 0 && <p className="expenses__empty">{emptyText(place)}</p>}
      {load.kind === "ok" && load.expenses.length > 0 && (
        <ul className="expenses">
          {load.expenses.map((expense) => (
            <li key={expense.id}>
              <button className="expense" type="button" onClick={() => onOpen(expense.id)}>
                <span className="expense__concept">{expense.concept}</span>
                <span className="expense__amount">{formatEuros(expense.amountCents)}</span>
                <span className="expense__meta">
                  <span>{dateLabel(expense.date)}</span>
                  {place.mode === "pending-all" && <span>{monthLabel(expense.period)}</span>}
                  <span>{categoryLabel(expense.category)}</span>
                  <span className={`expense__status expense__status--${expense.status.toLowerCase()}`}>
                    {statusLabel(expense.status)}
                  </span>
                  <span className="expense__author">{expense.author.name}</span>
                  {expense.author.id === viewerId && <span className="expense__own">Tuyo</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="page__actions">
        <button className="button button--secondary" type="button" onClick={onHome}>
          Volver al inicio
        </button>
      </div>
    </main>
  );
}
