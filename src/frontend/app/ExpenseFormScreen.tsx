import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useState } from "react";
import { type FieldError, useForm } from "react-hook-form";
import { z } from "zod";
import { type Expense, registerExpense } from "./api/client";
import { CATEGORIES } from "./categories";
import { todayInBrowser } from "./dates";
import { type EurosError, parseEuros } from "./money";

/** Longest concept, after trimming (D-71): the same rule the API applies. */
const CONCEPT_MAX_LENGTH = 200;

const MESSAGES = {
  dateRequired: "Indica la fecha del gasto.",
  dateInFuture: "La fecha no puede ser posterior a hoy.",
  dateTooOld: "La fecha no puede tener más de 90 días.",
  dateInvalid: "La fecha no es válida.",
  amountRequired: "Indica el importe.",
  categoryRequired: "Elige una categoría.",
  conceptRequired: "Escribe el concepto.",
  conceptTooLong: "El concepto admite como máximo 200 caracteres.",
  failed: "No se ha podido guardar el gasto. Inténtalo de nuevo.",
};

const AMOUNT_MESSAGES: Record<EurosError, string> = {
  FORMAT: "Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50.",
  TOO_MANY_DECIMALS: "El importe admite como máximo dos decimales.",
  NOT_POSITIVE: "El importe tiene que ser mayor que cero.",
  TOO_LARGE: "El importe es demasiado alto.",
};

type FormField = "date" | "amount" | "category" | "concept";

/**
 * The message for each code the API can return, per field of the API (D-37).
 * Whether the date is in the future or too old only the API knows: the
 * browser does not know what day it is in the installation's time zone (D-75).
 */
const API_ERRORS: Record<string, { field: FormField; messages: Record<string, string> }> = {
  date: {
    field: "date",
    messages: {
      REQUIRED: MESSAGES.dateRequired,
      INVALID: MESSAGES.dateInvalid,
      DATE_IN_FUTURE: MESSAGES.dateInFuture,
      DATE_TOO_OLD: MESSAGES.dateTooOld,
    },
  },
  amountCents: {
    field: "amount",
    messages: {
      REQUIRED: MESSAGES.amountRequired,
      INVALID: AMOUNT_MESSAGES.FORMAT,
      AMOUNT_NOT_POSITIVE: AMOUNT_MESSAGES.NOT_POSITIVE,
    },
  },
  category: { field: "category", messages: { REQUIRED: MESSAGES.categoryRequired, UNKNOWN_CATEGORY: MESSAGES.categoryRequired } },
  concept: {
    field: "concept",
    messages: { REQUIRED: MESSAGES.conceptRequired, CONCEPT_LENGTH: MESSAGES.conceptTooLong },
  },
};

/** Every rule the interface can check, all fields at once. */
const expenseFormSchema = z
  .object({ date: z.string(), amount: z.string(), category: z.string(), concept: z.string() })
  .superRefine(({ date, amount, category, concept }, ctx) => {
    const fail = (path: FormField, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!date) fail("date", MESSAGES.dateRequired);
    if (!amount.trim()) fail("amount", MESSAGES.amountRequired);
    else {
      const parsed = parseEuros(amount);
      if (!parsed.ok) fail("amount", AMOUNT_MESSAGES[parsed.reason]);
    }
    if (!category) fail("category", MESSAGES.categoryRequired);
    const trimmed = concept.trim();
    if (!trimmed) fail("concept", MESSAGES.conceptRequired);
    else if (trimmed.length > CONCEPT_MAX_LENGTH) fail("concept", MESSAGES.conceptTooLong);
  });

type ExpenseFormFields = z.infer<typeof expenseFormSchema>;

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error: FieldError | undefined;
  children: (aria: { "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children(error ? { "aria-invalid": true, "aria-describedby": errorId } : {})}
      {error && (
        <p id={errorId} className="field__error">
          {error.message}
        </p>
      )}
    </div>
  );
}

/** Form to record an expense in one step (RF-24, D-24, D-75), proposing today's date. */
export function ExpenseFormScreen({
  onRegistered,
  onCancel,
  onLoggedOut,
}: {
  onRegistered: (expense: Expense) => void;
  onCancel: () => void;
  /** The session had expired. */
  onLoggedOut: () => void;
}) {
  const [today] = useState(todayInBrowser);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormFields>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: { date: today, amount: "", category: "", concept: "" },
  });

  const onSubmit = handleSubmit(async ({ date, amount, category, concept }) => {
    setFailure(null);
    const parsed = parseEuros(amount);
    if (!parsed.ok) return; // already refused by the schema
    const result = await registerExpense({ date, amountCents: parsed.cents, category, concept: concept.trim() });
    switch (result.kind) {
      case "ok":
        onRegistered(result.expense);
        return;
      case "invalid": {
        const known = result.errors.flatMap(({ field, code }) => {
          const target = API_ERRORS[field];
          const message = target?.messages[code];
          return target && message ? [{ field: target.field, message }] : [];
        });
        if (known.length === 0) setFailure(MESSAGES.failed);
        for (const { field, message } of known) setError(field, { type: "server", message });
        return;
      }
      case "unauthenticated":
        onLoggedOut();
        return;
      case "unavailable":
        setFailure(MESSAGES.failed);
        return;
    }
  });

  return (
    <main className="page">
      <h1 className="page__title">Apuntar gasto</h1>
      <form className="form" onSubmit={onSubmit} noValidate>
        <Field id="expense-date" label="Fecha" error={errors.date}>
          {(aria) => <input id="expense-date" className="field__input" type="date" max={today} {...aria} {...register("date")} />}
        </Field>
        <Field id="expense-amount" label="Importe en euros" error={errors.amount}>
          {(aria) => (
            <input
              id="expense-amount"
              className="field__input"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="12,50"
              {...aria}
              {...register("amount")}
            />
          )}
        </Field>
        <Field id="expense-category" label="Categoría" error={errors.category}>
          {(aria) => (
            <select id="expense-category" className="field__input" {...aria} {...register("category")}>
              <option value="">Elige una categoría</option>
              {CATEGORIES.map(({ code, label }) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="expense-concept" label="Concepto" error={errors.concept}>
          {(aria) => <input id="expense-concept" className="field__input" type="text" {...aria} {...register("concept")} />}
        </Field>
        {failure && (
          <p className="alert" role="alert">
            {failure}
          </p>
        )}
        <button className="button" type="submit" disabled={isSubmitting}>
          Apuntar gasto
        </button>
        <button className="button button--secondary" type="button" onClick={onCancel}>
          Cancelar
        </button>
      </form>
    </main>
  );
}
