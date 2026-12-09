import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RejectExpenseForm } from "../app/RejectExpenseForm";

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

// The reason of a rejection, in the detail itself (RF-07, D-95): the same
// rules and texts as the API, sent trimmed, and the API's own refusal shown
// next to the field.

afterEach(() => {
  cleanup();
});

function setup(onConfirm = vi.fn(async (_reason: string): Promise<string | undefined> => undefined)) {
  const onCancel = vi.fn();
  render(<RejectExpenseForm onConfirm={onConfirm} onCancel={onCancel} />);
  return {
    user: userEvent.setup(),
    onConfirm,
    onCancel,
    field: () => screen.getByLabelText("Motivo del rechazo") as HTMLTextAreaElement,
  };
}

describe("RejectExpenseForm", () => {
  it("muestra el campo «Motivo del rechazo», «Confirmar rechazo» y «Cancelar»", () => {
    setup();

    expect(screen.getByLabelText("Motivo del rechazo")).toBeTruthy();
    expect(button("Confirmar rechazo").disabled).toBe(false);
    expect(button("Cancelar").disabled).toBe(false);
  });

  it("«Cancelar» avisa sin enviar nada", async () => {
    const { user, onConfirm, onCancel, field } = setup();
    await user.type(field(), "Falta el ticket");

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it.each([
    ["vacío", ""],
    ["solo con espacios", "   "],
  ])("un motivo %s muestra «Escribe el motivo del rechazo.» y no se envía", async (_name, text) => {
    const { user, onConfirm, field } = setup();
    if (text) await user.type(field(), text);

    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));

    expect(await screen.findByText("Escribe el motivo del rechazo.")).toBeTruthy();
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("un motivo de 501 caracteres muestra «El motivo no puede tener más de 500 caracteres.» y no se envía", async () => {
    const { user, onConfirm, field } = setup();
    await user.click(field());
    await user.paste("a".repeat(501));

    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));

    expect(await screen.findByText("El motivo no puede tener más de 500 caracteres.")).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("un motivo de 500 caracteres con espacios alrededor se envía recortado", async () => {
    const { user, onConfirm, field } = setup();
    await user.click(field());
    await user.paste(`  ${"a".repeat(500)}  `);

    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));

    expect(onConfirm).toHaveBeenCalledWith("a".repeat(500));
  });

  it("un motivo válido se envía recortado, una sola vez", async () => {
    const { user, onConfirm, field } = setup();
    await user.type(field(), "  Falta el ticket  ");

    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm).toHaveBeenCalledWith("Falta el ticket");
  });

  it.each([
    ["REQUIRED", "Escribe el motivo del rechazo."],
    ["REASON_LENGTH", "El motivo no puede tener más de 500 caracteres."],
    ["INVALID", "El motivo debe ser un texto."],
  ])("la API rechaza el motivo con %s: su mensaje junto al campo, conservando el texto", async (code, message) => {
    const { user, field } = setup(vi.fn(async () => code));
    await user.type(field(), "Falta el ticket");

    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(field().value).toBe("Falta el ticket");
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("«Confirmar rechazo» está desactivado mientras se envía y una segunda pulsación no envía nada", async () => {
    let finish: (value: string | undefined) => void = () => {};
    const onConfirm = vi.fn(() => new Promise<string | undefined>((resolve) => (finish = resolve)));
    const { user, field } = setup(onConfirm);
    await user.type(field(), "Falta el ticket");

    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));

    expect(button("Confirmar rechazo").disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: "Confirmar rechazo" }));
    expect(onConfirm).toHaveBeenCalledOnce();
    finish(undefined);
    await vi.waitFor(() => expect(button("Confirmar rechazo").disabled).toBe(false));
  });
});
