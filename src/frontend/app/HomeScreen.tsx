import { useState } from "react";
import { logout, type Profile, type Role } from "./api/client";
import { UNAVAILABLE_MESSAGE } from "./messages";

const ROLE_NAMES: Record<Role, string> = { MANAGER: "Responsable", MEMBER: "Miembro" };

/** Home screen: who is in, their role, the temporary password notice and the logout button. */
export function HomeScreen({ profile, onLoggedOut }: { profile: Profile; onLoggedOut: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function handleLogout() {
    setLeaving(true);
    setFailure(null);
    const result = await logout();
    // 401 means the session had already expired: the person is out either way.
    if (result.kind === "ok" || result.kind === "unauthenticated") {
      onLoggedOut();
      return;
    }
    setFailure(UNAVAILABLE_MESSAGE);
    setLeaving(false);
  }

  return (
    <main className="page">
      <h1 className="page__title">Hola, {profile.name}</h1>
      <p className="home__role">{ROLE_NAMES[profile.role]}</p>
      {profile.mustChangePassword && (
        <p className="notice">Tu contraseña es temporal: tendrás que cambiarla antes de seguir.</p>
      )}
      {failure && (
        <p className="alert" role="alert">
          {failure}
        </p>
      )}
      <button className="button button--secondary home__logout" type="button" onClick={handleLogout} disabled={leaving}>
        Cerrar sesión
      </button>
    </main>
  );
}
