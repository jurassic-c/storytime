import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { ensureSingleActSceneEdge } from "@/features/story-workspace/story-graph-mutations";
import {
  fetchStory,
  fetchStoryValidation,
  findHypermediaAction,
  findHypermediaLink,
  isStoryForbiddenOrMissingError,
  isStoryUnauthorizedError,
  putUpdateStory,
} from "@/lib/api-client";
import {
  isWorkspaceDirty,
  toWorkspaceSnapshot,
  type WorkspaceSnapshot,
} from "@/state/story-workspace-store";
import { useStoryWorkspaceSession } from "@/state/story-workspace-session";

function withDocumentTitle(
  document: StoryGraphDocument,
  title: string,
): StoryGraphDocument {
  return { ...document, title };
}

export function useStoryWorkspaceResource() {
  const { storyId } = useParams<{ storyId: string }>();
  const navigate = useNavigate();
  const session = useStoryWorkspaceSession();
  const {
    loadedStoryId,
    setLoadedStoryId,
    loadPhase,
    setLoadPhase,
    storyTitle,
    setStoryTitle,
    storyDocument,
    setStoryDocument,
    selectedSceneId,
    setSelectedSceneId,
    selectedActId,
    setSelectedActId,
    selectedBeatId,
    setSelectedBeatId,
    savedSnapshot,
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
  } = session;

  const loadValidation = useCallback(
    async (href: string) => {
      try {
        const document = await fetchStoryValidation(href);
        setValidationDocument(document);
      } catch {
        setValidationDocument(null);
      }
    },
    [setValidationDocument],
  );

  const applyFetchedResource = useCallback(
    (resource: Parameters<typeof applyLoadedResource>[0]) => {
      applyLoadedResource(resource);
      setUpdateAction(findHypermediaAction(resource.actions, "updateStory") ?? null);
      setPlayAction(findHypermediaAction(resource.actions, "play") ?? null);
      const validationHref = findHypermediaLink(resource.links, "validation");
      if (validationHref) {
        void loadValidation(validationHref);
      } else {
        setValidationDocument(null);
      }
    },
    [
      applyLoadedResource,
      loadValidation,
      setPlayAction,
      setUpdateAction,
      setValidationDocument,
    ],
  );

  const ensureStoryLoaded = useCallback(
    async (signal: AbortSignal) => {
      if (!storyId) {
        setLoadPhase("error");
        return;
      }
      if (loadedStoryId === storyId && storyDocument != null) {
        setLoadPhase("ready");
        return;
      }
      setLoadPhase("loading");
      try {
        const resource = await fetchStory(`/api/stories/${storyId}`, { signal });
        if (signal.aborted) {
          return;
        }
        if (resource.properties.id !== storyId) {
          return;
        }
        applyFetchedResource(resource);
        setLoadedStoryId(storyId);
        setLoadPhase("ready");
      } catch (error) {
        if (signal.aborted) {
          return;
        }
        if (isStoryUnauthorizedError(error)) {
          return;
        }
        if (isStoryForbiddenOrMissingError(error)) {
          navigate("/stories", { replace: true, state: { openStoryError: true } });
          return;
        }
        setLoadPhase("error");
      }
    },
    [
      applyFetchedResource,
      loadedStoryId,
      navigate,
      setLoadPhase,
      setLoadedStoryId,
      storyDocument,
      storyId,
    ],
  );

  const ensureStoryLoadedRef = useRef(ensureStoryLoaded);
  ensureStoryLoadedRef.current = ensureStoryLoaded;

  useEffect(() => {
    const controller = new AbortController();
    void ensureStoryLoadedRef.current(controller.signal);
    return () => {
      controller.abort();
    };
  }, [storyId]);

  const draftSnapshot = useMemo((): WorkspaceSnapshot | null => {
    if (!storyDocument) {
      return null;
    }
    return toWorkspaceSnapshot(storyTitle, storyDocument);
  }, [storyDocument, storyTitle]);

  const dirty =
    savedSnapshot != null &&
    draftSnapshot != null &&
    isWorkspaceDirty(savedSnapshot, draftSnapshot);

  const handleTitleChange = useCallback(
    (nextTitle: string) => {
      setStoryTitle(nextTitle);
      setStoryDocument((current) =>
        current ? withDocumentTitle(current, nextTitle) : current,
      );
    },
    [setStoryDocument, setStoryTitle],
  );

  const handleSave = useCallback(async () => {
    if (!updateAction || !storyDocument || savePhase === "saving") {
      return;
    }
    const draftForSave = toWorkspaceSnapshot(storyTitle, storyDocument);
    if (savedSnapshot != null && !isWorkspaceDirty(savedSnapshot, draftForSave)) {
      return;
    }

    setSavePhase("saving");
    setSaveErrorVisible(false);
    try {
      const payloadDocument = ensureSingleActSceneEdge(
        withDocumentTitle(storyDocument, storyTitle),
      );
      const resource = await putUpdateStory(updateAction.href, {
        title: storyTitle,
        document: payloadDocument as Record<string, unknown>,
      });
      applyFetchedResource(resource);
    } catch {
      setSavePhase("error");
      setSaveErrorVisible(true);
    } finally {
      setSavePhase((current) => (current === "saving" ? "idle" : current));
    }
  }, [
    applyFetchedResource,
    savedSnapshot,
    savePhase,
    setSaveErrorVisible,
    setSavePhase,
    storyDocument,
    storyTitle,
    updateAction,
  ]);

  return {
    storyId,
    loadPhase,
    storyTitle,
    storyVersion: session.storyVersion,
    storyDocument,
    setStoryDocument,
    selectedSceneId,
    setSelectedSceneId,
    selectedActId,
    setSelectedActId,
    selectedBeatId,
    setSelectedBeatId,
    savedSnapshot,
    updateAction,
    playAction,
    validationDocument,
    savePhase,
    saveErrorVisible,
    dirty,
    handleTitleChange,
    handleSave,
    ensureStoryLoaded,
  };
}