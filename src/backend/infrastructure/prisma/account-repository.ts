import type { Account, AccountRepository } from "../../domain/accounts.js";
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
}
