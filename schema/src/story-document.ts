import { z } from "zod";

import {
  attributeValuesSchema,
  entityAttributeDefinitionsSchema,
  entityIdentitySchema,
  normalizeStoryDocumentForPersist,
  normalizeStoryDocumentInput,
} from "./entity-attributes.js";
import { liveSetListenerSchema } from "./live-set-listeners.js";
import { migrateLiveSetBeatsOnLoad } from "./live-set-beats-migration.js";

export const storyEntrySchema = z.object({
  actId: z.string(),
  sceneId: z.string(),
  beatId: z.string(),
});

export const storyActSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().optional(),
  summary: z.string().optional(),
  order: z.number().optional(),
  identity: entityIdentitySchema.optional(),
  attributeValues: attributeValuesSchema.optional(),
});

export const storyLocationSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().optional(),
  identity: entityIdentitySchema.optional(),
  attributeValues: attributeValuesSchema.optional(),
});

export type StoryLocation = z.infer<typeof storyLocationSchema>;

export const storySetSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().optional(),
  identity: entityIdentitySchema.optional(),
  locations: z.array(storyLocationSchema).default([]),
});

export type StorySet = z.infer<typeof storySetSchema>;

export const storyCharacterSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    title: z.string().optional(),
    identity: entityIdentitySchema.optional(),
    attributeValues: attributeValuesSchema.optional(),
  })
  .passthrough();

export type StoryCharacter = z.infer<typeof storyCharacterSchema>;

export const characterSetPlayStartEntrySchema = z.object({
  present: z.boolean(),
  locationId: z.string().nullable().optional(),
});

export const characterSetPlayStartSchema = z
  .record(z.string(), z.record(z.string(), characterSetPlayStartEntrySchema))
  .optional();

export type CharacterSetPlayStartEntry = z.infer<
  typeof characterSetPlayStartEntrySchema
>;
export type CharacterSetPlayStart = z.infer<typeof characterSetPlayStartSchema>;

export const storySceneSchema = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().optional(),
  entryBeatId: z.string(),
  locationId: z.string().optional(),
  isHub: z.boolean().optional(),
  attachedSetIds: z.array(z.string()).default([]),
  activeSetId: z.string().optional().nullable(),
  attachedCharacterIds: z.array(z.string()).default([]),
  characterSetPlayStart: characterSetPlayStartSchema,
  identity: entityIdentitySchema.optional(),
  attributeValues: attributeValuesSchema.optional(),
  sceneRules: z.array(liveSetListenerSchema).default([]),
});

export const timerAttachmentSchema = z.object({
  id: z.string(),
  kind: z.literal("timer"),
  durationMs: z.number().int().positive(),
  anchor: z.literal("body").optional(),
  emits: z.literal("timer.completed").optional(),
});

export type TimerAttachment = z.infer<typeof timerAttachmentSchema>;

export const storyAttachmentSchema = timerAttachmentSchema;

export const reactionWhenSchema = z.object({
  attachmentId: z.string().optional(),
  characterId: z.string().optional(),
  setId: z.string().optional(),
  locationId: z.string().optional(),
});

export const startTimerActionSchema = z.object({
  op: z.literal("startTimer"),
  attachmentId: z.string(),
});

export const followEdgeActionSchema = z.object({
  op: z.literal("followEdge"),
  edgeId: z.string(),
});

export const revealContinueActionSchema = z.object({
  op: z.literal("revealContinue"),
});

export const enterSetActionSchema = z.object({
  op: z.literal("enterSet"),
  characterId: z.string(),
  setId: z.string(),
});

export const leaveSetActionSchema = z.object({
  op: z.literal("leaveSet"),
  characterId: z.string(),
  setId: z.string(),
});

export const moveCharacterToLocationActionSchema = z.object({
  op: z.literal("moveCharacterToLocation"),
  characterId: z.string(),
  setId: z.string(),
  locationId: z.string(),
});

