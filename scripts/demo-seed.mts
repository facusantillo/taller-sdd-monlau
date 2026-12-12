// Demo data for the Expense Tracker: a known dataset to show the product.
//
// Creates 2 managers, 4 members, the installation (start month 2026-11) and
// 16 expenses across November and December in every state, each with its
// history. All names, emails and the shared password are invented.
//
// `npm run demo` runs it with --reset and then starts the app. By hand, from
// the repository root, after `npm run db:up` and `npm run db:migrate`:
//
//   npx --no-install tsx --env-file=.env scripts/demo-seed.mts --reset
//
//   --reset    deletes every account, session, expense and the installation first
//              (without it, the script refuses to touch a database that has accounts)
//   --dry-run  prints the dataset and touches nothing (no DATABASE_URL needed)
//
// It reads DATABASE_URL from the environment (the .env loaded by --env-file).

import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, "..");
const backend = (p: string) => pathToFileURL(resolve(REPO, "src/backend", p)).href;

const PASSWORD = "Demo-Monlau-2026"; // gitleaks:allow (invented demo password, documented in docs/demo/README.md)
const START_MONTH = "2026-11";

type Role = "MANAGER" | "MEMBER";
type Category = "MEALS_ALLOWANCE" | "TRAVEL" | "OFFICE_SUPPLIES" | "CLIENT_MEALS" | "OTHER";

const USERS: { key: string; name: string; email: string; role: Role }[] = [
  { key: "ana", name: "Ana García", email: "ana@equipo.test", role: "MANAGER" },
  { key: "luis", name: "Luis Martín", email: "luis@equipo.test", role: "MANAGER" },
  { key: "marta", name: "Marta Ruiz", email: "marta@equipo.test", role: "MEMBER" },
  { key: "javier", name: "Javier López", email: "javier@equipo.test", role: "MEMBER" },
  { key: "lucia", name: "Lucía Fernández", email: "lucia@equipo.test", role: "MEMBER" },
  { key: "pablo", name: "Pablo Sánchez", email: "pablo@equipo.test", role: "MEMBER" },
];

interface SeedExpense {
  date: string; // YYYY-MM-DD
  euros: number;
  category: Category;
  concept: string;
  author: string;
  /** Decision: who and when (YYYY-MM-DD); absent = still pending. */
  decision?: { by: string; on: string; type: "APPROVED" | "REJECTED"; reason?: string };
}

const EXPENSES: SeedExpense[] = [
  // November (period 2026-11)
  { date: "2026-10-28", euros: 23.4, category: "TRAVEL", concept: "Tren a Girona para visitar a un cliente", author: "marta",
    decision: { by: "ana", on: "2026-11-04", type: "APPROVED" } }, // dated before the start month: goes to 2026-11 (D-10)
  { date: "2026-11-05", euros: 86.5, category: "CLIENT_MEALS", concept: "Comida con un cliente", author: "javier",
    decision: { by: "luis", on: "2026-11-06", type: "APPROVED" } },
  { date: "2026-11-07", euros: 18.9, category: "OFFICE_SUPPLIES", concept: "Cuadernos y rotuladores para la formación", author: "lucia",
    decision: { by: "ana", on: "2026-11-10", type: "APPROVED" } },
  { date: "2026-11-12", euros: 32, category: "MEALS_ALLOWANCE", concept: "Dieta del viaje a Valencia", author: "pablo",
    decision: { by: "luis", on: "2026-11-13", type: "APPROVED" } },
  { date: "2026-11-14", euros: 41.2, category: "TRAVEL", concept: "Taxi al aeropuerto", author: "marta",
    decision: { by: "luis", on: "2026-11-17", type: "REJECTED", reason: "Falta el ticket" } },
  { date: "2026-11-18", euros: 15, category: "TRAVEL", concept: "Parking de la reunión trimestral", author: "ana",
    decision: { by: "luis", on: "2026-11-19", type: "APPROVED" } },
  { date: "2026-11-20", euros: 12.75, category: "OTHER", concept: "Mensajería urgente de documentación", author: "javier",
    decision: { by: "ana", on: "2026-11-21", type: "REJECTED", reason: "Lo paga el cliente: no es un gasto del equipo" } },
  { date: "2026-11-25", euros: 9.6, category: "CLIENT_MEALS", concept: "Café con una clienta potencial", author: "lucia" },
  { date: "2026-11-27", euros: 27.99, category: "OFFICE_SUPPLIES", concept: "Ratón y alfombrilla", author: "luis",
    decision: { by: "ana", on: "2026-11-28", type: "APPROVED" } },
  // December (period 2026-12)
  { date: "2026-12-01", euros: 25, category: "MEALS_ALLOWANCE", concept: "Dieta de la jornada de formación", author: "marta" },
  { date: "2026-12-02", euros: 16.64, category: "TRAVEL", concept: "Kilometraje a un proveedor (64 km)", author: "pablo" },
  { date: "2026-12-03", euros: 112.3, category: "CLIENT_MEALS", concept: "Comida de cierre de proyecto", author: "javier" },
  { date: "2026-12-04", euros: 64.9, category: "OFFICE_SUPPLIES", concept: "Tóner de la impresora", author: "lucia",
    decision: { by: "luis", on: "2026-12-05", type: "APPROVED" } },
  { date: "2026-12-05", euros: 38, category: "MEALS_ALLOWANCE", concept: "Dieta del viaje a Madrid", author: "ana" },
  { date: "2026-12-09", euros: 19.8, category: "TRAVEL", concept: "Taxi a la reunión con proveedores", author: "luis" },
  { date: "2026-12-09", euros: 14.99, category: "OTHER", concept: "Suscripción mensual a una herramienta de diseño", author: "marta",
    decision: { by: "ana", on: "2026-12-09", type: "REJECTED", reason: "Va en el presupuesto de software, no en gastos menores" } },
];

