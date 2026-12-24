import type { ReactNode, RefObject } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";

type BeatEditorChromeProps = {
  backHref: string;
  sceneTitle: string;
  backButtonRef?: RefObject<HTMLAnchorElement | null>;
  onNavigateBack?: () => void;
  stackLayout?: boolean;
  onOutlineClick?: () => void;
  children: ReactNode;
};

export function BeatEditorChrome({
  backHref,
  sceneTitle,
  backButtonRef,
  onNavigateBack,
  stackLayout = false,
  onOutlineClick,
  children,
}: BeatEditorChromeProps) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" role="region" aria-label="Beat editor">
      <div
        className={
          stackLayout
            ? "sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b bg-background px-4 py-3"
            : "flex flex-wrap items-center gap-3 border-b px-4 py-3"
        }
      >
        <Button type="button" variant="ghost" className="min-h-11 px-0" asChild>
          <Link
            ref={backButtonRef}
            to={backHref}
            onClick={() => onNavigateBack?.()}
          >
            ← Back to scene graph
          </Link>
        </Button>
        <span className="text-sm text-muted-foreground">{sceneTitle}</span>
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