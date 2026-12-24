import { useId } from "react";

import { Button } from "@/components/ui/button";
import type { HypermediaAction } from "@/lib/api-client";
import type { WorkspaceSavePhase } from "@/state/story-workspace-store";

import {
  isWorkspacePlayEnabled,
  resolvePlayDisabledReason,
  type PlayGatingInput,
} from "./play-disabled-reason";

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

export type WorkspacePlayButtonProps = {
  dirty: boolean;
  savePhase: WorkspaceSavePhase;
  playAction: HypermediaAction | null;
  validationErrorCount: number;
  playOpen?: boolean;
  playButtonRef?: React.RefObject<HTMLButtonElement | null>;
  onPlayClick?: () => void;
};

export function WorkspacePlayButton({
  dirty,
  savePhase,
  playAction,
  validationErrorCount,
  playOpen = false,
  playButtonRef,
  onPlayClick,
}: WorkspacePlayButtonProps) {
  const tooltipId = useId();
  const gating: PlayGatingInput = {
    dirty,
    savePhase,
    playAction,
    validationErrorCount,
  };
  const enabled = isWorkspacePlayEnabled(gating) && !playOpen;
  const disabledReason = resolvePlayDisabledReason(gating);

  return (
    <span className="group relative inline-flex">
      <Button
        ref={playButtonRef}
        type="button"
        variant="secondary"
        size="sm"
        className="min-h-11"
        disabled={!enabled}
        aria-label="Play story"
        aria-describedby={!enabled && disabledReason ? tooltipId : undefined}
        onClick={() => {
          if (!enabled) {
            return;
          }
          onPlayClick?.();
        }}
      >
        <PlayIcon />
        Play
      </Button>
      {!enabled && disabledReason ? (
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute right-0 top-full z-50 mt-1 hidden w-max max-w-[16rem] rounded-md border bg-popover px-2 py-1.5 text-xs text-popover-foreground shadow-md group-hover:block group-focus-within:block"
        >
          {disabledReason}
        </span>
      ) : null}
    </span>
  );
}