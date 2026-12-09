import { useEffect, useState } from "react";
import {
  approveExpense,
  type DecisionResult,
  deleteExpense,
  type ExpenseDetail,
  getExpense,
  type Role,
  rejectExpense,
} from "./api/client";
import { categoryLabel } from "./categories";
import { dateLabel, instantLabel, monthLabel } from "./dates";
import { formatEuros } from "./money";
import { RejectExpenseForm } from "./RejectExpenseForm";
import { EVENT_LABELS, statusLabel } from "./statuses";

type Load = { kind: "loading" } | { kind: "ok"; expense: ExpenseDetail } | { kind: "not-found" } | { kind: "failed" };

/** A notice for the detail (D-88): success as a status, alert as an alert. */
export type Message = { tone: "success" | "alert"; text: string };

const DELETE_STALE = "Este gasto ya no está Pendiente: no se puede borrar.";
const DELETE_FAILED = "No se ha podido borrar el gasto. Inténtalo de nuevo.";
const APPROVED_NOTICE = "Gasto aprobado.";
const REJECTED_NOTICE = "Gasto rechazado.";
const DECISION_TAKEN = "Otra persona ya ha decidido sobre este gasto.";
const DECISION_CHANGED = "El gasto ha cambiado desde que lo abriste. Revísalo antes de decidir.";
const DECISION_FAILED = "No se ha podido guardar la decisión. Inténtalo de nuevo.";

/** "el 09/12/2026 a las 10:30", in the browser's own time zone (D-81). */
function when(iso: string): string {
  const { date, time } = instantLabel(iso);
  return `el ${date} a las ${time}`;
}

function Notice({ message }: { message: Message }) {
  return message.tone === "success" ? (
    <p className="notice notice--success" role="status">
      {message.text}
    </p>
  ) : (
    <p className="alert detail__alert" role="alert">
      {message.text}
    </p>
  );
}

/**
 * The detail of an expense (RF-09, D-81): its data, who recorded it and when,
 * and its history in the order the API gives it. "Volver a la lista" goes back
 * to the month and filter it was opened from (App keeps them). A PENDING
 * expense of the person of the session offers "Editar" and "Borrar" (D-88);
 * "Borrar" asks for confirmation in the page first. A PENDING expense of
 * another person offers a manager "Aprobar", at once, and "Rechazar", with the
 * reason in the page (D-95), both on the version shown (updatedAt).
 */
