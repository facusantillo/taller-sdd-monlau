import { z } from "zod";
import { PASSWORD_MIN_LENGTH } from "../../domain/accounts.js";
import { isYearMonth } from "../../domain/calendar.js";
import { ConfigError } from "./load-config.js";

/** One of the two first managers, as given to the installation command. */
export interface SetupManager {
  name: string;
  email: string;
  password: string;
}

export interface SetupConfig {
  managers: [SetupManager, SetupManager];
  /** Requested start month, `YYYY-MM`; the current month when undefined. */
  startMonth: string | undefined;
}

export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;

// Every check carries its own message, so no Zod default text (or input,
// which may be a password) reaches the output.
const name = z
  .string({ error: "falta; es obligatoria." })
  .transform((value) => value.trim())
  .refine((value) => value.length >= 1 && value.length <= NAME_MAX_LENGTH, {
    error: `debe tener entre 1 y ${NAME_MAX_LENGTH} caracteres.`,
  });

const email = z
  .string({ error: "falta; es obligatoria." })
  .transform((value) => value.trim())
  .refine((value) => value.length <= EMAIL_MAX_LENGTH && z.email().safeParse(value).success, {
    error: "no es un correo válido.",
  });

const password = z
  .string({ error: "falta; es obligatoria." })
  .refine((value) => value.length >= PASSWORD_MIN_LENGTH, {
    error: `debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  });

const schema = z.object({
  SETUP_MANAGER1_NAME: name,
  SETUP_MANAGER1_EMAIL: email,
  SETUP_MANAGER1_PASSWORD: password,
  SETUP_MANAGER2_NAME: name,
  SETUP_MANAGER2_EMAIL: email,
  SETUP_MANAGER2_PASSWORD: password,
  SETUP_START_MONTH: z
    .string()
    .refine(isYearMonth, { error: "debe tener la forma AAAA-MM y ser el mes en curso o el anterior." })
    .optional(),
});

/**
 * Validates the data of the installation command (D-60). Pure, like
 * loadConfig: the environment comes in. Throws ConfigError naming each
 * failing variable, never with its value.
 */
export function loadSetupConfig(env: Record<string, string | undefined>): SetupConfig {
  const defined = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ""));
  const parsed = schema.safeParse(defined);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${String(issue.path[0])}: ${issue.message}`);
    throw new ConfigError([...new Set(problems)]);
  }

  const data = parsed.data;
  return {
    managers: [
      { name: data.SETUP_MANAGER1_NAME, email: data.SETUP_MANAGER1_EMAIL, password: data.SETUP_MANAGER1_PASSWORD },
      { name: data.SETUP_MANAGER2_NAME, email: data.SETUP_MANAGER2_EMAIL, password: data.SETUP_MANAGER2_PASSWORD },
    ],
    startMonth: data.SETUP_START_MONTH,
  };
}
