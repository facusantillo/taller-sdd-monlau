import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { type FieldError, type UseFormRegisterReturn, useForm } from "react-hook-form";
import { z } from "zod";
import { changePassword, type NewPasswordReason } from "./api/client";
import { LogoutButton } from "./LogoutButton";
import { tooManyAttemptsMessage, UNAVAILABLE_MESSAGE } from "./messages";

/** Minimum length of a password (D-40), the same rule the API applies. */
const PASSWORD_MIN_LENGTH = 12;

const MESSAGES = {
  currentRequired: "Escribe tu contraseña actual.",
  newRequired: "Escribe la nueva contraseña.",
  repeatRequired: "Repite la nueva contraseña.",
  tooShort: "La nueva contraseña necesita al menos 12 caracteres.",
  sameAsCurrent: "La nueva contraseña debe ser distinta de la actual.",
  mismatch: "Las contraseñas no coinciden.",
  wrongCurrent: "La contraseña actual no es correcta.",
  invalidNew: "La nueva contraseña no es válida.",
};

const NEW_PASSWORD_MESSAGES: Record<NewPasswordReason, string> = {
  TOO_SHORT: MESSAGES.tooShort,
  SAME_AS_CURRENT: MESSAGES.sameAsCurrent,
  INVALID: MESSAGES.invalidNew,
};

/**
 * Every rule in one place, so all fields are checked at once: the API's policy
 * (at least 12 characters and different from the current one, D-66) plus the
 * repeated password, which only the interface checks (D-69).
 */
const changePasswordSchema = z
  .object({ currentPassword: z.string(), newPassword: z.string(), repeatPassword: z.string() })
  .superRefine(({ currentPassword, newPassword, repeatPassword }, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!currentPassword) fail("currentPassword", MESSAGES.currentRequired);
    if (!newPassword) fail("newPassword", MESSAGES.newRequired);
    else if (newPassword.length < PASSWORD_MIN_LENGTH) fail("newPassword", MESSAGES.tooShort);
    else if (newPassword === currentPassword) fail("newPassword", MESSAGES.sameAsCurrent);
    if (!repeatPassword) fail("repeatPassword", MESSAGES.repeatRequired);
    else if (newPassword && repeatPassword !== newPassword) fail("repeatPassword", MESSAGES.mismatch);
  });

type ChangePasswordFields = z.infer<typeof changePasswordSchema>;

/** required: temporary password, no way around it (D-27). voluntary: from the home screen, with Cancel. */
export type ChangePasswordMode = "required" | "voluntary";

function PasswordField({
  id,
  label,
  autoComplete,
  error,
  registration,
}: {
  id: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  error: FieldError | undefined;
  registration: UseFormRegisterReturn;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="field__input"
        type="password"
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...registration}
      />
      {error && (
        <p id={errorId} className="field__error">
          {error.message}
        </p>
      )}
    </div>
  );
}

/** Password change screen (RF-19, D-69): the same form for the required and the voluntary change. */
export function ChangePasswordScreen({
  mode,
  onChanged,
  onCancel,
  onLoggedOut,
}: {
  mode: ChangePasswordMode;
  onChanged: () => void;
  onCancel: () => void;
  /** The person is out: they logged out, or their session had expired. */
  onLoggedOut: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFields>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", repeatPassword: "" },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setFailure(null);
    const result = await changePassword({ currentPassword, newPassword });
    switch (result.kind) {
      case "ok":
        onChanged();
        return;
      case "invalid-current-password":
        setError("currentPassword", { type: "server", message: MESSAGES.wrongCurrent });
        return;
      case "invalid-new-password":
        setError("newPassword", { type: "server", message: NEW_PASSWORD_MESSAGES[result.reason] });
        return;
      case "throttled":
        setFailure(tooManyAttemptsMessage(result.retryAfterSeconds));
        return;
      case "unauthenticated":
        onLoggedOut();
        return;
      case "unavailable":
        setFailure(UNAVAILABLE_MESSAGE);
        return;
    }
  });

  return (
    <main className="page">
      <h1 className="page__title">Cambiar contraseña</h1>
      {mode === "required" && (
        <p className="notice">Tu contraseña es temporal. Para seguir, elige una nueva de al menos 12 caracteres.</p>
      )}
      <form className="form" onSubmit={onSubmit} noValidate>
        <PasswordField
          id="current-password"
          label="Contraseña actual"
          autoComplete="current-password"
          error={errors.currentPassword}
          registration={register("currentPassword")}
        />
        <PasswordField
          id="new-password"
          label="Nueva contraseña"
          autoComplete="new-password"
          error={errors.newPassword}
          registration={register("newPassword")}
        />
        <PasswordField
          id="repeat-password"
          label="Repite la nueva contraseña"
          autoComplete="new-password"
          error={errors.repeatPassword}
          registration={register("repeatPassword")}
        />
        {failure && (
          <p className="alert" role="alert">
            {failure}
          </p>
        )}
        <button className="button" type="submit" disabled={isSubmitting}>
          Cambiar contraseña
        </button>
        {mode === "voluntary" && (
          <button className="button button--secondary" type="button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </form>
      {mode === "required" && (
        <div className="page__actions">
          <LogoutButton onLoggedOut={onLoggedOut} />
        </div>
      )}
    </main>
  );
}
