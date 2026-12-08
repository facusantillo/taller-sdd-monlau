import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { type LoginResult, login, type Profile } from "./api/client";
import { UNAVAILABLE_MESSAGE } from "./messages";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Escribe tu correo.").pipe(z.email("Escribe un correo válido.")),
  password: z.string().min(1, "Escribe tu contraseña."),
});

type LoginFields = z.input<typeof loginSchema>;

/** The Spanish message for a failed login (D-64). */
function failureMessage(result: Exclude<LoginResult, { kind: "ok" }>): string {
  switch (result.kind) {
    case "invalid-credentials":
      return "El correo o la contraseña no son correctos.";
    case "throttled": {
      const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
      return `Demasiados intentos fallidos. Vuelve a intentarlo dentro de ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
    }
    case "unavailable":
      return UNAVAILABLE_MESSAGE;
  }
}

/** Login screen: checks the fields, then asks the API and reports the profile or the error. */
export function LoginScreen({ onLoggedIn }: { onLoggedIn: (profile: Profile) => void }) {
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFields, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (credentials) => {
    setFailure(null);
    const result = await login(credentials);
    if (result.kind === "ok") onLoggedIn(result.profile);
    else setFailure(failureMessage(result));
  });

  return (
    <main className="page">
      <h1 className="page__title">Iniciar sesión</h1>
      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="login-email">
            Correo
          </label>
          <input
            id="login-email"
            className="field__input"
            type="email"
            autoComplete="username"
            inputMode="email"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            {...register("email")}
          />
          {errors.email && (
            <p id="login-email-error" className="field__error">
              {errors.email.message}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="login-password">
            Contraseña
          </label>
          <input
            id="login-password"
            className="field__input"
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "login-password-error" : undefined}
            {...register("password")}
          />
          {errors.password && (
            <p id="login-password-error" className="field__error">
              {errors.password.message}
            </p>
          )}
        </div>
        {failure && (
          <p className="alert" role="alert">
            {failure}
          </p>
        )}
        <button className="button" type="submit" disabled={isSubmitting}>
          Entrar
        </button>
      </form>
    </main>
  );
}
