import type { InstallationRepository, InstallOutcome, NewManager } from "../../domain/installation.js";
import { Prisma, type PrismaClient } from "./generated/client.js";

/** Key of the only installation row (D-60). */
const INSTALLATION_ID = 1;

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export class PrismaInstallationRepository implements InstallationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async hasAccounts(): Promise<boolean> {
    return (await this.prisma.user.count()) > 0;
  }

  /**
   * The installation row goes first: its primary key is always 1, so a
   * concurrent installation waits on it and then fails with a unique
   * violation, which means someone else installed first.
   */
  async install({ managers, startMonth }: { managers: [NewManager, NewManager]; startMonth: string }): Promise<InstallOutcome> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if ((await tx.user.count()) > 0) return "already-installed";
        await tx.installation.create({ data: { id: INSTALLATION_ID, startMonth } });
        await tx.user.createMany({
          data: managers.map((m) => ({ ...m, role: "MANAGER" as const, active: true, mustChangePassword: true })),
        });
        return "installed";
      });
    } catch (err) {
      if (isUniqueViolation(err)) return "already-installed";
      throw err;
    }
  }
}
