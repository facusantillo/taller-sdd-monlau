import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";

// The expense form inside App (D-75, D-81): from home and back, or on to
// "Mis gastos" of the expense's period with the notice.

const PROFILE = { id: "u1", name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: false };
const EXPENSE = {
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Ana López" },
  createdAt: "2026-12-09T10:00:00.000Z",
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function api(postExpense: () => Response) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    if (key === "GET /api/v1/health") return jsonResponse(200, { status: "ok" });
    if (key === "GET /api/v1/me") return jsonResponse(200, PROFILE);
    if (key === "POST /api/v1/expenses") return postExpense();
    if (key.startsWith("GET /api/v1/expenses?")) return jsonResponse(200, { expenses: [EXPENSE] });
    throw new Error(`Petición inesperada: ${key}`);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0), toFake: ["Date"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function openForm(postExpense: () => Response = () => jsonResponse(201, EXPENSE)) {
  const fetchMock = api(postExpense);
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Apuntar gasto" }));
  expect(await screen.findByRole("heading", { name: "Apuntar gasto" })).toBeTruthy();
  const fillAndSubmit = async () => {
    await user.type(screen.getByLabelText("Importe en euros"), "12,50");
    await user.selectOptions(screen.getByLabelText("Categoría"), "Dietas");
    await user.type(screen.getByLabelText("Concepto"), "Comida en Zaragoza");
    await user.click(screen.getByRole("button", { name: "Apuntar gasto" }));
  };
  return { user, fetchMock, fillAndSubmit };
}

describe("Formulario de alta en la aplicación", () => {
  it("Abrir el formulario desde el inicio y Cancelar: vuelve al inicio sin llamar a la API", async () => {
    const { user, fetchMock } = await openForm();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/v1/expenses", expect.anything());
  });

  it("Aviso del gasto apuntado: va a «Mis gastos» del periodo, con Todos, el aviso y la lista pedida de nuevo", async () => {
    const { fillAndSubmit, fetchMock } = await openForm();

    await fillAndSubmit();

    expect(await screen.findByRole("heading", { level: 1, name: "Mis gastos" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "diciembre de 2026" })).toBeTruthy();
    expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe("ALL");
    expect(screen.getByText("Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026.")).toBeTruthy();
    expect(await screen.findByRole("button", { name: /Comida en Zaragoza/ })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/expenses?period=2026-12", expect.objectContaining({ method: "GET" }));
  });

  it("Periodo distinto del mes de la fecha: el aviso lo dice", async () => {
    const { fillAndSubmit } = await openForm(() => jsonResponse(201, { ...EXPENSE, date: "2026-11-20" }));

    await fillAndSubmit();

    expect(await screen.findByRole("heading", { level: 1, name: "Mis gastos" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "diciembre de 2026" })).toBeTruthy();
    expect(
      screen.getByText("Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026 (su fecha es de noviembre de 2026)."),
    ).toBeTruthy();
  });

  it("La sesión había caducado: un 401 lleva a la pantalla de acceso", async () => {
    const { fillAndSubmit } = await openForm(() =>
      jsonResponse(401, { error: { code: "UNAUTHENTICATED", message: "m", details: [] } }),
    );

    await fillAndSubmit();

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});
