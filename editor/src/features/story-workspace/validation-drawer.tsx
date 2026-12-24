import { useState } from "react";

import { Button } from "@/components/ui/button";

export type ValidationIssueView = {
  code: string;
  message: string;
  beatId?: string;
  relatedBeatId?: string;
  edgeId?: string;
  path?: string;
  attachmentId?: string;
  sceneId?: string;
  setId?: string;
  characterId?: string;
  locationId?: string;
};

type ValidationDrawerProps = {
  errors: ValidationIssueView[];
  warnings: ValidationIssueView[];
  onIssueActivate: (issue: ValidationIssueView) => void;
};

function issueButtonLabel(issue: ValidationIssueView, severity: "error" | "warning") {
  const prefix = severity === "error" ? "Error" : "Warning";
  return `${prefix} — ${issue.message}`;
}

export function ValidationDrawer({
  errors,
  warnings,
  onIssueActivate,
}: ValidationDrawerProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (errors.length === 0 && warnings.length === 0) {
    return null;
  }

  return (
    <section
      className="relative z-20 shrink-0 border-t bg-background"
      aria-label="Validation"
      role="region"
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <h3 className="text-sm font-semibold">Validation</h3>
        {errors.length > 0 ? (
          <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">
            {errors.length} error{errors.length === 1 ? "" : "s"}
          </span>
        ) : null}
        {warnings.length > 0 ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950 dark:bg-amber-950/50 dark:text-amber-50">
            {warnings.length} warning{warnings.length === 1 ? "" : "s"}
          </span>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto min-h-11"
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? "Expand" : "Collapse"}
        </Button>
      </div>

      {!collapsed ? (
        <>
          <ul className="max-h-48 divide-y overflow-y-auto">
            {errors.map((issue) => (
              <li key={`error-${issue.code}-${issue.message}-${issue.edgeId ?? ""}`}>
                <button
                  type="button"
                  className="min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-muted/60"
                  aria-label={issueButtonLabel(issue, "error")}
                  onClick={() => onIssueActivate(issue)}
                >
                  <span className="font-medium text-destructive">Error</span>
                  <span className="text-muted-foreground"> — </span>
                  {issue.message}
                </button>
              </li>
            ))}
            {warnings.map((issue) => (
              <li key={`warn-${issue.code}-${issue.message}-${issue.beatId ?? ""}`}>
                <button
                  type="button"
                  className="min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-muted/60"
                  aria-label={issueButtonLabel(issue, "warning")}
                  onClick={() => onIssueActivate(issue)}
                >
                  <span className="font-medium text-amber-800 dark:text-amber-300">
                    Warning
                  </span>
                  <span className="text-muted-foreground"> — </span>
                  {issue.message}
                </button>
              </li>
            ))}
          </ul>
          <p className="px-3 py-2 text-xs text-muted-foreground">
            You can still save work in progress. Export and running the story come in later
            features.
          </p>
        </>
      ) : null}
    </section>
  );
}

export { issueButtonLabel };