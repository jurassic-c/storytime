import type { ReactNode, RefObject } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

type SetEditorChromeProps = {
  backHref: string;
  backButtonRef?: RefObject<HTMLAnchorElement | null>;
  stackLayout?: boolean;
  onOutlineClick?: () => void;
  children: ReactNode;
};

export function SetEditorChrome({
  backHref,
  backButtonRef,
  stackLayout = false,
  onOutlineClick,
  children,
}: SetEditorChromeProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" role="region" aria-label="Set editor">
      <div
        className={
          stackLayout
            ? "sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background px-4 py-3"
            : "flex flex-wrap items-center gap-3 border-b px-4 py-3"
        }
      >
        <Button type="button" variant="ghost" className="min-h-11 px-0" asChild>
          <Link ref={backButtonRef} to={backHref}>
            ← Back to scene graph
          </Link>
        </Button>
        <span className="text-sm text-muted-foreground">Set · story-wide catalog</span>
        {stackLayout && onOutlineClick ? (
          <Button
            type="button"
            variant="secondary"
            className="min-h-11 sm:ml-auto"
            onClick={onOutlineClick}
          >
            Outline
          </Button>
        ) : null}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}