import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

/** Longest reason, after trimming (RF-07): the same rule the API applies. */
const REASON_MAX_LENGTH = 500;

const MESSAGES = {
  REQUIRED: "Escribe el motivo del rechazo.",
  REASON_LENGTH: "El motivo no puede tener más de 500 caracteres.",
  INVALID: "El motivo debe ser un texto.",
};

const rejectFormSchema = z.object({
  reason: z
    .string()
    .transform((reason) => reason.trim())
    .pipe(z.string().min(1, MESSAGES.REQUIRED).max(REASON_MAX_LENGTH, MESSAGES.REASON_LENGTH)),
});

type RejectFormInput = z.input<typeof rejectFormSchema>;
type RejectFormOutput = z.output<typeof rejectFormSchema>;

/**
 * The reason of a rejection, in the detail itself (RF-07, D-95). It checks the
 * same rules as the API and sends the reason trimmed. onConfirm makes the
 * request and answers the code the API gave the reason, if it refused it;
 * its message then goes next to the field and the text stays.
 */
export function RejectExpenseForm({
  onConfirm,
  onCancel,
}: {
  onConfirm: (reason: string) => Promise<string | undefined>;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RejectFormInput, unknown, RejectFormOutput>({
    resolver: zodResolver(rejectFormSchema),
    defaultValues: { reason: "" },
  });

  const onSubmit = handleSubmit(async ({ reason }) => {
    const code = await onConfirm(reason);
    if (code === undefined) return;
    setError("reason", { type: "server", message: MESSAGES[code as keyof typeof MESSAGES] ?? MESSAGES.INVALID });
  });

  const error = errors.reason;
  return (
    <form className="form reject" onSubmit={onSubmit} noValidate>
      <div className="field">
        <label className="field__label" htmlFor="reject-reason">
          Motivo del rechazo
        </label>
        <textarea
          id="reject-reason"
          className="field__input reject__reason"
          rows={3}
          {...(error ? { "aria-invalid": true, "aria-describedby": "reject-reason-error" } : {})}
          {...register("reason")}
        />
        {error && (
          <p id="reject-reason-error" className="field__error">
            {error.message}
          </p>
        )}
      </div>
      <button className="button button--danger" type="submit" disabled={isSubmitting}>
        Confirmar rechazo
      </button>
      <button className="button button--secondary" type="button" disabled={isSubmitting} onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}
