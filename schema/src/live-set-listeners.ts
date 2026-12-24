import { z } from "zod";

import type { StoryEffect } from "./story-document.js";

const listenerStateEqSchema = z.object({
  op: z.literal("eq"),
  source: z.enum(["flag", "attribute"]),
  key: z.string(),
  value: z.unknown(),
});

export type ListenerStateCondition =
  | z.infer<typeof listenerStateEqSchema>
  | { op: "not"; gate: z.infer<typeof listenerStateEqSchema> }
  | { op: "and"; gates: ListenerStateCondition[] };

export const listenerStateConditionSchema: z.ZodType<ListenerStateCondition> = z.lazy(
  () =>
    z.union([
      listenerStateEqSchema,
      z.object({ op: z.literal("not"), gate: listenerStateEqSchema }),
      z.object({
        op: z.literal("and"),
        gates: z.array(listenerStateConditionSchema).min(1),
      }),
    ]),
);

export const listenerGraphNodeSchema = z
  .object({
    id: z.string(),
    type: z.enum(["event", "stateCondition", "followPath", "applyEffects"]),
    edgeId: z.string().optional(),
    condition: z.unknown().optional(),
    effects: z.array(z.unknown()).optional(),
  })
  .passthrough();

export type ListenerGraphNode = z.infer<typeof listenerGraphNodeSchema>;

export const listenerGraphSchema = z.object({
  nodes: z.array(listenerGraphNodeSchema).default([]),
  edges: z
    .array(z.object({ id: z.string(), source: z.string(), target: z.string() }))
    .default([]),
  layout: z.record(z.string(), z.object({ x: z.number(), y: z.number() })).optional(),
});

export type ListenerGraph = z.infer<typeof listenerGraphSchema>;

export const listenerPayloadWhenSchema = z.object({
  characterId: z.string().optional(),
  setId: z.string().optional(),
  locationId: z.string().optional(),
  timerBeatId: z.string().optional(),
  beatId: z.string().optional(),
});

export type ListenerPayloadWhen = z.infer<typeof listenerPayloadWhenSchema>;

/** Minimal persisted listener shape; expanded in later phases. */
export const liveSetListenerSchema = z
  .object({
    id: z.string(),
    on: z.string().optional(),
    when: listenerPayloadWhenSchema.optional(),
    stateCondition: listenerStateConditionSchema.optional(),
    graph: listenerGraphSchema.optional(),
  })
  .passthrough();

export type LiveSetListener = z.infer<typeof liveSetListenerSchema>;

export const liveSetBodySchema = z.object({
  listeners: z.array(liveSetListenerSchema).default([]),
});

export type LiveSetBody = z.infer<typeof liveSetBodySchema>;

export function readLiveSetBody(beat: {
  kind: string;
  body?: unknown;
}): LiveSetBody {
  if (beat.kind !== "liveSet") {
    return { listeners: [] };
  }
  const parsed = liveSetBodySchema.safeParse(beat.body ?? { listeners: [] });
  if (!parsed.success) {
    return { listeners: [] };
  }
  return parsed.data;
}

export function liveSetListenerCount(beat: {
  kind: string;
  body?: unknown;
}): number {
  return readLiveSetBody(beat).listeners.length;
}

export function readListenerFollowPathEdgeId(listener: LiveSetListener): string | null {
  const nodes = listener.graph?.nodes ?? [];
  const followNode = nodes.find(
    (node) => node.type === "followPath" && typeof node.edgeId === "string",
  );
  const edgeId = followNode?.edgeId?.trim();
  return edgeId ? edgeId : null;
}

export function readListenerStateCondition(
  listener: LiveSetListener,
): ListenerStateCondition | null {
  const fromListener = listenerStateConditionSchema.safeParse(listener.stateCondition);
  if (fromListener.success) {
    return fromListener.data;
  }
  const node = listener.graph?.nodes?.find((item) => item.type === "stateCondition");
  const fromNode = listenerStateConditionSchema.safeParse(node?.condition);
  if (fromNode.success) {
    return fromNode.data;
  }
  return null;
}

