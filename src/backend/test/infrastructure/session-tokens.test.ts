import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { RandomSessionTokens } from "../../infrastructure/security/session-tokens.js";

describe("RandomSessionTokens", () => {
  const tokens = new RandomSessionTokens();

  it("genera 32 bytes aleatorios en base64url y su SHA-256 en hexadecimal", () => {
    const { token, tokenHash } = tokens.generate();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
  });

  it("cada identificador es distinto", () => {
    const seen = new Set(Array.from({ length: 100 }, () => tokens.generate().token));

    expect(seen.size).toBe(100);
  });
});
