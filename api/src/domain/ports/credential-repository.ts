export interface CredentialRepository {
  saveHash(accountId: string, passwordHash: string): Promise<void>;
  getPasswordHash(accountId: string): Promise<string | null>;
}