import type { SessionRecord, SessionRepository } from "../../domain/sessions.js";
import type { PrismaClient } from "./generated/client.js";

/** Sessions by the SHA-256 of their identifier; the identifier itself is never stored (D-58). */
export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create({ tokenHash, userId, createdAt, lastSeenAt }: SessionRecord): Promise<void> {
    await this.prisma.session.create({ data: { tokenHash, userId, createdAt, lastSeenAt } });
  }

  async findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const session = await this.prisma.session.findUnique({ where: { tokenHash } });
    if (!session) return null;
    return {
      tokenHash: session.tokenHash,
      userId: session.userId,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
    };
  }

  /** updateMany and deleteMany: a session deleted meanwhile is not an error. */
  async touch(tokenHash: string, at: Date): Promise<void> {
    await this.prisma.session.updateMany({ where: { tokenHash }, data: { lastSeenAt: at } });
  }

  async delete(tokenHash: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash } });
  }
}
