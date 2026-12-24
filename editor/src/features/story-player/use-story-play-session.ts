import { useEffect, useMemo, useReducer, useState } from "react";
import {
  PlaytestError,
  StoryPlaySession,
  type StoryPlayViewModel,
} from "@storytime/play-runtime";
import { isLiveSetConverted, type StoryDocument } from "@storytime/schema";

const TICK_MS = 250;

export function useStoryPlaySession(
  document: Record<string, unknown> | null,
): {
  viewModel: StoryPlayViewModel | null;
  sessionInitError: PlaytestError | null;
  continuePlay: () => void;
  selectPath: (edgeId: string) => void;
  restartPlay: () => void;
  executeStageAction: (characterId: string, encodedValue: string) => void;
} {
  const [sessionInitError, setSessionInitError] = useState<PlaytestError | null>(null);

  const session = useMemo(() => {
    setSessionInitError(null);
    if (!document) {
      return null;
    }
    try {
      return new StoryPlaySession(
        document as Parameters<typeof StoryPlaySession>[0],
        undefined,
        { presentationAck: "ui" },
      );
    } catch (error) {
      if (error instanceof PlaytestError) {
        setSessionInitError(error);
        return null;
      }
      throw error;
    }
  }, [document]);

  const [tick, bumpTick] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (!session) {
      return;
    }
    const id = window.setInterval(() => {
      session.tick();
      bumpTick();
    }, TICK_MS);
    return () => {
      window.clearInterval(id);
    };
  }, [session]);

  const viewModel = useMemo(() => {
    if (sessionInitError) {
      return null;
    }
    return session?.getViewModel() ?? null;
  }, [session, sessionInitError, tick]);

  useEffect(() => {
    if (!session || !viewModel || sessionInitError) {
      return;
    }
    if (
      viewModel.phase === "running" &&
      viewModel.beatKind === "narration" &&
      !viewModel.awaitingContinue &&
      isLiveSetConverted(document as StoryDocument)
    ) {
      session.acknowledgeBeatPresented();
      bumpTick();
    }
  }, [
    session,
    sessionInitError,
    viewModel?.phase,
    viewModel?.beatKind,
    viewModel?.position?.beatId,
    viewModel?.awaitingContinue,
  ]);

  const runSessionAction = (action: () => void) => {
    try {
      action();
    } catch (error) {
      if (!(error instanceof PlaytestError)) {
        throw error;
      }
    }
    bumpTick();
  };

  const continuePlay = () => {
    runSessionAction(() => session?.continue());
  };

  const selectPath = (edgeId: string) => {
    runSessionAction(() => session?.selectPath(edgeId));
  };

  const restartPlay = () => {
    runSessionAction(() => session?.restart());
  };

  const executeStageAction = (characterId: string, encodedValue: string) => {
    runSessionAction(() => session?.executeStageActionSelection(characterId, encodedValue));
  };

  return {
    viewModel,
    sessionInitError,
    continuePlay,
    selectPath,
    restartPlay,
    executeStageAction,
  };
}