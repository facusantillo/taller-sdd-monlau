import { useEffect, useState } from "react";
import { fetchAvailability, getProfile, type Profile } from "./api/client";
import { HomeScreen } from "./HomeScreen";
import { LoginScreen } from "./LoginScreen";
import { UNAVAILABLE_MESSAGE } from "./messages";

type AppState =
  | { screen: "checking" }
  | { screen: "unavailable" }
  | { screen: "login" }
  | { screen: "home"; profile: Profile };

/**
 * Chooses the screen without a router (D-64): checking → unavailable, or
 * checking → login (GET /me says 401) or home (200). The session check runs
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
      if (session.kind === "ok") setState({ screen: "home", profile: session.profile });
      else if (session.kind === "unauthenticated") setState({ screen: "login" });
      else setState({ screen: "unavailable" });
    })();
    return () => controller.abort();
  }, []);

  switch (state.screen) {
    case "login":
      return <LoginScreen onLoggedIn={(profile) => setState({ screen: "home", profile })} />;
    case "home":
      return <HomeScreen profile={state.profile} onLoggedOut={() => setState({ screen: "login" })} />;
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
