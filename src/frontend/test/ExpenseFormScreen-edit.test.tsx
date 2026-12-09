import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Expense } from "../app/api/client";
import { ExpenseFormScreen } from "../app/ExpenseFormScreen";

// The expense form in edit mode (RF-04, RF-24, D-87), with the browser clock
// fixed on 9 December 2026.

const ID = "3f6c1d2e-8a4b-4c5d-9e6f-7a8b9c0d1e2f";
const EXPENSE: Expense = {
  id: ID,
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Marta Ruiz" },
  createdAt: "2026-12-05T09:30:00.000Z",
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string, details: unknown[] = []) => ({ error: { code, message: "m", details } });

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
  const onSaved = vi.fn();
  const onStale = vi.fn();
  const onCancel = vi.fn();
  const onLoggedOut = vi.fn();
  const user = userEvent.setup();
  render(
    <ExpenseFormScreen mode={{ kind: "edit", expense: EXPENSE, onSaved, onStale }} onCancel={onCancel} onLoggedOut={onLoggedOut} />,
  );
  const date = () => screen.getByLabelText("Fecha") as HTMLInputElement;
  const amount = () => screen.getByLabelText("Importe en euros") as HTMLInputElement;
  const category = () => screen.getByLabelText("Categoría") as HTMLSelectElement;
  const concept = () => screen.getByLabelText("Concepto") as HTMLInputElement;
  const save = () => user.click(screen.getByRole("button", { name: "Guardar cambios" }));
  const retype = async (input: HTMLInputElement, text: string) => {
    await user.clear(input);
    if (text) await user.type(input, text);
  };
  return { onSaved, onStale, onCancel, onLoggedOut, user, fetchMock, date, amount, category, concept, save, retype };
}

describe("Formulario para editar un gasto", () => {
  it("Abrir el formulario de edición: los datos del gasto, el título y el botón", () => {
    const { date, amount, category, concept } = setup();

    expect(screen.getByRole("heading", { name: "Editar gasto" })).toBeTruthy();
    expect(date().value).toBe("2026-12-05");
    expect(amount().value).toBe("12,50");
    expect(category().value).toBe("MEALS_ALLOWANCE");
    expect(category().selectedOptions[0]?.textContent).toBe("Dietas");
    expect(concept().value).toBe("Comida en Zaragoza");
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Apuntar gasto" })).toBeNull();
  });

  it("Guardar los cambios en un solo paso: el cuerpo exacto y el botón desactivado hasta la respuesta", async () => {
    let answer: (res: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    const { amount, retype, save, onSaved } = setup(fetchMock);

    await retype(amount(), "15,20");
    await save();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/v1/expenses/${ID}`,
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ date: "2026-12-05", amountCents: 1520, category: "MEALS_ALLOWANCE", concept: "Comida en Zaragoza" }),
      }),
    );
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(true);

    const saved = { ...EXPENSE, amountCents: 1520 };
    answer(jsonResponse(200, saved));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  });

  it("Cancelar la edición: avisa sin llamar a la API", async () => {
    const { concept, retype, user, onCancel, fetchMock } = setup();

    await retype(concept(), "Otro concepto");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Datos no válidos en el formulario de edición: cada mensaje junto a su campo, sin llamar a la API", async () => {
    const { concept, amount, retype, save, fetchMock } = setup();

    await retype(concept(), "");
    await retype(amount(), "12,505");
    await save();

    expect(await screen.findByText("Escribe el concepto.")).toBeTruthy();
    expect(screen.getByText("El importe admite como máximo dos decimales.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Respuesta de la API al editar en la interfaz", () => {
  it("Fecha rechazada por la API al editar: sigue en el formulario con lo escrito y el mensaje junto a la fecha", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(400, errorBody("VALIDATION_ERROR", [{ field: "date", code: "DATE_TOO_OLD", message: "m" }])),
    );
    const { amount, retype, save, onSaved } = setup(fetchMock);

    await retype(amount(), "15,20");
    await save();

    expect(await screen.findByText("La fecha no puede tener más de 90 días.")).toBeTruthy();
    expect(amount().value).toBe("15,20");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it.each([
    [500, "INTERNAL_ERROR"],
    [503, "DATABASE_UNAVAILABLE"],
  ])("Servicio no disponible al guardar los cambios (%d): sigue en el formulario con el mensaje", async (status, code) => {
    const { amount, retype, save } = setup(vi.fn(async () => jsonResponse(status, errorBody(code))));

    await retype(amount(), "15,20");
    await save();

    expect(await screen.findByText("No se han podido guardar los cambios. Inténtalo de nuevo.")).toBeTruthy();
    expect(amount().value).toBe("15,20");
  });

  it("Sin respuesta al guardar los cambios: el mismo mensaje", async () => {
    const { save } = setup(vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    await save();

    expect(await screen.findByText("No se han podido guardar los cambios. Inténtalo de nuevo.")).toBeTruthy();
  });

  it("El gasto ya no está Pendiente al guardar: avisa con invalid-state", async () => {
    const { save, onStale } = setup(vi.fn(async () => jsonResponse(409, errorBody("INVALID_STATE"))));

    await save();

    await vi.waitFor(() => expect(onStale).toHaveBeenCalledWith("invalid-state"));
  });

  it("El gasto ya no existe al guardar: avisa con not-found", async () => {
    const { save, onStale } = setup(vi.fn(async () => jsonResponse(404, errorBody("NOT_FOUND"))));

    await save();

    await vi.waitFor(() => expect(onStale).toHaveBeenCalledWith("not-found"));
  });

  it("La sesión había caducado al guardar: avisa con onLoggedOut", async () => {
    const { save, onLoggedOut, onSaved } = setup(vi.fn(async () => jsonResponse(401, errorBody("UNAUTHENTICATED"))));

    await save();

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
    expect(onSaved).not.toHaveBeenCalled();
  });
});
