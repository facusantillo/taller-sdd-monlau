import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExpenseDetail } from "../app/api/client";
import { ExpenseDetailScreen } from "../app/ExpenseDetailScreen";

// «Editar» and «Borrar» in the detail of an expense (RF-04, RF-05, D-88).

const MARTA = { id: "u1", name: "Marta Ruiz" };
const ANA = { id: "u2", name: "Ana Pons" };
const DETAIL: ExpenseDetail = {
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: MARTA,
  createdAt: "2026-12-09T09:30:00.000Z",
  updatedAt: "2026-12-09T09:30:00.000Z",
  history: [{ type: "CREATED", actor: MARTA, at: "2026-12-09T09:30:00.000Z", reason: null }],
};
const APPROVED: ExpenseDetail = {
  ...DETAIL,
  status: "APPROVED",
  history: [...DETAIL.history, { type: "APPROVED", actor: ANA, at: "2026-12-09T11:00:00.000Z", reason: null }],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string) => ({ error: { code, message: "m", details: [] } });

/**
 * fetch by method: each GET answers the next detail of the list (the last one
 * repeats), and DELETE answers what the test says.
 */
function api({ details = [DETAIL], del }: { details?: ExpenseDetail[]; del?: () => Promise<Response> } = {}) {
  let gets = 0;
  return vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "DELETE") return del ? del() : new Response(null, { status: 204 });
    const detail = details[Math.min(gets, details.length - 1)];
    gets += 1;
    return jsonResponse(200, detail);
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(
  fetchMock: ReturnType<typeof vi.fn> = api(),
  { viewerId = MARTA.id, message }: { viewerId?: string; message?: { tone: "success" | "alert"; text: string } } = {},
) {
  vi.stubGlobal("fetch", fetchMock);
  const onBack = vi.fn();
  const onLoggedOut = vi.fn();
  const onEdit = vi.fn();
  const onDeleted = vi.fn();
  render(
    <ExpenseDetailScreen
      id="e1"
      viewerId={viewerId}
      viewerRole="MEMBER"
      message={message}
      onBack={onBack}
      onLoggedOut={onLoggedOut}
      onEdit={onEdit}
      onDeleted={onDeleted}
    />,
  );
  const methods = () => fetchMock.mock.calls.map(([, init]) => (init as RequestInit | undefined)?.method ?? "GET");
  return { user: userEvent.setup(), fetchMock, onBack, onLoggedOut, onEdit, onDeleted, methods };
}

const loaded = () => screen.findByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.");
const button = (name: string) => screen.queryByRole("button", { name });

describe("Editar y borrar desde el detalle", () => {
  it("Gasto Pendiente propio: «Editar» y «Borrar» además de «Volver a la lista»", async () => {
    setup();
    await loaded();

    expect(button("Editar")).toBeTruthy();
    expect(button("Borrar")).toBeTruthy();
    expect(button("Volver a la lista")).toBeTruthy();
  });

  it.each([
    ["Aprobado", APPROVED],
    ["Rechazado", { ...DETAIL, status: "REJECTED" as const }],
  ])("Gasto %s: ni «Editar» ni «Borrar»", async (_label, detail) => {
    setup(api({ details: [detail] }));
    await loaded();

    expect(button("Editar")).toBeNull();
    expect(button("Borrar")).toBeNull();
    expect(button("Volver a la lista")).toBeTruthy();
  });

  it("Gasto Pendiente de otra persona: ni «Editar» ni «Borrar»", async () => {
    setup(api(), { viewerId: ANA.id });
    await loaded();

    expect(button("Editar")).toBeNull();
    expect(button("Borrar")).toBeNull();
  });

  it("«Editar» avisa con el gasto cargado", async () => {
    const { user, onEdit } = setup();
    await loaded();

    await user.click(button("Editar")!);

    expect(onEdit).toHaveBeenCalledWith(DETAIL);
  });

  it("muestra el aviso recibido con su tono", async () => {
    setup(api(), { message: { tone: "success", text: "Cambios guardados." } });
    await loaded();

    expect(screen.getByRole("status").textContent).toBe("Cambios guardados.");
  });

  it("muestra un aviso de tono alert como alerta", async () => {
    setup(api(), { message: { tone: "alert", text: "Este gasto ya no está Pendiente: no se puede editar." } });
    await loaded();

    expect(screen.getByRole("alert").textContent).toBe("Este gasto ya no está Pendiente: no se puede editar.");
  });
});

