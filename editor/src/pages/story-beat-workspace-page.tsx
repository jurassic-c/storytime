import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";
import { StoryPlayerModal } from "@/features/story-player/story-player-modal";
import { StoryWorkspaceHeader } from "@/features/story-player/story-workspace-header";
import { BeatCanvas } from "@/features/story-workspace/beat-canvas";
import { SceneContainer } from "@/features/story-workspace/containers/scene-container";
import {
  buildBeatEditorPath,
  buildLocationEditorPath,
  decideOpenBeatNavigation,
} from "@/features/story-workspace/workspace-navigation";
import {
  ValidationDrawer,
  type ValidationIssueView,
} from "@/features/story-workspace/validation-drawer";
import {
  type PlayStartValidationFocus,
  playStartFocusFromIssue,
  resolveValidationBeatEditorFocus,
  resolveValidationSceneRulesFocus,
  withValidationFocusToken,
  resolveValidationFocus,
  resolveValidationFocusKind,
  sceneValidationAccordionFocus,
  validationIssueOpensConnectionEdit,
  validationIssueUsesSceneRulesEditor,
} from "@/features/story-workspace/validation-issue-focus";
import { useContainerStackLayout } from "@/hooks/use-container-stack-layout";
import { useMobileViewport } from "@/hooks/use-mobile-viewport";
import { OutlinePanel } from "@/features/story-workspace/outline-panel";
import {
  type BeatPathAnchorPair,
  setBeatNodePosition,
  setBeatPathAnchors,
} from "@/features/story-workspace/editor-layout";
import {
  ConnectionEditDialog,
  type BeatPathConnectionPatch,
} from "@/features/story-workspace/connection-edit-dialog";
import {
  addBeat,
  addInScenePath,
  deleteBeatPath,
  updateBeatPathConnection,
} from "@/features/story-workspace/story-graph-mutations";
import { ConversionSummaryBanner } from "@/features/story-workspace/conversion-summary-banner";
import { StorySettingsPanel } from "@/features/story-workspace/story-settings-panel";
import { useStoryWorkspaceResource } from "@/hooks/use-story-workspace-resource";
import { displayIdentity } from "@/lib/api-client";
import {
  SAVE_FAILURE_COPY,
  canInvokeWorkspaceSave,
  workspaceStatusLabel,
  workspaceStatusLabelCompact,
} from "@/state/story-workspace-store";

