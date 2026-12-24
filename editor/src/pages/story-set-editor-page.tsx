import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";
import { StoryPlayerModal } from "@/features/story-player/story-player-modal";
import { StoryWorkspaceHeader } from "@/features/story-player/story-workspace-header";
import { OutlinePanel } from "@/features/story-workspace/outline-panel";
import { SetContainer } from "@/features/story-workspace/containers/set-container";
import { SetEditorChrome } from "@/features/story-workspace/containers/set-editor-chrome";
import {
  ValidationDrawer,
  type ValidationIssueView,
} from "@/features/story-workspace/validation-drawer";
import {
  sceneDisplayName,
  setDisplayName,
} from "@/features/story-workspace/entity-display-name";
import {
  buildSceneBeatGraphPath,
  buildSetEditorPath,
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

export function StorySetEditorPage() {
  const { sceneId, setId } = useParams<{ storyId: string; sceneId: string; setId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useMobileViewport();
  const stackLayout = useContainerStackLayout();
  const { me, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const backLinkRef = useRef<HTMLAnchorElement>(null);
  const pendingFocusSetNameRef = useRef(
    (location.state as { focusSetName?: boolean } | null)?.focusSetName === true,
  );
  /** Stays true after create-flow Name focus so clearing router state does not move focus to back link. */
  const suppressBackLinkAutoFocusRef = useRef(pendingFocusSetNameRef.current);
  const [stackOutlineOpen, setStackOutlineOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playOpen, setPlayOpen] = useState(false);
  const playButtonRef = useRef<HTMLButtonElement>(null);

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
  const activeSetId = setId ?? "";

  const resolvedSet =
    storyDocument?.libraries.sets?.find((set) => set.id === activeSetId) ?? null;
  const setMissing =
    loadPhase === "ready" && storyDocument != null && resolvedSet == null;

  const sceneTitle =
    storyDocument?.scenes.find((scene) => scene.id === activeSceneId)?.title ??
    "Scene";

  const setTitle = resolvedSet ? setDisplayName(resolvedSet) : "Set";

  const sceneGraphPath =
    storyId && activeSceneId
      ? buildSceneBeatGraphPath(storyId, activeSceneId)
      : "/stories";

  const validationErrors = (validationDocument?.properties.errors ??
    []) as ValidationIssueView[];
  const validationWarnings = (validationDocument?.properties.warnings ??
    []) as ValidationIssueView[];

  useEffect(() => {
    if (setMissing) {
      return;
    }
    window.document.title = `${setTitle} — ${storyTitle} — Storytime Editor`;
  }, [setMissing, setTitle, storyTitle]);

  const focusSetNameFromLocation =
    (location.state as { focusSetName?: boolean } | null)?.focusSetName === true;

  useEffect(() => {
    if (setMissing || suppressBackLinkAutoFocusRef.current) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      backLinkRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeSetId, setMissing]);

  useLayoutEffect(() => {
    if (setMissing || !resolvedSet) {
      return;
    }
    const shouldFocusName =
      pendingFocusSetNameRef.current || focusSetNameFromLocation;
    if (!shouldFocusName) {
      return;
    }
    pendingFocusSetNameRef.current = false;
    suppressBackLinkAutoFocusRef.current = true;
    const nameInput = window.document.getElementById("set-attr-name");
    if (nameInput instanceof HTMLInputElement) {
      nameInput.focus({ preventScroll: true });
      nameInput.select();
    }
  }, [activeSetId, focusSetNameFromLocation, resolvedSet, setMissing]);

  useEffect(() => {
    if (!focusSetNameFromLocation) {
      return;
    }
    const handle = window.setTimeout(() => {
      navigate(location.pathname, { replace: true, state: null });
    }, 0);
    return () => window.clearTimeout(handle);
  }, [focusSetNameFromLocation, location.pathname, navigate]);

  const handleWorkspaceDocumentChange = useCallback(
    (next: NonNullable<typeof storyDocument>) => {
      setStoryDocument(next);
    },
    [setStoryDocument],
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
      navigate(buildSceneBeatGraphPath(storyId, targetSceneId));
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
      navigate(buildSceneBeatGraphPath(storyId, targetSceneId));
    },
    [navigate, setSelectedBeatId, storyId],
  );

  const handleSetIdChange = useCallback(
    (nextSetId: string) => {
      if (!storyId || !activeSceneId || nextSetId === activeSetId) {
        return;
      }
      navigate(buildSetEditorPath(storyId, activeSceneId, nextSetId), {
        replace: true,
      });
    },
    [activeSceneId, activeSetId, navigate, storyId],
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
              {sceneDisplayName(
                storyDocument?.scenes.find((scene) => scene.id === activeSceneId) ?? {
                  id: activeSceneId,
                  title: sceneTitle,
                },
              )}
            </Link>
            <span aria-hidden="true">›</span>
            <span className="truncate font-medium text-foreground">{setTitle}</span>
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

      {loadPhase === "ready" && storyDocument && activeSceneId && activeSetId ? (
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
        ) : setMissing ? (
          <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 p-6">
            <p className="text-sm text-destructive" role="alert">
              This set is not in the story.
            </p>
            <Button type="button" className="min-h-11 self-start" asChild>
              <Link to={sceneGraphPath}>← Back to scene graph</Link>
            </Button>
          </div>
        ) : resolvedSet ? (
          <div
            className={`flex min-h-0 flex-1 flex-col ${
              playOpen ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <div
              data-testid="set-editor-workspace-shell"
              className={`relative flex min-h-0 flex-1 ${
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
                    selectedBeatId={null}
                    onSelectAct={handleOutlineSelectAct}
                    onSelectScene={handleOutlineSelectScene}
                    onSelectBeat={handleOutlineSelectBeat}
                  />
                </div>
              ) : null}
              {!stackLayout ? (
                <div className="w-64 shrink-0 border-r p-3">
                  <OutlinePanel
                    document={storyDocument}
                    selectedSceneId={activeSceneId}
                    selectedBeatId={null}
                    onSelectAct={handleOutlineSelectAct}
                    onSelectScene={handleOutlineSelectScene}
                    onSelectBeat={handleOutlineSelectBeat}
                  />
                </div>
              ) : null}
              <SetEditorChrome
                backHref={sceneGraphPath}
                backButtonRef={backLinkRef}
                stackLayout={stackLayout}
                onOutlineClick={
                  stackLayout ? () => setStackOutlineOpen(true) : undefined
                }
              >
                <SetContainer
                  document={storyDocument}
                  storyId={storyId ?? ""}
                  sceneId={activeSceneId}
                  setId={resolvedSet.id}
                  storyTitle={storyTitle}
                  onDocumentChange={handleWorkspaceDocumentChange}
                  onSetIdChange={handleSetIdChange}
                />
              </SetEditorChrome>
            </div>
            <ValidationDrawer
              errors={validationErrors}
              warnings={validationWarnings}
              onIssueActivate={() => {}}
            />
          </div>
        ) : null
      ) : null}
    </div>
  );
}