export function ExpenseDetailScreen({
  id,
  viewerId,
  viewerRole,
  message,
  onBack,
  onLoggedOut,
  onEdit,
  onDeleted,
}: {
  id: string;
  /** The person of the session: only the author edits or deletes (D-13). */
  viewerId: string;
  /** The role of the person of the session: only a manager decides (D-12). */
  viewerRole: Role;
  /** A notice from the previous screen, such as "Cambios guardados.". */
  message?: Message | undefined;
  onBack: () => void;
  onLoggedOut: () => void;
  onEdit: (expense: ExpenseDetail) => void;
  onDeleted: (expense: ExpenseDetail) => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionAlert, setActionAlert] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [decisionNotice, setDecisionNotice] = useState<Message | null>(null);
  // Once a decision is answered, the notice of the previous screen no longer applies.
  const [decided, setDecided] = useState(false);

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
    // Asks again only for another expense, Reintentar or a refused delete, as MyExpensesScreen.
  }, [id, attempt]);

  const confirmDelete = async (expense: ExpenseDetail) => {
    if (deleting) return;
    setDeleting(true);
    setActionAlert(null);
    const result = await deleteExpense(expense.id);
    if (result.kind === "ok") {
      onDeleted(expense);
      return;
    }
    setDeleting(false);
    setConfirming(false);
    switch (result.kind) {
      case "invalid-state":
        // Someone decided on it first (D-36): show what it is now.
        setActionAlert(DELETE_STALE);
        setAttempt((n) => n + 1);
        return;
      case "not-found":
        setLoad({ kind: "not-found" });
        return;
      case "unauthenticated":
        onLoggedOut();
        return;
      case "unavailable":
        setActionAlert(DELETE_FAILED);
        return;
    }
  };

  /**
   * Sends a decision and shows what it makes true (D-95). Answers the code the
   * API gave the reason, if it refused it, for the rejection form.
   */
  const decide = async (request: () => Promise<DecisionResult>): Promise<string | undefined> => {
    if (deciding) return undefined;
    setDeciding(true);
    setActionAlert(null);
    setDecisionNotice(null);
    const result = await request();
    setDeciding(false);
    setDecided(true);
    switch (result.kind) {
      case "ok":
        setRejecting(false);
        setLoad({ kind: "ok", expense: result.expense });
        setDecisionNotice({ tone: "success", text: result.expense.status === "APPROVED" ? APPROVED_NOTICE : REJECTED_NOTICE });
        return undefined;
      case "invalid": {
        const reason = result.errors.find((e) => e.field === "reason");
        if (reason) return reason.code;
        setActionAlert(DECISION_FAILED);
        return undefined;
      }
      case "invalid-state":
      case "changed":
        // Someone got there first (D-36): show what the expense is now.
        setRejecting(false);
        setActionAlert(result.kind === "changed" ? DECISION_CHANGED : DECISION_TAKEN);
        setAttempt((n) => n + 1);
        return undefined;
      case "not-found":
        setLoad({ kind: "not-found" });
        return undefined;
      case "unauthenticated":
        onLoggedOut();
        return undefined;
      case "unavailable":
        setActionAlert(DECISION_FAILED);
        return undefined;
    }
  };

  // Only a PENDING expense of the person of the session can change (D-13).
  const correctable =
    load.kind === "ok" && load.expense.status === "PENDING" && load.expense.author.id === viewerId ? load.expense : null;
  // Only a manager decides, only on a PENDING expense of another person (D-12, D-20).
  const decidable =
    load.kind === "ok" && viewerRole === "MANAGER" && load.expense.status === "PENDING" && load.expense.author.id !== viewerId
      ? load.expense
      : null;

  return (
    <main className="page">
      <h1 className="page__title">Detalle del gasto</h1>
      {message && !decided && load.kind !== "not-found" && <Notice message={message} />}
      {decisionNotice && load.kind !== "not-found" && <Notice message={decisionNotice} />}
      {actionAlert && load.kind !== "not-found" && <Notice message={{ tone: "alert", text: actionAlert }} />}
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
      {correctable !== null && confirming && (
        <div className="confirm" role="group" aria-labelledby="confirm-delete">
          <p className="confirm__question" id="confirm-delete">
            ¿Borrar este gasto? No se puede deshacer.
          </p>
          <button className="button button--danger" type="button" disabled={deleting} onClick={() => void confirmDelete(correctable)}>
            Sí, borrar
          </button>
          <button className="button button--secondary" type="button" disabled={deleting} onClick={() => setConfirming(false)}>
            No, conservarlo
          </button>
        </div>
      )}
      {decidable !== null && rejecting && (
        <RejectExpenseForm
          onConfirm={(reason) => decide(() => rejectExpense(decidable.id, { reason, updatedAt: decidable.updatedAt }))}
          onCancel={() => setRejecting(false)}
        />
      )}
      <div className="page__actions">
        {decidable !== null && !rejecting && (
          <>
            <button
              className="button"
              type="button"
              disabled={deciding}
              onClick={() => void decide(() => approveExpense(decidable.id, decidable.updatedAt))}
            >
              Aprobar
            </button>
            <button className="button button--secondary" type="button" disabled={deciding} onClick={() => setRejecting(true)}>
              Rechazar
            </button>
          </>
        )}
        {correctable !== null && !confirming && (
          <>
            <button className="button" type="button" onClick={() => onEdit(correctable)}>
              Editar
            </button>
            <button className="button button--secondary" type="button" onClick={() => setConfirming(true)}>
              Borrar
            </button>
          </>
        )}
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