export function StoryBeatWorkspacePage() {
  const { sceneId } = useParams<{ storyId: string; sceneId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const stackLayout = useContainerStackLayout();
  const isMobile = useMobileViewport();
  const { me, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const {
    storyId,
    loadPhase,
    storyTitle,
    storyVersion,
    storyDocument,
    setStoryDocument,
    updateAction,
    playAction,
    validationDocument,
    savePhase,
    saveErrorVisible,
    dirty,
    handleTitleChange,
    handleSave,
    selectedBeatId,
    setSelectedBeatId,
  } = useStoryWorkspaceResource();
  const [sceneCanvasFocusToken, setSceneCanvasFocusToken] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playOpen, setPlayOpen] = useState(false);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const [focusBeatId, setFocusBeatId] = useState<string | null>(null);
  const [stackOutlineOpen, setStackOutlineOpen] = useState(false);
  const [highlightedBeatAccordionOpen, setHighlightedBeatAccordionOpen] =
    useState(false);
  const [attributesAccordionOpen, setAttributesAccordionOpen] = useState(false);
  const [setsAccordionOpen, setSetsAccordionOpen] = useState(false);
  const [charactersAccordionOpen, setCharactersAccordionOpen] = useState(false);
  const [connectionEditPathId, setConnectionEditPathId] = useState<string | null>(null);
  const highlightedBeatHeadingRef = useRef<HTMLHeadingElement>(null);
  const pendingValidationFocusBeatIdRef = useRef<string | null>(null);
  const pendingValidationFocusSceneSetsRef = useRef(false);
  const pendingValidationFocusSceneCharactersRef = useRef(false);
  const pendingValidationFocusPlayStartRef = useRef<PlayStartValidationFocus | null>(
    null,
  );
  const [validationFocusPlayStart, setValidationFocusPlayStart] =
    useState<PlayStartValidationFocus | null>(null);
  const beatSelectionInitializedRef = useRef(false);

  const activeSceneId = sceneId ?? "";

  const saveStatusLabel = (isMobile ? workspaceStatusLabelCompact : workspaceStatusLabel)({
    dirty,
    savePhase,
  });

  useEffect(() => {
    beatSelectionInitializedRef.current = false;
  }, [activeSceneId]);

  useEffect(() => {
    if (loadPhase !== "ready" || !storyDocument || !activeSceneId) {
      return;
    }
    if (beatSelectionInitializedRef.current) {
      return;
    }
    beatSelectionInitializedRef.current = true;
    if (pendingValidationFocusSceneSetsRef.current) {
      pendingValidationFocusSceneSetsRef.current = false;
      setSetsAccordionOpen(true);
    }
    if (pendingValidationFocusSceneCharactersRef.current) {
      pendingValidationFocusSceneCharactersRef.current = false;
      setCharactersAccordionOpen(true);
    }
    if (pendingValidationFocusPlayStartRef.current) {
      setValidationFocusPlayStart(pendingValidationFocusPlayStartRef.current);
      pendingValidationFocusPlayStartRef.current = null;
    }
    const scene = storyDocument.scenes.find((item) => item.id === activeSceneId);
    const pendingFocusBeatId = pendingValidationFocusBeatIdRef.current;
    const pendingFocusBeat =
      pendingFocusBeatId != null
        ? storyDocument.beats.find(
            (beat) =>
              beat.id === pendingFocusBeatId && beat.sceneId === activeSceneId,
          )
        : undefined;
    if (pendingFocusBeat) {
      pendingValidationFocusBeatIdRef.current = null;
      setSelectedBeatId(pendingFocusBeat.id);
      setFocusBeatId(pendingFocusBeat.id);
    } else {
      const sessionBeat =
        selectedBeatId != null
          ? storyDocument.beats.find(
              (beat) => beat.id === selectedBeatId && beat.sceneId === activeSceneId,
            )
          : undefined;
      if (sessionBeat) {
        setFocusBeatId(sessionBeat.id);
      } else {
        setSelectedBeatId(scene?.entryBeatId ?? storyDocument.entry.beatId);
      }
    }
  }, [
    activeSceneId,
    loadPhase,
    selectedBeatId,
    setSelectedBeatId,
    storyDocument,
  ]);

  const sceneTitle =
    storyDocument?.scenes.find((scene) => scene.id === activeSceneId)?.title ??
    "Scene";

  const validationErrors = (validationDocument?.properties.errors ??
    []) as ValidationIssueView[];
  const validationWarnings = (validationDocument?.properties.warnings ??
    []) as ValidationIssueView[];

  const handleSelectBeat = useCallback(
    (beatId: string) => {
      setSelectedBeatId(beatId);
    },
    [setSelectedBeatId],
  );

  const navigateToBeatEditor = useCallback(
    (beatId: string, targetSceneId: string) => {
      if (!storyId) {
        return;
      }
      setSelectedBeatId(beatId);
      const decision = decideOpenBeatNavigation({
        storyId,
        surface: "scene-graph",
        routeSceneId: activeSceneId,
        targetBeatId: beatId,
        targetSceneId,
      });
      navigate(decision.path);
    },
    [activeSceneId, navigate, setSelectedBeatId, storyId],
  );

  const handleOpenBeat = useCallback(
    (beatId: string) => {
      if (!storyDocument) {
        return;
      }
      const beat = storyDocument.beats.find((item) => item.id === beatId);
      if (!beat) {
        return;
      }
      navigateToBeatEditor(beatId, beat.sceneId);
    },
    [navigateToBeatEditor, storyDocument],
  );

  const handleOutlineOpenBeat = useCallback(
    (beatId: string, beatSceneId: string) => {
      setStackOutlineOpen(false);
      navigateToBeatEditor(beatId, beatSceneId);
    },
    [navigateToBeatEditor],
  );

  const handleAddBeat = useCallback(
    (
      kind:
        | "narration"
        | "choice"
        | "changeActiveSet"
        | "moveCharacter"
        | "timer"
        | "liveSet"
        | "dialog",
      position?: { x: number; y: number },
    ) => {
      setStoryDocument((current) => {
        if (!current) {
          return current;
        }
        const next = addBeat(
          current,
          activeSceneId,
          kind,
          position != null ? { position } : {},
        );
        const added = next.beats[next.beats.length - 1];
        if (added) {
          setSelectedBeatId(added.id);
        }
        return next;
      });
    },
    [activeSceneId, setSelectedBeatId, setStoryDocument],
  );

  const handleBeatNodePositionChange = useCallback(
    (beatId: string, position: { x: number; y: number }) => {
      setStoryDocument((current) =>
        current ? setBeatNodePosition(current, activeSceneId, beatId, position) : current,
      );
    },
    [activeSceneId, setStoryDocument],
  );

  const handleWorkspaceDocumentChange = useCallback(
    (next: NonNullable<typeof storyDocument>) => {
      setStoryDocument(next);
    },
    [setStoryDocument],
  );

  const handleSelectedSceneIdChange = useCallback(
    (nextSceneId: string) => {
      if (!storyId || nextSceneId === activeSceneId) {
        return;
      }
      navigate(`/stories/${storyId}/scenes/${nextSceneId}/beats`, { replace: true });
    },
    [activeSceneId, navigate, storyId],
  );

  const handleBeatDeleted = useCallback(
    (successorBeatId: string) => {
      setSelectedBeatId(successorBeatId);
      setFocusBeatId(successorBeatId);
      if (stackLayout) {
        setHighlightedBeatAccordionOpen(true);
      }
    },
    [setSelectedBeatId, stackLayout],
  );

  const handleFocusHighlightedBeat = useCallback(() => {
    window.requestAnimationFrame(() => {
      highlightedBeatHeadingRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    const state = location.state as {
      focusHighlightedBeat?: boolean;
      openSetsAccordion?: boolean;
      openCharactersAccordion?: boolean;
      validationFocusPlayStart?: PlayStartValidationFocus;
    } | null;
    if (
      !state?.focusHighlightedBeat &&
      !state?.openSetsAccordion &&
      !state?.openCharactersAccordion &&
      !state?.validationFocusPlayStart
    ) {
      return;
    }
    if (state.focusHighlightedBeat) {
      if (stackLayout) {
        setHighlightedBeatAccordionOpen(true);
      }
      window.requestAnimationFrame(() => {
        highlightedBeatHeadingRef.current?.focus();
      });
    }
    if (state.openSetsAccordion && stackLayout) {
      setSetsAccordionOpen(true);
    }
    if (state.openCharactersAccordion) {
      setCharactersAccordionOpen(true);
    }
    if (state.validationFocusPlayStart) {
      setValidationFocusPlayStart(state.validationFocusPlayStart);
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate, stackLayout]);

  const handleConnectBeats = useCallback(
    (
      fromBeatId: string,
      toBeatId: string,
      anchors?: BeatPathAnchorPair,
    ) => {
      setStoryDocument((current) => {
        if (!current) {
          return current;
        }
        const previousPathIds = new Set(current.edges.beat.map((path) => path.id));
        const withPath = addInScenePath(current, fromBeatId, toBeatId);
        const newPath = withPath.edges.beat.find((path) => !previousPathIds.has(path.id));
        if (!newPath || !anchors) {
          return withPath;
        }
        return setBeatPathAnchors(withPath, newPath.id, anchors);
      });
    },
    [setStoryDocument],
  );

  const handleDeleteBeatPath = useCallback(
    (pathId: string) => {
      setStoryDocument((current) => (current ? deleteBeatPath(current, pathId) : current));
    },
    [setStoryDocument],
  );

  const handleEditBeatPath = useCallback((pathId: string) => {
    setConnectionEditPathId(pathId);
  }, []);

  const handleBeatPathConnectionSave = useCallback(
    (pathId: string, patch: BeatPathConnectionPatch) => {
      setStoryDocument((current) =>
        current ? updateBeatPathConnection(current, pathId, patch) : current,
      );
    },
    [setStoryDocument],
  );

  const handleDeselectBeat = useCallback(() => {
    setSelectedBeatId(null);
  }, [setSelectedBeatId]);

  const beatCanvasProps = useMemo(() => {
    if (!storyDocument) {
      return null;
    }
    return {
      document: storyDocument,
      sceneId: activeSceneId,
      selectedBeatId,
      focusBeatId,
      sceneCanvasFocusToken,
      onSelectBeat: handleSelectBeat,
      onDeselectBeat: handleDeselectBeat,
      onOpenBeat: handleOpenBeat,
      onAddBeat: handleAddBeat,
      onNodePositionChange: handleBeatNodePositionChange,
      onConnectBeats: handleConnectBeats,
      onDeleteBeatPath: handleDeleteBeatPath,
      onEditBeatPath: handleEditBeatPath,
    };
  }, [
    activeSceneId,
    focusBeatId,
    handleAddBeat,
    handleBeatNodePositionChange,
    handleConnectBeats,
    handleDeleteBeatPath,
    handleDeselectBeat,
    handleEditBeatPath,
    handleOpenBeat,
    handleSelectBeat,
    sceneCanvasFocusToken,
    selectedBeatId,
    storyDocument,
  ]);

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
      if (targetSceneId !== activeSceneId) {
        navigate(`/stories/${storyId}/scenes/${targetSceneId}/beats`);
        return;
      }
      setSceneCanvasFocusToken((token) => token + 1);
    },
    [activeSceneId, navigate, storyId],
  );

  const handleOutlineSelectBeat = useCallback(
    (beatId: string, beatSceneId: string) => {
      setStackOutlineOpen(false);
      if (!storyId) {
        return;
      }
      if (beatSceneId !== activeSceneId) {
        pendingValidationFocusBeatIdRef.current = beatId;
        navigate(`/stories/${storyId}/scenes/${beatSceneId}/beats`);
        return;
      }
      setSelectedBeatId(beatId);
      setFocusBeatId(beatId);
    },
    [activeSceneId, navigate, storyId, setSelectedBeatId],
  );

  const handleValidationIssue = useCallback(
    (issue: ValidationIssueView) => {
      if (!storyDocument || !storyId) {
        return;
      }
      if (validationIssueOpensConnectionEdit(issue) && issue.edgeId) {
        const path = storyDocument.edges.beat.find((item) => item.id === issue.edgeId);
        if (path) {
          const focusSceneId = storyDocument.beats.find((b) => b.id === path.fromBeatId)
            ?.sceneId;
          if (focusSceneId && focusSceneId !== activeSceneId) {
            pendingValidationFocusBeatIdRef.current = path.fromBeatId;
            navigate(`/stories/${storyId}/scenes/${focusSceneId}/beats`);
            return;
          }
          setSelectedBeatId(path.fromBeatId);
          setFocusBeatId(path.fromBeatId);
          setConnectionEditPathId(issue.edgeId);
        }
        return;
      }
      if (validationIssueUsesSceneRulesEditor(issue)) {
        const sceneRulesFocus = resolveValidationSceneRulesFocus(issue);
        if (sceneRulesFocus) {
          navigate(
            `/stories/${storyId}/scenes/${sceneRulesFocus.sceneId}/scene-rules`,
            { state: { validationSceneRulesFocus: sceneRulesFocus } },
          );
        }
        return;
      }
      const resolvedFocus = resolveValidationBeatEditorFocus(storyDocument, issue);
      if (resolvedFocus) {
        const beatEditorFocus = withValidationFocusToken(resolvedFocus);
        const focusBeat = storyDocument.beats.find(
          (beat) => beat.id === beatEditorFocus.beatId,
        );
        if (focusBeat) {
          navigate(buildBeatEditorPath(storyId, focusBeat.sceneId, focusBeat.id), {
            state: { validationBeatEditorFocus: beatEditorFocus },
          });
        }
        return;
      }
      const target = resolveValidationFocus(storyDocument, issue);
      if (!target) {
        return;
      }
      const focusKind = resolveValidationFocusKind(issue);
      setValidationFocusPlayStart(null);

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
        if (target.sceneId !== activeSceneId) {
          pendingValidationFocusBeatIdRef.current = target.beatId;
          navigate(`/stories/${storyId}/scenes/${target.sceneId}/beats`);
          return;
        }
        setSelectedBeatId(target.beatId);
        setFocusBeatId(target.beatId);
        return;
      }

      const playStartFocus = playStartFocusFromIssue(issue);
      const accordion = sceneValidationAccordionFocus(issue);
      if (target.sceneId !== activeSceneId) {
        if (accordion === "characters") {
          pendingValidationFocusSceneCharactersRef.current = true;
          if (playStartFocus) {
            pendingValidationFocusPlayStartRef.current = playStartFocus;
          }
        } else {
          pendingValidationFocusSceneSetsRef.current = true;
        }
        navigate(`/stories/${storyId}/scenes/${target.sceneId}/beats`);
        return;
      }
      if (accordion === "characters") {
        setCharactersAccordionOpen(true);
        if (playStartFocus) {
          setValidationFocusPlayStart(playStartFocus);
        }
      } else {
        setSetsAccordionOpen(true);
      }
    },
    [activeSceneId, navigate, storyDocument, storyId, setSelectedBeatId],
  );

  const beatCanvasCenter = beatCanvasProps ? (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col p-4">
      <BeatCanvas {...beatCanvasProps} />
      {stackLayout ? (
        <Button
          type="button"
          variant="secondary"
          className="absolute bottom-4 left-4 z-10 min-h-11"
          onClick={() => setStackOutlineOpen(true)}
        >
          Outline
        </Button>
      ) : null}
    </div>
  ) : null;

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
            <span className="truncate font-medium text-foreground">
              {sceneTitle} · Beats
            </span>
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

      {loadPhase === "ready" && storyDocument && activeSceneId ? (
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
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                {stackOutlineOpen ? (
                  <button
                    type="button"
                    className="absolute inset-0 z-20 bg-black/40"
                    aria-label="Close outline"
                    onClick={() => setStackOutlineOpen(false)}
                  />
                ) : null}
                {stackOutlineOpen ? (
                  <div className="absolute inset-x-0 top-0 z-30 max-h-[70%] overflow-y-auto border-b bg-background p-3 shadow-lg">
                    <OutlinePanel
                      document={storyDocument}
                      selectedSceneId={activeSceneId}
                      selectedBeatId={selectedBeatId}
                      onSelectAct={handleOutlineSelectAct}
                      onSelectScene={handleOutlineSelectScene}
                      onSelectBeat={handleOutlineSelectBeat}
                      onOpenBeat={handleOutlineOpenBeat}
                      onBeatLabelDoubleClick={handleOutlineOpenBeat}
                    />
                  </div>
                ) : null}
                <SceneContainer
                  stackLayout
                  document={storyDocument}
                  sceneId={activeSceneId}
                  storyId={storyId}
                  selectedBeatId={selectedBeatId}
                  onDocumentChange={handleWorkspaceDocumentChange}
                  onSelectedSceneIdChange={handleSelectedSceneIdChange}
                  onBeatDeleted={handleBeatDeleted}
                  onFocusHighlightedBeat={handleFocusHighlightedBeat}
                  highlightedBeatHeadingRef={highlightedBeatHeadingRef}
                  highlightedBeatAccordionOpen={highlightedBeatAccordionOpen}
                  onHighlightedBeatAccordionOpenChange={setHighlightedBeatAccordionOpen}
                  attributesAccordionOpen={attributesAccordionOpen}
                  onAttributesAccordionOpenChange={setAttributesAccordionOpen}
                  setsAccordionOpen={setsAccordionOpen}
                  onSetsAccordionOpenChange={setSetsAccordionOpen}
                  charactersAccordionOpen={charactersAccordionOpen}
                  onCharactersAccordionOpenChange={setCharactersAccordionOpen}
                  validationWarnings={validationWarnings}
                  validationFocusPlayStart={validationFocusPlayStart}
                  center={beatCanvasCenter}
                />
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-row">
                <div className="w-64 shrink-0 border-r p-3">
                  <OutlinePanel
                    document={storyDocument}
                    selectedSceneId={activeSceneId}
                    selectedBeatId={selectedBeatId}
                    onSelectAct={handleOutlineSelectAct}
                    onSelectScene={handleOutlineSelectScene}
                    onSelectBeat={handleOutlineSelectBeat}
                    onOpenBeat={handleOutlineOpenBeat}
                    onBeatLabelDoubleClick={handleOutlineOpenBeat}
                  />
                </div>
                <SceneContainer
                  document={storyDocument}
                  sceneId={activeSceneId}
                  storyId={storyId}
                  selectedBeatId={selectedBeatId}
                  onDocumentChange={handleWorkspaceDocumentChange}
                  onSelectedSceneIdChange={handleSelectedSceneIdChange}
                  onBeatDeleted={handleBeatDeleted}
                  onFocusHighlightedBeat={handleFocusHighlightedBeat}
                  highlightedBeatHeadingRef={highlightedBeatHeadingRef}
                  validationWarnings={validationWarnings}
                  validationFocusPlayStart={validationFocusPlayStart}
                  center={
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col p-4">
                      {beatCanvasProps ? <BeatCanvas {...beatCanvasProps} /> : null}
                    </div>
                  }
                />
              </div>
            )}
            <ValidationDrawer
              errors={validationErrors}
              warnings={validationWarnings}
              onIssueActivate={handleValidationIssue}
            />
            {storyDocument ? (
              <ConnectionEditDialog
                open={connectionEditPathId != null}
                document={storyDocument}
                pathId={connectionEditPathId}
                onOpenChange={(open) => {
                  if (!open) {
                    setConnectionEditPathId(null);
                  }
                }}
                onSave={handleBeatPathConnectionSave}
              />
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}