export function readListenerApplyEffects(listener: LiveSetListener): StoryEffect[] {
  const nodes = listener.graph?.nodes ?? [];
  const applyNode = nodes.find((node) => node.type === "applyEffects");
  if (!applyNode || !Array.isArray(applyNode.effects)) {
    return [];
  }
  return applyNode.effects.filter(
    (effect): effect is StoryEffect =>
      effect != null && typeof effect === "object" && typeof (effect as StoryEffect).op === "string",
  );
}

export type LiveSetListenerMatchContext = {
  attachmentId?: string;
  timerBeatId?: string;
  beatId?: string;
  payload?: {
    character?: string;
    set?: string;
    location?: string;
  };
};

export function matchesLiveSetListenerEvent(
  listener: LiveSetListener,
  event: string,
  context?: LiveSetListenerMatchContext,
): boolean {
  if (!listener.on || listener.on !== event) {
    return false;
  }

  const when = listener.when ?? {};

  if (event === "timer.completed") {
    if (when.timerBeatId != null && when.timerBeatId !== context?.timerBeatId) {
      return false;
    }
    if (context?.attachmentId != null && when.timerBeatId == null) {
      return false;
    }
  }

  if (event === "beat.entered" || event === "beat.ended") {
    if (when.beatId != null && when.beatId !== context?.beatId) {
      return false;
    }
  }

  const payload = context?.payload;
  if (when.characterId != null && payload?.character !== when.characterId) {
    return false;
  }
  if (when.setId != null && payload?.set !== when.setId) {
    return false;
  }
  if (when.locationId != null && payload?.location !== when.locationId) {
    return false;
  }

  return true;
}

function formatListenerStateConditionHint(
  condition: ListenerStateCondition,
): string {
  const formatRow = (
    row: z.infer<typeof listenerStateEqSchema>,
    negated: boolean,
  ): string => {
    const pathLabel = row.source === "flag" ? "story flag" : "attribute";
    const opLabel = negated ? "not equals" : "equals";
    return `${pathLabel} ${row.key} ${opLabel} ${String(row.value)}`;
  };

  if (condition.op === "and") {
    return condition.gates
      .map((gate) => {
        if (gate.op === "not") {
          return formatRow(gate.gate, true);
        }
        if (gate.op === "eq") {
          return formatRow(gate, false);
        }
        return "";
      })
      .filter(Boolean)
      .join(" · ");
  }
  if (condition.op === "not") {
    return formatRow(condition.gate, true);
  }
  return formatRow(condition, false);
}

export function listenerStateConditionSummary(
  listener: LiveSetListener,
): string | null {
  const condition = readListenerStateCondition(listener);
  if (!condition) {
    return null;
  }
  return formatListenerStateConditionHint(condition);
}

export function createListenerFromHearableEvent(input: {
  listenerId: string;
  liveSetBeatId: string;
  eventCode: string;
  filterBeatId?: string;
}): LiveSetListener {
  const eventNodeId = `${input.listenerId}_event`;
  const graph: ListenerGraph = {
    nodes: [{ id: eventNodeId, type: "event" }],
    edges: [],
  };

  if (input.eventCode === "beat.entered") {
    return {
      id: input.listenerId,
      on: "beat.entered",
      when: { beatId: input.filterBeatId ?? input.liveSetBeatId },
      graph,
    };
  }

  if (input.eventCode === "beat.ended") {
    const beatId = input.filterBeatId ?? input.liveSetBeatId;
    return {
      id: input.listenerId,
      on: "beat.ended",
      when: { beatId },
      graph,
    };
  }

  return {
    id: input.listenerId,
    on: input.eventCode,
    when: {},
    graph,
  };
}

export function createDefaultBeatEnteredListener(input: {
  listenerId: string;
  liveSetBeatId: string;
  followEdgeId?: string;
}): LiveSetListener {
  const nodes: ListenerGraphNode[] = [
    { id: `${input.listenerId}_event`, type: "event" },
  ];
  const edges: ListenerGraph["edges"] = [];
  if (input.followEdgeId) {
    const followNodeId = `${input.listenerId}_follow`;
    nodes.push({
      id: followNodeId,
      type: "followPath",
      edgeId: input.followEdgeId,
    });
    edges.push({
      id: `${input.listenerId}_edge_evt_follow`,
      source: nodes[0]!.id,
      target: followNodeId,
    });
  }

  return {
    id: input.listenerId,
    on: "beat.entered",
    when: { beatId: input.liveSetBeatId },
    graph: { nodes, edges },
  };
}