import type { CredentialRepository } from "../../../domain/ports/credential-repository.js";

export class InMemoryCredentialRepository implements CredentialRepository {
  private hashes = new Map<string, string>();

  async saveHash(accountId: string, passwordHash: string): Promise<void> {
    this.hashes.set(accountId, passwordHash);
  }

  async getPasswordHash(accountId: string): Promise<string | null> {
    return this.hashes.get(accountId) ?? null;
  }
}