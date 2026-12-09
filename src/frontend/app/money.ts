// The only place that converts between euros and cents (D-32, RK-10, D-75).
// It works with text and integers, never with parseFloat: "12.505" or "1e3"
// must never become an amount.

/** Largest amount the API accepts, in cents (D-71). */
export const AMOUNT_CENTS_MAX = 2_147_483_647;

export type EurosError = "FORMAT" | "TOO_MANY_DECIMALS" | "NOT_POSITIVE" | "TOO_LARGE";
export type ParsedEuros = { ok: true; cents: number } | { ok: false; reason: EurosError };

/** Digits, and optionally one comma or dot followed by digits. No sign, no thousands separator, no €. */
const EUROS = /^(\d+)(?:[.,](\d+))?$/;

/** Reads an amount typed in euros: `12`, `12,5`, `12,50`, `12.5` or `12.50`. */
export function parseEuros(text: string): ParsedEuros {
  const match = EUROS.exec(text.trim());
  if (!match) return { ok: false, reason: "FORMAT" };
  const [, whole = "", decimals = ""] = match;
  if (decimals.length > 2) return { ok: false, reason: "TOO_MANY_DECIMALS" };

  const cents = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  if (cents === 0) return { ok: false, reason: "NOT_POSITIVE" };
  if (cents > AMOUNT_CENTS_MAX) return { ok: false, reason: "TOO_LARGE" };
  return { ok: true, cents };
}

/**
 * An amount in cents as it is typed in the form: 1250 → "12,50", without
 * thousands separator or €, so parseEuros reads it back to the same cents (D-86).
 */
export function eurosText(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const rest = String(cents % 100).padStart(2, "0");
  return `${whole},${rest}`;
}

/** An amount in cents as Spanish euros: 1250 → "12,50 €", without thousands separator. */
export function formatEuros(cents: number): string {
  return `${eurosText(cents)} €`;
}
