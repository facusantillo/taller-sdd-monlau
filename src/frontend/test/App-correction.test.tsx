import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";

// Editing and deleting inside App (D-88): from the detail to the form and
// back, the notices, and the list with the same month and filter after a delete.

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
const errorBody = (code: string) => ({ error: { code, message: "m", details: [] } });

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

type Answer = () => Response | Promise<Response>;

/** The API by method and path; each detail GET answers the next one of the list (the last one repeats). */
function api({
  details = [() => jsonResponse(200, DETAIL)] as Answer[],
  put = (() => jsonResponse(200, { ...EXPENSE, amountCents: 1520 })) as Answer,
  del = (() => new Response(null, { status: 204 })) as Answer,
} = {}) {
  let detailGets = 0;
  return vi.fn(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    if (key === "GET /api/v1/health") return jsonResponse(200, { status: "ok" });
    if (key === "GET /api/v1/me") return jsonResponse(200, PROFILE);
    if (key.startsWith("GET /api/v1/expenses?")) return jsonResponse(200, { expenses: [EXPENSE] });
    if (key === "GET /api/v1/expenses/e1") {
      const answer = details[Math.min(detailGets, details.length - 1)]!;
      detailGets += 1;
      return answer();
    }
    if (key === "PUT /api/v1/expenses/e1") return put();
    if (key === "DELETE /api/v1/expenses/e1") return del();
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
  const calls = () =>
    fetchMock.mock.calls
      .map(([url, init]) => `${(init as RequestInit | undefined)?.method ?? "GET"} ${url}`)
      .filter((key) => key.includes("/api/v1/expenses"));
  /** From home: Mis gastos in November with Pendientes, then the detail of the expense. */
  const openDetail = async () => {
    await user.click(screen.getByRole("button", { name: "Mis gastos" }));
    await screen.findByRole("heading", { level: 2, name: "diciembre de 2026" });
    await user.click(screen.getByRole("button", { name: "Mes anterior" }));
    await user.selectOptions(screen.getByLabelText("Estado"), "Pendientes");
    await user.click(await screen.findByRole("button", { name: /Comida en Zaragoza/ }));
    await screen.findByText("Apuntado por Ana López el 05/11/2026 a las 10:30.");
  };
  const editAmount = async (text: string) => {
    await user.click(screen.getByRole("button", { name: "Editar" }));
    await screen.findByRole("heading", { name: "Editar gasto" });
    await user.clear(screen.getByLabelText("Importe en euros"));
    await user.type(screen.getByLabelText("Importe en euros"), text);
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));
  };
  const expectListAt = async (month: string, status: string) => {
    expect(await screen.findByRole("heading", { level: 2, name: month })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Mis gastos" })).toBeTruthy();
    expect((screen.getByLabelText("Estado") as HTMLSelectElement).value).toBe(status);
  };
  return { user, calls, openDetail, editAmount, expectListAt };
}

