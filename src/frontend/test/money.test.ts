import { describe, expect, it } from "vitest";
import { eurosText, formatEuros, parseEuros } from "../app/money";

// The only conversion between euros and cents in the interface (RK-10, D-75).

describe("parseEuros", () => {
  it.each([
    ["12", 1200],
    ["12,5", 1250],
    ["12,50", 1250],
    ["12.5", 1250],
    ["12.50", 1250],
    ["0,10", 10],
    ["19,99", 1999],
    ["1234,56", 123456],
    [" 12,50 ", 1250],
    ["21474836,47", 2147483647],
  ])("acepta %j como %d céntimos", (text, cents) => {
    expect(parseEuros(text)).toEqual({ ok: true, cents });
  });

  it.each(["12,505", "1.234", "0,001"])("rechaza %j por tener más de dos decimales", (text) => {
    expect(parseEuros(text)).toEqual({ ok: false, reason: "TOO_MANY_DECIMALS" });
  });

  it.each(["1.234,50", "-12", "12 €", "doce", "12,", ",50", "1e3", ""])("rechaza %j por su formato", (text) => {
    expect(parseEuros(text)).toEqual({ ok: false, reason: "FORMAT" });
  });

  it.each(["0", "0,00", "0.0"])("rechaza %j por no ser mayor que cero", (text) => {
    expect(parseEuros(text)).toEqual({ ok: false, reason: "NOT_POSITIVE" });
  });

  it.each(["21474836,48", "99999999999999999999"])("rechaza %j por demasiado alto", (text) => {
    expect(parseEuros(text)).toEqual({ ok: false, reason: "TOO_LARGE" });
  });
});

describe("formatEuros", () => {
  it.each([
    [1250, "12,50 €"],
    [10, "0,10 €"],
    [123456, "1234,56 €"],
    [100, "1,00 €"],
  ])("%d céntimos se muestran como %j", (cents, text) => {
    expect(formatEuros(cents)).toBe(text);
  });
});

describe("eurosText", () => {
  // The amount as the expense form shows it to edit (D-86): no " €", the inverse of parseEuros.
  it.each([
    [1250, "12,50"],
    [10, "0,10"],
    [1999, "19,99"],
    [123456, "1234,56"],
    [100, "1,00"],
  ])("%d céntimos se escriben como %j", (cents, text) => {
    expect(eurosText(cents)).toBe(text);
  });

  it.each([1250, 10, 1999, 123456, 100, 2147483647])("parseEuros(eurosText(%d)) vuelve al mismo importe", (cents) => {
    expect(parseEuros(eurosText(cents))).toEqual({ ok: true, cents });
  });
});
