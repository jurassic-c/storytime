import type { StoryEffect } from "@storytime/schema";

export type TimerAttachment = {
  id: string;
  kind: "timer";
  durationMs: number;
  anchor?: "body";
  emits?: "timer.completed";
};

export type StoryReactionDo =
  | { op: "startTimer"; attachmentId: string }
  | { op: "followEdge"; edgeId: string }
  | { op: "revealContinue" }
  | { op: "enterSet"; characterId: string; setId: string }
  | { op: "leaveSet"; characterId: string; setId: string }
  | { op: "moveCharacterToLocation"; characterId: string; setId: string; locationId: string };

export type StoryAuthoringMeta = {
  liveSetBeatsMigration?: {
    convertedAt: string;
    status: "complete" | "needs_author" | "legacy_pacing";
    summary: {
      moveBeatsCreated: number;
      timerBeatsCreated: number;
      liveSetsCreated: number;
      reactionsMapped: number;
      skipped: number;
    };
    leftovers: Array<{
      code: string;
      message: string;
      beatId?: string;
      listenerId?: string;
    }>;
  };
};

export type StoryReaction = {
  on: string;
  when?: {
    attachmentId?: string;
    characterId?: string;
    setId?: string;
    locationId?: string;
  };
  do: StoryReactionDo[];
};

export type StoryLocationRecord = {
  id: string;
  name?: string;
  title?: string;
  identity?: { idOverride?: boolean };
  attributeValues?: Record<string, string | number | boolean>;
};

export type StorySetRecord = {
  id: string;
  name?: string;
  title?: string;
  identity?: { idOverride?: boolean };
  locations?: StoryLocationRecord[];
};

export type StoryCharacterRecord = {
  id: string;
  name?: string;
  title?: string;
  identity?: { idOverride?: boolean };
  attributeValues?: Record<string, string | number | boolean>;
};

export type StoryGraphDocument = {
  formatVersion: 1;
  id: string;
  title: string;
  version: string;
  entry: { actId: string; sceneId: string; beatId: string };
  entityAttributeDefinitions?: {
    story: unknown[];
    act: unknown[];
    scene: unknown[];
    beat: unknown[];
    character: unknown[];
    location: unknown[];
  };
  storyAttributeValues?: Record<string, string | number | boolean>;
  acts: Array<{
    id: string;
    name?: string;
    title?: string;
    summary?: string;
    order?: number;
    identity?: { idOverride?: boolean };
    attributeValues?: Record<string, string | number | boolean>;
  }>;
  scenes: Array<{
    id: string;
    name?: string;
    title?: string;
    entryBeatId: string;
    locationId?: string;
    isHub?: boolean;
    attachedSetIds?: string[];
    activeSetId?: string | null;
    attachedCharacterIds?: string[];
    characterSetPlayStart?: Record<
      string,
      Record<string, { present: boolean; locationId?: string | null }>
    >;
    identity?: { idOverride?: boolean };
    attributeValues?: Record<string, string | number | boolean>;
  }>;
  beats: Array<{
    id: string;
    sceneId: string;
    kind: string;
    name?: string;
    title?: string;
    body?: unknown;
    reactions?: StoryReaction[];
    onEnter?: StoryEffect[];
    identity?: { idOverride?: boolean };
    attributeValues?: Record<string, string | number | boolean>;
  }>;
  edges: {
    actScene: Array<{ id: string; fromActId: string; toSceneId: string }>;
    sceneBeat: Array<{ id: string; fromSceneId: string; toBeatId: string }>;
    beat: Array<{
      id: string;
      fromBeatId: string;
      toBeatId?: string;
      kind?: string;
      label?: string;
      gates?: import("@storytime/schema").GateExpression[];
      effects?: import("@storytime/schema").StoryEffect[];
      isElse?: true;
    }>;
  };
  libraries: {
    characters?: StoryCharacterRecord[];
    attributes: unknown[];
    objects: unknown[];
    plotElements: unknown[];
    locations: unknown[];
    sets?: StorySetRecord[];
    flags: unknown[];
    assets: unknown[];
  };
  randomEncounterAllowances: unknown[];
  clientHints?: Record<string, unknown>;
  authoringMeta?: StoryAuthoringMeta;
};

export function createTestMinimalStoryDocument(storyId = "story-1"): StoryGraphDocument {
  const actId = `${storyId}_act_1`;
  const sceneId = `${storyId}_scene_1`;
  const beatId = `${storyId}_beat_1`;
  return {
    formatVersion: 1,
    id: storyId,
    title: "Untitled story",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [],
      beat: [],
      character: [],
      location: [],
    },
    acts: [{ id: actId, name: "Act 1", title: "Act 1", order: 1 }],
    scenes: [
      {
        id: sceneId,
        name: "Scene entry",
        title: "Scene entry",
        entryBeatId: beatId,
        attachedSetIds: [],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        name: "Entry beat",
        title: "Entry beat",
        body: { text: "" },
        identity: { idOverride: false },
      },
    ],
    edges: {
      actScene: [
        {
          id: `${storyId}_edge_act_scene`,
          fromActId: actId,
          toSceneId: sceneId,
        },
      ],
      sceneBeat: [
        {
          id: `${storyId}_edge_scene_beat`,
          fromSceneId: sceneId,
          toBeatId: beatId,
        },
      ],
      beat: [],
    },
    libraries: {
      characters: [],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      sets: [],
      flags: [],
      assets: [],
    },
    randomEncounterAllowances: [],
    clientHints: {},
  };
}