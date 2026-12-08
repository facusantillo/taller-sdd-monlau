import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../app/App";

const AVAILABLE = "El servicio está disponible";
const UNAVAILABLE = "El servicio no está disponible. Inténtalo de nuevo en unos minutos.";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Pantalla de disponibilidad", () => {
  it("Servicio disponible: GET /api/v1/health responde 200", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    expect(await screen.findByText(AVAILABLE)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/health", expect.anything());
  });

  it("Servicio no disponible: GET /api/v1/health responde 503", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(503, { error: { code: "DATABASE_UNAVAILABLE", message: "La base de datos no responde.", details: [] } }),
      ),
    );

    render(<App />);

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
    expect(screen.queryByText(AVAILABLE)).toBeNull();
  });

  it("Sin respuesta del servidor: la petición falla por red", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    render(<App />);

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
  });
});
