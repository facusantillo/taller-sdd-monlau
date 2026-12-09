import { useEffect, useState } from "react";
import { getPendingCount, type Profile, type Role } from "./api/client";
import { LogoutButton } from "./LogoutButton";

const ROLE_NAMES: Record<Role, string> = { MANAGER: "Responsable", MEMBER: "Miembro" };

type PendingCount = { kind: "loading" } | { kind: "ok"; count: number } | { kind: "failed" };

/** How many expenses wait for the manager's decision, in words (D-103). */
function pendingText(count: number): string {
  if (count === 0) return "Ningún gasto espera tu decisión.";
  if (count === 1) return "1 gasto espera tu decisión.";
  return `${count} gastos esperan tu decisión.`;
}

/**
 * Home screen, only without a temporary password (D-69): who is in, their
 * role, an optional notice (such as a password just changed or an expense just
 * recorded), and the buttons to record an expense, see one's own expenses,
 * change the password and log out. A manager also sees how many expenses of
 * other people wait for their decision, asked every time home is shown (no
 * automatic refresh), and "Gastos del equipo" (RF-11, D-102, D-103).
 */
export function HomeScreen({
  profile,
  onLoggedOut,
  onChangePassword,
  onNewExpense,
  onMyExpenses,
  onTeamExpenses,
  notice,
}: {
  profile: Profile;
  onLoggedOut: () => void;
  onChangePassword: () => void;
  onNewExpense: () => void;
  onMyExpenses: () => void;
  onTeamExpenses: () => void;
  notice?: string | undefined;
}) {
  const isManager = profile.role === "MANAGER";
  const [pending, setPending] = useState<PendingCount>({ kind: "loading" });

  useEffect(() => {
    if (!isManager) return;
    const controller = new AbortController();
    void (async () => {
      const result = await getPendingCount(controller.signal);
      if (controller.signal.aborted) return;
      if (result.kind === "ok") setPending({ kind: "ok", count: result.count });
      else if (result.kind === "unauthenticated") onLoggedOut();
      else setPending({ kind: "failed" });
    })();
    return () => controller.abort();
    // Asked once per mount: a new onLoggedOut from App (a new render) is no reason to ask again.
  }, [isManager]);

  return (
    <main className="page">
      <h1 className="page__title">Hola, {profile.name}</h1>
      <p className="home__role">{ROLE_NAMES[profile.role]}</p>
      {notice && (
        <p className="notice notice--success" role="status">
          {notice}
        </p>
      )}
      {isManager && pending.kind === "ok" && <p className="home__pending">{pendingText(pending.count)}</p>}
      {isManager && pending.kind === "failed" && (
        <p className="home__pending home__pending--failed">No se ha podido saber cuántos gastos esperan tu decisión.</p>
      )}
      <div className="page__actions">
        <button className="button" type="button" onClick={onNewExpense}>
          Apuntar gasto
        </button>
        <button className="button button--secondary" type="button" onClick={onMyExpenses}>
          Mis gastos
        </button>
        {isManager && (
          <button className="button button--secondary" type="button" onClick={onTeamExpenses}>
            Gastos del equipo
          </button>
        )}
        <button className="button button--secondary" type="button" onClick={onChangePassword}>
          Cambiar contraseña
        </button>
        <LogoutButton onLoggedOut={onLoggedOut} />
      </div>
    </main>
  );
}
