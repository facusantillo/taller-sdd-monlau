import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";

// "Gastos del equipo" inside App (RF-11, D-102): from a manager's home, to the
// detail and back to the same place, deciding on the way, the count asked
// again at home, and one's own expense edited or deleted from the team list.

const ANA = { id: "u2", name: "Ana Pons" };
const MARTA = { id: "u1", name: "Marta Ruiz" };
const PROFILE = { ...ANA, email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: false };
const COUNT_URL = "/api/v1/expenses/pending-count";

const expense = (data: { id: string; concept: string; author: { id: string; name: string }; date?: string }) => ({
  date: "2026-11-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  period: "2026-11",
  status: "PENDING",
  createdAt: "2026-11-05T09:30:00.000Z",
  ...data,
});
const detailOf = (e: ReturnType<typeof expense>) => ({
  ...e,
  updatedAt: e.createdAt,
  history: [{ type: "CREATED", actor: e.author, at: e.createdAt, reason: null }],
});
const MARTA_EXPENSE = expense({ id: "e1", concept: "Comida en Zaragoza", author: MARTA });
const OWN_EXPENSE = expense({ id: "e2", concept: "Taxi", author: ANA, date: "2026-11-04" });

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/**
 * The API of a team with Marta's PENDING expense and Ana's own. Approving
 * Marta's takes it out of the PENDING lists and lowers the count; deleting
 * Ana's takes it out of every list.
 */
function api() {
  let approved = false;
  let deleted = false;
  const current = () => [...(approved ? [] : [MARTA_EXPENSE]), ...(deleted ? [] : [OWN_EXPENSE])];
  return vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    if (key === "GET /api/v1/health") return jsonResponse(200, { status: "ok" });
    if (key === "GET /api/v1/me") return jsonResponse(200, PROFILE);
    if (key === `GET ${COUNT_URL}`) return jsonResponse(200, { count: approved ? 0 : 1 });
    if (key.startsWith("GET /api/v1/expenses?")) {
      const query = new URLSearchParams(path.split("?")[1]);
      const authorId = query.get("authorId");
      return jsonResponse(200, { expenses: current().filter((e) => authorId === null || e.author.id === authorId) });
    }
    if (key === "GET /api/v1/expenses/e1") {
      return jsonResponse(200, approved ? { ...detailOf(MARTA_EXPENSE), status: "APPROVED" } : detailOf(MARTA_EXPENSE));
    }
    if (key === "GET /api/v1/expenses/e2") return jsonResponse(200, detailOf(OWN_EXPENSE));
    if (key === "POST /api/v1/expenses/e1/approve") {
      approved = true;
      const detail = detailOf(MARTA_EXPENSE);
      return jsonResponse(200, {
        ...detail,
        status: "APPROVED",
        history: [...detail.history, { type: "APPROVED", actor: ANA, at: "2026-12-09T09:00:00.000Z", reason: null }],
      });
    }
    if (key === "DELETE /api/v1/expenses/e2") {
      deleted = true;
      return new Response(null, { status: 204 });
    }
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

async function start() {
  const fetchMock = api();
  vi.stubGlobal("fetch", fetchMock);
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { name: "Hola, Ana Pons" });
  const requested = () => fetchMock.mock.calls.map(([url]) => url as string);
  const lists = () => requested().filter((url) => url.startsWith("/api/v1/expenses?"));
  const counts = () => requested().filter((url) => url === COUNT_URL);
  const openTeam = async () => {
    await user.click(screen.getByRole("button", { name: "Gastos del equipo" }));
    await screen.findByRole("heading", { level: 2, name: "Pendientes de todos los meses" });
  };
  return { user, lists, counts, openTeam };
}

