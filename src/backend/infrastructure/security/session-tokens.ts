import { createHash, randomBytes } from "node:crypto";
import type { SessionTokens } from "../../domain/sessions.js";

const TOKEN_BYTES = 32;

/**
 * Session identifiers (D-58): 256 random bits in base64url for the cookie,
 * and their SHA-256 for the database. A fast hash is enough: an identifier
 * with that much entropy cannot be guessed.
 */
export class RandomSessionTokens implements SessionTokens {
  generate(): { token: string; tokenHash: string } {
    const token = randomBytes(TOKEN_BYTES).toString("base64url");
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
