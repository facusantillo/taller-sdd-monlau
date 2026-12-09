import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ListPlace, MyExpensesScreen } from "../app/MyExpensesScreen";

// "Mis gastos" (RF-10, RF-24, D-81), with the browser clock fixed on 9
// December 2026.

const expense = (data: Record<string, unknown> = {}) => ({
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: { id: "u1", name: "Marta Ruiz" },
  createdAt: "2026-12-09T09:30:00.000Z",
  ...data,
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const listOf = (...expenses: unknown[]) => jsonResponse(200, { expenses });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0), toFake: ["Date"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Holds the place as App does, so the screen asks for the list of each new place. */
function setup({
  place = { month: "2026-12", status: "ALL" } as ListPlace,
  notice,
  fetchMock = vi.fn(async () => listOf()),
}: { place?: ListPlace; notice?: string; fetchMock?: ReturnType<typeof vi.fn> } = {}) {
  vi.stubGlobal("fetch", fetchMock);
  const onChangePlace = vi.fn();
  const onOpen = vi.fn();
  const onNewExpense = vi.fn();
  const onHome = vi.fn();
  const onLoggedOut = vi.fn();
  function Host() {
    const [current, setCurrent] = useState(place);
    return (
      <MyExpensesScreen
        place={current}
        notice={notice}
        onChangePlace={(next) => {
          onChangePlace(next);
          setCurrent(next);
        }}
        onOpen={onOpen}
        onNewExpense={onNewExpense}
        onHome={onHome}
        onLoggedOut={onLoggedOut}
      />
    );
  }
  render(<Host />);
  const requested = () => fetchMock.mock.calls.map(([url]) => url);
  return { user: userEvent.setup(), fetchMock, requested, onChangePlace, onOpen, onNewExpense, onHome, onLoggedOut };
}

describe("Pantalla «Mis gastos»", () => {
  it("Abrir mis gastos: pide el mes y muestra el título y el mes", async () => {
    const { requested } = setup();

    expect(screen.getByRole("heading", { level: 1, name: "Mis gastos" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "diciembre de 2026" })).toBeTruthy();
    await screen.findByText("No tienes gastos en diciembre de 2026.");
    expect(requested()).toEqual(["/api/v1/expenses?period=2026-12"]);
  });

  it("muestra «Cargando tus gastos…» mientras llega la respuesta", async () => {
    setup({ fetchMock: vi.fn(() => new Promise<Response>(() => {})) });

    expect(await screen.findByText("Cargando tus gastos…")).toBeTruthy();
  });

  it("Un gasto en la lista: fecha, concepto, categoría, importe y estado", async () => {
    setup({ fetchMock: vi.fn(async () => listOf(expense())) });

    const item = await screen.findByRole("button", { name: /Comida en Zaragoza/ });
    for (const text of ["05/12/2026", "Comida en Zaragoza", "Dietas", "12,50 €", "Pendiente"]) {
      expect(within(item).getByText(text)).toBeTruthy();
    }
  });

  it("muestra los gastos en el orden de la API", async () => {
    setup({
      fetchMock: vi.fn(async () => listOf(expense({ id: "a", concept: "Ocho" }), expense({ id: "b", concept: "Cinco" }))),
    });

    const items = await screen.findAllByRole("listitem");
    expect(items.map((li) => within(li).getByRole("button").textContent)).toEqual([
      expect.stringContaining("Ocho"),
      expect.stringContaining("Cinco"),
    ]);
  });

  it("Mes sin gastos", async () => {
    setup();

    expect(await screen.findByText("No tienes gastos en diciembre de 2026.")).toBeTruthy();
  });

  it("muestra el aviso que recibe", async () => {
    setup({ notice: "Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026." });

    expect(screen.getByText("Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026.")).toBeTruthy();
    await screen.findByText("No tienes gastos en diciembre de 2026.");
  });

  it("tocar un gasto avisa con su id", async () => {
    const { user, onOpen } = setup({ fetchMock: vi.fn(async () => listOf(expense({ id: "e7" }))) });

    await user.click(await screen.findByRole("button", { name: /Comida en Zaragoza/ }));

    expect(onOpen).toHaveBeenCalledWith("e7");
  });

  it("Volver al inicio y Apuntar gasto avisan a quien la muestra", async () => {
    const { user, onHome, onNewExpense } = setup();

    await user.click(screen.getByRole("button", { name: "Volver al inicio" }));
    await user.click(screen.getByRole("button", { name: "Apuntar gasto" }));

    expect(onHome).toHaveBeenCalledOnce();
    expect(onNewExpense).toHaveBeenCalledOnce();
  });
});

describe("Cambiar de mes en «Mis gastos»", () => {
  it("Ir al mes anterior", async () => {
    const { user, requested } = setup();
    await screen.findByText("No tienes gastos en diciembre de 2026.");

    await user.click(screen.getByRole("button", { name: "Mes anterior" }));

    expect(await screen.findByText("No tienes gastos en noviembre de 2026.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "noviembre de 2026" })).toBeTruthy();
    expect(requested()).toEqual(["/api/v1/expenses?period=2026-12", "/api/v1/expenses?period=2026-11"]);
    expect((screen.getByRole("button", { name: "Mes siguiente" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("No se pasa del mes en curso", async () => {
    setup();

    expect((screen.getByRole("button", { name: "Mes siguiente" }) as HTMLButtonElement).disabled).toBe(true);
    await screen.findByText("No tienes gastos en diciembre de 2026.");
  });

  it("Mes siguiente desde un mes pasado", async () => {
    const { user, requested } = setup({ place: { month: "2026-10", status: "ALL" } });
    await screen.findByText("No tienes gastos en octubre de 2026.");

    await user.click(screen.getByRole("button", { name: "Mes siguiente" }));

    await screen.findByText("No tienes gastos en noviembre de 2026.");
    expect(requested()).toContain("/api/v1/expenses?period=2026-11");
  });

  it("Cambio de año", async () => {
    vi.setSystemTime(new Date(2027, 0, 15, 10, 0));
    const { user, requested } = setup({ place: { month: "2027-01", status: "ALL" } });
    await screen.findByText("No tienes gastos en enero de 2027.");

    await user.click(screen.getByRole("button", { name: "Mes anterior" }));

    expect(await screen.findByText("No tienes gastos en diciembre de 2026.")).toBeTruthy();
    expect(requested()).toContain("/api/v1/expenses?period=2026-12");
  });
});

describe("Filtrar por estado en «Mis gastos»", () => {
  it("ofrece Todos, Pendientes, Aprobados y Rechazados", () => {
    setup();

    const options = within(screen.getByLabelText("Estado")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Todos", "Pendientes", "Aprobados", "Rechazados"]);
  });

  it("Elegir un estado", async () => {
    const { user, requested, onChangePlace } = setup();
    await screen.findByText("No tienes gastos en diciembre de 2026.");

    await user.selectOptions(screen.getByLabelText("Estado"), "Pendientes");

    expect(onChangePlace).toHaveBeenCalledWith({ month: "2026-12", status: "PENDING" });
    await screen.findByText("No tienes gastos con ese estado en diciembre de 2026.");
    expect(requested()).toContain("/api/v1/expenses?period=2026-12&status=PENDING");
  });

  it("Ningún gasto con ese estado", async () => {
    setup({ place: { month: "2026-12", status: "REJECTED" } });

    expect(await screen.findByText("No tienes gastos con ese estado en diciembre de 2026.")).toBeTruthy();
    expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe("REJECTED");
  });

  it("El filtro se mantiene al cambiar de mes", async () => {
    const { user, requested, onChangePlace } = setup({ place: { month: "2026-12", status: "APPROVED" } });
    await screen.findByText("No tienes gastos con ese estado en diciembre de 2026.");

    await user.click(screen.getByRole("button", { name: "Mes anterior" }));

    expect(onChangePlace).toHaveBeenCalledWith({ month: "2026-11", status: "APPROVED" });
    await screen.findByText("No tienes gastos con ese estado en noviembre de 2026.");
    expect(requested()).toContain("/api/v1/expenses?period=2026-11&status=APPROVED");
  });
});

describe("Errores al cargar mis gastos", () => {
  it("La sesión había caducado: avisa para volver al acceso", async () => {
    const { onLoggedOut } = setup({ fetchMock: vi.fn(async () => jsonResponse(401, {})) });

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });

  it.each([
    ["5xx", async () => jsonResponse(503, {})],
    ["sin respuesta", async (): Promise<Response> => Promise.reject(new TypeError("Failed to fetch"))],
  ])("Servicio no disponible en la lista (%s), y Reintentar vuelve a pedir la misma lista", async (_case, failure) => {
    const fetchMock = vi.fn(async () => listOf(expense())).mockImplementationOnce(failure);
    const { user, requested } = setup({ place: { month: "2026-11", status: "PENDING" }, fetchMock });

    expect((await screen.findByRole("alert")).textContent).toContain("No se han podido cargar tus gastos.");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("button", { name: /Comida en Zaragoza/ })).toBeTruthy();
    expect(requested()).toEqual([
      "/api/v1/expenses?period=2026-11&status=PENDING",
      "/api/v1/expenses?period=2026-11&status=PENDING",
    ]);
  });
});
