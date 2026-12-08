import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordScreen, type ChangePasswordMode } from "../app/ChangePasswordScreen";
import { CURRENT_PASSWORD, NEW_PASSWORD, SHORT_PASSWORD } from "./passwords";

const TEMPORARY_NOTICE = "Tu contraseña es temporal. Para seguir, elige una nueva de al menos 12 caracteres.";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}
const errorBody = (code: string) => ({ error: { code, message: "mensaje", details: [] } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(mode: ChangePasswordMode, fetchMock: ReturnType<typeof vi.fn> = vi.fn()) {
  vi.stubGlobal("fetch", fetchMock);
  const onChanged = vi.fn();
  const onCancel = vi.fn();
  const onLoggedOut = vi.fn();
  const user = userEvent.setup();
  render(<ChangePasswordScreen mode={mode} onChanged={onChanged} onCancel={onCancel} onLoggedOut={onLoggedOut} />);
  const fill = async (current: string, next: string, repeat: string) => {
    if (current) await user.type(screen.getByLabelText("Contraseña actual"), current);
    if (next) await user.type(screen.getByLabelText("Nueva contraseña"), next);
    if (repeat) await user.type(screen.getByLabelText("Repite la nueva contraseña"), repeat);
    await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
  };
  return { onChanged, onCancel, onLoggedOut, user, fill, fetchMock };
}

describe("Pantalla de cambio de contraseña", () => {
  it("muestra los tres campos de contraseña y el botón Cambiar contraseña", () => {
    setup("voluntary");

    for (const label of ["Contraseña actual", "Nueva contraseña", "Repite la nueva contraseña"]) {
      expect((screen.getByLabelText(label) as HTMLInputElement).type).toBe("password");
    }
    expect((screen.getByLabelText("Contraseña actual") as HTMLInputElement).autocomplete).toBe("current-password");
    expect((screen.getByLabelText("Nueva contraseña") as HTMLInputElement).autocomplete).toBe("new-password");
    expect(screen.getByRole("button", { name: "Cambiar contraseña" })).toBeTruthy();
  });

  it("Cambio correcto: envía las dos contraseñas y avisa de que se ha cambiado", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const { fill, onChanged } = setup("required", fetchMock);

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    await vi.waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me/password",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ currentPassword: CURRENT_PASSWORD, newPassword: NEW_PASSWORD }),
      }),
    );
  });

  it("Campos vacíos en la pantalla de cambio: un mensaje en cada campo y ninguna llamada", async () => {
    const { fill, fetchMock } = setup("voluntary");

    await fill("", "", "");

    expect(await screen.findByText("Escribe tu contraseña actual.")).toBeTruthy();
    expect(screen.getByText("Escribe la nueva contraseña.")).toBeTruthy();
    expect(screen.getByText("Repite la nueva contraseña.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Nueva contraseña no válida antes de enviar: 11 caracteres", async () => {
    const { fill, fetchMock } = setup("voluntary");

    await fill(CURRENT_PASSWORD, SHORT_PASSWORD, SHORT_PASSWORD);

    expect(await screen.findByText("La nueva contraseña necesita al menos 12 caracteres.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Nueva contraseña no válida antes de enviar: igual a la actual", async () => {
    const { fill, fetchMock } = setup("voluntary");

    await fill(CURRENT_PASSWORD, CURRENT_PASSWORD, CURRENT_PASSWORD);

    expect(await screen.findByText("La nueva contraseña debe ser distinta de la actual.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Nueva contraseña no válida antes de enviar: las dos nuevas no coinciden", async () => {
    const { fill, fetchMock } = setup("voluntary");

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, `${NEW_PASSWORD}x`);

    const message = await screen.findByText("Las contraseñas no coinciden.");
    expect(message.id).toBe(screen.getByLabelText("Repite la nueva contraseña").getAttribute("aria-describedby"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Contraseña actual incorrecta en la pantalla: el mensaje va en su campo y sigue en la pantalla", async () => {
    const { fill, onChanged } = setup("voluntary", vi.fn(async () => jsonResponse(403, errorBody("INVALID_CURRENT_PASSWORD"))));

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    const message = await screen.findByText("La contraseña actual no es correcta.");
    expect(message.id).toBe(screen.getByLabelText("Contraseña actual").getAttribute("aria-describedby"));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("si la API rechaza la nueva contraseña, explica el motivo en su campo", async () => {
    const body = {
      error: { code: "VALIDATION_ERROR", message: "x", details: [{ field: "newPassword", code: "SAME_AS_CURRENT", message: "x" }] },
    };
    const { fill } = setup("voluntary", vi.fn(async () => jsonResponse(400, body)));

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByText("La nueva contraseña debe ser distinta de la actual.")).toBeTruthy();
  });

  it("Demasiados intentos en la pantalla: con Retry-After 600, dentro de 10 minutos", async () => {
    const { fill } = setup(
      "voluntary",
      vi.fn(async () => jsonResponse(429, errorBody("TOO_MANY_ATTEMPTS"), { "Retry-After": "600" })),
    );

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Demasiados intentos fallidos. Vuelve a intentarlo dentro de 10 minutos.",
    );
  });

  it("La sesión había caducado: con 401 vuelve a la pantalla de acceso", async () => {
    const { fill, onLoggedOut } = setup("voluntary", vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
  });

  it("si el servicio no responde, lo dice y sigue en la pantalla", async () => {
    const { fill, onChanged } = setup(
      "voluntary",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByText("El servicio no está disponible. Inténtalo de nuevo en unos minutos.")).toBeTruthy();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("el botón queda desactivado mientras envía", async () => {
    let answer: (res: Response) => void = () => {};
    const { fill } = setup("voluntary", vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))));

    await fill(CURRENT_PASSWORD, NEW_PASSWORD, NEW_PASSWORD);

    await vi.waitFor(() =>
      expect((screen.getByRole("button", { name: "Cambiar contraseña" }) as HTMLButtonElement).disabled).toBe(true),
    );
    answer(new Response(null, { status: 204 }));
  });

  describe("modo obligatorio", () => {
    it("muestra el aviso de contraseña temporal y Cerrar sesión, pero no Cancelar", () => {
      setup("required");

      expect(screen.getByText(TEMPORARY_NOTICE)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    });

    it("Cerrar sesión: con 204 vuelve a la pantalla de acceso", async () => {
      const { user, onLoggedOut } = setup("required", vi.fn(async () => new Response(null, { status: 204 })));

      await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

      await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
    });
  });

  describe("modo voluntario", () => {
    it("muestra Cancelar y no el aviso de contraseña temporal", () => {
      setup("voluntary");

      expect(screen.getByRole("button", { name: "Cancelar" })).toBeTruthy();
      expect(screen.queryByText(TEMPORARY_NOTICE)).toBeNull();
    });

    it("Cancelar el cambio voluntario: vuelve sin llamar a la API", async () => {
      const { user, onCancel, fetchMock } = setup("voluntary");

      await user.click(screen.getByRole("button", { name: "Cancelar" }));

      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
