import type {
  Account,
  AccountRepository,
  CreateAccountInput,
} from "../../../domain/ports/account-repository.js";

export class InMemoryAccountRepository implements AccountRepository {
  private accounts = new Map<string, Account>();
  private emailIndex = new Map<string, string>();

  async existsByEmail(email: string): Promise<boolean> {
    return this.emailIndex.has(email.toLowerCase());
  }

  async create(input: CreateAccountInput): Promise<Account> {
    const normalizedEmail = input.email.toLowerCase();
    if (this.emailIndex.has(normalizedEmail)) {
      throw new Error("account exists");
    }
    const id = crypto.randomUUID();
    const account: Account = {
      id,
      issuer: input.issuer,
      subject: id,
      email: normalizedEmail,
      displayName: input.displayName,
      createdAt: new Date(),
    };
    this.accounts.set(id, account);
    this.emailIndex.set(normalizedEmail, id);
    return account;
  }

  async findById(id: string): Promise<Account | null> {
    return this.accounts.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<Account | null> {
    const id = this.emailIndex.get(email.toLowerCase());
    if (!id) {
      return null;
    }
    return this.accounts.get(id) ?? null;
  }
}