export const reactionDoActionSchema = z.discriminatedUnion("op", [
  startTimerActionSchema,
  followEdgeActionSchema,
  revealContinueActionSchema,
  enterSetActionSchema,
  leaveSetActionSchema,
  moveCharacterToLocationActionSchema,
]);

export const storyReactionSchema = z.object({
  on: z.string(),
  when: reactionWhenSchema.optional(),
  do: z.array(reactionDoActionSchema).min(1),
});

export type StoryReaction = z.infer<typeof storyReactionSchema>;

export const narrationBodySchema = z.object({
  text: z.string(),
  showContinue: z.boolean().optional(),
  attachments: z.array(storyAttachmentSchema).optional(),
});

export const changeActiveSetBodySchema = z.object({
  setId: z.string(),
  characterLocationOverrides: z.record(z.string(), z.string().nullable()).optional(),
});

export type ChangeActiveSetBody = z.infer<typeof changeActiveSetBodySchema>;

export type GateExpression = {
  op: string;
  source?: "flag" | "attribute";
  key?: string;
  value?: unknown;
  objectId?: string;
  gates?: GateExpression[];
  gate?: GateExpression;
};

export type StoryEffect = {
  op: string;
  key?: string;
  value?: unknown;
  objectId?: string;
  quantity?: number;
  delta?: number;
};

const gateExpressionSchema: z.ZodType<GateExpression> = z.lazy(() =>
  z.discriminatedUnion("op", [
    z.object({
      op: z.literal("eq"),
      source: z.enum(["flag", "attribute"]),
      key: z.string(),
      value: z.unknown(),
    }),
    z.object({
      op: z.literal("gt"),
      key: z.string(),
      value: z.number(),
    }),
    z.object({
      op: z.literal("hasObject"),
      objectId: z.string(),
    }),
    z.object({
      op: z.literal("and"),
      gates: z.array(gateExpressionSchema).min(1),
    }),
    z.object({
      op: z.literal("or"),
      gates: z.array(gateExpressionSchema).min(1),
    }),
    z.object({
      op: z.literal("not"),
      gate: gateExpressionSchema,
    }),
  ]),
);

const storyEffectSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("setFlag"),
    key: z.string(),
    value: z.unknown(),
  }),
  z.object({
    op: z.literal("setAttribute"),
    key: z.string(),
    value: z.unknown(),
  }),
  z.object({
    op: z.literal("increment"),
    key: z.string(),
    delta: z.number().finite().optional(),
  }),
  z.object({
    op: z.literal("decrement"),
    key: z.string(),
    delta: z.number().finite().optional(),
  }),
  z.object({
    op: z.literal("toggle"),
    key: z.string(),
  }),
  z.object({
    op: z.literal("addObject"),
    objectId: z.string(),
    quantity: z.number().int().positive().optional(),
  }),
]);

export const storyBeatSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  kind: z.string(),
  name: z.string().optional(),
  title: z.string().optional(),
  body: z.unknown().optional(),
  reactions: z.array(storyReactionSchema).optional(),
  enterGates: z.array(gateExpressionSchema).optional(),
  onEnter: z.array(storyEffectSchema).optional(),
  beatListeners: z.array(liveSetListenerSchema).default([]),
  identity: entityIdentitySchema.optional(),
  attributeValues: attributeValuesSchema.optional(),
});

export const actSceneEdgeSchema = z.object({
  id: z.string(),
  fromActId: z.string(),
  toSceneId: z.string(),
});

export const sceneBeatEdgeSchema = z.object({
  id: z.string(),
  fromSceneId: z.string(),
  toBeatId: z.string(),
});

export const beatEdgeSchema = z.object({
  id: z.string(),
  fromBeatId: z.string(),
  toBeatId: z.string().optional(),
  kind: z.string().optional(),
  label: z.string().optional(),
  gates: z.array(gateExpressionSchema).optional(),
  effects: z.array(storyEffectSchema).optional(),
  isElse: z.literal(true).optional(),
});

