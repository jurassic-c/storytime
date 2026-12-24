import type { StoryDocument } from "./story-document.js";
import {
  rewriteLiveSetListenersInBeat,
  rewriteBeatListenersInDocument,
  rewriteSceneRulesInDocument,
} from "./live-set-rename-refs.js";
import type { LiveSetListener } from "./live-set-listeners.js";
import { rewriteAttributePathKeysInDocument } from "./rewrite-attribute-path-keys.js";

export type EntityIdRenameKind = "act" | "scene" | "beat";

export function renameEntityId(
  document: StoryDocument,
  kind: EntityIdRenameKind,
  oldId: string,
  newId: string,
): StoryDocument {
  if (oldId === newId) {
    return document;
  }
  if (kind === "scene") {
    return renameSceneEntityId(document, oldId, newId);
  }
  if (kind === "beat") {
    return renameBeatEntityId(document, oldId, newId);
  }
  if (kind === "act") {
    return renameActEntityId(document, oldId, newId);
  }
  return document;
}

function renameActEntityId(
  document: StoryDocument,
  oldId: string,
  newId: string,
): StoryDocument {
  if (!document.acts.some((act) => act.id === oldId)) {
    return document;
  }
  if (document.acts.some((act) => act.id === newId)) {
    return document;
  }

  const nextEntry =
    document.entry.actId === oldId
      ? { ...document.entry, actId: newId }
      : document.entry;

  const withStructuralIds: StoryDocument = {
    ...document,
    entry: nextEntry,
    acts: document.acts.map((act) =>
      act.id === oldId ? { ...act, id: newId } : act,
    ),
    edges: {
      ...document.edges,
      actScene: document.edges.actScene.map((edge) =>
        edge.fromActId === oldId ? { ...edge, fromActId: newId } : edge,
      ),
    },
    clientHints: renameActLayoutKeys(document.clientHints, oldId, newId),
  };

  return rewriteActAttributePathsInDocument(withStructuralIds, oldId, newId);
}

function rewriteActAttributePathsInDocument(
  document: StoryDocument,
  oldActId: string,
  newActId: string,
): StoryDocument {
  return rewriteAttributePathKeysInDocument(
    document,
    `acts.${oldActId}`,
    `acts.${newActId}`,
  );
}

function renameActLayoutKeys(
  clientHints: StoryDocument["clientHints"],
  oldId: string,
  newId: string,
): StoryDocument["clientHints"] {
  if (!clientHints || typeof clientHints !== "object") {
    return clientHints;
  }
  const prior = clientHints as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  const actScene = (priorLayout.actScene ?? {}) as Record<string, unknown>;

  const nextActScene = { ...actScene };
  if (oldId in nextActScene) {
    nextActScene[newId] = nextActScene[oldId];
    delete nextActScene[oldId];
  }

  return {
    ...prior,
    editor: {
      ...editor,
      layout: {
        ...priorLayout,
        actScene: nextActScene,
      },
    },
  };
}

function renameBeatEntityId(
  document: StoryDocument,
  oldId: string,
  newId: string,
): StoryDocument {
  if (!document.beats.some((beat) => beat.id === oldId)) {
    return document;
  }
  if (document.beats.some((beat) => beat.id === newId)) {
    return document;
  }

  const nextEntry =
    document.entry.beatId === oldId
      ? { ...document.entry, beatId: newId }
      : document.entry;

  const withStructuralIds: StoryDocument = {
    ...document,
    entry: nextEntry,
    beats: document.beats.map((beat) =>
      beat.id === oldId ? { ...beat, id: newId } : beat,
    ),
    scenes: document.scenes.map((scene) =>
      scene.entryBeatId === oldId ? { ...scene, entryBeatId: newId } : scene,
    ),
    edges: {
      actScene: document.edges.actScene,
      sceneBeat: document.edges.sceneBeat.map((edge) =>
        edge.toBeatId === oldId ? { ...edge, toBeatId: newId } : edge,
      ),
      beat: document.edges.beat.map((edge) => ({
        ...edge,
        fromBeatId: edge.fromBeatId === oldId ? newId : edge.fromBeatId,
        toBeatId: edge.toBeatId === oldId ? newId : edge.toBeatId,
      })),
    },
    clientHints: renameBeatLayoutKeys(document.clientHints, oldId, newId),
  };

  const rewriteBeatScopedListenerFilters = (listener: LiveSetListener): LiveSetListener => {
    const when = listener.when;
    if (!when) {
      return listener;
    }
    let nextWhen = when;
    let changed = false;
    if (when.beatId === oldId) {
      nextWhen = { ...nextWhen, beatId: newId };
      changed = true;
    }
    if (when.timerBeatId === oldId) {
      nextWhen = { ...nextWhen, timerBeatId: newId };
      changed = true;
    }
    if (!changed) {
      return listener;
    }
    return { ...listener, when: nextWhen };
  };

  const withListenerFilters: StoryDocument = {
    ...withStructuralIds,
    beats: withStructuralIds.beats.map((beat) =>
      rewriteLiveSetListenersInBeat(beat, rewriteBeatScopedListenerFilters),
    ),
  };

  const withSceneRuleFilters = rewriteSceneRulesInDocument(
    withListenerFilters,
    rewriteBeatScopedListenerFilters,
  );

  const withBeatListenerFilters = rewriteBeatListenersInDocument(
    withSceneRuleFilters,
    rewriteBeatScopedListenerFilters,
  );

  return rewriteBeatAttributePathsInDocument(withBeatListenerFilters, oldId, newId);
}