describe("Borrar un gasto desde el detalle", () => {
  it("Pedir confirmación: el texto y los dos botones, sin llamar a la API", async () => {
    const { user, methods } = setup();
    await loaded();

    await user.click(button("Borrar")!);

    expect(screen.getByText("¿Borrar este gasto? No se puede deshacer.")).toBeTruthy();
    expect(button("Sí, borrar")).toBeTruthy();
    expect(button("No, conservarlo")).toBeTruthy();
    expect(methods()).toEqual(["GET"]);
  });

  it("Conservar el gasto: deja de mostrar la confirmación y no llama a DELETE", async () => {
    const { user, methods, onDeleted } = setup();
    await loaded();

    await user.click(button("Borrar")!);
    await user.click(button("No, conservarlo")!);

    expect(screen.queryByText("¿Borrar este gasto? No se puede deshacer.")).toBeNull();
    expect(button("Borrar")).toBeTruthy();
    expect(methods()).toEqual(["GET"]);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("Confirmar el borrado: un único DELETE, «Sí, borrar» desactivado hasta la respuesta, y avisa con el gasto", async () => {
    let answer: (res: Response) => void = () => {};
    const fetchMock = api({ del: () => new Promise<Response>((resolve) => (answer = resolve)) });
    const { user, methods, onDeleted } = setup(fetchMock);
    await loaded();

    await user.click(button("Borrar")!);
    await user.click(button("Sí, borrar")!);

    expect((button("Sí, borrar") as HTMLButtonElement).disabled).toBe(true);
    await user.click(button("Sí, borrar")!);
    expect(methods()).toEqual(["GET", "DELETE"]);
    expect(fetchMock).toHaveBeenLastCalledWith("/api/v1/expenses/e1", expect.objectContaining({ method: "DELETE" }));

    answer(new Response(null, { status: 204 }));
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledWith(DETAIL));
  });
});

describe("Errores al borrar en la interfaz", () => {
  it("El gasto ya no está Pendiente al borrar: pide de nuevo el detalle y muestra el aviso", async () => {
    const { user, methods } = setup(
      api({ details: [DETAIL, APPROVED], del: async () => jsonResponse(409, errorBody("INVALID_STATE")) }),
    );
    await loaded();

    await user.click(button("Borrar")!);
    await user.click(button("Sí, borrar")!);

    expect((await screen.findByRole("alert")).textContent).toBe("Este gasto ya no está Pendiente: no se puede borrar.");
    await vi.waitFor(() => expect(methods()).toEqual(["GET", "DELETE", "GET"]));
    expect(await screen.findByText("Aprobado", { selector: "dd" })).toBeTruthy();
    expect(button("Borrar")).toBeNull();
  });

  it("El gasto ya no existe al borrar: no disponible y «Volver a la lista»", async () => {
    const { user } = setup(api({ del: async () => jsonResponse(404, errorBody("NOT_FOUND")) }));
    await loaded();

    await user.click(button("Borrar")!);
    await user.click(button("Sí, borrar")!);

    expect(await screen.findByText("Este gasto no existe o ya no está disponible.")).toBeTruthy();
    expect(button("Volver a la lista")).toBeTruthy();
    expect(button("Editar")).toBeNull();
  });

  it("La sesión había caducado al borrar: avisa con onLoggedOut", async () => {
    const { user, onLoggedOut, onDeleted } = setup(api({ del: async () => jsonResponse(401, errorBody("UNAUTHENTICATED")) }));
    await loaded();

    await user.click(button("Borrar")!);
    await user.click(button("Sí, borrar")!);

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledTimes(1));
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it.each([
    ["5xx", () => Promise.resolve(jsonResponse(500, errorBody("INTERNAL_ERROR")))],
    ["sin respuesta", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("Servicio no disponible al borrar (%s): sigue en el detalle con el mensaje", async (_label, del) => {
    const { user, onDeleted } = setup(api({ del }));
    await loaded();

    await user.click(button("Borrar")!);
    await user.click(button("Sí, borrar")!);

    expect((await screen.findByRole("alert")).textContent).toBe("No se ha podido borrar el gasto. Inténtalo de nuevo.");
    expect(screen.getByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.")).toBeTruthy();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
