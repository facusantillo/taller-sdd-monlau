import { describe, expect, it } from "vitest";
import { checkNewPassword } from "../../domain/accounts.js";
import {
  CURRENT_PASSWORD,
  NO_COMPOSITION_PASSWORD,
  SHORT_PASSWORD,
  TEMPORARY_PASSWORD_1,
  TWELVE_CHAR_PASSWORD,
} from "../support/passwords.js";

// Policy of a new password (D-40, D-66): at least 12 characters, no
// composition rules, and different from the current one.

describe("checkNewPassword", () => {
  it("Nueva demasiado corta: 11 caracteres dan TOO_SHORT", () => {
    expect(SHORT_PASSWORD).toHaveLength(11);
    expect(checkNewPassword(CURRENT_PASSWORD, SHORT_PASSWORD)).toBe("TOO_SHORT");
  });

  it("12 caracteres bastan", () => {
    expect(TWELVE_CHAR_PASSWORD).toHaveLength(12);
    expect(checkNewPassword(CURRENT_PASSWORD, TWELVE_CHAR_PASSWORD)).toBeNull();
  });

  it("Sin reglas de composición: solo minúsculas vale", () => {
    expect(checkNewPassword(CURRENT_PASSWORD, NO_COMPOSITION_PASSWORD)).toBeNull();
  });

  it("Nueva igual a la actual: SAME_AS_CURRENT", () => {
    expect(checkNewPassword(TEMPORARY_PASSWORD_1, TEMPORARY_PASSWORD_1)).toBe("SAME_AS_CURRENT");
  });

  it("una nueva corta e igual a la actual da TOO_SHORT", () => {
    expect(checkNewPassword(SHORT_PASSWORD, SHORT_PASSWORD)).toBe("TOO_SHORT");
  });
});
