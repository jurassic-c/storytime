import {
  listenerStateConditionSchema,
  readLiveSetBody,
  readListenerStateCondition,
  type ListenerStateCondition,
  type LiveSetListener,
} from "./live-set-listeners.js";
import {
  rewriteBeatListenersInDocument,
  rewriteSceneRulesInDocument,
} from "./live-set-rename-refs.js";
import type { GateExpression, StoryDocument, StoryEffect } from "./story-document.js";

type RewriteKey = (key: string | undefined) => string | undefined;

function mapListenerStateCondition(
  condition: ListenerStateCondition,
  rewriteKey: RewriteKey,
): ListenerStateCondition {
  if (condition.op === "eq") {
    if (condition.source === "attribute") {
      const key = rewriteKey(condition.key);
      return key === condition.key ? condition : { ...condition, key: key ?? condition.key };
    }
    return condition;
  }
  if (condition.op === "not") {
    const gate = condition.gate;
    if (gate.source === "attribute") {
      const key = rewriteKey(gate.key);
      if (key === gate.key) {
        return condition;
      }
      return { ...condition, gate: { ...gate, key: key ?? gate.key } };
    }
    return condition;
  }
  const gates = condition.gates.map((gate) => mapListenerStateCondition(gate, rewriteKey));
  if (gates.every((gate, index) => gate === condition.gates[index])) {
    return condition;
  }
  return { ...condition, gates };
}

function rewriteApplyEffectsNodeEffects(
  effects: unknown[],
  rewriteKey: RewriteKey,
): unknown[] {
  let changed = false;
  const next = effects.map((entry) => {
    if (
      entry == null ||
      typeof entry !== "object" ||
      typeof (entry as StoryEffect).op !== "string"
    ) {
      return entry;
    }
    const effect = entry as StoryEffect;
    if (
      effect.op === "setAttribute" ||
      effect.op === "increment" ||
      effect.op === "decrement" ||
      effect.op === "toggle"
    ) {
      const key = rewriteKey(effect.key);
      if (key !== effect.key) {
        changed = true;
        return { ...effect, key: key ?? effect.key };
      }
    }
    return effect;
  });
  return changed ? next : effects;
}

function rewriteListener(
  listener: LiveSetListener,
  rewriteKey: RewriteKey,
): LiveSetListener {
  let next: LiveSetListener = listener;
  const condition = readListenerStateCondition(listener);
  if (condition) {
    const mapped = mapListenerStateCondition(condition, rewriteKey);
    if (mapped !== condition) {
      next = { ...next, stateCondition: mapped };
    }
  }
  const nodes = listener.graph?.nodes;
  if (!nodes?.length) {
    return next;
  }
  let nodesChanged = false;
  const nextNodes = nodes.map((node) => {
    if (node.type === "stateCondition" && node.condition != null) {
      const parsed = listenerStateConditionSchema.safeParse(node.condition);
      if (!parsed.success) {
        return node;
      }
      const mapped = mapListenerStateCondition(parsed.data, rewriteKey);
      if (mapped !== parsed.data) {
        nodesChanged = true;
        return { ...node, condition: mapped };
      }
      return node;
    }
    if (node.type === "applyEffects" && Array.isArray(node.effects)) {
      const mapped = rewriteApplyEffectsNodeEffects(node.effects, rewriteKey);
      if (mapped !== node.effects) {
        nodesChanged = true;
        return { ...node, effects: mapped };
      }
    }
    return node;
  });
  if (!nodesChanged) {
    return next;
  }
  return {
    ...next,
    graph: {
      nodes: nextNodes,
      edges: listener.graph?.edges ?? [],
      layout: listener.graph?.layout,
    },
  };
}

