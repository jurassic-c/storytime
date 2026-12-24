import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";
import { StoryPlayerModal } from "@/features/story-player/story-player-modal";
import { StoryWorkspaceHeader } from "@/features/story-player/story-workspace-header";
import { ActSceneCanvas } from "@/features/story-workspace/act-scene-canvas";
import { StoryContainer } from "@/features/story-workspace/containers/story-container";
import { OutlinePanel } from "@/features/story-workspace/outline-panel";
import { setActSceneNodePosition } from "@/features/story-workspace/editor-layout";
import {
  addScene,
  setSceneEntryBeat,
} from "@/features/story-workspace/story-graph-mutations";
import { ConversionSummaryBanner } from "@/features/story-workspace/conversion-summary-banner";
import { StorySettingsPanel } from "@/features/story-workspace/story-settings-panel";
import { useContainerStackLayout } from "@/hooks/use-container-stack-layout";
import { useStoryWorkspaceResource } from "@/hooks/use-story-workspace-resource";
import { displayIdentity } from "@/lib/api-client";
import {
  SAVE_FAILURE_COPY,
  canInvokeWorkspaceSave,
  workspaceStatusLabel,
} from "@/state/story-workspace-store";

/**
 * Story workspace — outline chrome with manual save and story settings (basic-story Phase 03).
 */
