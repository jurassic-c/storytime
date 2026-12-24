import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";
import { StoryPlayerModal } from "@/features/story-player/story-player-modal";
import { StoryWorkspaceHeader } from "@/features/story-player/story-workspace-header";
import { BeatContainer } from "@/features/story-workspace/containers/beat-container";
import { BeatEditorChrome } from "@/features/story-workspace/containers/beat-editor-chrome";
import { BeatStackedLayout } from "@/features/story-workspace/containers/beat-stacked-layout";
import { OutlinePanel } from "@/features/story-workspace/outline-panel";
import {
  ValidationDrawer,
  type ValidationIssueView,
} from "@/features/story-workspace/validation-drawer";
import {
  playStartFocusFromIssue,
  resolveValidationBeatEditorFocus,
  withValidationFocusToken,
  resolveValidationFocus,
  resolveValidationFocusKind,
  sceneValidationAccordionFocus,
  type ValidationBeatEditorFocusState,
} from "@/features/story-workspace/validation-issue-focus";
import { beatDisplayName } from "@/features/story-workspace/entity-display-name";
import {
  buildBeatEditorPath,
  buildHighlightExitPath,
  buildLocationEditorPath,
  buildSceneBeatGraphPath,
  planBeatEditorOpenSteps,
} from "@/features/story-workspace/workspace-navigation";
import { useContainerStackLayout } from "@/hooks/use-container-stack-layout";
import { useMobileViewport } from "@/hooks/use-mobile-viewport";
import { StorySettingsPanel } from "@/features/story-workspace/story-settings-panel";
import { useStoryWorkspaceResource } from "@/hooks/use-story-workspace-resource";
import { displayIdentity } from "@/lib/api-client";
import {
  SAVE_FAILURE_COPY,
  canInvokeWorkspaceSave,
  workspaceStatusLabel,
  workspaceStatusLabelCompact,
} from "@/state/story-workspace-store";

