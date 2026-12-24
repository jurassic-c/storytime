import type { PasswordHasher } from "../../domain/ports/password-hasher.js";

export class FakePasswordHasher implements PasswordHasher {
  constructor(private readonly prefix = "fake:") {}

  async hash(plaintext: string): Promise<string> {
    return `${this.prefix}${plaintext}`;
  }

  async verify(plaintext: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `${this.prefix}${plaintext}`;
  }
}