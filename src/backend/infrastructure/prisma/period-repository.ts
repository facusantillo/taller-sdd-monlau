import type { PeriodRepository, PeriodState } from "../../domain/periods.js";
import type { PrismaClient } from "./generated/client.js";

/** Key of the only installation row (D-60). */
const INSTALLATION_ID = 1;

export class PrismaPeriodRepository implements PeriodRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * The start month of the installation. There are no closures until period
   * close arrives (S-07), so no month is closed yet: S-07 reads them here.
   * Without an installation there are no accounts, so no session can get here.
   */
  async state(): Promise<PeriodState> {
    const installation = await this.prisma.installation.findUnique({ where: { id: INSTALLATION_ID } });
    if (!installation) throw new Error("La aplicación no está instalada: falta la fila de instalación");
    return { startMonth: installation.startMonth, closedMonths: new Set() };
  }
}
