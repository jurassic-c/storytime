import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { HypermediaAction } from "@/lib/api-client";
import type { WorkspaceSavePhase } from "@/state/story-workspace-store";

import { WorkspacePlayButton } from "./workspace-play-button";

export type StoryWorkspaceHeaderProps = {
  breadcrumb: ReactNode;
  dirty: boolean;
  savePhase: WorkspaceSavePhase;
  saveStatusLabel: string;
  saveStatusTitle?: string;
  showSaveControl: boolean;
  saveEnabled: boolean;
  playAction: HypermediaAction | null;
  validationErrorCount: number;
  playOpen?: boolean;
  playButtonRef?: React.RefObject<HTMLButtonElement | null>;
  identity?: string;
  identityTitle?: string;
  signingOut: boolean;
  onOpenSettings: () => void;
  onSave: () => void;
  onPlayClick?: () => void;
  onSignOut: () => void;
};

export function StoryWorkspaceHeader({
  breadcrumb,
  dirty,
  savePhase,
  saveStatusLabel,
  saveStatusTitle,
  showSaveControl,
  saveEnabled,
  playAction,
  validationErrorCount,
  playOpen = false,
  playButtonRef,
  identity,
  identityTitle,
  signingOut,
  onOpenSettings,
  onSave,
  onPlayClick,
  onSignOut,
}: StoryWorkspaceHeaderProps) {
  return (
    <header
      className={`flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2 sm:gap-3 sm:px-4 ${
        playOpen ? "pointer-events-none opacity-60" : ""
      }`}
    >
      <span className="text-lg font-semibold tracking-tight">Storytime</span>
      {breadcrumb}
      <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        <span
          className={`text-sm ${
            dirty
              ? "text-amber-700 dark:text-amber-400"
              : "text-muted-foreground"
          }`}
          title={saveStatusTitle}
        >
          {saveStatusLabel}
        </span>
        {showSaveControl ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={onOpenSettings}
            >
              Story settings
            </Button>
            <Button
              type="button"
              size="sm"
              className="min-h-11"
              disabled={!saveEnabled}
              aria-busy={savePhase === "saving" || undefined}
              onClick={onSave}
            >
              {savePhase === "saving" ? "Saving…" : "Save"}
            </Button>
            <WorkspacePlayButton
              dirty={dirty}
              savePhase={savePhase}
              playAction={playAction}
              validationErrorCount={validationErrorCount}
              playOpen={playOpen}
              playButtonRef={playButtonRef}
              onPlayClick={onPlayClick}
            />
          </>
        ) : null}
      </div>
      {identity ? (
        <span
          className="hidden max-w-[12rem] truncate text-sm text-muted-foreground sm:max-w-none lg:inline"
          title={identityTitle}
        >
          {identity}
        </span>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="min-h-11"
        disabled={signingOut}
        onClick={onSignOut}
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </Button>
    </header>
  );
}