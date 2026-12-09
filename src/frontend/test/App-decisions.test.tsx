import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";

// App passes the role of the session to the detail (D-95): a manager is
// offered the decision on another person's PENDING expense; a member never is.
// The API is simulated so that "Mis gastos" leads to a detail of another
// person, for both roles; the way a manager gets there for real is
// "Gastos del equipo" (App-team-expenses.test.tsx).

const MANAGER = { id: "u2", name: "Ana Pons", email: "ana@ejemplo.es", role: "MANAGER", mustChangePassword: false };
const MEMBER = { ...MANAGER, role: "MEMBER" };
const MARTA = { id: "u1", name: "Marta Ruiz" };
const EXPENSE = {
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: MARTA,
  createdAt: "2026-12-09T09:30:00.000Z",
};
const DETAIL = {
  ...EXPENSE,
  updatedAt: EXPENSE.createdAt,
  history: [{ type: "CREATED", actor: MARTA, at: EXPENSE.createdAt, reason: null }],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function api(profile: typeof MANAGER) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    if (key === "GET /api/v1/health") return jsonResponse(200, { status: "ok" });
    if (key === "GET /api/v1/me") return jsonResponse(200, profile);
    if (key.startsWith("GET /api/v1/expenses?")) return jsonResponse(200, { expenses: [EXPENSE] });
    if (key === "GET /api/v1/expenses/e1") return jsonResponse(200, DETAIL);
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

async function openDetailAs(profile: typeof MANAGER) {
  vi.stubGlobal("fetch", api(profile));
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { name: "Hola, Ana Pons" });
  await user.click(screen.getByRole("button", { name: "Mis gastos" }));
  await user.click(await screen.findByRole("button", { name: /Comida en Zaragoza/ }));
  await screen.findByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.");
}

describe("El rol de la sesión llega al detalle", () => {
  it("un responsable que abre un gasto Pendiente de otra persona ve «Aprobar» y «Rechazar»", async () => {
    await openDetailAs(MANAGER);

    expect(screen.getByRole("button", { name: "Aprobar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeTruthy();
  });

  it("un miembro no ve «Aprobar» ni «Rechazar»", async () => {
    await openDetailAs(MEMBER);

    expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Rechazar" })).toBeNull();
  });
});
