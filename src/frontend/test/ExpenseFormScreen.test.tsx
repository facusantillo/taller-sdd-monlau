import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExpenseFormScreen } from "../app/ExpenseFormScreen";

// Expense form (RF-24, D-75), with the browser clock fixed on 9 December 2026.

const EXPENSE = {
  id: "e1",
  date: "2026-12-09",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Ana López" },
  createdAt: "2026-12-09T10:00:00.000Z",
};
const FAILED = "No se ha podido guardar el gasto. Inténtalo de nuevo.";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const validationError = (field: string, code: string) => ({
  error: { code: "VALIDATION_ERROR", message: "m", details: [{ field, code, message: "m" }] },
});

beforeEach(() => {
  // Only Date: user-event and the form keep their real timers.
  vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0), toFake: ["Date"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(fetchMock: ReturnType<typeof vi.fn> = vi.fn()) {
  vi.stubGlobal("fetch", fetchMock);
  const onRegistered = vi.fn();
  const onCancel = vi.fn();
  const onLoggedOut = vi.fn();
  const user = userEvent.setup();
  render(<ExpenseFormScreen mode={{ kind: "new", onRegistered }} onCancel={onCancel} onLoggedOut={onLoggedOut} />);
  const date = () => screen.getByLabelText("Fecha") as HTMLInputElement;
  const amount = () => screen.getByLabelText("Importe en euros") as HTMLInputElement;
  const category = () => screen.getByLabelText("Categoría") as HTMLSelectElement;
  const concept = () => screen.getByLabelText("Concepto") as HTMLInputElement;
  const submit = () => user.click(screen.getByRole("button", { name: "Apuntar gasto" }));
  const fill = async ({ amountText = "12,50", label = "Dietas", conceptText = "Comida en Zaragoza" } = {}) => {
    if (amountText) await user.type(amount(), amountText);
    if (label) await user.selectOptions(category(), label);
    if (conceptText) {
      await user.click(concept());
      await user.paste(conceptText);
    }
  };
  return { onRegistered, onCancel, onLoggedOut, user, fetchMock, date, amount, category, concept, submit, fill };
}

describe("Formulario para apuntar un gasto", () => {
  it("Abrir el formulario: la fecha de hoy del navegador, el resto vacío y las cinco categorías", () => {
    const { date, amount, category, concept } = setup();

    expect(date().value).toBe("2026-12-09");
    expect(date().type).toBe("date");
    expect(amount().value).toBe("");
    expect(amount().inputMode).toBe("decimal");
    expect(concept().value).toBe("");
    expect(category().value).toBe("");
    const labels = [...category().options].filter((o) => o.value !== "").map((o) => o.textContent);
    expect(labels).toEqual(["Dietas", "Desplazamientos", "Material de oficina", "Comidas con clientes", "Otros"]);
  });

  it("Apuntar en un solo paso: envía el gasto en céntimos y desactiva el botón hasta la respuesta", async () => {
    let answer: (res: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    const { fill, submit, onRegistered } = setup(fetchMock);

    await fill();
    await submit();

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/expenses",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ date: "2026-12-09", amountCents: 1250, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" }),
      }),
    );
    expect((screen.getByRole("button", { name: "Apuntar gasto" }) as HTMLButtonElement).disabled).toBe(true);

    answer(jsonResponse(201, EXPENSE));

    await vi.waitFor(() => expect(onRegistered).toHaveBeenCalledWith(EXPENSE));
  });

  it("Cancelar: vuelve sin llamar a la API", async () => {
    const { user, onCancel, fetchMock } = setup();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Campos vacíos en el formulario: un mensaje junto a cada campo y ninguna llamada", async () => {
    const { user, date, submit, fetchMock } = setup();

    await user.clear(date());
    await submit();

    for (const message of ["Indica la fecha del gasto.", "Indica el importe.", "Elige una categoría.", "Escribe el concepto."]) {
      expect(await screen.findByText(message)).toBeTruthy();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("un concepto solo con espacios cuenta como vacío", async () => {
    const { fill, submit, fetchMock } = setup();

    await fill({ conceptText: "   " });
    await submit();

    expect(await screen.findByText("Escribe el concepto.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Concepto demasiado largo en el formulario", async () => {
    const { fill, submit, fetchMock } = setup();

    await fill({ conceptText: "a".repeat(201) });
    await submit();

    expect(await screen.findByText("El concepto admite como máximo 200 caracteres.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["12,505", "El importe admite como máximo dos decimales."],
    ["1.234,50", "Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50."],
    ["-12", "Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50."],
    ["12 €", "Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50."],
    ["doce", "Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50."],
    ["0", "El importe tiene que ser mayor que cero."],
    ["0,00", "El importe tiene que ser mayor que cero."],
    ["21474836,48", "El importe es demasiado alto."],
  ])("Importe %j: %s, sin llamar a la API", async (amountText, message) => {
    const { fill, submit, fetchMock } = setup();

    await fill({ amountText });
    await submit();

    expect(await screen.findByText(message)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["DATE_IN_FUTURE", "La fecha no puede ser posterior a hoy."],
    ["DATE_TOO_OLD", "La fecha no puede tener más de 90 días."],
    ["INVALID", "La fecha no es válida."],
  ])("Fecha rechazada por la API (%s): el mensaje junto a la fecha, sin perder lo escrito", async (code, message) => {
    const { fill, submit, date, amount, category, concept, onRegistered } = setup(
      vi.fn(async () => jsonResponse(400, validationError("date", code))),
    );

    await fill();
    await submit();

    const error = await screen.findByText(message);
    expect(date().getAttribute("aria-describedby")).toBe(error.id);
    expect([date().value, amount().value, category().value, concept().value]).toEqual([
      "2026-12-09",
      "12,50",
      "MEALS_ALLOWANCE",
      "Comida en Zaragoza",
    ]);
    expect(onRegistered).not.toHaveBeenCalled();
  });

  it("La sesión había caducado: 401 lleva a la pantalla de acceso", async () => {
    const { fill, submit, onLoggedOut } = setup(
      vi.fn(async () => jsonResponse(401, { error: { code: "UNAUTHENTICATED", message: "m", details: [] } })),
    );

    await fill();
    await submit();

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
  });

  it("Servicio no disponible al guardar: el mensaje y lo escrito se conserva", async () => {
    const { fill, submit, amount, onRegistered } = setup(vi.fn(async () => jsonResponse(500, {})));

    await fill();
    await submit();

    expect((await screen.findByRole("alert")).textContent).toBe(FAILED);
    expect(amount().value).toBe("12,50");
    expect(onRegistered).not.toHaveBeenCalled();
  });

  it("Servicio que no responde: el mismo mensaje", async () => {
    const { fill, submit } = setup(
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    await fill();
    await submit();

    expect((await screen.findByRole("alert")).textContent).toBe(FAILED);
  });
});
