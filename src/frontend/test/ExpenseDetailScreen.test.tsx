import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExpenseDetailScreen } from "../app/ExpenseDetailScreen";

// The detail of an expense (RF-09, D-81). The browser's time zone is
// Europe/Madrid (setup-timezone.ts).

const MARTA = { id: "u1", name: "Marta Ruiz" };
const ANA = { id: "u2", name: "Ana Pons" };
const DETAIL = {
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: MARTA,
  createdAt: "2026-12-09T09:30:00.000Z",
  history: [{ type: "CREATED", actor: MARTA, at: "2026-12-09T09:30:00.000Z", reason: null }],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(fetchMock: ReturnType<typeof vi.fn> = vi.fn(async () => jsonResponse(200, DETAIL))) {
  vi.stubGlobal("fetch", fetchMock);
  const onBack = vi.fn();
  const onLoggedOut = vi.fn();
  render(
    <ExpenseDetailScreen
      id="e1"
      viewerId={MARTA.id}
      viewerRole="MEMBER"
      onBack={onBack}
      onLoggedOut={onLoggedOut}
      onEdit={vi.fn()}
      onDeleted={vi.fn()}
    />,
  );
  return { user: userEvent.setup(), fetchMock, onBack, onLoggedOut, requested: () => fetchMock.mock.calls.map(([url]) => url) };
}

/** The value next to a label of the data list. */
const valueOf = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

describe("Detalle de un gasto en la interfaz", () => {
  it("Abrir el detalle: datos, quién lo apuntó y cuándo, e historial", async () => {
    const { requested } = setup();

    expect(await screen.findByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.")).toBeTruthy();
    expect(requested()).toEqual(["/api/v1/expenses/e1"]);
    expect(valueOf("Fecha")).toBe("05/12/2026");
    expect(valueOf("Importe")).toBe("12,50 €");
    expect(valueOf("Categoría")).toBe("Dietas");
    expect(valueOf("Concepto")).toBe("Comida en Zaragoza");
    expect(valueOf("Periodo")).toBe("diciembre de 2026");
    expect(valueOf("Estado")).toBe("Pendiente");
    const history = within(screen.getByRole("list", { name: "Historial" })).getAllByRole("listitem");
    expect(history).toHaveLength(1);
    expect(history[0]!.textContent).toBe("Apuntado · Marta Ruiz, el 09/12/2026 a las 10:30");
  });

  it("muestra «Cargando el gasto…» mientras llega la respuesta", async () => {
    setup(vi.fn(() => new Promise<Response>(() => {})));

    expect(await screen.findByText("Cargando el gasto…")).toBeTruthy();
  });

  it("Eventos de decisión en el historial: en orden, con su autor, fecha, hora y motivo", async () => {
    setup(
      vi.fn(async () =>
        jsonResponse(200, {
          ...DETAIL,
          status: "APPROVED",
          history: [
            { type: "CREATED", actor: MARTA, at: "2026-12-09T09:30:00.000Z", reason: null },
            { type: "REJECTED", actor: ANA, at: "2026-12-09T10:00:00.000Z", reason: "Falta el ticket" },
            { type: "REVERTED", actor: ANA, at: "2026-12-10T08:15:00.000Z", reason: "Ticket encontrado" },
            { type: "APPROVED", actor: ANA, at: "2026-12-10T08:20:00.000Z", reason: null },
          ],
        }),
      ),
    );

    const list = await screen.findByRole("list", { name: "Historial" });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Apuntado · Marta Ruiz, el 09/12/2026 a las 10:30",
      "Rechazado · Ana Pons, el 09/12/2026 a las 11:00Motivo: Falta el ticket",
      "Devuelto a Pendiente · Ana Pons, el 10/12/2026 a las 09:15Motivo: Ticket encontrado",
      "Aprobado · Ana Pons, el 10/12/2026 a las 09:20",
    ]);
    expect(valueOf("Estado")).toBe("Aprobado");
  });

  it("Volver a la lista avisa a quien la muestra", async () => {
    const { user, onBack } = setup();
    await screen.findByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.");

    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));

    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe("Errores al cargar un detalle", () => {
  it("La sesión había caducado: avisa para volver al acceso", async () => {
    const { onLoggedOut } = setup(vi.fn(async () => jsonResponse(401, {})));

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });

  it("Gasto no disponible: mensaje y Volver a la lista", async () => {
    const { user, onBack } = setup(vi.fn(async () => jsonResponse(404, {})));

    expect((await screen.findByRole("alert")).textContent).toBe("Este gasto no existe o ya no está disponible.");
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it.each([
    ["5xx", async () => jsonResponse(500, {})],
    ["sin respuesta", async (): Promise<Response> => Promise.reject(new TypeError("Failed to fetch"))],
  ])("Servicio no disponible en el detalle (%s), y Reintentar vuelve a pedir el mismo detalle", async (_case, failure) => {
    const { user, requested } = setup(vi.fn(async () => jsonResponse(200, DETAIL)).mockImplementationOnce(failure));

    expect((await screen.findByRole("alert")).textContent).toBe("No se ha podido cargar el gasto.");
    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.")).toBeTruthy();
    expect(requested()).toEqual(["/api/v1/expenses/e1", "/api/v1/expenses/e1"]);
  });
});
