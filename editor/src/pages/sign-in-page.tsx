import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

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
  SERVICE_ERROR_COPY,
  SIGN_IN_FAILURE_COPY,
} from "@/lib/auth-api-errors";
import { SESSION_EXPIRED_COPY } from "@/lib/auth-copy";
import { postLogin } from "@/lib/api-client";

type SignInPhase = "idle" | "submitting" | "error";

export function SignInPage() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { entry, setSignedInEntry, acknowledgeSessionExpiry } = useAuth();
  const showSessionExpired = searchParams.get("expired") === "1";
  const [phase, setPhase] = useState<SignInPhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    document.title = "Sign in — Storytime Editor";
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (showSessionExpired) {
      acknowledgeSessionExpiry();
    }
  }, [acknowledgeSessionExpiry, showSessionExpired]);

  const loginHref =
    entry?.actions.find((action) => action.name === "login")?.href ??
    "/api/auth/login";

  const isSubmitting = phase === "submitting";

  return (
    <AuthGateLayout busy={isSubmitting}>
      <Card className="w-full max-w-md" aria-labelledby="sign-in-heading">
        {isSubmitting ? (
          <CardContent>
            <AuthProcessingView
              title="Signing you in…"
              description="This usually takes a moment."
            />
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <h1
                id="sign-in-heading"
                ref={headingRef}
                tabIndex={-1}
                className="text-2xl font-semibold leading-none tracking-tight outline-none"
              >
                Sign in
              </h1>
              <CardDescription>
                Use your Storytime account to open the editor.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {showSessionExpired ? (
                <div
                  className="mb-4 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-900 dark:text-sky-100"
                  role="status"
                >
                  {SESSION_EXPIRED_COPY}
                </div>
              ) : null}
              {errorMessage ? (
                <div
                  className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  role="alert"
                >
                  {errorMessage}
                </div>
              ) : null}
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (isSubmitting) {
                    return;
                  }
                  setErrorMessage(null);
                  setPhase("submitting");

                  void (async () => {
                    try {
                      const signedEntry = await postLogin(loginHref, { email, password });
                      await setSignedInEntry(signedEntry);
                      navigate("/stories", { replace: true });
                    } catch (error) {
                      if (error instanceof AuthApiError) {
                        if (error.kind === "service") {
                          setErrorMessage(SERVICE_ERROR_COPY);
                        } else {
                          setErrorMessage(SIGN_IN_FAILURE_COPY);
                        }
                      } else {
                        setErrorMessage(SERVICE_ERROR_COPY);
                      }
                      setPhase("error");
                    }
                  })();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={isSubmitting}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    disabled={isSubmitting}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  Sign in
                </Button>
              </form>
              <p className="mt-6 text-center text-sm text-muted-foreground">
                New here?{" "}
                <Link
                  to="/register"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Create an account
                </Link>
              </p>
            </CardContent>
          </>
        )}
      </Card>
    </AuthGateLayout>
  );
}