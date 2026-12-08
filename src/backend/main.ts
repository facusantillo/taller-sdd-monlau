// Composition root: reads the configuration, wires the real pieces and listens.
// It is the only production file outside the four layers, so it may import
// from all of them.

import type { AddressInfo } from "node:net";
import { createCheckHealth } from "./application/check-health.js";
import { createApp } from "./api/app.js";
import { type Config, ConfigError, loadConfig } from "./infrastructure/config/load-config.js";
import { createPrismaClient, PrismaDatabaseHealthProbe } from "./infrastructure/prisma/index.js";

function readConfig(): Config | undefined {
  try {
    return loadConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      // Names the failing variables, never their values.
      console.error(err.message);
      process.exitCode = 1;
      return undefined;
    }
    throw err;
  }
}

const config = readConfig();
if (config) {
  // Prisma connects lazily: nothing touches the database until a request needs it.
  const prisma = createPrismaClient(config.databaseUrl);
  const checkHealth = createCheckHealth(new PrismaDatabaseHealthProbe(prisma));

  const app = createApp({ checkHealth, logger: console, webDistDir: config.webDistDir });
  const server = app.listen(config.port, () => {
    const { port } = server.address() as AddressInfo;
    console.log(`Servidor escuchando en el puerto ${port} (zona horaria ${config.timezone})`);
  });
}
