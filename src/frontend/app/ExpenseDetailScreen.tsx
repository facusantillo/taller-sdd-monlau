import { useEffect, useState } from "react";
import { type ExpenseDetail, getExpense } from "./api/client";
import { categoryLabel } from "./categories";
import { dateLabel, instantLabel, monthLabel } from "./dates";
import { formatEuros } from "./money";
import { EVENT_LABELS, statusLabel } from "./statuses";

type Load = { kind: "loading" } | { kind: "ok"; expense: ExpenseDetail } | { kind: "not-found" } | { kind: "failed" };

/** "el 09/12/2026 a las 10:30", in the browser's own time zone (D-81). */
function when(iso: string): string {
  const { date, time } = instantLabel(iso);
  return `el ${date} a las ${time}`;
}

/**
 * The detail of an expense (RF-09, D-81): its data, who recorded it and when,
 * and its history in the order the API gives it. "Volver a la lista" goes back
 * to the month and filter it was opened from (App keeps them).
 */
export function ExpenseDetailScreen({
  id,
  onBack,
  onLoggedOut,
}: {
  id: string;
  onBack: () => void;
  onLoggedOut: () => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ kind: "loading" });
    void (async () => {
      const result = await getExpense(id, controller.signal);
      if (controller.signal.aborted) return;
      if (result.kind === "ok") setLoad({ kind: "ok", expense: result.expense });
      else if (result.kind === "not-found") setLoad({ kind: "not-found" });
      else if (result.kind === "unauthenticated") onLoggedOut();
      else setLoad({ kind: "failed" });
    })();
    return () => controller.abort();
    // Asks again only for another expense or Reintentar, as MyExpensesScreen.
  }, [id, attempt]);

  return (
    <main className="page">
      <h1 className="page__title">Detalle del gasto</h1>
      {load.kind === "loading" && (
        <p className="status" role="status" aria-live="polite">
          Cargando el gasto…
        </p>
      )}
      {load.kind === "not-found" && (
        <p className="alert" role="alert">
          Este gasto no existe o ya no está disponible.
        </p>
      )}
      {load.kind === "failed" && (
        <div className="expenses__failure">
          <p className="alert" role="alert">
            No se ha podido cargar el gasto.
          </p>
          <button className="button button--secondary" type="button" onClick={() => setAttempt((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {load.kind === "ok" && <Detail expense={load.expense} />}
      <div className="page__actions">
        <button className="button button--secondary" type="button" onClick={onBack}>
          Volver a la lista
        </button>
      </div>
    </main>
  );
}

function Detail({ expense }: { expense: ExpenseDetail }) {
  const data: [string, string][] = [
    ["Fecha", dateLabel(expense.date)],
    ["Importe", formatEuros(expense.amountCents)],
    ["Categoría", categoryLabel(expense.category)],
    ["Concepto", expense.concept],
    ["Periodo", monthLabel(expense.period)],
    ["Estado", statusLabel(expense.status)],
  ];
  return (
    <>
      <dl className="detail">
        {data.map(([label, value]) => (
          <div className="detail__row" key={label}>
            <dt className="detail__label">{label}</dt>
            <dd className="detail__value">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="detail__author">
        Apuntado por {expense.author.name} {when(expense.createdAt)}.
      </p>
      <h2 className="detail__history-title" id="expense-history">
        Historial
      </h2>
      <ol className="history" aria-labelledby="expense-history">
        {expense.history.map((event, index) => (
          <li className="history__event" key={`${event.type}-${event.at}-${index}`}>
            <span className="history__type">{EVENT_LABELS[event.type]}</span>
            {` · ${event.actor.name}, ${when(event.at)}`}
            {event.reason !== null && <p className="history__reason">Motivo: {event.reason}</p>}
          </li>
        ))}
      </ol>
    </>
  );
}
