import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";
import { StoryPlayerModal } from "@/features/story-player/story-player-modal";
import { StoryWorkspaceHeader } from "@/features/story-player/story-workspace-header";
import { sceneDisplayName } from "@/features/story-workspace/entity-display-name";
import { SceneRulesShell } from "@/features/story-workspace/scene-rules/scene-rules-shell";
import {
  resolveValidationSceneRulesFocus,
  type ValidationSceneRulesFocus,
} from "@/features/story-workspace/validation-issue-focus";
import {
  ValidationDrawer,
  type ValidationIssueView,
} from "@/features/story-workspace/validation-drawer";
import { buildSceneBeatGraphPath } from "@/features/story-workspace/workspace-navigation";
import { useStoryWorkspaceResource } from "@/hooks/use-story-workspace-resource";
import { displayIdentity } from "@/lib/api-client";
import {
  SAVE_FAILURE_COPY,
  canInvokeWorkspaceSave,
  workspaceStatusLabel,
  workspaceStatusLabelCompact,
} from "@/state/story-workspace-store";
import { useMobileViewport } from "@/hooks/use-mobile-viewport";
import { StorySettingsPanel } from "@/features/story-workspace/story-settings-panel";

export function StorySceneRulesPage() {
  const { sceneId } = useParams<{ storyId: string; sceneId: string }>();
  const navigate = useNavigate();
  const isMobile = useMobileViewport();
  const { me, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playOpen, setPlayOpen] = useState(false);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  // Set by the beat workspace validation drawer when it routes here for a scene-rule issue.
  const routedFocus = (location.state as { validationSceneRulesFocus?: ValidationSceneRulesFocus } | null)
    ?.validationSceneRulesFocus;
  const [validationFocusListenerId, setValidationFocusListenerId] = useState<string | null>(
    routedFocus && routedFocus.sceneId === sceneId ? routedFocus.listenerId : null,
  );

  const {
    storyId,
    loadPhase,
    storyTitle,
    storyVersion,
    storyDocument,
    setStoryDocument,
    handleTitleChange,
    updateAction,
    playAction,
    validationDocument,
    savePhase,
    saveErrorVisible,
    dirty,
    handleSave,
  } = useStoryWorkspaceResource();

  const activeSceneId = sceneId ?? "";
  const scene =
    storyDocument?.scenes.find((item) => item.id === activeSceneId) ?? null;
  const sceneMissing = loadPhase === "ready" && storyDocument != null && scene == null;

  const sceneTitle = scene ? sceneDisplayName(scene) : "Scene";
  const sceneGraphPath =
    storyId && activeSceneId
      ? buildSceneBeatGraphPath(storyId, activeSceneId)
      : "/stories";

  const validationErrors = (validationDocument?.properties.errors ??
    []) as ValidationIssueView[];
  const validationWarnings = (validationDocument?.properties.warnings ??
    []) as ValidationIssueView[];

  useEffect(() => {
    if (sceneMissing) {
      return;
    }
    window.document.title = `Scene rules — ${sceneTitle} — Storytime Editor`;
  }, [sceneMissing, sceneTitle]);

  const handleValidationIssue = useCallback(
    (issue: ValidationIssueView) => {
      if (!storyId || !activeSceneId) {
        return;
      }
      const sceneRulesFocus = resolveValidationSceneRulesFocus(issue);
      if (sceneRulesFocus && sceneRulesFocus.sceneId === activeSceneId) {
        setValidationFocusListenerId(sceneRulesFocus.listenerId);
        return;
      }
      if (issue.path?.includes("/sceneRules/")) {
        return;
      }
      navigate(buildSceneBeatGraphPath(storyId, activeSceneId));
    },
    [activeSceneId, navigate, storyId],
  );

  const saveStatusLabel = (isMobile ? workspaceStatusLabelCompact : workspaceStatusLabel)({
    dirty,
    savePhase,
  });
  const identity = me ? displayIdentity(me.properties) : "";
  const validationErrorCount = validationErrors.length;
  const showSaveControl = updateAction != null;
  const saveEnabled = canInvokeWorkspaceSave({
    dirty,
    savePhase,
    hasUpdateAction: updateAction != null,
    playOpen,
  });

  return (
    <div className="flex h-dvh flex-col bg-background">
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
            <span className="truncate font-medium text-foreground">
              Scene rules · {sceneTitle}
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
        identityTitle={me?.properties.email ?? ""}
        signingOut={signingOut}
        onOpenSettings={() => setSettingsOpen(true)}
        onSave={() => {
          void handleSave();
        }}
        onPlayClick={() => setPlayOpen(true)}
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
          {SAVE_FAILURE_COPY}
        </div>
      ) : null}

      {loadPhase === "loading" ? <AuthProcessingView title="Opening your story…" /> : null}

      {loadPhase === "ready" && storyDocument && settingsOpen ? (
        <StorySettingsPanel
          storyId={storyId ?? ""}
          title={storyTitle}
          version={storyVersion}
          document={storyDocument}
          onTitleChange={handleTitleChange}
          onDocumentChange={setStoryDocument}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {loadPhase === "ready" && storyDocument && scene && !sceneMissing && !settingsOpen ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b px-4 py-3">
            <Link to={sceneGraphPath} className="text-sm font-medium text-primary hover:underline">
              ← Back to scene graph
            </Link>
          </div>
          <SceneRulesShell
            document={storyDocument}
            sceneId={activeSceneId}
            onDocumentChange={setStoryDocument}
            validationFocusListenerId={validationFocusListenerId}
          />
        </div>
      ) : null}

      {sceneMissing ? (
        <div className="p-6">
          <p className="text-sm text-destructive">This scene could not be found.</p>
          <Button type="button" className="mt-4 min-h-11" asChild>
            <Link to={sceneGraphPath}>Back to scene graph</Link>
          </Button>
        </div>
      ) : null}

      <ValidationDrawer
        errors={validationErrors}
        warnings={validationWarnings}
        onIssueActivate={handleValidationIssue}
      />
    </div>
  );
}