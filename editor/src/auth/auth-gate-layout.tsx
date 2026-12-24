import type { ReactNode } from "react";

type AuthGateLayoutProps = {
  children: ReactNode;
  busy?: boolean;
};

export function AuthGateLayout({ children, busy = false }: AuthGateLayoutProps) {
  return (
    <main
      className="gate-page flex min-h-dvh flex-col items-center justify-center bg-muted px-4 py-10"
      aria-busy={busy || undefined}
      aria-live={busy ? "polite" : undefined}
    >
      <p
        className="mb-6 text-lg font-semibold tracking-tight text-foreground"
        aria-hidden="true"
      >
        Storytime
      </p>
      {children}
    </main>
  );
}