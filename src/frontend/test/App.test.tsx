import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";
import { NEW_PASSWORD, TEMPORARY_PASSWORD } from "./passwords";

const UNAVAILABLE = "El servicio no está disponible. Inténtalo de nuevo en unos minutos.";
const PROFILE = { id: "u1", name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: false };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string) => ({ error: { code, message: "mensaje", details: [] } });

type Route = () => Response | Promise<Response>;

/** fetch simulado que responde según método y ruta; una ruta sin respuesta hace fallar el test. */
function routes(table: Record<string, Route>) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    const route = table[key];
    if (!route) throw new Error(`Petición inesperada: ${key}`);
    return route();
  });
}

const healthOk: Route = () => jsonResponse(200, { status: "ok" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Pantalla de disponibilidad", () => {
  it("Servicio disponible: health 200 y /me 401 lleva a la pantalla de acceso", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(401, errorBody("UNAUTHENTICATED")),
      }),
    );

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
  });

  it("Servicio no disponible: GET /api/v1/health responde 503", async () => {
    const fetchMock = routes({ "GET /api/v1/health": () => jsonResponse(503, errorBody("DATABASE_UNAVAILABLE")) });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("Sin respuesta del servidor: la petición a health falla por red", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    render(<App />);

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
  });

  it("si GET /api/v1/me falla con 5xx, el servicio no está disponible", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(500, errorBody("INTERNAL_ERROR")),
      }),
    );

    render(<App />);

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
  });
});

describe("Sesión en la interfaz", () => {
  it("Volver con la sesión abierta: /me 200 lleva a la pantalla de inicio sin pedir la contraseña", async () => {
    vi.stubGlobal(
      "fetch",
      routes({ "GET /api/v1/health": healthOk, "GET /api/v1/me": () => jsonResponse(200, PROFILE) }),
    );

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
    expect(screen.getByText("Responsable")).toBeTruthy();
    expect(screen.queryByLabelText("Contraseña")).toBeNull();
  });

  it("Entrar con credenciales correctas: muestra la pantalla de inicio con su nombre, y al cerrar sesión vuelve a la de acceso", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(401, errorBody("UNAUTHENTICATED")),
        "POST /api/v1/session": () => jsonResponse(200, PROFILE),
        "DELETE /api/v1/session": () => new Response(null, { status: 204 }),
      }),
    );
    const user = userEvent.setup();

    render(<App />);
    await user.type(await screen.findByLabelText("Correo"), "ana@ejemplo.es");
    await user.type(screen.getByLabelText("Contraseña"), TEMPORARY_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});

describe("Cambio de contraseña en la interfaz", () => {
  const TEMPORARY_PROFILE = { ...PROFILE, mustChangePassword: true };
  const TEMPORARY_NOTICE = "Tu contraseña es temporal. Para seguir, elige una nueva de al menos 12 caracteres.";
  const CHANGED = "Tu contraseña se ha cambiado.";

  async function changeTo(user: ReturnType<typeof userEvent.setup>, current: string, next: string) {
    await user.type(await screen.findByLabelText("Contraseña actual"), current);
    await user.type(screen.getByLabelText("Nueva contraseña"), next);
    await user.type(screen.getByLabelText("Repite la nueva contraseña"), next);
    await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
  }

  it("Entrar con contraseña temporal: muestra la pantalla de cambio obligatorio, no la de inicio", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(401, errorBody("UNAUTHENTICATED")),
        "POST /api/v1/session": () => jsonResponse(200, TEMPORARY_PROFILE),
      }),
    );
    const user = userEvent.setup();

    render(<App />);
    await user.type(await screen.findByLabelText("Correo"), "ana@ejemplo.es");
    await user.type(screen.getByLabelText("Contraseña"), TEMPORARY_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByText(TEMPORARY_NOTICE)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Hola, Ana López" })).toBeNull();
  });

  it("Cambio obligatorio al volver con la sesión abierta: sin Cancelar y con Cerrar sesión (Aviso de contraseña temporal)", async () => {
    vi.stubGlobal(
      "fetch",
      routes({ "GET /api/v1/health": healthOk, "GET /api/v1/me": () => jsonResponse(200, TEMPORARY_PROFILE) }),
    );

    render(<App />);

    expect(await screen.findByText(TEMPORARY_NOTICE)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Cambiar contraseña" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Hola, Ana López" })).toBeNull();
  });

  it("Cerrar sesión desde el cambio obligatorio: con 204 vuelve a la pantalla de acceso", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(200, TEMPORARY_PROFILE),
        "DELETE /api/v1/session": () => new Response(null, { status: 204 }),
      }),
    );
    const user = userEvent.setup();

    render(<App />);
    expect(await screen.findByText(TEMPORARY_NOTICE)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });

  it("Cambio correcto desde el obligatorio: va al inicio con el aviso de contraseña cambiada", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(200, TEMPORARY_PROFILE),
        "PUT /api/v1/me/password": () => new Response(null, { status: 204 }),
      }),
    );
    const user = userEvent.setup();

    render(<App />);
    await changeTo(user, TEMPORARY_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
    expect(screen.getByText(CHANGED)).toBeTruthy();
    expect(screen.queryByText(/contraseña es temporal/)).toBeNull();
  });

  it("Cambio voluntario desde el inicio y Cancelar: vuelve al inicio sin llamar a la API", async () => {
    const fetchMock = routes({ "GET /api/v1/health": healthOk, "GET /api/v1/me": () => jsonResponse(200, PROFILE) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));

    expect(await screen.findByRole("heading", { name: "Cambiar contraseña" })).toBeTruthy();
    expect(screen.queryByText(TEMPORARY_NOTICE)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
    expect(screen.queryByText(CHANGED)).toBeNull();
    // Only health and me: a manager's home also asks for the count each time it is shown (D-102), which is not the password's API.
    expect(fetchMock.mock.calls.filter(([url]) => url !== "/api/v1/expenses/pending-count")).toHaveLength(2);
  });

  it("Cambio voluntario correcto: vuelve al inicio con el aviso de contraseña cambiada", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(200, PROFILE),
        "PUT /api/v1/me/password": () => new Response(null, { status: 204 }),
      }),
    );
    const user = userEvent.setup();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));
    await changeTo(user, TEMPORARY_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
    expect(screen.getByText(CHANGED)).toBeTruthy();
  });

  it("La sesión había caducado al cambiar: con 401 vuelve a la pantalla de acceso", async () => {
    vi.stubGlobal(
      "fetch",
      routes({
        "GET /api/v1/health": healthOk,
        "GET /api/v1/me": () => jsonResponse(200, PROFILE),
        "PUT /api/v1/me/password": () => jsonResponse(401, errorBody("UNAUTHENTICATED")),
      }),
    );
    const user = userEvent.setup();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Cambiar contraseña" }));
    await changeTo(user, TEMPORARY_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});
