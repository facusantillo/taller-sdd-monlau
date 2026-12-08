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
  mustChangePassword: true,
};
const MEMBER: Profile = { id: "u2", name: "Luis Pérez", email: "luis@ejemplo.es", role: "MEMBER", mustChangePassword: false };
const TEMPORARY = "Tu contraseña es temporal: tendrás que cambiarla antes de seguir.";

function emptyResponse(status: number): Response {
  return new Response(null, { status });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(profile: Profile, fetchMock: ReturnType<typeof vi.fn> = vi.fn()) {
  vi.stubGlobal("fetch", fetchMock);
  const onLoggedOut = vi.fn();
  const user = userEvent.setup();
  render(<HomeScreen profile={profile} onLoggedOut={onLoggedOut} />);
  return { onLoggedOut, user, fetchMock };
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

  it("Aviso de contraseña temporal: se muestra con mustChangePassword true", () => {
    setup(MANAGER);

    expect(screen.getByText(TEMPORARY)).toBeTruthy();
  });

  it("sin contraseña temporal no hay aviso", () => {
    setup(MEMBER);

    expect(screen.queryByText(TEMPORARY)).toBeNull();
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
});
