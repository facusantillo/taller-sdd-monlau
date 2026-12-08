import type { Profile, Role } from "./api/client";
import { LogoutButton } from "./LogoutButton";

const ROLE_NAMES: Record<Role, string> = { MANAGER: "Responsable", MEMBER: "Miembro" };

/**
 * Home screen, only without a temporary password (D-69): who is in, their
 * role, an optional notice (such as a password just changed), and the buttons
 * to change the password and to log out.
 */
export function HomeScreen({
  profile,
  onLoggedOut,
  onChangePassword,
  notice,
}: {
  profile: Profile;
  onLoggedOut: () => void;
  onChangePassword: () => void;
  notice?: string | undefined;
}) {
  return (
    <main className="page">
      <h1 className="page__title">Hola, {profile.name}</h1>
      <p className="home__role">{ROLE_NAMES[profile.role]}</p>
      {notice && (
        <p className="notice notice--success" role="status">
          {notice}
        </p>
      )}
      <div className="page__actions">
        <button className="button button--secondary" type="button" onClick={onChangePassword}>
          Cambiar contraseña
        </button>
        <LogoutButton onLoggedOut={onLoggedOut} />
      </div>
    </main>
  );
}
