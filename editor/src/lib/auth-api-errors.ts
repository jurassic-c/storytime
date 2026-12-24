export type AuthApiErrorKind =
  | "invalid_credentials"
  | "email_taken"
  | "validation"
  | "service";

export class AuthApiError extends Error {
  readonly kind: AuthApiErrorKind;
  readonly status: number;
  readonly fields?: Record<string, string>;

  constructor(
    kind: AuthApiErrorKind,
    status: number,
    options?: { fields?: Record<string, string>; message?: string },
  ) {
    super(options?.message ?? kind);
    this.name = "AuthApiError";
    this.kind = kind;
    this.status = status;
    this.fields = options?.fields;
  }
}

type ErrorBody = {
  properties?: {
    message?: string;
    fields?: Record<string, string>;
  };
};

export async function authErrorFromResponse(
  response: Response,
  context: "login" | "register",
): Promise<AuthApiError> {
  let body: ErrorBody | null = null;
  try {
    body = (await response.json()) as ErrorBody;
  } catch {
    body = null;
  }
  const fields = body?.properties?.fields;

  if (context === "login" && response.status === 401) {
    return new AuthApiError("invalid_credentials", 401);
  }

  if (context === "register" && response.status === 409) {
    return new AuthApiError("email_taken", 409, { fields });
  }

  if (context === "register" && response.status === 400 && fields) {
    return new AuthApiError("validation", 400, { fields });
  }

  if (response.status >= 500) {
    return new AuthApiError("service", response.status);
  }

  if (context === "register") {
    return new AuthApiError("validation", response.status, { fields });
  }

  return new AuthApiError("invalid_credentials", response.status);
}

export const SIGN_IN_FAILURE_COPY =
  "Email or password didn’t match. Check your details and try again.";

export const REGISTER_EMAIL_TAKEN_PREFIX =
  "An account with this email already exists.";

export const REGISTER_GENERIC_FAILURE_COPY =
  "We couldn’t finish creating your account. Fix the fields below or try again in a moment.";

export const SERVICE_ERROR_COPY =
  "Storytime can’t sign you in right now. Try again in a few minutes.";