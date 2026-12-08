// Composition root of the installation command, `npm run setup` (D-60). Like
// main.ts, it lives outside the four layers and may import from all of them.
//
//   npm run setup              creates the two first managers and the start month
//   npm run setup -- --check   only says whether the installation is done
//
// Exit codes: 0 installed (with --check: installed), 1 invalid data or the
// database could not be used, 2 already installed, 3 (with --check) pending.
// No password is ever written to the output.

import { createCheckInstallation } from "./application/check-installation.js";
import { createInstall } from "./application/install.js";
import { SystemClock } from "./infrastructure/clock/system-clock.js";
import { type Config, loadConfig, loadOrReport } from "./infrastructure/config/load-config.js";
import { loadSetupConfig, type SetupConfig } from "./infrastructure/config/load-setup-config.js";
import { createPrismaClient } from "./infrastructure/prisma/index.js";
import { PrismaInstallationRepository } from "./infrastructure/prisma/installation-repository.js";
import { ScryptPasswordHasher } from "./infrastructure/security/scrypt-password-hasher.js";

export const EXIT = { ok: 0, failed: 1, alreadyInstalled: 2, pending: 3 } as const;

/** A short reason for an unexpected failure, without the error text (it may carry the connection string). */
function reason(err: unknown): string {
  const code = typeof err === "object" && err !== null ? (err as { code?: unknown }).code : undefined;
  return typeof code === "string" ? ` (código ${code})` : "";
}

async function check(config: Config): Promise<number> {
  const prisma = createPrismaClient(config.databaseUrl);
  try {
    const status = await createCheckInstallation({ installations: new PrismaInstallationRepository(prisma) })();
    console.log(status === "installed" ? "La instalación está hecha." : "La instalación está pendiente: no hay ninguna cuenta.");
    return status === "installed" ? EXIT.ok : EXIT.pending;
  } catch (err) {
    console.error(
      `No se ha podido comprobar si la instalación está hecha: la base de datos no responde o no tiene las migraciones aplicadas${reason(err)}.`,
    );
    return EXIT.failed;
  } finally {
    await prisma.$disconnect();
  }
}

async function install(config: Config, setup: SetupConfig): Promise<number> {
  const prisma = createPrismaClient(config.databaseUrl);
  try {
    const result = await createInstall({
      installations: new PrismaInstallationRepository(prisma),
      hasher: new ScryptPasswordHasher(),
      clock: new SystemClock(),
      timeZone: config.timezone,
    })(setup);

    switch (result.kind) {
      case "installed":
        console.log(
          [
            "Instalación completada.",
            "Responsables creados (los dos deberán cambiar su contraseña temporal al entrar por primera vez):",
            ...result.managers.map((m) => `  - ${m.name} <${m.email}>`),
            `Mes de inicio: ${result.startMonth}`,
            "Borra ya del .env las variables SETUP_MANAGER1_PASSWORD y SETUP_MANAGER2_PASSWORD.",
          ].join("\n"),
        );
        return EXIT.ok;
      case "duplicate-email":
        console.error(
          "Los correos de los dos responsables deben ser distintos (SETUP_MANAGER1_EMAIL y SETUP_MANAGER2_EMAIL). No se ha creado nada.",
        );
        return EXIT.failed;
      case "invalid-start-month":
        console.error(
          `SETUP_START_MONTH: el mes de inicio debe ser el mes en curso (${result.allowed[0]}) o el anterior (${result.allowed[1]}). No se ha creado nada.`,
        );
        return EXIT.failed;
      case "already-installed":
        console.error("La instalación ya está hecha: ya existen cuentas. No se ha cambiado nada.");
        return EXIT.alreadyInstalled;
    }
  } catch (err) {
    console.error(
      `No se ha podido completar la instalación: la base de datos no responde o no tiene las migraciones aplicadas${reason(err)}. No se ha creado nada.`,
    );
    return EXIT.failed;
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<number> {
  const config = loadOrReport(() => loadConfig(process.env));
  if (!config) return EXIT.failed;
  if (process.argv.includes("--check")) return check(config);

  const setup = loadOrReport(() => loadSetupConfig(process.env));
  if (!setup) return EXIT.failed;
  return install(config, setup);
}

process.exitCode = await main();
