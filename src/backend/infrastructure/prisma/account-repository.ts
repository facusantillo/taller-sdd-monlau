import type { Account, AccountRepository, PasswordChange } from "../../domain/accounts.js";
import type { PrismaClient, User } from "./generated/client.js";

function toAccount({ id, name, email, passwordHash, role, active, mustChangePassword }: User): Account {
  return { id, name, email, passwordHash, role, active, mustChangePassword };
}

export class PrismaAccountRepository implements AccountRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<Account | null> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    return user ? toAccount(user) : null;
  }

  async findById(id: string): Promise<Account | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? toAccount(user) : null;
  }

  /** One transaction: the new hash and the end of the other sessions happen together or not at all (D-67). */
  async changePassword({ userId, passwordHash, keepTokenHash }: PasswordChange): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash, mustChangePassword: false } }),
      this.prisma.session.deleteMany({ where: { userId, tokenHash: { not: keepTokenHash } } }),
    ]);
  }
}
