import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/auth/auth-context";
import { parseStoryDocument } from "@storytime/schema";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { getStoryEntrySceneId } from "@/features/story-workspace/story-graph-mutations";
import type {
  HypermediaAction,
  StoryResourceDocument,
  StoryValidationDocument,
} from "@/lib/api-client";
import {
  toWorkspaceSnapshot,
  type WorkspaceSavePhase,
  type WorkspaceSnapshot,
} from "@/state/story-workspace-store";

export type StoryWorkspaceLoadPhase = "loading" | "ready" | "error";

type StoryWorkspaceSessionContextValue = {
  loadedStoryId: string | null;
  setLoadedStoryId: (storyId: string | null) => void;
  loadPhase: StoryWorkspaceLoadPhase;
  setLoadPhase: (phase: StoryWorkspaceLoadPhase) => void;
  storyTitle: string;
  setStoryTitle: (title: string) => void;
  storyVersion: string;
  setStoryVersion: (version: string) => void;
  storyDocument: StoryGraphDocument | null;
  setStoryDocument: React.Dispatch<React.SetStateAction<StoryGraphDocument | null>>;
  selectedSceneId: string | null;
  setSelectedSceneId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedActId: string | null;
  setSelectedActId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedBeatId: string | null;
  setSelectedBeatId: React.Dispatch<React.SetStateAction<string | null>>;
  savedSnapshot: WorkspaceSnapshot | null;
  setSavedSnapshot: React.Dispatch<React.SetStateAction<WorkspaceSnapshot | null>>;
  updateAction: HypermediaAction | null;
  setUpdateAction: React.Dispatch<React.SetStateAction<HypermediaAction | null>>;
  playAction: HypermediaAction | null;
  setPlayAction: React.Dispatch<React.SetStateAction<HypermediaAction | null>>;
  validationDocument: StoryValidationDocument | null;
  setValidationDocument: React.Dispatch<
    React.SetStateAction<StoryValidationDocument | null>
  >;
  savePhase: WorkspaceSavePhase;
  setSavePhase: React.Dispatch<React.SetStateAction<WorkspaceSavePhase>>;
  saveErrorVisible: boolean;
  setSaveErrorVisible: React.Dispatch<React.SetStateAction<boolean>>;
  applyLoadedResource: (resource: StoryResourceDocument) => void;
  resetSession: () => void;
};

const StoryWorkspaceSessionContext =
  createContext<StoryWorkspaceSessionContextValue | null>(null);

function parseWorkspaceDocument(
  resource: StoryResourceDocument,
): { title: string; version: string; document: StoryGraphDocument } {
  const document = parseStoryDocument(
    resource.properties.document,
  ) as StoryGraphDocument;
  return {
    title: resource.properties.title,
    version: resource.properties.version,
    document,
  };
}

const initialSessionState = {
  loadedStoryId: null as string | null,
  loadPhase: "loading" as StoryWorkspaceLoadPhase,
  storyTitle: "Untitled story",
  storyVersion: "1.0.0",
  storyDocument: null as StoryGraphDocument | null,
  selectedSceneId: null as string | null,
  selectedActId: null as string | null,
  selectedBeatId: null as string | null,
  savedSnapshot: null as WorkspaceSnapshot | null,
  updateAction: null as HypermediaAction | null,
  playAction: null as HypermediaAction | null,
  validationDocument: null as StoryValidationDocument | null,
  savePhase: "idle" as WorkspaceSavePhase,
  saveErrorVisible: false,
};

export function StoryWorkspaceSessionProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [loadedStoryId, setLoadedStoryId] = useState<string | null>(
    initialSessionState.loadedStoryId,
  );
  const [loadPhase, setLoadPhase] = useState<StoryWorkspaceLoadPhase>(
    initialSessionState.loadPhase,
  );
  const [storyTitle, setStoryTitle] = useState(initialSessionState.storyTitle);
  const [storyVersion, setStoryVersion] = useState(initialSessionState.storyVersion);
  const [storyDocument, setStoryDocument] = useState<StoryGraphDocument | null>(
    initialSessionState.storyDocument,
  );
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    initialSessionState.selectedSceneId,
  );
  const [selectedActId, setSelectedActId] = useState<string | null>(
    initialSessionState.selectedActId,
  );
  const [selectedBeatId, setSelectedBeatId] = useState<string | null>(
    initialSessionState.selectedBeatId,
  );
  const [savedSnapshot, setSavedSnapshot] = useState<WorkspaceSnapshot | null>(
    initialSessionState.savedSnapshot,
  );
  const [updateAction, setUpdateAction] = useState<HypermediaAction | null>(
    initialSessionState.updateAction,
  );
  const [playAction, setPlayAction] = useState<HypermediaAction | null>(
    initialSessionState.playAction,
  );
  const [validationDocument, setValidationDocument] =
    useState<StoryValidationDocument | null>(initialSessionState.validationDocument);
  const [savePhase, setSavePhase] = useState<WorkspaceSavePhase>(
    initialSessionState.savePhase,
  );
  const [saveErrorVisible, setSaveErrorVisible] = useState(
    initialSessionState.saveErrorVisible,
  );

  const resetSession = useCallback(() => {
    setLoadedStoryId(initialSessionState.loadedStoryId);
    setLoadPhase(initialSessionState.loadPhase);
    setStoryTitle(initialSessionState.storyTitle);
    setStoryVersion(initialSessionState.storyVersion);
    setStoryDocument(initialSessionState.storyDocument);
    setSelectedSceneId(initialSessionState.selectedSceneId);
    setSelectedActId(initialSessionState.selectedActId);
    setSelectedBeatId(initialSessionState.selectedBeatId);
    setSavedSnapshot(initialSessionState.savedSnapshot);
    setUpdateAction(initialSessionState.updateAction);
    setPlayAction(initialSessionState.playAction);
    setValidationDocument(initialSessionState.validationDocument);
    setSavePhase(initialSessionState.savePhase);
    setSaveErrorVisible(initialSessionState.saveErrorVisible);
  }, []);

  const applyLoadedResource = useCallback((resource: StoryResourceDocument) => {
    const parsed = parseWorkspaceDocument(resource);
    setStoryTitle(parsed.title);
    setStoryVersion(parsed.version);
    setStoryDocument(parsed.document);
    setSelectedSceneId(getStoryEntrySceneId(parsed.document));
    setSelectedActId(null);
    setSelectedBeatId(null);
    setSavedSnapshot(toWorkspaceSnapshot(parsed.title, parsed.document));
    setSavePhase("idle");
    setSaveErrorVisible(false);
    window.document.title = `${parsed.title} — Storytime Editor`;
  }, []);

  useEffect(() => {
    if (status === "unsigned") {
      resetSession();
    }
  }, [resetSession, status]);

  const value = useMemo(
    (): StoryWorkspaceSessionContextValue => ({
      loadedStoryId,
      setLoadedStoryId,
      loadPhase,
      setLoadPhase,
      storyTitle,
      setStoryTitle,
      storyVersion,
      setStoryVersion,
      storyDocument,
      setStoryDocument,
      selectedSceneId,
      setSelectedSceneId,
      selectedActId,
      setSelectedActId,
      selectedBeatId,
      setSelectedBeatId,
      savedSnapshot,
      setSavedSnapshot,
      updateAction,
      setUpdateAction,
      playAction,
      setPlayAction,
      validationDocument,
      setValidationDocument,
      savePhase,
      setSavePhase,
      saveErrorVisible,
      setSaveErrorVisible,
      applyLoadedResource,
      resetSession,
    }),
    [
      applyLoadedResource,
      loadPhase,
      loadedStoryId,
      playAction,
      resetSession,
      saveErrorVisible,
      savePhase,
      savedSnapshot,
      selectedSceneId,
      selectedActId,
      selectedBeatId,
      storyDocument,
      storyTitle,
      storyVersion,
      updateAction,
      validationDocument,
    ],
  );

  return (
    <StoryWorkspaceSessionContext.Provider value={value}>
      {children}
    </StoryWorkspaceSessionContext.Provider>
  );
}

export function useStoryWorkspaceSession(): StoryWorkspaceSessionContextValue {
  const context = useContext(StoryWorkspaceSessionContext);
  if (!context) {
    throw new Error(
      "useStoryWorkspaceSession must be used within StoryWorkspaceSessionProvider",
    );
  }
  return context;
}