export function StoryBeatEditorPage() {
  const { sceneId, beatId } = useParams<{ storyId: string; sceneId: string; beatId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useMobileViewport();
  const stackLayout = useContainerStackLayout();
  const { me, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const backLinkRef = useRef<HTMLAnchorElement>(null);
  const [stackOutlineOpen, setStackOutlineOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playOpen, setPlayOpen] = useState(false);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const [validationBeatEditorFocus, setValidationBeatEditorFocus] =
    useState<ValidationBeatEditorFocusState | null>(null);

  const {
    storyId,
    loadPhase,
    storyTitle,
    storyVersion,
    storyDocument,
    setStoryDocument,
    setSelectedBeatId,
    updateAction,
    playAction,
    validationDocument,
    savePhase,
    saveErrorVisible,
    dirty,
    handleTitleChange,
    handleSave,
  } = useStoryWorkspaceResource();

  const activeSceneId = sceneId ?? "";
  const activeBeatId = beatId ?? "";

  const resolvedBeat =
    storyDocument?.beats.find((beat) => beat.id === activeBeatId) ?? null;
  const beatSceneMismatch =
    loadPhase === "ready" &&
    storyDocument &&
    resolvedBeat != null &&
    resolvedBeat.sceneId !== activeSceneId;
  const beatMissing =
    loadPhase === "ready" && storyDocument != null && resolvedBeat == null;

  const sceneTitle =
    storyDocument?.scenes.find((scene) => scene.id === activeSceneId)?.title ??
    "Scene";

  const beatTitle = resolvedBeat ? beatDisplayName(resolvedBeat) : "Beat";

  const sceneGraphPath =
    storyId && activeSceneId
      ? buildSceneBeatGraphPath(storyId, activeSceneId)
      : "/stories";

  const validationErrors = (validationDocument?.properties.errors ??
    []) as ValidationIssueView[];
  const validationWarnings = (validationDocument?.properties.warnings ??
    []) as ValidationIssueView[];

  useEffect(() => {
    if (!resolvedBeat || beatSceneMismatch || beatMissing) {
      return;
    }
    setSelectedBeatId(resolvedBeat.id);
  }, [
    beatMissing,
    beatSceneMismatch,
    resolvedBeat,
    setSelectedBeatId,
  ]);

  useEffect(() => {
    if (!resolvedBeat || beatSceneMismatch || beatMissing) {
      return;
    }
    window.document.title = `${beatTitle} — ${storyTitle} — Storytime Editor`;
  }, [beatMissing, beatSceneMismatch, beatTitle, resolvedBeat, storyTitle]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      backLinkRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeBeatId, beatMissing, beatSceneMismatch]);

  const handleNavigateBackToSceneGraph = useCallback(() => {
    if (resolvedBeat) {
      setSelectedBeatId(resolvedBeat.id);
    }
  }, [resolvedBeat, setSelectedBeatId]);

  const handleWorkspaceDocumentChange = useCallback(
    (next: NonNullable<typeof storyDocument>) => {
      setStoryDocument(next);
    },
    [setStoryDocument],
  );

  const handleBeatDeletedFromEditor = useCallback(
    (successorBeatId: string) => {
      if (!storyId || !activeSceneId) {
        return;
      }
      setSelectedBeatId(successorBeatId);
      navigate(buildSceneBeatGraphPath(storyId, activeSceneId), {
        replace: true,
        state: { focusHighlightedBeat: true },
      });
    },
    [activeSceneId, navigate, setSelectedBeatId, storyId],
  );

  const navigateBeatEditorOpen = useCallback(
    (targetBeatId: string, targetSceneId: string) => {
      if (!storyId) {
        return;
      }
      const steps = planBeatEditorOpenSteps({
        storyId,
        surface: "beat-editor",
        routeSceneId: activeSceneId,
        targetBeatId,
        targetSceneId,
      });
      if (steps.length === 1) {
        const [step] = steps;
        navigate(step.path, step.replace ? { replace: true } : undefined);
        return;
      }
      const [replaceStep, pushStep] = steps;
      navigate(replaceStep.path, { replace: true });
      window.setTimeout(() => {
        navigate(pushStep.path);
      }, 0);
    },
    [activeSceneId, navigate, storyId],
  );

  const handleOpenBeat = useCallback(
    (targetBeatId: string, targetSceneId: string) => {
      navigateBeatEditorOpen(targetBeatId, targetSceneId);
    },
    [navigateBeatEditorOpen],
  );

  const handleOutlineSelectAct = useCallback(() => {
    setStackOutlineOpen(false);
    if (!storyId) {
      return;
    }
    navigate(`/stories/${storyId}`);
  }, [navigate, storyId]);

  const handleOutlineSelectScene = useCallback(
    (targetSceneId: string) => {
      setStackOutlineOpen(false);
      if (!storyId) {
        return;
      }
      navigate(buildHighlightExitPath(storyId, targetSceneId));
    },
    [navigate, storyId],
  );

  const handleOutlineSelectBeat = useCallback(
    (targetBeatId: string, targetSceneId: string) => {
      setStackOutlineOpen(false);
      if (!storyId) {
        return;
      }
      setSelectedBeatId(targetBeatId);
      navigate(buildHighlightExitPath(storyId, targetSceneId));
    },
    [navigate, setSelectedBeatId, storyId],
  );

  const handleBeatIdChange = useCallback(
    (nextBeatId: string) => {
      if (!storyId || !activeSceneId || nextBeatId === activeBeatId) {
        return;
      }
      navigate(
        buildBeatEditorPath(storyId, activeSceneId, nextBeatId),
        { replace: true },
      );
    },
    [activeBeatId, activeSceneId, navigate, storyId],
  );

  useEffect(() => {
    const state = location.state as { validationBeatEditorFocus?: ValidationBeatEditorFocusState };
    if (state?.validationBeatEditorFocus) {
      setValidationBeatEditorFocus(state.validationBeatEditorFocus);
    }
  }, [location.state]);

  const handleValidationIssue = useCallback(
    (issue: ValidationIssueView) => {
      if (!storyDocument || !storyId || !activeSceneId) {
        return;
      }
      const resolvedFocus = resolveValidationBeatEditorFocus(storyDocument, issue);
      if (resolvedFocus) {
        const beatEditorFocus = withValidationFocusToken(resolvedFocus);
        const focusBeat = storyDocument.beats.find(
          (beat) => beat.id === beatEditorFocus.beatId,
        );
        const focusSceneId = focusBeat?.sceneId ?? activeSceneId;
        setValidationBeatEditorFocus(beatEditorFocus);
        setSelectedBeatId(beatEditorFocus.beatId);
        navigate(
          buildBeatEditorPath(storyId, focusSceneId, beatEditorFocus.beatId),
          {
            replace:
              beatEditorFocus.beatId === activeBeatId && focusSceneId === activeSceneId,
            state: { validationBeatEditorFocus: beatEditorFocus },
          },
        );
        return;
      }
      const target = resolveValidationFocus(storyDocument, issue);
      if (!target) {
        return;
      }
      const focusKind = resolveValidationFocusKind(issue);

      if (focusKind === "location-editor" && target.setId && target.locationId) {
        navigate(
          buildLocationEditorPath(
            storyId,
            target.sceneId,
            target.setId,
            target.locationId,
          ),
          {
            state: {
              returnTo: { kind: "scene-graph" as const },
              focusLocationName: issue.code === "DUPLICATE_LOCATION_ID",
            },
          },
        );
        return;
      }

      if (focusKind === "beat" && target.beatId) {
        setSelectedBeatId(target.beatId);
        navigate(buildHighlightExitPath(storyId, target.sceneId));
        return;
      }

      const playStartFocus = playStartFocusFromIssue(issue);
      const accordion = sceneValidationAccordionFocus(issue);
      navigate(buildSceneBeatGraphPath(storyId, target.sceneId), {
        replace: target.sceneId === activeSceneId,
        state: {
          ...(accordion === "characters"
            ? { openCharactersAccordion: true }
            : { openSetsAccordion: true }),
          ...(playStartFocus
            ? { validationFocusPlayStart: playStartFocus }
            : {}),
        },
      });
    },
    [activeBeatId, activeSceneId, navigate, setSelectedBeatId, storyDocument, storyId],
  );

  const saveStatusLabel = (isMobile ? workspaceStatusLabelCompact : workspaceStatusLabel)({
    dirty,
    savePhase,
  });
  const validationErrorCount = validationErrors.length;
  const identity = me ? displayIdentity(me.properties) : "";
  const identityTitle = me?.properties.email ?? "";
  const showSaveControl = updateAction != null;
  const saveEnabled = canInvokeWorkspaceSave({
    dirty,
    savePhase,
    hasUpdateAction: updateAction != null,
    playOpen,
  });

  return (
    <div
      className="flex h-dvh flex-col bg-background"
      data-play-open={playOpen ? "true" : "false"}
      data-save-blocked-by-play={playOpen ? "true" : "false"}
    >
      <StoryWorkspaceHeader
        breadcrumb={
          <nav
            className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-sm text-muted-foreground"
            aria-label="Story location"
          >
            <Link to="/stories" className="text-primary hover:underline">
              Your stories
            </Link>
            <span aria-hidden="true">›</span>
            <Link to={`/stories/${storyId}`} className="text-primary hover:underline">
              {storyTitle}
            </Link>
            <span aria-hidden="true">›</span>
            <Link to={`/stories/${storyId}`} className="text-primary hover:underline">
              Act / Scene
            </Link>
            <span aria-hidden="true">›</span>
            <Link to={sceneGraphPath} className="text-primary hover:underline">
              {sceneTitle}
            </Link>
            <span aria-hidden="true">›</span>
            <span className="truncate font-medium text-foreground">{beatTitle}</span>
          </nav>
        }
        dirty={dirty}
        savePhase={savePhase}
        saveStatusLabel={saveStatusLabel}
        saveStatusTitle={isMobile ? workspaceStatusLabel({ dirty, savePhase }) : undefined}
        showSaveControl={showSaveControl}
        saveEnabled={saveEnabled}
        playAction={playAction}
        validationErrorCount={validationErrorCount}
        playOpen={playOpen}
        playButtonRef={playButtonRef}
        identity={identity || undefined}
        identityTitle={identityTitle}
        signingOut={signingOut}
        onOpenSettings={() => setSettingsOpen(true)}
        onSave={() => {
          void handleSave();
        }}
        onPlayClick={() => {
          setPlayOpen(true);
        }}
        onSignOut={() => {
          if (signingOut) {
            return;
          }
          setSigningOut(true);
          void (async () => {
            try {
              await signOut();
            } finally {
              setSigningOut(false);
            }
          })();
        }}
      />

      <StoryPlayerModal
        open={playOpen}
        playHref={playAction?.href ?? null}
        storyTitle={storyTitle}
        onOpenChange={setPlayOpen}
        returnFocusRef={playButtonRef}
      />

      {saveErrorVisible ? (
        <div
          className="border-b bg-destructive/10 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          {SAVE_FAILURE_COPY}{" "}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => {
              void handleSave();
            }}
          >
            Try again
          </button>
        </div>
      ) : null}

      {loadPhase === "loading" ? (
        <AuthProcessingView title="Opening your story…" />
      ) : null}

      {loadPhase === "error" ? (
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 p-6">
          <p className="text-sm text-destructive" role="alert">
            We couldn’t open this story right now.
          </p>
          <Button type="button" className="min-h-11 self-start" asChild>
            <Link to="/stories">Back to your stories</Link>
          </Button>
        </div>
      ) : null}

      {loadPhase === "ready" && storyDocument && activeSceneId && activeBeatId ? (
        settingsOpen ? (
          <StorySettingsPanel
            storyId={storyId}
            title={storyTitle}
            version={storyVersion}
            document={storyDocument}
            onTitleChange={handleTitleChange}
            onDocumentChange={setStoryDocument}
            onClose={() => setSettingsOpen(false)}
          />
        ) : beatSceneMismatch || beatMissing ? (
          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 p-6">
            <p className="text-sm text-destructive" role="alert">
              {beatMissing
                ? "This beat is not in the story."
                : "This beat does not belong to this scene."}
            </p>
            {resolvedBeat && storyId ? (
              <Button type="button" className="min-h-11 self-start" asChild>
                <Link
                  to={buildSceneBeatGraphPath(storyId, resolvedBeat.sceneId)}
                >
                  Open scene beat graph
                </Link>
              </Button>
            ) : (
              <Button type="button" className="min-h-11 self-start" asChild>
                <Link to={sceneGraphPath}>Back to scene graph</Link>
              </Button>
            )}
          </div>
        ) : resolvedBeat ? (
          <div
            className={`flex min-h-0 flex-1 flex-col ${
              playOpen ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <div
              data-testid="beat-editor-workspace-shell"
              className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden ${
                stackLayout ? "flex-col" : "flex-row"
              }`}
            >
              {stackLayout && stackOutlineOpen ? (
                <button
                  type="button"
                  className="absolute inset-0 z-20 bg-black/40"
                  aria-label="Close outline"
                  onClick={() => setStackOutlineOpen(false)}
                />
              ) : null}
              {stackLayout && stackOutlineOpen ? (
                <div className="absolute inset-x-0 top-0 z-30 max-h-[70%] overflow-y-auto border-b bg-background p-3 shadow-lg">
                  <OutlinePanel
                    document={storyDocument}
                    selectedSceneId={activeSceneId}
                    selectedBeatId={activeBeatId}
                    onSelectAct={handleOutlineSelectAct}
                    onSelectScene={handleOutlineSelectScene}
                    onSelectBeat={handleOutlineSelectBeat}
                    onOpenBeat={handleOpenBeat}
                    onBeatLabelDoubleClick={handleOpenBeat}
                  />
                </div>
              ) : null}
              {!stackLayout ? (
                <div className="w-64 shrink-0 border-r p-3">
                  <OutlinePanel
                    document={storyDocument}
                    selectedSceneId={activeSceneId}
                    selectedBeatId={activeBeatId}
                    onSelectAct={handleOutlineSelectAct}
                    onSelectScene={handleOutlineSelectScene}
                    onSelectBeat={handleOutlineSelectBeat}
                    onOpenBeat={handleOpenBeat}
                    onBeatLabelDoubleClick={handleOpenBeat}
                  />
                </div>
              ) : null}
              <BeatEditorChrome
                backHref={sceneGraphPath}
                sceneTitle={sceneTitle}
                backButtonRef={backLinkRef}
                onNavigateBack={handleNavigateBackToSceneGraph}
                stackLayout={stackLayout}
                onOutlineClick={
                  stackLayout ? () => setStackOutlineOpen(true) : undefined
                }
              >
                {stackLayout ? (
                  <BeatStackedLayout
                    document={storyDocument}
                    beatId={resolvedBeat.id}
                    storyId={storyId}
                    onDocumentChange={handleWorkspaceDocumentChange}
                    onBeatDeleted={handleBeatDeletedFromEditor}
                    onBeatIdChange={handleBeatIdChange}
                    validationErrors={validationErrors}
                    validationWarnings={validationWarnings}
                    validationBeatEditorFocus={validationBeatEditorFocus}
                  />
                ) : (
                  <BeatContainer
                    document={storyDocument}
                    beatId={resolvedBeat.id}
                    storyId={storyId}
                    onDocumentChange={handleWorkspaceDocumentChange}
                    onBeatDeleted={handleBeatDeletedFromEditor}
                    onBeatIdChange={handleBeatIdChange}
                    validationErrors={validationErrors}
                    validationWarnings={validationWarnings}
                    validationBeatEditorFocus={validationBeatEditorFocus}
                  />
                )}
              </BeatEditorChrome>
            </div>
            <ValidationDrawer
              errors={validationErrors}
              warnings={validationWarnings}
              onIssueActivate={handleValidationIssue}
            />
          </div>
        ) : null
      ) : null}
    </div>
  );
}