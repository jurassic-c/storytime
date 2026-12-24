import {
  liveSetBodySchema,
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  readLiveSetBody,
  type LiveSetListener,
  type ListenerGraph,
} from "./live-set-listeners.js";
import { readBeatListeners, readSceneRules } from "./story-listeners.js";
import type { StoryDocument } from "./story-document.js";

export type LiveSetApplyConversionSummary = {
  sceneRulesCreated: number;
  listenersMoved: number;
  listenersSplit: Array<{
    fromId: string;
    sceneRuleId: string;
    followListenerId: string;
  }>;
  listenersRenamed: Array<{ from: string; to: string }>;
  liveSetsSkippedUnparseable: number;
  liveSetsLeftEmpty: number;
};

export type LiveSetApplyConversionResult = {
  document: StoryDocument;
  summary: LiveSetApplyConversionSummary;
  changed: boolean;
};

export function createEmptyLiveSetApplyConversionSummary(): LiveSetApplyConversionSummary {
  return {
    sceneRulesCreated: 0,
    listenersMoved: 0,
    listenersSplit: [],
    listenersRenamed: [],
    liveSetsSkippedUnparseable: 0,
    liveSetsLeftEmpty: 0,
  };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function liveSetBodyParses(beat: { kind: string; body?: unknown }): boolean {
  if (beat.kind !== "liveSet") {
    return true;
  }
  return liveSetBodySchema.safeParse(beat.body ?? { listeners: [] }).success;
}

function filterGraph(graph: ListenerGraph | undefined, allowedNodeTypes: Set<string>): ListenerGraph {
  const nodes = (graph?.nodes ?? []).filter((node) => allowedNodeTypes.has(node.type));
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = (graph?.edges ?? []).filter(
    (edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target),
  );
  return {
    nodes,
    edges,
    ...(graph?.layout ? { layout: clone(graph.layout) } : {}),
  };
}

/** Follow-path-only graph: strips apply nodes and reconnects the remaining flow (Phase 03c). */
export function stripListenerGraphToFollowPathOnly(
  graph: ListenerGraph | undefined,
): ListenerGraph {
  return subgraphWithReconnect(
    graph,
    new Set(["event", "stateCondition", "followPath"]),
  );
}

function subgraphWithReconnect(
  graph: ListenerGraph | undefined,
  allowedNodeTypes: Set<string>,
): ListenerGraph {
  const nodes = graph?.nodes ?? [];
  const keptNodes = nodes.filter((node) => allowedNodeTypes.has(node.type));
  const keptIds = new Set(keptNodes.map((node) => node.id));
  const removedIds = new Set(
    nodes.filter((node) => !allowedNodeTypes.has(node.type)).map((node) => node.id),
  );
  const edges = graph?.edges ?? [];
  const resultEdges: ListenerGraph["edges"] = [];
  const edgeKeys = new Set<string>();

  const addEdge = (source: string, target: string, id?: string) => {
    if (!keptIds.has(source) || !keptIds.has(target)) {
      return;
    }
    const key = `${source}\0${target}`;
    if (edgeKeys.has(key)) {
      return;
    }
    edgeKeys.add(key);
    resultEdges.push({
      id: id ?? `${source}_to_${target}`,
      source,
      target,
    });
  };

  for (const edge of edges) {
    if (keptIds.has(edge.source) && keptIds.has(edge.target)) {
      addEdge(edge.source, edge.target, edge.id);
    }
  }

  for (const removedId of removedIds) {
    const incoming = edges.filter((edge) => edge.target === removedId);
    const outgoing = edges.filter((edge) => edge.source === removedId);
    for (const inEdge of incoming) {
      for (const outEdge of outgoing) {
        addEdge(inEdge.source, outEdge.target);
      }
    }
  }

  const layout = graph?.layout
    ? Object.fromEntries(
        Object.entries(graph.layout).filter(([key]) => keptIds.has(key)),
      )
    : undefined;

  return {
    nodes: keptNodes,
    edges: resultEdges,
    ...(layout && Object.keys(layout).length > 0 ? { layout } : {}),
  };
}

function rewriteListenerGraphPrefixes(
  listener: LiveSetListener,
  fromPrefix: string,
  toPrefix: string,
): LiveSetListener {
  if (!listener.graph) {
    return { ...listener, id: toPrefix };
  }
  const replaceId = (id: string) =>
    id === fromPrefix || id.startsWith(`${fromPrefix}_`)
      ? id.replace(fromPrefix, toPrefix)
      : id;

  const nodes = listener.graph.nodes.map((node) => ({
    ...node,
    id: replaceId(node.id),
  }));
  const edges = listener.graph.edges.map((edge) => ({
    ...edge,
    id: replaceId(edge.id),
    source: replaceId(edge.source),
    target: replaceId(edge.target),
  }));
  const layout = listener.graph.layout
    ? Object.fromEntries(
        Object.entries(listener.graph.layout).map(([key, value]) => [
          replaceId(key),
          value,
        ]),
      )
    : undefined;

  return {
    ...listener,
    id: toPrefix,
    graph: { nodes, edges, ...(layout ? { layout } : {}) },
  };
}

function sceneListenerIdInUse(
  document: StoryDocument,
  sceneId: string,
  listenerId: string,
  excludingLiveSetListenerId?: string,
  pendingSceneRuleIds: readonly string[] = [],
): boolean {
  const scene = document.scenes.find((item) => item.id === sceneId);
  if (readSceneRules(scene ?? {}).some((rule) => rule.id === listenerId)) {
    return true;
  }
  if (pendingSceneRuleIds.includes(listenerId)) {
    return true;
  }
  for (const beat of document.beats) {
    if (beat.sceneId !== sceneId) {
      continue;
    }
    for (const listener of readBeatListeners(beat)) {
      if (listener.id === listenerId) {
        return true;
      }
    }
    if (!liveSetBodyParses(beat)) {
      continue;
    }
    for (const listener of readLiveSetBody(beat).listeners) {
      if (listener.id === listenerId && listener.id !== excludingLiveSetListenerId) {
        return true;
      }
    }
  }
  return false;
}

function allocateSceneRuleId(
  desiredId: string,
  document: StoryDocument,
  sceneId: string,
  excludingLiveSetListenerId: string,
  pendingSceneRuleIds: string[],
  listenersRenamed: LiveSetApplyConversionSummary["listenersRenamed"],
): string {
  const isTaken = (id: string) =>
    sceneListenerIdInUse(document, sceneId, id, excludingLiveSetListenerId, pendingSceneRuleIds);

  if (!isTaken(desiredId)) {
    return desiredId;
  }
  let candidate = `${desiredId}__migrated`;
  let index = 2;
  while (isTaken(candidate)) {
    candidate = `${desiredId}__migrated_${index}`;
    index += 1;
  }
  listenersRenamed.push({ from: desiredId, to: candidate });
  return candidate;
}

function allocateFollowListenerId(
  originalListenerId: string,
  document: StoryDocument,
  sceneId: string,
  pendingFollowListenerIds: string[],
): string {
  const desired = `${originalListenerId}__follow`;
  const isTaken = (id: string) =>
    pendingFollowListenerIds.includes(id) ||
    sceneListenerIdInUse(document, sceneId, id, undefined, []);

  if (!isTaken(desired)) {
    return desired;
  }
  let candidate = `${originalListenerId}__follow__migrated`;
  let index = 2;
  while (isTaken(candidate)) {
    candidate = `${originalListenerId}__follow__migrated_${index}`;
    index += 1;
  }
  return candidate;
}

function toSceneRuleFromApply(listener: LiveSetListener, sceneRuleId: string): LiveSetListener {
  const followEdgeId = readListenerFollowPathEdgeId(listener);
  if (followEdgeId) {
    const applyOnly = filterGraph(listener.graph, new Set(["event", "stateCondition", "applyEffects"]));
    const base: LiveSetListener = {
      ...clone(listener),
      id: sceneRuleId,
      graph: applyOnly,
    };
    if (sceneRuleId !== listener.id) {
      return rewriteListenerGraphPrefixes(base, listener.id, sceneRuleId);
    }
    return base;
  }
  const moved = clone(listener);
  moved.id = sceneRuleId;
  if (sceneRuleId !== listener.id) {
    return rewriteListenerGraphPrefixes(moved, listener.id, sceneRuleId);
  }
  return moved;
}

function toFollowOnlyListener(listener: LiveSetListener, followListenerId: string): LiveSetListener {
  const followOnly = stripListenerGraphToFollowPathOnly(listener.graph);
  const base: LiveSetListener = {
    ...clone(listener),
    id: followListenerId,
    graph: followOnly,
  };
  return rewriteListenerGraphPrefixes(base, listener.id, followListenerId);
}

function liveSetBeatIdsInSceneOrder(document: StoryDocument, sceneId: string): string[] {
  return document.beats
    .filter((beat) => beat.sceneId === sceneId && beat.kind === "liveSet")
    .map((beat) => beat.id);
}

function convertScene(
  document: StoryDocument,
  sceneId: string,
  summary: LiveSetApplyConversionSummary,
): boolean {
  const sceneIndex = document.scenes.findIndex((scene) => scene.id === sceneId);
  if (sceneIndex < 0) {
    return false;
  }
  const scene = document.scenes[sceneIndex]!;
  const pendingSceneRuleIds: string[] = [];
  const pendingFollowListenerIds: string[] = [];
  const convertedRules: LiveSetListener[] = [];
  const liveSetReplacements = new Map<string, LiveSetListener[]>();
  let sceneChanged = false;

  for (const liveSetBeatId of liveSetBeatIdsInSceneOrder(document, sceneId)) {
    const beatIndex = document.beats.findIndex((beat) => beat.id === liveSetBeatId);
    if (beatIndex < 0) {
      continue;
    }
    const beat = document.beats[beatIndex]!;
    if (!liveSetBodyParses(beat)) {
      summary.liveSetsSkippedUnparseable += 1;
      continue;
    }
    const body = readLiveSetBody(beat);
    const nextListeners: LiveSetListener[] = [];
    let beatChanged = false;

    for (const listener of body.listeners) {
      const applyEffects = readListenerApplyEffects(listener);
      if (applyEffects.length === 0) {
        nextListeners.push(listener);
        continue;
      }

      sceneChanged = true;
      beatChanged = true;
      const followEdgeId = readListenerFollowPathEdgeId(listener);
      const sceneRuleId = allocateSceneRuleId(
        listener.id,
        document,
        sceneId,
        listener.id,
        pendingSceneRuleIds,
        summary.listenersRenamed,
      );
      pendingSceneRuleIds.push(sceneRuleId);
      const sceneRule = toSceneRuleFromApply(listener, sceneRuleId);
      convertedRules.push(sceneRule);
      summary.sceneRulesCreated += 1;

      if (followEdgeId) {
        const followListenerId = allocateFollowListenerId(
          listener.id,
          document,
          sceneId,
          pendingFollowListenerIds,
        );
        pendingFollowListenerIds.push(followListenerId);
        summary.listenersSplit.push({
          fromId: listener.id,
          sceneRuleId,
          followListenerId,
        });
        nextListeners.push(toFollowOnlyListener(listener, followListenerId));
      } else {
        summary.listenersMoved += 1;
      }
    }

    if (beatChanged) {
      liveSetReplacements.set(liveSetBeatId, nextListeners);
      if (nextListeners.length === 0) {
        summary.liveSetsLeftEmpty += 1;
      }
    }
  }

  if (!sceneChanged) {
    return false;
  }

  const nextSceneRules = [...readSceneRules(scene), ...convertedRules];
  document.scenes[sceneIndex] = { ...scene, sceneRules: nextSceneRules };

  for (const [liveSetBeatId, listeners] of liveSetReplacements) {
    const beatIndex = document.beats.findIndex((beat) => beat.id === liveSetBeatId);
    if (beatIndex < 0) {
      continue;
    }
    const beat = document.beats[beatIndex]!;
    const priorBody = beat.body;
    const parsed = liveSetBodySchema.safeParse(priorBody ?? { listeners: [] });
    const preservedBody =
      parsed.success && typeof priorBody === "object" && priorBody !== null
        ? (priorBody as Record<string, unknown>)
        : {};
    document.beats[beatIndex] = {
      ...beat,
      body: { ...preservedBody, listeners },
    };
  }

  return true;
}

export function convertLiveSetApplyToSceneRules(
  document: StoryDocument,
): LiveSetApplyConversionResult {
  const working = clone(document);
  const summary = createEmptyLiveSetApplyConversionSummary();

  let changed = false;
  for (const scene of document.scenes) {
    if (convertScene(working, scene.id, summary)) {
      changed = true;
    }
  }

  if (!changed) {
    const noOpSummary = createEmptyLiveSetApplyConversionSummary();
    if (summary.liveSetsSkippedUnparseable > 0) {
      noOpSummary.liveSetsSkippedUnparseable = summary.liveSetsSkippedUnparseable;
    }
    return { document, summary: noOpSummary, changed: false };
  }

  return { document: working, summary, changed: true };
}