function rewriteBeatAttributePathsInDocument(
  document: StoryDocument,
  oldBeatId: string,
  newBeatId: string,
): StoryDocument {
  return rewriteAttributePathKeysInDocument(
    document,
    `beats.${oldBeatId}`,
    `beats.${newBeatId}`,
  );
}

function renameBeatLayoutKeys(
  clientHints: StoryDocument["clientHints"],
  oldId: string,
  newId: string,
): StoryDocument["clientHints"] {
  if (!clientHints || typeof clientHints !== "object") {
    return clientHints;
  }
  const prior = clientHints as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  const beatLayouts = (priorLayout.beat ?? {}) as Record<
    string,
    Record<string, unknown>
  >;

  const nextBeatLayouts: Record<string, Record<string, unknown>> = {};
  for (const [sceneId, sceneLayout] of Object.entries(beatLayouts)) {
    const nextSceneLayout = { ...sceneLayout };
    if (oldId in nextSceneLayout) {
      nextSceneLayout[newId] = nextSceneLayout[oldId];
      delete nextSceneLayout[oldId];
    }
    nextBeatLayouts[sceneId] = nextSceneLayout;
  }

  return {
    ...prior,
    editor: {
      ...editor,
      layout: {
        ...priorLayout,
        beat: nextBeatLayouts,
      },
    },
  };
}

function renameSceneEntityId(
  document: StoryDocument,
  oldId: string,
  newId: string,
): StoryDocument {
  if (!document.scenes.some((scene) => scene.id === oldId)) {
    return document;
  }
  if (document.scenes.some((scene) => scene.id === newId)) {
    return document;
  }

  const nextEntry =
    document.entry.sceneId === oldId
      ? { ...document.entry, sceneId: newId }
      : document.entry;

  const withStructuralIds = {
    ...document,
    entry: nextEntry,
    scenes: document.scenes.map((scene) =>
      scene.id === oldId ? { ...scene, id: newId } : scene,
    ),
    beats: document.beats.map((beat) =>
      beat.sceneId === oldId ? { ...beat, sceneId: newId } : beat,
    ),
    edges: {
      actScene: document.edges.actScene.map((edge) =>
        edge.toSceneId === oldId ? { ...edge, toSceneId: newId } : edge,
      ),
      sceneBeat: document.edges.sceneBeat.map((edge) =>
        edge.fromSceneId === oldId ? { ...edge, fromSceneId: newId } : edge,
      ),
      beat: document.edges.beat,
    },
    clientHints: renameSceneLayoutKeys(document.clientHints, oldId, newId),
  };

  return rewriteSceneAttributePathsInDocument(withStructuralIds, oldId, newId);
}

function rewriteSceneAttributePathsInDocument(
  document: StoryDocument,
  oldSceneId: string,
  newSceneId: string,
): StoryDocument {
  return rewriteAttributePathKeysInDocument(
    document,
    `scenes.${oldSceneId}`,
    `scenes.${newSceneId}`,
  );
}

function renameSceneLayoutKeys(
  clientHints: StoryDocument["clientHints"],
  oldId: string,
  newId: string,
): StoryDocument["clientHints"] {
  if (!clientHints || typeof clientHints !== "object") {
    return clientHints;
  }
  const prior = clientHints as Record<string, unknown>;
  const editor = (prior.editor ?? {}) as Record<string, unknown>;
  const priorLayout = (editor.layout ?? {}) as Record<string, unknown>;
  const actScene = (priorLayout.actScene ?? {}) as Record<string, unknown>;
  const beatLayouts = (priorLayout.beat ?? {}) as Record<string, unknown>;

  const nextActScene = { ...actScene };
  if (oldId in nextActScene) {
    nextActScene[newId] = nextActScene[oldId];
    delete nextActScene[oldId];
  }

  const nextBeatLayouts = { ...beatLayouts };
  if (oldId in nextBeatLayouts) {
    nextBeatLayouts[newId] = nextBeatLayouts[oldId];
    delete nextBeatLayouts[oldId];
  }

  return {
    ...prior,
    editor: {
      ...editor,
      layout: {
        ...priorLayout,
        actScene: nextActScene,
        beat: nextBeatLayouts,
      },
    },
  };
}