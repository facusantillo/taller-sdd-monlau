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
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const COUNT_URL = "/api/v1/expenses/pending-count";
/**
 * A manager's home asks for the count when it mounts (D-102): this fetch
 * answers it with { count: 0 } and passes every other request to the given one,
 * so the logout tests check only the logout.
 */
function withCount(other: (url: string) => Promise<Response>, count: () => Promise<Response> = async () => jsonResponse(200, { count: 0 })) {
  return vi.fn(async (url: string) => (url === COUNT_URL ? count() : other(url)));
}
const countCalls = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.filter(([url]) => url === COUNT_URL);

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
  const onTeamExpenses = vi.fn();
  const user = userEvent.setup();
  render(
    <HomeScreen
      profile={profile}
      onLoggedOut={onLoggedOut}
      onChangePassword={onChangePassword}
      onNewExpense={onNewExpense}
      onMyExpenses={onMyExpenses}
      onTeamExpenses={onTeamExpenses}
      notice={notice}
    />,
  );
  return { onLoggedOut, onChangePassword, onNewExpense, onMyExpenses, onTeamExpenses, user, fetchMock };
}

describe("Pantalla de inicio", () => {
  it("saluda por el nombre y muestra el rol de responsable", () => {
    setup(MANAGER, withCount(async () => emptyResponse(204)));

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
    const { user, onLoggedOut, fetchMock } = setup(MANAGER, withCount(async () => emptyResponse(204)));

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/session", expect.objectContaining({ method: "DELETE" }));
  });

  it("La sesión ya había caducado: con 401 vuelve igualmente a la pantalla de acceso", async () => {
    const { user, onLoggedOut } = setup(
      MANAGER,
      withCount(async () =>
        new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "x", details: [] } }), { status: 401 }),
      ),
    );

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
  });

  it("si el servicio no responde al cerrar sesión, lo dice y sigue en la pantalla de inicio", async () => {
    const { user, onLoggedOut } = setup(
      MANAGER,
      withCount(async () => {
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

describe("Contador de gastos por decidir en el inicio", () => {
  it.each([
    [3, "3 gastos esperan tu decisión."],
    [1, "1 gasto espera tu decisión."],
    [0, "Ningún gasto espera tu decisión."],
  ])("con count %s muestra «%s» y el botón «Gastos del equipo»", async (count, text) => {
    const { fetchMock } = setup(MANAGER, withCount(async () => emptyResponse(204), async () => jsonResponse(200, { count })));

    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gastos del equipo" })).toBeTruthy();
    expect(countCalls(fetchMock)).toEqual([[COUNT_URL, expect.objectContaining({ method: "GET" })]]);
  });

  it("Abrir los Pendientes desde el inicio: el botón avisa a App", async () => {
    const { user, onTeamExpenses } = setup(MANAGER, withCount(async () => emptyResponse(204)));

    await user.click(screen.getByRole("button", { name: "Gastos del equipo" }));

    expect(onTeamExpenses).toHaveBeenCalledTimes(1);
  });

  it("mientras carga, no hay texto de contador y sí el botón", () => {
    setup(MANAGER, withCount(async () => emptyResponse(204), () => new Promise<Response>(() => {})));

    expect(screen.queryByText(/espera/)).toBeNull();
    expect(screen.getByRole("button", { name: "Gastos del equipo" })).toBeTruthy();
  });

  it("La sesión había caducado: con 401 vuelve a la pantalla de acceso", async () => {
    const { onLoggedOut } = setup(
      MANAGER,
      withCount(async () => emptyResponse(204), async () => jsonResponse(401, { error: { code: "UNAUTHENTICATED", message: "x", details: [] } })),
    );

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
  });

  it.each([
    ["un 500", async () => jsonResponse(500, { error: { code: "INTERNAL_ERROR", message: "x", details: [] } })],
    ["un 403", async () => jsonResponse(403, { error: { code: "FORBIDDEN", message: "x", details: [] } })],
    [
      "un fallo de red",
      async (): Promise<Response> => {
        throw new TypeError("Failed to fetch");
      },
    ],
  ])("Servicio no disponible: con %s lo dice y mantiene el botón", async (_what, count) => {
    const { onLoggedOut } = setup(MANAGER, withCount(async () => emptyResponse(204), count));

    expect(await screen.findByText("No se ha podido saber cuántos gastos esperan tu decisión.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gastos del equipo" })).toBeTruthy();
    expect(onLoggedOut).not.toHaveBeenCalled();
  });

  it("Un miembro en el inicio: no pide el recuento ni muestra el contador ni el botón", () => {
    const { fetchMock } = setup(MEMBER);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/espera/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Gastos del equipo" })).toBeNull();
  });
});
