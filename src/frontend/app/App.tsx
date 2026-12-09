import { useEffect, useState } from "react";
import { type Expense, fetchAvailability, getProfile, type Profile } from "./api/client";
import { categoryLabel } from "./categories";
import { ChangePasswordScreen, type ChangePasswordMode } from "./ChangePasswordScreen";
import { currentMonthInBrowser, monthLabel, monthOfDate } from "./dates";
import { ExpenseDetailScreen } from "./ExpenseDetailScreen";
import { ExpenseFormScreen } from "./ExpenseFormScreen";
import { HomeScreen } from "./HomeScreen";
import { LoginScreen } from "./LoginScreen";
import { UNAVAILABLE_MESSAGE } from "./messages";
import { formatEuros } from "./money";
import { type ListPlace, MyExpensesScreen } from "./MyExpensesScreen";

type AppState =
  | { screen: "checking" }
  | { screen: "unavailable" }
  | { screen: "login" }
  | { screen: "home"; profile: Profile; notice?: string }
  | { screen: "change-password"; profile: Profile; mode: ChangePasswordMode }
  | { screen: "my-expenses"; profile: Profile; place: ListPlace; notice?: string }
  | { screen: "expense-detail"; profile: Profile; id: string; place: ListPlace }
  | { screen: "new-expense"; profile: Profile; origin: Origin };

/** Where the expense form was opened from: Cancelar goes back there (D-81). */
type Origin = { screen: "home" } | { screen: "my-expenses"; place: ListPlace };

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
 * temporary password) or home (200). From home, the expense form (D-75) and
 * "Mis gastos", which opens the detail of an expense and the form too (D-81).
 * The form goes back where it came from on Cancel, and to "Mis gastos" of the
 * expense's period with a notice once recorded. The list keeps its place
 * (month and filter) across the detail and the form. The session check runs
 * only once the service answered, so both steps share the "checking" message.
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
          onNewExpense={() => setState({ screen: "new-expense", profile, origin: { screen: "home" } })}
          onMyExpenses={() =>
            setState({ screen: "my-expenses", profile, place: { month: currentMonthInBrowser(), status: "ALL" } })
          }
        />
      );
    }
    case "my-expenses": {
      const { profile, place } = state;
      return (
        <MyExpensesScreen
          place={place}
          notice={state.notice}
          onChangePlace={(next) => setState({ screen: "my-expenses", profile, place: next })}
          onOpen={(id) => setState({ screen: "expense-detail", profile, id, place })}
          onNewExpense={() => setState({ screen: "new-expense", profile, origin: { screen: "my-expenses", place } })}
          onHome={() => setState({ screen: "home", profile })}
          onLoggedOut={() => setState({ screen: "login" })}
        />
      );
    }
    case "expense-detail": {
      const { profile, place } = state;
      return (
        <ExpenseDetailScreen
          id={state.id}
          onBack={() => setState({ screen: "my-expenses", profile, place })}
          onLoggedOut={() => setState({ screen: "login" })}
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
      const { profile, origin } = state;
      return (
        <ExpenseFormScreen
          onRegistered={(expense) =>
            setState({
              screen: "my-expenses",
              profile,
              place: { month: expense.period, status: "ALL" },
              notice: expenseRecordedNotice(expense),
            })
          }
          onCancel={() =>
            setState(origin.screen === "home" ? { screen: "home", profile } : { screen: "my-expenses", profile, place: origin.place })
          }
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
