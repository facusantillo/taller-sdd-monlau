import { useState } from "react";
import { logout } from "./api/client";
import { UNAVAILABLE_MESSAGE } from "./messages";

/**
 * «Cerrar sesión», shared by the home screen and the required password change
 * (D-69). With 204 or 401 (the session had already expired) the person is out
 * either way; if the service does not answer, it says so and stays.
 */
export function LogoutButton({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function handleLogout() {
    setLeaving(true);
    setFailure(null);
    const result = await logout();
    if (result.kind === "ok" || result.kind === "unauthenticated") {
      onLoggedOut();
      return;
    }
    setFailure(UNAVAILABLE_MESSAGE);
    setLeaving(false);
  }

  return (
    <>
      <button className="button button--secondary" type="button" onClick={handleLogout} disabled={leaving}>
        Cerrar sesión
      </button>
      {failure && (
        <p className="alert" role="alert">
          {failure}
        </p>
      )}
    </>
  );
}
