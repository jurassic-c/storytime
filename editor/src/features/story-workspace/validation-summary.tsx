import type { ValidationIssueView } from "./validation-drawer.js";

export type { ValidationIssueView };

type ValidationSummaryProps = {
  warnings: ValidationIssueView[];
  errors: ValidationIssueView[];
};

export function ValidationSummary({ warnings, errors }: ValidationSummaryProps) {
  const issues = [...errors, ...warnings];
  if (issues.length === 0) {
    return null;
  }

  const hasErrors = errors.length > 0;

  return (
    <div
      className={
        hasErrors
          ? "border-b border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          : "border-b bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-50"
      }
      role="status"
      aria-live="polite"
    >
      <p className="font-medium">
        {errors.length > 0
          ? `${errors.length} validation error${errors.length === 1 ? "" : "s"}`
          : `${warnings.length} validation warning${warnings.length === 1 ? "" : "s"}`}
      </p>
      <ul className="mt-1 list-inside list-disc space-y-0.5">
        {issues.map((issue) => (
          <li key={`${issue.code}-${issue.message}`}>{issue.message}</li>
        ))}
      </ul>
    </div>
  );
}