const month = (date: string) => date.slice(0, 7);
/** D-10/D-11 with every month open: the month of the date, or the start month if the date is earlier. */
const period = (date: string) => (month(date) < START_MONTH ? START_MONTH : month(date));
const at = (day: string, time: string) => new Date(`${day}T${time}Z`);

function check() {
  const keys = new Set(USERS.map((u) => u.key));
  for (const e of EXPENSES) {
    if (!keys.has(e.author)) throw new Error(`unknown author ${e.author}`);
    if (e.decision) {
      if (!keys.has(e.decision.by)) throw new Error(`unknown decider ${e.decision.by}`);
      if (e.decision.by === e.author) throw new Error(`${e.concept}: nobody decides their own expense (D-20)`);
      if (USERS.find((u) => u.key === e.decision!.by)!.role !== "MANAGER") throw new Error(`${e.concept}: only managers decide`);
      if (e.decision.type === "REJECTED" && !e.decision.reason) throw new Error(`${e.concept}: a rejection needs a reason`);
      if (e.decision.on < e.date) throw new Error(`${e.concept}: decided before its date`);
    }
    if (e.concept.length > 200 || e.euros <= 0) throw new Error(`${e.concept}: invalid concept or amount`);
  }
}

function pendingFor(key: string) {
  return EXPENSES.filter((e) => !e.decision && e.author !== key).length;
}

function describe() {
  const status = (e: SeedExpense) => (e.decision ? (e.decision.type === "APPROVED" ? "Aprobado" : "Rechazado") : "Pendiente");
  console.log(`Cuentas (contraseña de todas: ${PASSWORD}):`);
  for (const u of USERS) console.log(`  ${u.role === "MANAGER" ? "Responsable" : "Miembro    "}  ${u.name} <${u.email}>`);
  console.log(`Mes de inicio: ${START_MONTH}`);
  console.log(`Gastos: ${EXPENSES.length}`);
  for (const e of EXPENSES) {
    const who = USERS.find((u) => u.key === e.author)!.name;
    console.log(`  ${period(e.date)}  ${e.date}  ${e.euros.toFixed(2).padStart(7)} €  ${status(e).padEnd(9)}  ${who.padEnd(16)}  ${e.concept}`);
  }
  console.log(`Contador de Pendientes: Ana ${pendingFor("ana")}, Luis ${pendingFor("luis")}`);
}

check();
if (process.argv.includes("--dry-run")) {
  describe();
  process.exit(0);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Falta DATABASE_URL. Ejecútalo desde la raíz del repo con --env-file=.env.");
  process.exit(1);
}

const { createPrismaClient } = await import(backend("infrastructure/prisma/index.ts"));
const { ScryptPasswordHasher } = await import(backend("infrastructure/security/scrypt-password-hasher.ts"));

const prisma = createPrismaClient(databaseUrl);
try {
  const accounts = await prisma.user.count();
  if (accounts > 0 && !process.argv.includes("--reset")) {
    console.error(`La base ya tiene ${accounts} cuenta(s). Ejecuta con --reset para borrarlo todo y cargar los datos de la demo.`);
    process.exitCode = 2;
  } else {
    const hash = await new ScryptPasswordHasher().hash(PASSWORD);
    await prisma.$transaction(async (tx: any) => {
      await tx.expenseEvent.deleteMany();
      await tx.expense.deleteMany();
      await tx.session.deleteMany();
      await tx.user.deleteMany();
      await tx.installation.deleteMany();

      await tx.installation.create({ data: { id: 1, startMonth: START_MONTH, installedAt: at("2026-11-03", "09:00:00") } });
      const ids: Record<string, string> = {};
      for (const u of USERS) {
        const created = await tx.user.create({
          data: { name: u.name, email: u.email, passwordHash: hash, role: u.role, active: true, mustChangePassword: false, createdAt: at("2026-11-03", "09:00:00") },
        });
        ids[u.key] = created.id;
      }
      for (const e of EXPENSES) {
        const createdAt = at(e.date, "17:30:00");
        const decidedAt = e.decision ? at(e.decision.on, "09:15:00") : undefined;
        const status = e.decision ? e.decision.type : "PENDING";
        const expense = await tx.expense.create({
          data: {
            authorId: ids[e.author],
            date: new Date(`${e.date}T00:00:00Z`),
            amountCents: Math.round(e.euros * 100),
            category: e.category,
            concept: e.concept,
            period: period(e.date),
            status,
            createdAt,
            updatedAt: decidedAt ?? createdAt,
          },
        });
        await tx.expenseEvent.create({ data: { expenseId: expense.id, type: "CREATED", actorId: ids[e.author], at: createdAt } });
        if (e.decision) {
          await tx.expenseEvent.create({
            data: { expenseId: expense.id, type: e.decision.type, actorId: ids[e.decision.by], at: decidedAt, reason: e.decision.reason ?? null },
          });
        }
      }
    });
    console.log("Datos de la demo cargados.\n");
    describe();
  }
} finally {
  await prisma.$disconnect();
}