describe("«Gastos del equipo» en App", () => {
  it("el inicio de un responsable abre «Gastos del equipo» en «Pendientes de todos los meses»", async () => {
    const { lists, openTeam } = await start();

    expect(await screen.findByText("1 gasto espera tu decisión.")).toBeTruthy();
    await openTeam();

    expect(await screen.findByRole("button", { name: /Comida en Zaragoza/ })).toBeTruthy();
    expect(lists()).toEqual(["/api/v1/expenses?status=PENDING&scope=all"]);
  });

  it("Detalle desde «Gastos del equipo»: «Volver a la lista» vuelve al mismo modo, mes, estado y persona, y pide la lista de nuevo", async () => {
    const { user, lists, openTeam } = await start();
    await openTeam();
    await user.selectOptions(screen.getByLabelText("Estado"), "Todos");
    await screen.findByRole("heading", { level: 2, name: "diciembre de 2026" });
    await user.click(screen.getByRole("button", { name: "Mes anterior" }));
    await user.selectOptions(screen.getByLabelText("Estado"), "Pendientes");
    await screen.findByRole("button", { name: /Comida en Zaragoza/ });
    await user.selectOptions(screen.getByLabelText("Persona"), MARTA.id);
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: /Taxi/ })).toBeNull());

    await user.click(screen.getByRole("button", { name: /Comida en Zaragoza/ }));
    await screen.findByText("Apuntado por Marta Ruiz el 05/11/2026 a las 10:30.");
    const before = lists().length;
    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));

    expect(await screen.findByRole("heading", { level: 2, name: "noviembre de 2026" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Gastos del equipo" })).toBeTruthy();
    expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe("PENDING");
    expect((screen.getByLabelText("Persona") as HTMLSelectElement).value).toBe(MARTA.id);
    await vi.waitFor(() => expect(lists().slice(before)).toEqual([`/api/v1/expenses?period=2026-11&status=PENDING&scope=all&authorId=${MARTA.id}`]));
  });

  it("Volver tras decidir: el gasto aprobado ya no está, y al volver al inicio se pide de nuevo el recuento", async () => {
    const { user, counts, openTeam } = await start();
    await openTeam();
    await user.click(await screen.findByRole("button", { name: /Comida en Zaragoza/ }));
    await user.click(await screen.findByRole("button", { name: "Aprobar" }));
    expect(await screen.findByText("Gasto aprobado.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));

    expect(await screen.findByRole("heading", { level: 2, name: "Pendientes de todos los meses" })).toBeTruthy();
    await screen.findByRole("button", { name: /Taxi/ });
    expect(screen.queryByRole("button", { name: /Comida en Zaragoza/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Volver al inicio" }));

    expect(await screen.findByText("Ningún gasto espera tu decisión.")).toBeTruthy();
    expect(counts()).toHaveLength(2);
  });

  it("Gasto propio desde la lista del equipo: el detalle ofrece «Editar» y «Borrar», y la edición vuelve al detalle y a la lista", async () => {
    const { user, openTeam } = await start();
    await openTeam();
    const own = await screen.findByRole("button", { name: /Taxi/ });
    expect(within(own).getByText("Tuyo")).toBeTruthy();

    await user.click(own);

    expect(await screen.findByRole("button", { name: "Editar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Borrar" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Rechazar" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Editar" }));
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    await user.click(await screen.findByRole("button", { name: "Volver a la lista" }));

    expect(await screen.findByRole("heading", { level: 2, name: "Pendientes de todos los meses" })).toBeTruthy();
  });

  it("borrar un gasto propio desde la lista del equipo vuelve a «Gastos del equipo» con el aviso, sin el gasto", async () => {
    const { user, openTeam } = await start();
    await openTeam();
    await user.click(await screen.findByRole("button", { name: /Taxi/ }));

    await user.click(await screen.findByRole("button", { name: "Borrar" }));
    await user.click(screen.getByRole("button", { name: "Sí, borrar" }));

    expect(await screen.findByRole("heading", { level: 2, name: "Pendientes de todos los meses" })).toBeTruthy();
    expect(screen.getByText("Gasto borrado: 12,50 € en Dietas.")).toBeTruthy();
    await screen.findByRole("button", { name: /Comida en Zaragoza/ });
    expect(screen.queryByRole("button", { name: /Taxi/ })).toBeNull();
  });

  it("«Mis gastos» sigue volviendo a «Mis gastos» desde el detalle", async () => {
    const { user } = await start();
    await user.click(screen.getByRole("button", { name: "Mis gastos" }));
    await user.click(screen.getByRole("button", { name: "Mes anterior" }));
    await user.click(await screen.findByRole("button", { name: /Taxi/ }));

    await user.click(await screen.findByRole("button", { name: "Volver a la lista" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Mis gastos" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "noviembre de 2026" })).toBeTruthy();
  });
});
