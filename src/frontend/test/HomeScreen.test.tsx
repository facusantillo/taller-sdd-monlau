import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "../app/api/client";
import { HomeScreen } from "../app/HomeScreen";

const MANAGER: Profile = {
  id: "u1",
  name: "Ana López",
  email: "ana@ejemplo.es",
  role: "MANAGER",
  mustChangePassword: false,
};
const MEMBER: Profile = { id: "u2", name: "Luis Pérez", email: "luis@ejemplo.es", role: "MEMBER", mustChangePassword: false };
const OLD_TEMPORARY_NOTICE = "Tu contraseña es temporal: tendrás que cambiarla antes de seguir.";
const CHANGED = "Tu contraseña se ha cambiado.";

function emptyResponse(status: number): Response {
  return new Response(null, { status });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(profile: Profile, fetchMock: ReturnType<typeof vi.fn> = vi.fn(), notice?: string) {
  vi.stubGlobal("fetch", fetchMock);
  const onLoggedOut = vi.fn();
  const onChangePassword = vi.fn();
  const onNewExpense = vi.fn();
  const onMyExpenses = vi.fn();
  const user = userEvent.setup();
  render(
    <HomeScreen
      profile={profile}
      onLoggedOut={onLoggedOut}
      onChangePassword={onChangePassword}
      onNewExpense={onNewExpense}
      onMyExpenses={onMyExpenses}
      notice={notice}
    />,
  );
  return { onLoggedOut, onChangePassword, onNewExpense, onMyExpenses, user, fetchMock };
}

describe("Pantalla de inicio", () => {
  it("saluda por el nombre y muestra el rol de responsable", () => {
    setup(MANAGER);

    expect(screen.getByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
    expect(screen.getByText("Responsable")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
  });

  it("muestra el rol de miembro", () => {
    setup(MEMBER);

    expect(screen.getByRole("heading", { name: "Hola, Luis Pérez" })).toBeTruthy();
    expect(screen.getByText("Miembro")).toBeTruthy();
  });

  it("Botón para cambiar la contraseña: se muestra y no hay ningún aviso de contraseña temporal", () => {
    setup(MEMBER);

    expect(screen.getByRole("button", { name: "Cambiar contraseña" })).toBeTruthy();
    expect(screen.queryByText(OLD_TEMPORARY_NOTICE)).toBeNull();
    expect(screen.queryByText(/contraseña es temporal/)).toBeNull();
  });

  it("Cambio voluntario desde el inicio: pulsar Cambiar contraseña avisa a quien la usa, sin llamar a la API", async () => {
    const { user, onChangePassword, fetchMock } = setup(MEMBER);

    await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }));

    expect(onChangePassword).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("muestra el aviso que recibe, como el de contraseña cambiada", () => {
    setup(MEMBER, vi.fn(), CHANGED);

    expect(screen.getByRole("status").textContent).toBe(CHANGED);
  });

  it("sin aviso no muestra ninguno", () => {
    setup(MEMBER);

    expect(screen.queryByText(CHANGED)).toBeNull();
  });

  it("Cerrar sesión: con 204 vuelve a la pantalla de acceso", async () => {
    const { user, onLoggedOut, fetchMock } = setup(MANAGER, vi.fn(async () => emptyResponse(204)));

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/session", expect.objectContaining({ method: "DELETE" }));
  });

  it("La sesión ya había caducado: con 401 vuelve igualmente a la pantalla de acceso", async () => {
    const { user, onLoggedOut } = setup(
      MANAGER,
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "x", details: [] } }), { status: 401 }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
  });

  it("si el servicio no responde al cerrar sesión, lo dice y sigue en la pantalla de inicio", async () => {
    const { user, onLoggedOut } = setup(
      MANAGER,
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    expect(await screen.findByText("El servicio no está disponible. Inténtalo de nuevo en unos minutos.")).toBeTruthy();
    expect(onLoggedOut).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
  });

  it("Formulario para apuntar un gasto: el inicio ofrece «Apuntar gasto» y pulsarlo lo abre", async () => {
    const { user, onNewExpense, fetchMock } = setup(MEMBER);

    await user.click(screen.getByRole("button", { name: "Apuntar gasto" }));

    expect(onNewExpense).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });


  it("Pantalla «Mis gastos»: el inicio ofrece «Mis gastos» y pulsarlo avisa, sin llamar a la API", async () => {
    const { user, onMyExpenses, fetchMock } = setup(MEMBER);

    await user.click(screen.getByRole("button", { name: "Mis gastos" }));

    expect(onMyExpenses).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