function rewriteListenerGraphsInDocument(
  document: StoryDocument,
  rewriteKey: RewriteKey,
): StoryDocument {
  const withBeatListeners = rewriteBeatListenersInDocument(document, (listener) =>
    rewriteListener(listener, rewriteKey),
  );
  const withSceneRules = rewriteSceneRulesInDocument(withBeatListeners, (listener) =>
    rewriteListener(listener, rewriteKey),
  );
  let documentChanged = withSceneRules !== withBeatListeners || withBeatListeners !== document;
  const beats = withSceneRules.beats.map((beat) => {
    if (beat.kind !== "liveSet") {
      return beat;
    }
    const body = readLiveSetBody(beat);
    if (body.listeners.length === 0) {
      return beat;
    }
    let beatChanged = false;
    const nextListeners = body.listeners.map((listener) => {
      const rewritten = rewriteListener(listener, rewriteKey);
      if (rewritten !== listener) {
        beatChanged = true;
      }
      return rewritten;
    });
    if (!beatChanged) {
      return beat;
    }
    documentChanged = true;
    return { ...beat, body: { ...body, listeners: nextListeners } };
  });
  if (!documentChanged) {
    return withSceneRules;
  }
  return { ...withSceneRules, beats };
}

function mapEffects(
  effects: StoryEffect[] | undefined,
  rewriteKey: RewriteKey,
): StoryEffect[] {
  const list = effects ?? [];
  let changed = false;
  const next = list.map((effect) => {
    if (
      effect.op === "setAttribute" ||
      effect.op === "increment" ||
      effect.op === "decrement" ||
      effect.op === "toggle"
    ) {
      const key = rewriteKey(effect.key);
      if (key !== effect.key) {
        changed = true;
        return { ...effect, key: key ?? effect.key };
      }
    }
    return effect;
  });
  return changed ? next : list;
}

/** Rewrites gate/effect attribute path keys matching oldPrefix → newPrefix (act/scene/beat/character renames). */
export function rewriteAttributePathKeysInDocument(
  document: StoryDocument,
  oldPrefix: string,
  newPrefix: string,
): StoryDocument {
  const rewriteKey: RewriteKey = (key) => {
    if (!key) {
      return key;
    }
    if (key === oldPrefix || key.startsWith(`${oldPrefix}.`)) {
      return `${newPrefix}${key.slice(oldPrefix.length)}`;
    }
    return key;
  };

  const mapGate = (gate: GateExpression): GateExpression => {
    switch (gate.op) {
      case "eq":
        return gate.source === "attribute"
          ? { ...gate, key: rewriteKey(gate.key) ?? gate.key }
          : gate;
      case "gt":
        return { ...gate, key: rewriteKey(gate.key) ?? gate.key };
      case "and":
      case "or":
        return { ...gate, gates: (gate.gates ?? []).map(mapGate) };
      case "not":
        return gate.gate ? { ...gate, gate: mapGate(gate.gate) } : gate;
      default:
        return gate;
    }
  };

  type BeatRow = StoryDocument["beats"][number];
  type BeatEdgeRow = StoryDocument["edges"]["beat"][number];

  const withBeatsAndEdges: StoryDocument = {
    ...document,
    beats: document.beats.map((beat) => {
      const mappedOnEnter = mapEffects(beat.onEnter, rewriteKey);
      const next: BeatRow = {
        ...beat,
        enterGates: beat.enterGates?.map(mapGate),
        onEnter:
          mappedOnEnter === beat.onEnter ? beat.onEnter : (mappedOnEnter as BeatRow["onEnter"]),
      };
      return next;
    }),
    edges: {
      ...document.edges,
      beat: document.edges.beat.map((edge) => {
        const mappedEffects = mapEffects(edge.effects, rewriteKey);
        const next: BeatEdgeRow = {
          ...edge,
          gates: edge.gates?.map(mapGate),
          effects:
            mappedEffects === edge.effects
              ? edge.effects
              : (mappedEffects as BeatEdgeRow["effects"]),
        };
        return next;
      }),
    },
  };

  return rewriteListenerGraphsInDocument(withBeatsAndEdges, rewriteKey);
}