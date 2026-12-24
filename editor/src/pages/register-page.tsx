import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { AuthGateLayout } from "@/auth/auth-gate-layout";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthApiError,
  REGISTER_EMAIL_TAKEN_PREFIX,
  REGISTER_GENERIC_FAILURE_COPY,
  SERVICE_ERROR_COPY,
} from "@/lib/auth-api-errors";
import { postRegister } from "@/lib/api-client";

type FieldErrors = Partial<
  Record<"email" | "password" | "confirmPassword" | "displayName", string>
>;

type RegisterPhase = "idle" | "submitting" | "error";

function validateClientFields(input: {
  email: string;
  password: string;
  confirmPassword: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  if (!input.email.trim()) {
    errors.email = "Email is required";
  }
  if (!input.password) {
    errors.password = "Password is required";
  }
  if (!input.confirmPassword) {
    errors.confirmPassword = "Confirm password is required";
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }
  return errors;
}

export function RegisterPage() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const { entry, setSignedInEntry } = useAuth();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [phase, setPhase] = useState<RegisterPhase>("idle");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    document.title = "Create account — Storytime Editor";
    headingRef.current?.focus();
  }, []);

  const registerHref =
    entry?.actions.find((action) => action.name === "register")?.href ??
    "/api/auth/register";

  const isSubmitting = phase === "submitting";

  return (
    <AuthGateLayout busy={isSubmitting}>
      <Card className="w-full max-w-md" aria-labelledby="register-heading">
        {isSubmitting ? (
          <CardContent>
            <AuthProcessingView
              title="Creating your account…"
              description="This usually takes a moment."
            />
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <h1
                id="register-heading"
                ref={headingRef}
                tabIndex={-1}
                className="text-2xl font-semibold leading-none tracking-tight outline-none"
              >
                Create your account
              </h1>
              <CardDescription>
                Register with email and password to start authoring.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  if (isSubmitting) {
                    return;
                  }
                  const errors = validateClientFields({
                    email,
                    password,
                    confirmPassword,
                  });
                  setFieldErrors(errors);
                  setSubmitError(null);
                  if (Object.keys(errors).length > 0) {
                    return;
                  }

                  setPhase("submitting");

                  void (async () => {
                    try {
                      const signedEntry = await postRegister(registerHref, {
                        email,
                        password,
                        confirmPassword,
                        displayName: displayName.trim() || undefined,
                      });
                      await setSignedInEntry(signedEntry);
                      navigate("/stories", { replace: true });
                    } catch (error) {
                      if (error instanceof AuthApiError) {
                        if (error.kind === "email_taken") {
                          setFieldErrors((prev) => ({
                            ...prev,
                            email: "taken",
                          }));
                          setSubmitError(REGISTER_GENERIC_FAILURE_COPY);
                        } else if (error.kind === "service") {
                          setSubmitError(SERVICE_ERROR_COPY);
                        } else if (error.kind === "validation" && error.fields) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            ...error.fields,
                          }));
                          setSubmitError(REGISTER_GENERIC_FAILURE_COPY);
                        } else {
                          setSubmitError(REGISTER_GENERIC_FAILURE_COPY);
                        }
                      } else {
                        setSubmitError(SERVICE_ERROR_COPY);
                      }
                      setPhase("error");
                    }
                  })();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="displayName">Display name</Label>
                  <Input
                    id="displayName"
                    name="displayName"
                    type="text"
                    autoComplete="name"
                    disabled={isSubmitting}
                    aria-invalid={fieldErrors.displayName ? true : undefined}
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                  />
                  {fieldErrors.displayName ? (
                    <p className="text-sm text-destructive">{fieldErrors.displayName}</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="register-email">Email</Label>
                  <Input
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={isSubmitting}
                    aria-invalid={fieldErrors.email ? true : undefined}
                    aria-describedby={
                      fieldErrors.email === "taken" ? "register-email-error" : undefined
                    }
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                  {fieldErrors.email === "taken" ? (
                    <p
                      id="register-email-error"
                      className="text-sm text-destructive"
                    >
                      {REGISTER_EMAIL_TAKEN_PREFIX}{" "}
                      <Link
                        to="/sign-in"
                        className="font-medium underline underline-offset-4"
                      >
                        Sign in
                      </Link>{" "}
                      instead.
                    </p>
                  ) : fieldErrors.email ? (
                    <p className="text-sm text-destructive">{fieldErrors.email}</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="register-password">Password</Label>
                  <Input
                    id="register-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    disabled={isSubmitting}
                    aria-invalid={fieldErrors.password ? true : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  {fieldErrors.password ? (
                    <p className="text-sm text-destructive">{fieldErrors.password}</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Confirm password</Label>
                  <Input
                    id="confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    disabled={isSubmitting}
                    aria-invalid={fieldErrors.confirmPassword ? true : undefined}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                  {fieldErrors.confirmPassword ? (
                    <p className="text-sm text-destructive">{fieldErrors.confirmPassword}</p>
                  ) : null}
                </div>
                {submitError ? (
                  <div
                    className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    role="alert"
                  >
                    {submitError}
                  </div>
                ) : null}
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  Create account
                </Button>
              </form>
              <p className="mt-6 text-center text-sm text-muted-foreground">
                Already have an account?{" "}
                <Link
                  to="/sign-in"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Sign in
                </Link>
              </p>
            </CardContent>
          </>
        )}
      </Card>
    </AuthGateLayout>
  );
}