describe("Editar desde el detalle", () => {
  it("Cambios guardados en el mismo periodo: vuelve al detalle pedido de nuevo, con el aviso", async () => {
    const { calls, openDetail, editAmount } = await start();
    await openDetail();

    await editAmount("15,20");

    expect((await screen.findByRole("status")).textContent).toBe("Cambios guardados.");
    expect(screen.getByRole("heading", { level: 1, name: "Detalle del gasto" })).toBeTruthy();
    expect(calls().filter((c) => c === "GET /api/v1/expenses/e1")).toHaveLength(2);
    expect(calls()).toContain("PUT /api/v1/expenses/e1");
  });

  it("Cambios guardados con otro periodo: el aviso nombra el periodo nuevo", async () => {
    // The example of the spec: its period was 2026-12 and is now 2026-11.
    const december = { ...DETAIL, date: "2026-12-05", period: "2026-12" };
    const { openDetail, editAmount } = await start(
      api({
        details: [() => jsonResponse(200, december)],
        put: () => jsonResponse(200, { ...EXPENSE, date: "2026-11-28", period: "2026-11" }),
      }),
    );
    await openDetail();

    await editAmount("15,20");

    expect((await screen.findByRole("status")).textContent).toBe(
      "Cambios guardados. Ahora cuenta en el periodo noviembre de 2026.",
    );
  });

  it("Tras guardar, «Volver a la lista» conserva el mes y el filtro de origen", async () => {
    const { user, openDetail, editAmount, expectListAt } = await start();
    await openDetail();
    await editAmount("15,20");
    await screen.findByText("Cambios guardados.");

    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));

    await expectListAt("noviembre de 2026", "PENDING");
  });

  it("«Cancelar» en el formulario de edición vuelve al detalle sin llamar a PUT", async () => {
    const { user, calls, openDetail } = await start();
    await openDetail();

    await user.click(screen.getByRole("button", { name: "Editar" }));
    await screen.findByRole("heading", { name: "Editar gasto" });
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Detalle del gasto" })).toBeTruthy();
    expect(await screen.findByText("Apuntado por Ana López el 05/11/2026 a las 10:30.")).toBeTruthy();
    expect(calls()).not.toContain("PUT /api/v1/expenses/e1");
  });

  it("El gasto ya no está Pendiente al guardar: vuelve al detalle pedido de nuevo con el aviso de estado", async () => {
    const { calls, openDetail, editAmount } = await start(
      api({
        details: [() => jsonResponse(200, DETAIL), () => jsonResponse(200, { ...DETAIL, status: "APPROVED" })],
        put: () => jsonResponse(409, errorBody("INVALID_STATE")),
      }),
    );
    await openDetail();

    await editAmount("15,20");

    expect((await screen.findByRole("alert")).textContent).toBe("Este gasto ya no está Pendiente: no se puede editar.");
    expect(await screen.findByText("Aprobado", { selector: "dd" })).toBeTruthy();
    expect(calls().filter((c) => c === "GET /api/v1/expenses/e1")).toHaveLength(2);
  });

  it("El gasto ya no existe al guardar: el detalle no disponible", async () => {
    const { openDetail, editAmount } = await start(
      api({
        details: [() => jsonResponse(200, DETAIL), () => jsonResponse(404, errorBody("NOT_FOUND"))],
        put: () => jsonResponse(404, errorBody("NOT_FOUND")),
      }),
    );
    await openDetail();

    await editAmount("15,20");

    expect(await screen.findByText("Este gasto no existe o ya no está disponible.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Volver a la lista" })).toBeTruthy();
  });

  it("La sesión había caducado al guardar: la pantalla de acceso", async () => {
    const { openDetail, editAmount } = await start(api({ put: () => jsonResponse(401, errorBody("UNAUTHENTICATED")) }));
    await openDetail();

    await editAmount("15,20");

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});

describe("Borrar desde el detalle", () => {
  it("Confirmar el borrado: «Mis gastos» con el mismo mes y filtro, la lista pedida de nuevo y el aviso", async () => {
    const { user, calls, openDetail, expectListAt } = await start();
    await openDetail();
    const listsBefore = calls().filter((c) => c.startsWith("GET /api/v1/expenses?")).length;

    await user.click(screen.getByRole("button", { name: "Borrar" }));
    await user.click(screen.getByRole("button", { name: "Sí, borrar" }));

    await expectListAt("noviembre de 2026", "PENDING");
    expect((await screen.findByRole("status")).textContent).toBe("Gasto borrado: 12,50 € en Dietas.");
    const lists = calls().filter((c) => c.startsWith("GET /api/v1/expenses?"));
    expect(lists.length).toBe(listsBefore + 1);
    expect(lists.at(-1)).toBe("GET /api/v1/expenses?period=2026-11&status=PENDING");
  });

  it("La sesión había caducado al borrar: la pantalla de acceso", async () => {
    const { user, openDetail } = await start(api({ del: () => jsonResponse(401, errorBody("UNAUTHENTICATED")) }));
    await openDetail();

    await user.click(screen.getByRole("button", { name: "Borrar" }));
    await user.click(screen.getByRole("button", { name: "Sí, borrar" }));

    expect(await screen.findByRole("heading", { name: "Iniciar sesión" })).toBeTruthy();
  });
});
