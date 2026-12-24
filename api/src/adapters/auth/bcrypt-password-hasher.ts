import bcrypt from "bcrypt";

import type { PasswordHasher } from "../../domain/ports/password-hasher.js";

const DEFAULT_ROUNDS = 12;

export class BcryptPasswordHasher implements PasswordHasher {
  readonly rounds: number;

  constructor(rounds = DEFAULT_ROUNDS) {
    if (rounds < 12) {
      throw new Error("bcrypt cost must be at least 12");
    }
    this.rounds = rounds;
  }

  async hash(plaintext: string): Promise<string> {
    return bcrypt.hash(plaintext, this.rounds);
  }

  async verify(plaintext: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plaintext, passwordHash);
  }
}