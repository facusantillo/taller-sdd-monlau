import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StatusFilter } from "../app/statuses";
import { type TeamPlace, TeamExpensesScreen } from "../app/TeamExpensesScreen";

// "Gastos del equipo" (RF-11, RF-24, D-102, D-103), with the browser clock
// fixed on 9 December 2026. Ana (u-ana) is the manager looking at the list.

const ANA = { id: "u-ana", name: "Ana Pons" };
const MARTA = { id: "u-marta", name: "Marta Ruiz" };
const LUIS = { id: "u-luis", name: "Luis Gil" };

const expense = (data: Record<string, unknown> = {}) => ({
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: MARTA,
  createdAt: "2026-12-09T09:30:00.000Z",
  ...data,
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const listOf = (...expenses: unknown[]) => jsonResponse(200, { expenses });

const PENDING_ALL: TeamPlace = { mode: "pending-all", person: { authorId: undefined } };
const monthPlace = (month: string, status: StatusFilter = "ALL"): TeamPlace => ({
  mode: "month",
  month,
  status,
  person: { authorId: undefined },
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0), toFake: ["Date"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Holds the place as App does, so the screen asks for the list of each new place. */
function setup({ place = PENDING_ALL, fetchMock = vi.fn(async () => listOf()) }: { place?: TeamPlace; fetchMock?: ReturnType<typeof vi.fn> } = {}) {
  vi.stubGlobal("fetch", fetchMock);
  const onChangePlace = vi.fn();
  const onOpen = vi.fn();
  const onHome = vi.fn();
  const onLoggedOut = vi.fn();
  function Host() {
    const [current, setCurrent] = useState(place);
    return (
      <TeamExpensesScreen
        place={current}
        viewerId={ANA.id}
        onChangePlace={(next) => {
          onChangePlace(next);
          setCurrent(next);
        }}
        onOpen={onOpen}
        onHome={onHome}
        onLoggedOut={onLoggedOut}
      />
    );
  }
  render(<Host />);
  const requested = () => fetchMock.mock.calls.map(([url]) => url);
  return { user: userEvent.setup(), fetchMock, requested, onChangePlace, onOpen, onHome, onLoggedOut };
}

const statusSelect = () => screen.getByLabelText("Estado") as HTMLSelectElement;
const personSelect = () => screen.getByLabelText("Persona") as HTMLSelectElement;
const personOptions = () => Array.from(personSelect().options).map((o) => o.textContent);

describe("Pantalla «Gastos del equipo»", () => {
  it("Un gasto de otra persona en la lista: con su autor y sin la marca «Tuyo»", async () => {
    setup({ fetchMock: vi.fn(async () => listOf(expense())) });

    const item = await screen.findByRole("button", { name: /Comida en Zaragoza/ });
    for (const text of ["05/12/2026", "Comida en Zaragoza", "Dietas", "12,50 €", "Pendiente", "Marta Ruiz"]) {
      expect(within(item).getByText(text)).toBeTruthy();
    }
    expect(within(item).queryByText("Tuyo")).toBeNull();
  });

  it("Un gasto propio en la lista: con su nombre y la marca «Tuyo»", async () => {
    setup({ fetchMock: vi.fn(async () => listOf(expense({ id: "e2", concept: "Taxi", author: ANA }))) });

    const item = await screen.findByRole("button", { name: /Taxi/ });
    expect(within(item).getByText("Ana Pons")).toBeTruthy();
    expect(within(item).getByText("Tuyo")).toBeTruthy();
  });

  it("tocar un gasto avisa con su id", async () => {
    const { user, onOpen } = setup({ fetchMock: vi.fn(async () => listOf(expense({ id: "e7" }))) });

    await user.click(await screen.findByRole("button", { name: /Comida en Zaragoza/ }));

    expect(onOpen).toHaveBeenCalledWith("e7");
  });

  it("Volver al inicio", async () => {
    const { user, onHome } = setup();

    await user.click(screen.getByRole("button", { name: "Volver al inicio" }));

    expect(onHome).toHaveBeenCalledTimes(1);
  });
});

describe("Pendientes de todos los meses en «Gastos del equipo»", () => {
  it("Abrir los Pendientes de todos los meses: la URL, el título, el estado y sin navegación de mes", async () => {
    const { requested } = setup();

    expect(screen.getByRole("heading", { level: 1, name: "Gastos del equipo" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Pendientes de todos los meses" })).toBeTruthy();
    expect(statusSelect().value).toBe("PENDING");
    expect(screen.queryByRole("button", { name: "Mes anterior" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mes siguiente" })).toBeNull();
    await screen.findByText("No hay gastos Pendientes en el equipo.");
    expect(requested()).toEqual(["/api/v1/expenses?status=PENDING&scope=all"]);
  });

  it("Cada Pendiente con su periodo", async () => {
    setup({ fetchMock: vi.fn(async () => listOf(expense({ date: "2026-11-28", period: "2026-12" }))) });

    const item = await screen.findByRole("button", { name: /Comida en Zaragoza/ });
    expect(within(item).getByText("28/11/2026")).toBeTruthy();
    expect(within(item).getByText("diciembre de 2026")).toBeTruthy();
  });

  it("Ningún Pendiente en el equipo", async () => {
    setup();

    expect(await screen.findByText("No hay gastos Pendientes en el equipo.")).toBeTruthy();
  });

  it("Elegir otro estado: pasa al mes en curso con ese estado y con navegación de mes", async () => {
    const { user, requested, onChangePlace } = setup();
    await screen.findByText("No hay gastos Pendientes en el equipo.");

    await user.selectOptions(statusSelect(), "APPROVED");

    expect(onChangePlace).toHaveBeenLastCalledWith(monthPlace("2026-12", "APPROVED"));
    expect(await screen.findByRole("heading", { level: 2, name: "diciembre de 2026" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mes anterior" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mes siguiente" })).toBeTruthy();
    await vi.waitFor(() => expect(requested()).toContain("/api/v1/expenses?period=2026-12&status=APPROVED&scope=all"));
  });
});

describe("Gastos del equipo por mes", () => {
  it("Cambiar de mes", async () => {
    const { user, requested } = setup({ place: monthPlace("2026-12") });
    await screen.findByText("No hay gastos del equipo en diciembre de 2026.");

    await user.click(screen.getByRole("button", { name: "Mes anterior" }));

    expect(await screen.findByRole("heading", { level: 2, name: "noviembre de 2026" })).toBeTruthy();
    await vi.waitFor(() => expect(requested()).toContain("/api/v1/expenses?period=2026-11&scope=all"));
  });

  it("«Mes siguiente» está desactivado en el mes en curso y activado en uno anterior", async () => {
    const { user } = setup({ place: monthPlace("2026-12") });

    expect((screen.getByRole("button", { name: "Mes siguiente" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect((screen.getByRole("button", { name: "Mes siguiente" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("Pendientes de un mes: sigue en ese mes", async () => {
    const { user, requested } = setup({ place: monthPlace("2026-11") });
    await screen.findByText("No hay gastos del equipo en noviembre de 2026.");

    await user.selectOptions(statusSelect(), "PENDING");

    expect(screen.getByRole("heading", { level: 2, name: "noviembre de 2026" })).toBeTruthy();
    await vi.waitFor(() => expect(requested()).toContain("/api/v1/expenses?period=2026-11&status=PENDING&scope=all"));
  });

  it("Mes del equipo sin gastos", async () => {
    setup({ place: monthPlace("2026-12") });

    expect(await screen.findByText("No hay gastos del equipo en diciembre de 2026.")).toBeTruthy();
  });

  it("Ningún gasto con esos filtros: con un estado", async () => {
    setup({ place: monthPlace("2026-12", "REJECTED") });

    expect(await screen.findByText("No hay gastos con esos filtros en diciembre de 2026.")).toBeTruthy();
  });

  it("Ningún gasto con esos filtros: con una persona elegida", async () => {
    setup({
      place: { mode: "month", month: "2026-12", status: "ALL", person: { authorId: MARTA.id, people: [MARTA] } },
    });

    expect(await screen.findByText("No hay gastos con esos filtros en diciembre de 2026.")).toBeTruthy();
  });

  it("Volver a los Pendientes de todos los meses", async () => {
    const { user, requested, onChangePlace } = setup({ place: monthPlace("2026-11") });
    await screen.findByText("No hay gastos del equipo en noviembre de 2026.");

    await user.click(screen.getByRole("button", { name: "Pendientes de todos los meses" }));

    expect(onChangePlace).toHaveBeenLastCalledWith(PENDING_ALL);
    expect(await screen.findByRole("heading", { level: 2, name: "Pendientes de todos los meses" })).toBeTruthy();
    await vi.waitFor(() => expect(requested()).toContain("/api/v1/expenses?status=PENDING&scope=all"));
  });
});

describe("Filtro «Persona» en «Gastos del equipo»", () => {
  const teamList = () =>
    listOf(
      expense({ id: "m1", concept: "Marta uno", author: MARTA }),
      expense({ id: "l1", concept: "Luis uno", author: LUIS }),
      expense({ id: "m2", concept: "Marta dos", author: MARTA }),
    );

  it("Opciones del filtro: «Todas» y cada autor una vez, por orden alfabético", async () => {
    setup({ place: monthPlace("2026-12"), fetchMock: vi.fn(async () => teamList()) });
    await screen.findByRole("button", { name: /Marta uno/ });

    expect(personOptions()).toEqual(["Todas", "Luis Gil", "Marta Ruiz"]);
    expect(personSelect().value).toBe("");
  });

  it("Elegir una persona: pide la lista con su authorId y las opciones siguen", async () => {
    const fetchMock = vi.fn(async (url: string) => (url.includes("authorId") ? listOf(expense({ id: "m1", author: MARTA })) : teamList()));
    const { user, requested, onChangePlace } = setup({ place: monthPlace("2026-12"), fetchMock });
    await screen.findByRole("button", { name: /Marta uno/ });

    await user.selectOptions(personSelect(), MARTA.id);

    expect(onChangePlace).toHaveBeenLastCalledWith({
      mode: "month",
      month: "2026-12",
      status: "ALL",
      person: { authorId: MARTA.id, people: [LUIS, MARTA] },
    });
    await vi.waitFor(() => expect(requested()).toContain(`/api/v1/expenses?period=2026-12&scope=all&authorId=${MARTA.id}`));
    expect(personOptions()).toEqual(["Todas", "Luis Gil", "Marta Ruiz"]);
    expect(personSelect().value).toBe(MARTA.id);
  });

  it("Persona en los Pendientes de todos los meses", async () => {
    const { user, requested } = setup({ fetchMock: vi.fn(async () => teamList()) });
    await screen.findByRole("button", { name: /Marta uno/ });

    await user.selectOptions(personSelect(), LUIS.id);

    await vi.waitFor(() => expect(requested()).toContain(`/api/v1/expenses?status=PENDING&scope=all&authorId=${LUIS.id}`));
  });

  it("Cambiar de mes vuelve a «Todas»", async () => {
    const { user, requested } = setup({
      place: { mode: "month", month: "2026-12", status: "ALL", person: { authorId: MARTA.id, people: [LUIS, MARTA] } },
      fetchMock: vi.fn(async () => teamList()),
    });
    await screen.findByRole("button", { name: /Marta uno/ });

    await user.click(screen.getByRole("button", { name: "Mes anterior" }));

    await vi.waitFor(() => expect(requested()).toContain("/api/v1/expenses?period=2026-11&scope=all"));
    expect(personSelect().value).toBe("");
  });

  it("cambiar de estado también vuelve a «Todas»", async () => {
    const { user, onChangePlace } = setup({
      place: { mode: "month", month: "2026-12", status: "ALL", person: { authorId: MARTA.id, people: [LUIS, MARTA] } },
      fetchMock: vi.fn(async () => teamList()),
    });
    await screen.findByRole("button", { name: /Marta uno/ });

    await user.selectOptions(statusSelect(), "APPROVED");

    expect(onChangePlace).toHaveBeenLastCalledWith(monthPlace("2026-12", "APPROVED"));
  });

  it("Lista vacía: solo «Todas»", async () => {
    setup({ place: monthPlace("2026-12") });
    await screen.findByText("No hay gastos del equipo en diciembre de 2026.");

    expect(personOptions()).toEqual(["Todas"]);
  });
});

describe("Errores al cargar «Gastos del equipo»", () => {
  it("La sesión había caducado: 401 vuelve a la pantalla de acceso", async () => {
    const { onLoggedOut } = setup({
      fetchMock: vi.fn(async () => jsonResponse(401, { error: { code: "UNAUTHENTICATED", message: "x", details: [] } })),
    });

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
  });

  it.each([
    ["un 500", async () => jsonResponse(500, { error: { code: "INTERNAL_ERROR", message: "x", details: [] } })],
    ["un 403", async () => jsonResponse(403, { error: { code: "FORBIDDEN", message: "x", details: [] } })],
    [
      "sin respuesta",
      async (): Promise<Response> => {
        throw new TypeError("Failed to fetch");
      },
    ],
  ])("Servicio no disponible con %s: lo dice y «Reintentar» vuelve a pedir la misma lista", async (_what, failure) => {
    const fetchMock = vi.fn(failure);
    const { user, requested } = setup({ fetchMock });

    expect(await screen.findByText("No se han podido cargar los gastos del equipo.")).toBeTruthy();
    fetchMock.mockImplementation(async () => listOf(expense()));
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("button", { name: /Comida en Zaragoza/ })).toBeTruthy();
    expect(requested()).toEqual(["/api/v1/expenses?status=PENDING&scope=all", "/api/v1/expenses?status=PENDING&scope=all"]);
  });
});
