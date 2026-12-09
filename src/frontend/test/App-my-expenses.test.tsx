import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";

// "Mis gastos" and the detail inside App (D-81): getting there, coming back
// with the same month and filter, and the form opened from the list.

const PROFILE = { id: "u1", name: "Ana López", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: false };
const EXPENSE = {
  id: "e1",
  date: "2026-11-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-11",
  status: "PENDING",
  author: { id: "u1", name: "Ana López" },
  createdAt: "2026-11-05T09:30:00.000Z",
};
const DETAIL = {
  ...EXPENSE,
  history: [{ type: "CREATED", actor: EXPENSE.author, at: EXPENSE.createdAt, reason: null }],
};
const UNAUTHENTICATED = { error: { code: "UNAUTHENTICATED", message: "m", details: [] } };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function api({ list = () => jsonResponse(200, { expenses: [EXPENSE] }), detail = () => jsonResponse(200, DETAIL) } = {}) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    if (key === "GET /api/v1/health") return jsonResponse(200, { status: "ok" });
    if (key === "GET /api/v1/me") return jsonResponse(200, PROFILE);
    // A manager's home asks for the count (D-102); it is not what these tests check.
    if (key === "GET /api/v1/expenses/pending-count") return jsonResponse(200, { count: 0 });
    if (key.startsWith("GET /api/v1/expenses?")) return list();
    if (key === "GET /api/v1/expenses/e1") return detail();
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

async function start(fetchMock = api()) {
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { name: "Hola, Ana López" });
  /** The requests of the list and the detail, without the count that home asks for. */
  const requested = () =>
    fetchMock.mock.calls
      .map(([url]) => url)
      .filter((url) => url.startsWith("/api/v1/expenses") && url !== "/api/v1/expenses/pending-count");
  /** From home: Mis gastos, Mes anterior (November) and the filter Pendientes. */
  const goToNovemberPending = async () => {
    await user.click(screen.getByRole("button", { name: "Mis gastos" }));
    await screen.findByRole("heading", { level: 2, name: "diciembre de 2026" });
    await user.click(screen.getByRole("button", { name: "Mes anterior" }));
    await user.selectOptions(screen.getByLabelText("Estado"), "Pendientes");
    await screen.findByRole("button", { name: /Comida en Zaragoza/ });
  };
  const expectListAt = async (month: string, status: string) => {
    expect(await screen.findByRole("heading", { level: 2, name: month })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Mis gastos" })).toBeTruthy();
    expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe(status);
  };
  return { user, fetchMock, requested, goToNovemberPending, expectListAt };
}

describe("Navegación de «Mis gastos»", () => {
  it("«Mis gastos» desde el inicio pide la lista del mes en curso, y «Volver al inicio» vuelve", async () => {
    const { user, requested, expectListAt } = await start();

    await user.click(screen.getByRole("button", { name: "Mis gastos" }));

    await expectListAt("diciembre de 2026", "ALL");
    expect(requested()).toEqual(["/api/v1/expenses?period=2026-12"]);
    await user.click(screen.getByRole("button", { name: "Volver al inicio" }));
    expect(await screen.findByRole("heading", { name: "Hola, Ana López" })).toBeTruthy();
  });

  it("Volver a la lista: tocar un gasto abre su detalle y volver conserva mes y filtro", async () => {
    const { user, requested, goToNovemberPending, expectListAt } = await start();
    await goToNovemberPending();

    await user.click(screen.getByRole("button", { name: /Comida en Zaragoza/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Detalle del gasto" })).toBeTruthy();
    expect(await screen.findByText("Apuntado por Ana López el 05/11/2026 a las 10:30.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));

    await expectListAt("noviembre de 2026", "PENDING");
    expect(requested()).toContain("/api/v1/expenses/e1");
    expect(requested().at(-1)).toBe("/api/v1/expenses?period=2026-11&status=PENDING");
  });

  it("Cancelar desde mis gastos: el formulario abierto desde la lista vuelve con mes y filtro", async () => {
    const { user, fetchMock, goToNovemberPending, expectListAt } = await start();
    await goToNovemberPending();

    await user.click(screen.getByRole("button", { name: "Apuntar gasto" }));
    expect(await screen.findByRole("heading", { name: "Apuntar gasto" })).toBeTruthy();
    expect((screen.getByLabelText("Fecha") as HTMLInputElement).value).toBe("2026-12-09");
    expect(within(screen.getByLabelText("Categoría")).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Elige una categoría",
      "Dietas",
      "Desplazamientos",
      "Material de oficina",
      "Comidas con clientes",
      "Otros",
    ]);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    await expectListAt("noviembre de 2026", "PENDING");
    expect(fetchMock).not.toHaveBeenCalledWith("/api/v1/expenses", expect.objectContaining({ method: "POST" }));
  });

  it("La sesión había caducado en la lista: un 401 lleva a la pantalla de acceso", async () => {
    const { user } = await start(api({ list: () => jsonResponse(401, UNAUTHENTICATED) }));

    await user.click(screen.getByRole("button", { name: "Mis gastos" }));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });

  it("La sesión había caducado en el detalle: un 401 lleva a la pantalla de acceso", async () => {
    const { user } = await start(api({ detail: () => jsonResponse(401, UNAUTHENTICATED) }));
    await user.click(screen.getByRole("button", { name: "Mis gastos" }));

    await user.click(await screen.findByRole("button", { name: /Comida en Zaragoza/ }));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});
