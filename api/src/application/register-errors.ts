export class RegisterValidationError extends Error {
  readonly name = "RegisterValidationError";

  constructor(readonly fields: Record<string, string>) {
    super("register validation failed");
  }
}

export class EmailTakenError extends Error {
  readonly name = "EmailTakenError";

  constructor() {
    super("email already registered");
  }
}