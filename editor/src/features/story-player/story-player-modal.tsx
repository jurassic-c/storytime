import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchStory, type StoryResourceDocument } from "@/lib/api-client";

import { ChoiceOptionsList } from "./choice-options-list";
import { DialogLinesPanel } from "./dialog-lines-panel";
import { NarrationPanel } from "./narration-panel";
import {
  STORY_PLAYER_PLAY_AGAIN_LABEL,
  STORY_PLAYER_START_FAILURE_MESSAGE,
  STORY_PLAYER_TERMINAL_FOOTER_HINT,
  STORY_PLAYER_TERMINAL_STATUS,
  STORY_PLAYER_TRY_AGAIN_LABEL,
} from "./story-player-copy";
import { LiveSetStageActions } from "./live-set-stage-actions";
import { StageCastPanel } from "./stage-cast-panel";
import { TimerCountdownRow } from "./timer-countdown-row";
import { useStoryPlaySession } from "./use-story-play-session";

export type StoryPlayerModalProps = {
  open: boolean;
  playHref: string | null;
  storyTitle: string;
  onOpenChange: (open: boolean) => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
};

type ModalPhase = "loading" | "running" | "start-failure";

export function StoryPlayerModal({
  open,
  playHref,
  storyTitle,
  onOpenChange,
  returnFocusRef,
}: StoryPlayerModalProps) {
  const contextId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const tryAgainButtonRef = useRef<HTMLButtonElement>(null);
  const continueButtonRef = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<ModalPhase>("loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadedDocument, setLoadedDocument] = useState<Record<string, unknown> | null>(
    null,
  );
  const {
    viewModel,
    sessionInitError,
    continuePlay,
    selectPath,
    restartPlay,
    executeStageAction,
  } = useStoryPlaySession(loadedDocument);

  const playtestErrorMessage =
    sessionInitError?.message ??
    (viewModel?.phase === "error" ? viewModel.errorMessage : null);

  const isPlaytestError = playtestErrorMessage != null;
  const showHeaderClose =
    phase === "loading" || (phase === "running" && !isPlaytestError);

  useEffect(() => {
    if (!open) {
      setPhase("loading");
      setLoadedDocument(null);
      setLoadAttempt(0);
      return;
    }

    if (!playHref) {
      setPhase("start-failure");
      return;
    }

    const controller = new AbortController();
    setPhase("loading");
    setLoadedDocument(null);

    void (async () => {
      try {
        const resource: StoryResourceDocument = await fetchStory(playHref, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) {
          return;
        }
        setLoadedDocument(resource.properties.document);
        setPhase("running");
      } catch {
        if (controller.signal.aborted) {
          return;
        }
        setPhase("start-failure");
      }
    })();

    return () => {
      controller.abort();
    };
  }, [open, playHref, loadAttempt]);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (phase === "start-failure") {
      tryAgainButtonRef.current?.focus();
      return;
    }
    if (showHeaderClose) {
      closeButtonRef.current?.focus();
    }
  }, [open, phase, showHeaderClose]);

  useEffect(() => {
    if (
      !open ||
      phase !== "running" ||
      isPlaytestError ||
      viewModel?.beatKind !== "dialog" ||
      !viewModel.awaitingContinue
    ) {
      return;
    }
    continueButtonRef.current?.focus();
  }, [
    open,
    phase,
    isPlaytestError,
    viewModel?.beatKind,
    viewModel?.awaitingContinue,
    viewModel?.dialogCurrentLine?.text,
  ]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && returnFocusRef?.current) {
      requestAnimationFrame(() => {
        returnFocusRef.current?.focus();
      });
    }
    onOpenChange(nextOpen);
  };

  const subtitle = viewModel?.storyTitle ?? storyTitle;
  const crumbs = viewModel?.contextTitles;
  const positionCrumbs =
    phase === "start-failure"
      ? { actTitle: "—", sceneTitle: "—", beatTitle: "—" }
      : isPlaytestError
        ? {
            actTitle: crumbs?.actTitle ?? "—",
            sceneTitle: crumbs?.sceneTitle ?? "—",
            beatTitle: "—",
          }
        : crumbs;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        aria-labelledby={`${contextId}-title`}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <DialogTitle id={`${contextId}-title`}>Story Player</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {phase === "start-failure" ? storyTitle : `${subtitle} · playtest`}
            </p>
            {(phase === "running" || phase === "start-failure" || isPlaytestError) &&
            positionCrumbs ? (
              <p
                className="text-sm text-foreground"
                aria-label={
                  isPlaytestError ? "Last known position" : "Current position"
                }
              >
                <strong>{positionCrumbs.actTitle}</strong>
                <span aria-hidden="true"> · </span>
                <strong>{positionCrumbs.sceneTitle}</strong>
                <span aria-hidden="true"> · </span>
                <strong>{positionCrumbs.beatTitle}</strong>
              </p>
            ) : null}
          </div>
          {showHeaderClose ? (
            <Button
              ref={closeButtonRef}
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 shrink-0 self-start"
              onClick={() => handleOpenChange(false)}
            >
              Close
            </Button>
          ) : null}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {phase === "loading" ? (
            <p className="text-sm text-muted-foreground">Starting playtest…</p>
          ) : null}
          {phase === "start-failure" ? (
            <p className="text-sm text-destructive" role="alert">
              {STORY_PLAYER_START_FAILURE_MESSAGE}
            </p>
          ) : null}
          {isPlaytestError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
              {playtestErrorMessage}
            </p>
          ) : null}
          {phase === "running" && viewModel && viewModel.phase !== "error" ? (
            <div className="space-y-4">
              {viewModel.beatKind === "liveSet" && viewModel.stageActionsEnabled ? (
                <LiveSetStageActions
                  activeSetName={viewModel.stageActiveSetName}
                  characters={viewModel.stageActionCharacters ?? []}
                  onSelectAction={executeStageAction}
                />
              ) : (
                <StageCastPanel
                  activeSetName={viewModel.stageActiveSetName}
                  members={viewModel.stageCast ?? []}
                />
              )}
              {(viewModel.beatAttributesReadOnly?.length ?? 0) > 0 ? (
                <p className="text-sm text-muted-foreground">
                  <strong className="text-foreground">Beat attributes (read-only):</strong>{" "}
                  {(viewModel.beatAttributesReadOnly ?? [])
                    .map((entry) => `${entry.key} = ${entry.value}`)
                    .join("; ")}
                </p>
              ) : null}
              {viewModel.beatKind === "dialog" ? (
                <DialogLinesPanel
                  transcript={viewModel.dialogTranscript ?? []}
                  currentLine={viewModel.dialogCurrentLine ?? null}
                />
              ) : null}
              {viewModel.beatKind === "narration" || viewModel.narrationText ? (
                <NarrationPanel narrationText={viewModel.narrationText} />
              ) : null}
              {viewModel.timers.length > 0 ? (
                <div className="space-y-2">
                  {viewModel.timers.map((timer) => (
                    <TimerCountdownRow
                      key={timer.timerBeatId ?? timer.attachmentId ?? "timer"}
                      remainingMs={timer.remainingMs}
                    />
                  ))}
                </div>
              ) : null}
              {viewModel.phase === "terminal" ? (
                <p className="text-sm text-muted-foreground" role="status">
                  <strong className="text-foreground">End of playtest path.</strong>{" "}
                  {STORY_PLAYER_TERMINAL_STATUS}
                </p>
              ) : null}
              <ChoiceOptionsList
                choices={viewModel.choices ?? []}
                onSelectPath={selectPath}
              />
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex-col gap-3 sm:flex-col sm:items-stretch">
          {phase === "start-failure" ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => handleOpenChange(false)}
              >
                Close
              </Button>
              <Button
                ref={tryAgainButtonRef}
                type="button"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => setLoadAttempt((count) => count + 1)}
              >
                {STORY_PLAYER_TRY_AGAIN_LABEL}
              </Button>
            </div>
          ) : null}
          {isPlaytestError ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => handleOpenChange(false)}
              >
                Close
              </Button>
              <Button
                type="button"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => setLoadAttempt((count) => count + 1)}
              >
                {STORY_PLAYER_PLAY_AGAIN_LABEL}
              </Button>
            </div>
          ) : null}
          {phase === "running" && viewModel && viewModel.phase !== "error" ? (
            <>
              {(() => {
                const footerHint =
                  viewModel.phase === "terminal"
                    ? STORY_PLAYER_TERMINAL_FOOTER_HINT
                    : viewModel.beatKind === "liveSet"
                      ? "Stage actions emit the same events as a game client. No wander controls in this playtest."
                      : viewModel.beatKind === "dialog"
                      ? "Continue after each line."
                      : (viewModel.choices?.length ?? 0) > 0
                        ? "Labels match choice option text from your graph."
                        : null;
                return footerHint ? (
                  <p className="text-sm text-muted-foreground">{footerHint}</p>
                ) : null;
              })()}
              {viewModel.awaitingContinue ? (
                <Button
                  ref={viewModel.beatKind === "dialog" ? continueButtonRef : undefined}
                  type="button"
                  className="min-h-11 w-full sm:w-auto sm:self-end"
                  onClick={continuePlay}
                >
                  Continue
                </Button>
              ) : null}
              {viewModel.phase === "terminal" ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full sm:w-auto sm:self-end"
                  onClick={restartPlay}
                >
                  {STORY_PLAYER_PLAY_AGAIN_LABEL}
                </Button>
              ) : null}
            </>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}