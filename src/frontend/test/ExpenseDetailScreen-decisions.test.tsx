import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExpenseDetail, Role } from "../app/api/client";
import { ExpenseDetailScreen } from "../app/ExpenseDetailScreen";

// «Aprobar» and «Rechazar» in the detail of an expense (RF-06, RF-07, RF-24, D-95).

const MARTA = { id: "u1", name: "Marta Ruiz" };
const ANA = { id: "u2", name: "Ana Pons" };
const UPDATED_AT = "2026-12-09T09:30:00.000Z";
const DECIDED_AT = "2026-12-09T11:00:00.000Z";
const DETAIL: ExpenseDetail = {
  id: "e1",
  date: "2026-12-05",
  amountCents: 1250,
  category: "MEALS_ALLOWANCE",
  concept: "Comida en Zaragoza",
  period: "2026-12",
  status: "PENDING",
  author: MARTA,
  createdAt: UPDATED_AT,
  updatedAt: UPDATED_AT,
  history: [{ type: "CREATED", actor: MARTA, at: UPDATED_AT, reason: null }],
};
const APPROVED: ExpenseDetail = {
  ...DETAIL,
  status: "APPROVED",
  updatedAt: DECIDED_AT,
  history: [...DETAIL.history, { type: "APPROVED", actor: ANA, at: DECIDED_AT, reason: null }],
};
const REJECTED: ExpenseDetail = {
  ...DETAIL,
  status: "REJECTED",
  updatedAt: DECIDED_AT,
  history: [...DETAIL.history, { type: "REJECTED", actor: ANA, at: DECIDED_AT, reason: "Falta el ticket" }],
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const errorBody = (code: string, details: unknown[] = []) => ({ error: { code, message: "m", details } });

type Answer = () => Response | Promise<Response>;

/** fetch by method: each GET answers the next detail of the list (the last one repeats); POST answers what the test says. */
function api({ details = [DETAIL], post = (() => jsonResponse(200, APPROVED)) as Answer } = {}) {
  let gets = 0;
  return vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") return post();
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
  {
    viewerId = ANA.id,
    viewerRole = "MANAGER",
    message,
  }: { viewerId?: string; viewerRole?: Role; message?: { tone: "success" | "alert"; text: string } } = {},
) {
  vi.stubGlobal("fetch", fetchMock);
  const onLoggedOut = vi.fn();
  render(
    <ExpenseDetailScreen
      id="e1"
      viewerId={viewerId}
      viewerRole={viewerRole}
      message={message}
      onBack={vi.fn()}
      onLoggedOut={onLoggedOut}
      onEdit={vi.fn()}
      onDeleted={vi.fn()}
    />,
  );
  const requests = () =>
    fetchMock.mock.calls.map(([url, init]) => ({
      key: `${(init as RequestInit | undefined)?.method ?? "GET"} ${url}`,
      body: (init as RequestInit | undefined)?.body,
    }));
  const gets = () => requests().filter((r) => r.key.startsWith("GET")).length;
  const posts = () => requests().filter((r) => r.key.startsWith("POST"));
  return { user: userEvent.setup(), fetchMock, onLoggedOut, requests, gets, posts };
}

const loaded = () => screen.findByText("Apuntado por Marta Ruiz el 09/12/2026 a las 10:30.");
const button = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement | null;
const status = () => screen.getByText("Estado").nextElementSibling?.textContent;

describe("Aprobar y Rechazar en el detalle", () => {
  it("Gasto Pendiente de otra persona visto por un responsable: «Aprobar» y «Rechazar», sin «Editar» ni «Borrar»", async () => {
    setup();
    await loaded();

    expect(button("Aprobar")).toBeTruthy();
    expect(button("Rechazar")).toBeTruthy();
    expect(button("Editar")).toBeNull();
    expect(button("Borrar")).toBeNull();
  });

  it("Gasto propio de un responsable: sin «Aprobar» ni «Rechazar», con «Editar» y «Borrar»", async () => {
    setup(api({ details: [{ ...DETAIL, author: ANA, history: [{ ...DETAIL.history[0]!, actor: ANA }] }] }));
    await screen.findByText("Apuntado por Ana Pons el 09/12/2026 a las 10:30.");

    expect(button("Aprobar")).toBeNull();
    expect(button("Rechazar")).toBeNull();
    expect(button("Editar")).toBeTruthy();
    expect(button("Borrar")).toBeTruthy();
  });

  it.each([
    ["Aprobado", APPROVED],
    ["Rechazado", REJECTED],
  ])("Gasto ya decidido (%s): sin «Aprobar» ni «Rechazar»", async (_name, detail) => {
    setup(api({ details: [detail] }));
    await loaded();

    expect(button("Aprobar")).toBeNull();
    expect(button("Rechazar")).toBeNull();
  });

  it("Un miembro, sobre un gasto Pendiente suyo: sin «Aprobar» ni «Rechazar»", async () => {
    setup(api(), { viewerId: MARTA.id, viewerRole: "MEMBER" });
    await loaded();

    expect(button("Aprobar")).toBeNull();
    expect(button("Rechazar")).toBeNull();
  });
});

describe("Aprobar desde el detalle", () => {
  it("Aprobar en un toque: un único POST con el updatedAt del detalle y los botones desactivados hasta la respuesta", async () => {
    let finish: (res: Response) => void = () => {};
    const { user, posts } = setup(api({ post: () => new Promise<Response>((resolve) => (finish = resolve)) }));
    await loaded();

    await user.click(button("Aprobar")!);

    expect(button("Aprobar")!.disabled).toBe(true);
    expect(button("Rechazar")!.disabled).toBe(true);
    await user.click(button("Aprobar")!);
    expect(posts()).toEqual([{ key: "POST /api/v1/expenses/e1/approve", body: JSON.stringify({ updatedAt: UPDATED_AT }) }]);
    finish(jsonResponse(200, APPROVED));
    expect(await screen.findByText("Gasto aprobado.")).toBeTruthy();
  });

  it("Gasto aprobado: el aviso, el estado y el evento de la respuesta, sin pedir el detalle de nuevo", async () => {
    const { user, gets } = setup();
    await loaded();

    await user.click(button("Aprobar")!);

    expect((await screen.findByRole("status")).textContent).toBe("Gasto aprobado.");
    expect(status()).toBe("Aprobado");
    const history = within(screen.getByRole("list", { name: "Historial" }));
    expect(history.getByText("Aprobado")).toBeTruthy();
    expect(history.getByText(/Ana Pons/)).toBeTruthy();
    expect(button("Aprobar")).toBeNull();
    expect(button("Rechazar")).toBeNull();
    expect(gets()).toBe(1);
  });

  it("el aviso recibido de la pantalla anterior deja de mostrarse tras decidir", async () => {
    const { user } = setup(api(), { message: { tone: "success", text: "Aviso anterior." } });
    await loaded();
    expect(screen.getByText("Aviso anterior.")).toBeTruthy();

    await user.click(button("Aprobar")!);

    expect(await screen.findByText("Gasto aprobado.")).toBeTruthy();
    expect(screen.queryByText("Aviso anterior.")).toBeNull();
  });
});

describe("Rechazar con motivo desde el detalle", () => {
  it("Abrir el rechazo: el campo, «Confirmar rechazo» y «Cancelar», sin pedir nada a la API", async () => {
    const { user, posts } = setup();
    await loaded();

    await user.click(button("Rechazar")!);

    expect(screen.getByLabelText("Motivo del rechazo")).toBeTruthy();
    expect(button("Confirmar rechazo")).toBeTruthy();
    expect(button("Cancelar")).toBeTruthy();
    expect(posts()).toEqual([]);
  });

  it("Cancelar el rechazo: vuelven «Aprobar» y «Rechazar», sin pedir nada a la API", async () => {
    const { user, posts } = setup();
    await loaded();
    await user.click(button("Rechazar")!);
    await user.type(screen.getByLabelText("Motivo del rechazo"), "Falta el ticket");

    await user.click(button("Cancelar")!);

    expect(button("Aprobar")).toBeTruthy();
    expect(button("Rechazar")).toBeTruthy();
    expect(screen.queryByLabelText("Motivo del rechazo")).toBeNull();
    expect(posts()).toEqual([]);
  });

  it("Confirmar el rechazo: un único POST con el motivo y el updatedAt; con 200, el aviso, el estado y el motivo", async () => {
    const { user, posts } = setup(api({ post: () => jsonResponse(200, REJECTED) }));
    await loaded();
    await user.click(button("Rechazar")!);
    await user.type(screen.getByLabelText("Motivo del rechazo"), "Falta el ticket");

    await user.click(button("Confirmar rechazo")!);

    expect((await screen.findByRole("status")).textContent).toBe("Gasto rechazado.");
    expect(posts()).toEqual([
      { key: "POST /api/v1/expenses/e1/reject", body: JSON.stringify({ reason: "Falta el ticket", updatedAt: UPDATED_AT }) },
    ]);
    expect(status()).toBe("Rechazado");
    expect(screen.getByText("Motivo: Falta el ticket")).toBeTruthy();
    expect(screen.queryByLabelText("Motivo del rechazo")).toBeNull();
  });

  it("Motivo vacío o demasiado largo: no se pide nada a la API", async () => {
    const { user, posts } = setup();
    await loaded();
    await user.click(button("Rechazar")!);

    await user.click(button("Confirmar rechazo")!);
    expect(await screen.findByText("Escribe el motivo del rechazo.")).toBeTruthy();
    await user.click(screen.getByLabelText("Motivo del rechazo"));
    await user.paste("a".repeat(501));
    await user.click(button("Confirmar rechazo")!);

    expect(await screen.findByText("El motivo no puede tener más de 500 caracteres.")).toBeTruthy();
    expect(posts()).toEqual([]);
  });
});

describe("Respuesta de la API al decidir en la interfaz", () => {
  it.each([
    ["INVALID_STATE", "Otra persona ya ha decidido sobre este gasto."],
    ["EXPENSE_CHANGED", "El gasto ha cambiado desde que lo abriste. Revísalo antes de decidir."],
  ])("409 %s al aprobar: vuelve a pedir el detalle y lo explica", async (code, text) => {
    const { user, gets } = setup(api({ details: [DETAIL, APPROVED], post: () => jsonResponse(409, errorBody(code)) }));
    await loaded();

    await user.click(button("Aprobar")!);

    expect((await screen.findByRole("alert")).textContent).toBe(text);
    await vi.waitFor(() => expect(status()).toBe("Aprobado"));
    expect(gets()).toBe(2);
  });

  it("409 INVALID_STATE al rechazar: vuelve a pedir el detalle, lo explica y se cierra el formulario", async () => {
    const { user, gets } = setup(api({ details: [DETAIL, APPROVED], post: () => jsonResponse(409, errorBody("INVALID_STATE")) }));
    await loaded();
    await user.click(button("Rechazar")!);
    await user.type(screen.getByLabelText("Motivo del rechazo"), "Falta el ticket");

    await user.click(button("Confirmar rechazo")!);

    expect((await screen.findByRole("alert")).textContent).toBe("Otra persona ya ha decidido sobre este gasto.");
    await vi.waitFor(() => expect(status()).toBe("Aprobado"));
    expect(gets()).toBe(2);
    expect(screen.queryByLabelText("Motivo del rechazo")).toBeNull();
    expect(button("Aprobar")).toBeNull();
  });

  it("409 EXPENSE_CHANGED al rechazar: vuelve a pedir el detalle, lo explica y se cierra el formulario", async () => {
    const changed = { ...DETAIL, amountCents: 12500, updatedAt: "2026-12-09T10:15:00.000Z" };
    const { user, gets } = setup(api({ details: [DETAIL, changed], post: () => jsonResponse(409, errorBody("EXPENSE_CHANGED")) }));
    await loaded();
    await user.click(button("Rechazar")!);
    await user.type(screen.getByLabelText("Motivo del rechazo"), "Falta el ticket");

    await user.click(button("Confirmar rechazo")!);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "El gasto ha cambiado desde que lo abriste. Revísalo antes de decidir.",
    );
    expect(await screen.findByText("125,00 €")).toBeTruthy();
    expect(gets()).toBe(2);
    expect(screen.queryByLabelText("Motivo del rechazo")).toBeNull();
    expect(button("Aprobar")).toBeTruthy();
  });

  it("404 al decidir: el gasto no está disponible y se ofrece «Volver a la lista»", async () => {
    const { user } = setup(api({ post: () => jsonResponse(404, errorBody("NOT_FOUND")) }));
    await loaded();

    await user.click(button("Aprobar")!);

    expect(await screen.findByText("Este gasto no existe o ya no está disponible.")).toBeTruthy();
    expect(button("Volver a la lista")).toBeTruthy();
    expect(button("Aprobar")).toBeNull();
  });

  it("401 al decidir: vuelve a la pantalla de acceso", async () => {
    const { user, onLoggedOut } = setup(api({ post: () => jsonResponse(401, errorBody("UNAUTHENTICATED")) }));
    await loaded();

    await user.click(button("Aprobar")!);

    await vi.waitFor(() => expect(onLoggedOut).toHaveBeenCalledOnce());
  });

  it("400 del motivo al rechazar: su mensaje junto al campo, conservando el texto", async () => {
    const details = [{ field: "reason", code: "REASON_LENGTH", message: "m" }];
    const { user } = setup(api({ post: () => jsonResponse(400, errorBody("VALIDATION_ERROR", details)) }));
    await loaded();
    await user.click(button("Rechazar")!);
    await user.type(screen.getByLabelText("Motivo del rechazo"), "Falta el ticket");

    await user.click(button("Confirmar rechazo")!);

    expect(await screen.findByText("El motivo no puede tener más de 500 caracteres.")).toBeTruthy();
    expect((screen.getByLabelText("Motivo del rechazo") as HTMLTextAreaElement).value).toBe("Falta el ticket");
  });

  it.each([
    ["un error 5xx", () => jsonResponse(500, errorBody("INTERNAL_ERROR"))],
    ["un 403", () => jsonResponse(403, errorBody("OWN_EXPENSE"))],
    ["un 400 sin detalle de reason", () => jsonResponse(400, errorBody("VALIDATION_ERROR", [{ field: "updatedAt", code: "INVALID" }]))],
    ["ninguna respuesta", () => Promise.reject(new TypeError("Failed to fetch"))],
  ] as [string, Answer][])("Servicio no disponible con %s: lo explica y vuelve a activar los botones", async (_name, post) => {
    const { user } = setup(api({ post }));
    await loaded();

    await user.click(button("Aprobar")!);

    expect((await screen.findByRole("alert")).textContent).toBe("No se ha podido guardar la decisión. Inténtalo de nuevo.");
    expect(button("Aprobar")!.disabled).toBe(false);
    expect(button("Rechazar")!.disabled).toBe(false);
  });
});
