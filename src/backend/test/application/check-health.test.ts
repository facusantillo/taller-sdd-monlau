import { describe, expect, it } from "vitest";
import { createCheckHealth } from "../../application/check-health.js";
import type { DatabaseHealthProbe } from "../../domain/health.js";

const probe = (ping: DatabaseHealthProbe["ping"]): DatabaseHealthProbe => ({ ping });

describe("createCheckHealth", () => {
  it("devuelve ok cuando la base de datos responde", async () => {
    const checkHealth = createCheckHealth(probe(async () => {}));

    expect(await checkHealth()).toEqual({ status: "ok" });
  });

  it("devuelve unavailable cuando la base de datos no responde, sin propagar el error", async () => {
    const checkHealth = createCheckHealth(
      probe(async () => {
        throw new Error("connect ECONNREFUSED 127.0.0.1:5432");
      }),
    );

    await expect(checkHealth()).resolves.toEqual({ status: "unavailable" });
  });
});
