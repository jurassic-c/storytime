export class InvalidCredentialsError extends Error {
  readonly name = "InvalidCredentialsError";

  constructor() {
    super("invalid credentials");
  }
}