export function StoryWorkspacePage() {
  const navigate = useNavigate();
  const { me, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const sceneCountRef = useRef(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playOpen, setPlayOpen] = useState(false);
  const [stackOutlineOpen, setStackOutlineOpen] = useState(false);
  const [sceneAccordionOpen, setSceneAccordionOpen] = useState(false);
  const [actAccordionOpen, setActAccordionOpen] = useState(false);
  const [attributesAccordionOpen, setAttributesAccordionOpen] = useState(false);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const stackLayout = useContainerStackLayout();

  const {
    storyId,
    loadPhase,
    storyTitle,
    storyVersion,
    storyDocument,
    setStoryDocument,
    selectedSceneId,
    setSelectedSceneId,
    selectedActId,
    setSelectedActId,
    updateAction,
    playAction,
    validationDocument,
    savePhase,
    saveErrorVisible,
    dirty,
    handleTitleChange,
    handleSave,
  } = useStoryWorkspaceResource();

  useEffect(() => {
    if (!storyDocument) {
      sceneCountRef.current = 0;
      return;
    }
    const sceneCount = storyDocument.scenes.length;
    if (sceneCount > sceneCountRef.current && sceneCountRef.current > 0) {
      const added = storyDocument.scenes[sceneCount - 1];
      if (added) {
        setSelectedActId(null);
        setSelectedSceneId(added.id);
      }
    }
    sceneCountRef.current = sceneCount;
  }, [setSelectedActId, setSelectedSceneId, storyDocument]);

  const handleSelectScene = useCallback(
    (sceneId: string) => {
      setSelectedActId(null);
      setSelectedSceneId(sceneId);
    },
    [setSelectedActId, setSelectedSceneId],
  );

  const handleSelectAct = useCallback(
    (actId: string) => {
      setSelectedSceneId(null);
      setSelectedActId(actId);
      if (stackLayout) {
        setActAccordionOpen(true);
        setAttributesAccordionOpen(true);
      }
    },
    [setSelectedActId, setSelectedSceneId, stackLayout],
  );

  const validationErrorCount = validationDocument?.properties.errors?.length ?? 0;
  const identity = me ? displayIdentity(me.properties) : "";
  const identityTitle = me?.properties.email ?? "";
  const showSaveControl = updateAction != null;
  const saveEnabled = canInvokeWorkspaceSave({
    dirty,
    savePhase,
    hasUpdateAction: updateAction != null,
    playOpen,
  });

  const saveStatusLabel = workspaceStatusLabel({
    dirty,
    savePhase,
  });

  const handleEditBeats = useCallback(
    (sceneId: string) => {
      if (storyId) {
        navigate(`/stories/${storyId}/scenes/${sceneId}/beats`);
      }
    },
    [navigate, storyId],
  );

  const handleOutlineSelectAct = useCallback(
    (actId: string) => {
      handleSelectAct(actId);
      setStackOutlineOpen(false);
    },
    [handleSelectAct],
  );

  const handleWorkspaceDocumentChange = useCallback(
    (next: NonNullable<typeof storyDocument>) => {
      setStoryDocument(next);
    },
    [setStoryDocument],
  );

  const handleSceneDeleted = useCallback(
    (successorSceneId: string) => {
      setSelectedActId(null);
      setSelectedSceneId(successorSceneId);
      if (stackLayout) {
        setSceneAccordionOpen(true);
      }
    },
    [setSelectedActId, setSelectedSceneId, stackLayout],
  );

  const handleFocusSceneName = useCallback(() => {
    window.requestAnimationFrame(() => {
      window.document.getElementById("scene-attr-name")?.focus();
    });
  }, []);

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
            <span className="truncate font-medium text-foreground">{storyTitle}</span>
            <span aria-hidden="true">›</span>
            <span className="truncate">Act / Scene</span>
          </nav>
        }
        dirty={dirty}
        savePhase={savePhase}
        saveStatusLabel={saveStatusLabel}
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
      {storyDocument && storyId ? (
        <ConversionSummaryBanner storyId={storyId} document={storyDocument} />
      ) : null}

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

      {loadPhase === "ready" && storyDocument ? (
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
        ) : (
          <div
            className={`flex min-h-0 flex-1 flex-col ${
              playOpen ? "pointer-events-none opacity-60" : ""
            }`}
          >
            {stackLayout ? (
              <div className="relative flex min-h-0 flex-1 flex-col">
                {stackOutlineOpen ? (
                  <button
                    type="button"
                    className="absolute inset-0 z-20 bg-black/40 lg:hidden"
                    aria-label="Close outline"
                    onClick={() => setStackOutlineOpen(false)}
                  />
                ) : null}
                {stackOutlineOpen ? (
                  <div className="absolute inset-x-0 top-0 z-30 max-h-[70%] overflow-y-auto border-b bg-background p-3 shadow-lg">
                    <OutlinePanel
                      document={storyDocument}
                      selectedSceneId={selectedSceneId}
                      selectedActId={selectedActId}
                      onSelectAct={handleOutlineSelectAct}
                      onSelectScene={(sceneId) => {
                        handleSelectScene(sceneId);
                        setStackOutlineOpen(false);
                      }}
                    />
                  </div>
                ) : null}
                <StoryContainer
                  stackLayout
                  document={storyDocument}
                  selectedSceneId={selectedSceneId}
                  selectedActId={selectedActId}
                  sceneAccordionOpen={sceneAccordionOpen}
                  onSceneAccordionOpenChange={setSceneAccordionOpen}
                  actAccordionOpen={actAccordionOpen}
                  onActAccordionOpenChange={setActAccordionOpen}
                  attributesAccordionOpen={attributesAccordionOpen}
                  onAttributesAccordionOpenChange={setAttributesAccordionOpen}
                  onDocumentChange={handleWorkspaceDocumentChange}
                  onSelectedSceneIdChange={handleSelectScene}
                  onSelectedActIdChange={handleSelectAct}
                  onSceneDeleted={handleSceneDeleted}
                  onFocusSceneName={handleFocusSceneName}
                  onEntryBeatChange={(sceneId, beatId) => {
                    setStoryDocument((current) =>
                      current ? setSceneEntryBeat(current, sceneId, beatId) : current,
                    );
                  }}
                  onEditBeats={handleEditBeats}
                  center={
                    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col p-4">
                      <ActSceneCanvas
                        document={storyDocument}
                        selectedSceneId={selectedSceneId}
                        selectedActId={selectedActId}
                        onSelectScene={handleSelectScene}
                        onSelectAct={handleSelectAct}
                        onOpenScene={handleEditBeats}
                        onAddScene={() => {
                          setStoryDocument((current) =>
                            current ? addScene(current) : current,
                          );
                        }}
                        onNodePositionChange={(nodeId, position) => {
                          setStoryDocument((current) =>
                            current
                              ? setActSceneNodePosition(current, nodeId, position)
                              : current,
                          );
                        }}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        className="absolute bottom-4 left-4 z-10 min-h-11"
                        onClick={() => setStackOutlineOpen(true)}
                      >
                        Outline
                      </Button>
                    </div>
                  }
                />
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-row">
                <OutlinePanel
                  document={storyDocument}
                  selectedSceneId={selectedSceneId}
                  selectedActId={selectedActId}
                  onSelectAct={handleOutlineSelectAct}
                  onSelectScene={handleSelectScene}
                />
                <StoryContainer
                  document={storyDocument}
                  selectedSceneId={selectedSceneId}
                  selectedActId={selectedActId}
                  onDocumentChange={handleWorkspaceDocumentChange}
                  onSelectedSceneIdChange={handleSelectScene}
                  onSelectedActIdChange={handleSelectAct}
                  onSceneDeleted={handleSceneDeleted}
                  onFocusSceneName={handleFocusSceneName}
                  onEntryBeatChange={(sceneId, beatId) => {
                    setStoryDocument((current) =>
                      current ? setSceneEntryBeat(current, sceneId, beatId) : current,
                    );
                  }}
                  onEditBeats={handleEditBeats}
                  center={
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col p-4">
                      <ActSceneCanvas
                        document={storyDocument}
                        selectedSceneId={selectedSceneId}
                        selectedActId={selectedActId}
                        onSelectScene={handleSelectScene}
                        onSelectAct={handleSelectAct}
                        onOpenScene={handleEditBeats}
                        onAddScene={() => {
                          setStoryDocument((current) =>
                            current ? addScene(current) : current,
                          );
                        }}
                        onNodePositionChange={(nodeId, position) => {
                          setStoryDocument((current) =>
                            current
                              ? setActSceneNodePosition(current, nodeId, position)
                              : current,
                          );
                        }}
                      />
                    </div>
                  }
                />
              </div>
            )}
          </div>
        )
      ) : null}
    </div>
  );
}