export const storyLibrariesSchema = z.object({
  characters: z.array(storyCharacterSchema).default([]),
  attributes: z.array(z.unknown()),
  objects: z.array(z.unknown()),
  plotElements: z.array(z.unknown()),
  locations: z.array(z.unknown()),
  sets: z.array(storySetSchema).default([]),
  flags: z.array(z.unknown()),
  assets: z.array(z.unknown()),
});

const liveSetBeatsMigrationSummarySchema = z.object({
  moveBeatsCreated: z.number().int().nonnegative(),
  timerBeatsCreated: z.number().int().nonnegative(),
  liveSetsCreated: z.number().int().nonnegative(),
  reactionsMapped: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
});

const liveSetBeatsMigrationSchema = z.object({
  convertedAt: z.string(),
  status: z.enum(["complete", "needs_author", "legacy_pacing"]),
  summary: liveSetBeatsMigrationSummarySchema,
  leftovers: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      beatId: z.string().optional(),
      listenerId: z.string().optional(),
    }),
  ),
});

export const authoringMetaSchema = z
  .object({
    liveSetBeatsMigration: liveSetBeatsMigrationSchema.optional(),
  })
  .passthrough();

export const storyDocumentSchema = z.object({
  formatVersion: z.literal(1),
  id: z.string(),
  title: z.string(),
  version: z.string(),
  entry: storyEntrySchema,
  acts: z.array(storyActSchema),
  scenes: z.array(storySceneSchema),
  beats: z.array(storyBeatSchema),
  edges: z.object({
    actScene: z.array(actSceneEdgeSchema),
    sceneBeat: z.array(sceneBeatEdgeSchema),
    beat: z.array(beatEdgeSchema),
  }),
  libraries: storyLibrariesSchema,
  entityAttributeDefinitions: entityAttributeDefinitionsSchema.default({
    story: [],
    act: [],
    scene: [],
    beat: [],
    character: [],
    location: [],
  }),
  storyAttributeValues: attributeValuesSchema.optional(),
  randomEncounterAllowances: z.array(z.unknown()).default([]),
  clientHints: z.record(z.unknown()).optional(),
  authoringMeta: authoringMetaSchema.optional(),
});

export type StoryDocument = z.infer<typeof storyDocumentSchema>;

export function parseStoryDocumentWithoutMigration(raw: unknown): StoryDocument {
  const normalized = normalizeStoryDocumentInput(raw);
  return storyDocumentSchema.parse(normalized);
}

/** Deterministic stand-in when a caller has no stored timestamp (no ambient clock). */
export const UNSTAMPED_CONVERTED_AT = "1970-01-01T00:00:00.000Z";

/**
 * Parses and lazily migrates. `convertedAt` must be a stable value (e.g. the row's
 * `updatedAt`) so repeated reads of the same stored document are identical.
 */
export function parseStoryDocument(
  raw: unknown,
  convertedAt: string = UNSTAMPED_CONVERTED_AT,
): StoryDocument {
  return migrateLiveSetBeatsOnLoad(parseStoryDocumentWithoutMigration(raw), convertedAt);
}

export function safeParseStoryDocument(
  raw: unknown,
): z.SafeParseReturnType<unknown, StoryDocument> {
  try {
    const data = parseStoryDocument(raw);
    return { success: true, data };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { success: false, error };
    }
    throw error;
  }
}

export {
  normalizeStoryDocumentForPersist,
  normalizeStoryDocumentInput,
} from "./entity-attributes.js";

export const updateStoryRequestSchema = z.object({
  title: z.string().optional(),
  /** Parsed at the HTTP/use-case boundary via `parseStoryDocument` (title→name migration). */
  document: z.unknown(),
});

export type UpdateStoryRequest = z.infer<typeof updateStoryRequestSchema>;

export const emptyStoryLibraries = (): StoryDocument["libraries"] => ({
  characters: [],
  attributes: [],
  objects: [],
  plotElements: [],
  locations: [],
  sets: [],
  flags: [],
  assets: [],
});