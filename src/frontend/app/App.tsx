import { useEffect, useState } from "react";
import { type Availability, fetchAvailability } from "./api/client";

const MESSAGES: Record<Availability, string> = {
  available: "El servicio está disponible",
  unavailable: "El servicio no está disponible. Inténtalo de nuevo en unos minutos.",
};

/** First screen: says whether the service is available (walking skeleton). */
export function App() {
  const [availability, setAvailability] = useState<Availability | "checking">("checking");

  useEffect(() => {
    const controller = new AbortController();
    void fetchAvailability(controller.signal).then((result) => {
      if (!controller.signal.aborted) setAvailability(result);
    });
    return () => controller.abort();
  }, []);

  return (
    <main className="page">
      <h1 className="page__title">Gastos del equipo</h1>
      <p className={`status status--${availability}`} role="status" aria-live="polite">
        {availability === "checking" ? "Comprobando el servicio…" : MESSAGES[availability]}
      </p>
    </main>
  );
}
