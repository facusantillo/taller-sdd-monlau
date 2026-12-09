import { useEffect, useState } from "react";
import { type Expense, fetchAvailability, getProfile, type Profile } from "./api/client";
import { categoryLabel } from "./categories";
import { ChangePasswordScreen, type ChangePasswordMode } from "./ChangePasswordScreen";
import { monthLabel, monthOfDate } from "./dates";
import { ExpenseFormScreen } from "./ExpenseFormScreen";
import { HomeScreen } from "./HomeScreen";
import { LoginScreen } from "./LoginScreen";
import { UNAVAILABLE_MESSAGE } from "./messages";
import { formatEuros } from "./money";

type AppState =
  | { screen: "checking" }
  | { screen: "unavailable" }
  | { screen: "login" }
  | { screen: "home"; profile: Profile; notice?: string }
  | { screen: "change-password"; profile: Profile; mode: ChangePasswordMode }
  | { screen: "new-expense"; profile: Profile };

const PASSWORD_CHANGED = "Tu contraseña se ha cambiado.";

/**
 * The notice after recording an expense (D-75): amount, category and period,
 * and the month of its date when it counts in another period (RK-01).
 */
function expenseRecordedNotice({ amountCents, category, date, period }: Expense): string {
  const base = `Gasto apuntado: ${formatEuros(amountCents)} en ${categoryLabel(category)}, periodo ${monthLabel(period)}`;
  const dateMonth = monthOfDate(date);
  return dateMonth === period ? `${base}.` : `${base} (su fecha es de ${monthLabel(dateMonth)}).`;
}

/** With a temporary password, the person goes to the required change instead of home (D-27, D-69). */
function entryState(profile: Profile): AppState {
  return profile.mustChangePassword
    ? { screen: "change-password", profile, mode: "required" }
    : { screen: "home", profile };
}

/**
 * Chooses the screen without a router (D-64, D-69): checking → unavailable, or
 * checking → login (GET /me says 401), required password change (200 with a
 * temporary password) or home (200). From home, the expense form, which goes
 * back home on Cancel or with a notice once recorded (D-75). The session check
 * runs only once the service answered, so both steps share the "checking" message.
 */
export function App() {
  const [state, setState] = useState<AppState>({ screen: "checking" });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      const availability = await fetchAvailability(signal);
      if (signal.aborted) return;
      if (availability === "unavailable") {
        setState({ screen: "unavailable" });
        return;
      }
      const session = await getProfile(signal);
      if (signal.aborted) return;
      if (session.kind === "ok") setState(entryState(session.profile));
      else if (session.kind === "unauthenticated") setState({ screen: "login" });
      else setState({ screen: "unavailable" });
    })();
    return () => controller.abort();
  }, []);

  switch (state.screen) {
    case "login":
      return <LoginScreen onLoggedIn={(profile) => setState(entryState(profile))} />;
    case "home": {
      const { profile } = state;
      return (
        <HomeScreen
          profile={profile}
          notice={state.notice}
          onLoggedOut={() => setState({ screen: "login" })}
          onChangePassword={() => setState({ screen: "change-password", profile, mode: "voluntary" })}
          onNewExpense={() => setState({ screen: "new-expense", profile })}
        />
      );
    }
    case "change-password": {
      const { profile } = state;
      return (
        <ChangePasswordScreen
          mode={state.mode}
          onChanged={() =>
            setState({ screen: "home", profile: { ...profile, mustChangePassword: false }, notice: PASSWORD_CHANGED })
          }
          onCancel={() => setState({ screen: "home", profile })}
          onLoggedOut={() => setState({ screen: "login" })}
        />
      );
    }
    case "new-expense": {
      const { profile } = state;
      return (
        <ExpenseFormScreen
          onRegistered={(expense) => setState({ screen: "home", profile, notice: expenseRecordedNotice(expense) })}
          onCancel={() => setState({ screen: "home", profile })}
          onLoggedOut={() => setState({ screen: "login" })}
        />
      );
    }
    case "checking":
    case "unavailable":
      return (
        <main className="page">
          <h1 className="page__title">Gastos del equipo</h1>
          <p className={`status status--${state.screen}`} role="status" aria-live="polite">
            {state.screen === "checking" ? "Comprobando el servicio…" : UNAVAILABLE_MESSAGE}
          </p>
        </main>
      );
  }
}
