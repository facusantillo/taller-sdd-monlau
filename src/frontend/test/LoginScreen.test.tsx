import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginScreen } from "../app/LoginScreen";
import { TEMPORARY_PASSWORD } from "./passwords";

const PROFILE = { id: "u1", name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: true };

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}
const errorBody = (code: string) => ({ error: { code, message: "mensaje", details: [] } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", fetchMock);
  const onLoggedIn = vi.fn();
  const user = userEvent.setup();
  render(<LoginScreen onLoggedIn={onLoggedIn} />);
  const fill = async (email: string, password: string) => {
    if (email) await user.type(screen.getByLabelText("Correo"), email);
    if (password) await user.type(screen.getByLabelText("Contraseña"), password);
    await user.click(screen.getByRole("button", { name: "Entrar" }));
  };
  return { onLoggedIn, user, fill };
}

describe("Pantalla de acceso", () => {
  it("muestra los campos Correo y Contraseña y el botón Entrar", () => {
    setup(vi.fn());

    expect(screen.getByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
    expect(screen.getByLabelText("Correo")).toBeTruthy();
    expect((screen.getByLabelText("Contraseña") as HTMLInputElement).type).toBe("password");
    expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy();
  });

  it("Campos vacíos: indica en cada campo que hay que rellenarlo y no llama a la API", async () => {
    const fetchMock = vi.fn();
    const { fill } = setup(fetchMock);

    await fill("", "");

    expect(await screen.findByText("Escribe tu correo.")).toBeTruthy();
    expect(screen.getByText("Escribe tu contraseña.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("un correo mal formado se indica en su campo y no llama a la API", async () => {
    const fetchMock = vi.fn();
    const { fill } = setup(fetchMock);

    await fill("ana-en-ejemplo.es", TEMPORARY_PASSWORD);

    expect(await screen.findByText("Escribe un correo válido.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Entrar con credenciales correctas: avisa con el perfil", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, PROFILE));
    const { fill, onLoggedIn } = setup(fetchMock);

    await fill("ana@ejemplo.es", TEMPORARY_PASSWORD);

    await vi.waitFor(() => expect(onLoggedIn).toHaveBeenCalledWith(PROFILE));
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ email: "ana@ejemplo.es", password: TEMPORARY_PASSWORD });
  });

  it("Credenciales incorrectas: muestra el mensaje y sigue en la pantalla de acceso", async () => {
    const { fill, onLoggedIn } = setup(vi.fn(async () => jsonResponse(401, errorBody("INVALID_CREDENTIALS"))));

    await fill("ana@ejemplo.es", "otra-contraseña");

    expect(await screen.findByText("El correo o la contraseña no son correctos.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy();
    expect(onLoggedIn).not.toHaveBeenCalled();
  });

  it("Demasiados intentos (Retry-After: 600): pide volver a intentarlo dentro de 10 minutos", async () => {
    const { fill } = setup(
      vi.fn(async () => jsonResponse(429, errorBody("TOO_MANY_ATTEMPTS"), { "Retry-After": "600" })),
    );

    await fill("ana@ejemplo.es", TEMPORARY_PASSWORD);

    expect(await screen.findByText("Demasiados intentos fallidos. Vuelve a intentarlo dentro de 10 minutos.")).toBeTruthy();
  });

  it("Demasiados intentos (Retry-After: 30): redondea hacia arriba a 1 minuto", async () => {
    const { fill } = setup(vi.fn(async () => jsonResponse(429, errorBody("TOO_MANY_ATTEMPTS"), { "Retry-After": "30" })));

    await fill("ana@ejemplo.es", TEMPORARY_PASSWORD);

    expect(await screen.findByText("Demasiados intentos fallidos. Vuelve a intentarlo dentro de 1 minuto.")).toBeTruthy();
  });

  it("si el servicio no responde, lo dice", async () => {
    const { fill } = setup(
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await fill("ana@ejemplo.es", TEMPORARY_PASSWORD);

    expect(await screen.findByText("El servicio no está disponible. Inténtalo de nuevo en unos minutos.")).toBeTruthy();
  });

  it("el botón queda desactivado mientras envía, para evitar el doble envío", async () => {
    let answer: (res: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    const { fill, user } = setup(fetchMock);

    await fill("ana@ejemplo.es", TEMPORARY_PASSWORD);

    const button = screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement;
    await vi.waitFor(() => expect(button.disabled).toBe(true));
    await user.click(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    answer(jsonResponse(401, errorBody("INVALID_CREDENTIALS")));
    await vi.waitFor(() => expect(button.disabled).toBe(false));
  });
});
