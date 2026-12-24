import {
  createCompleteLiveSetBeatsMigrationStamp,
  defaultEntityAttributeDefinitions,
  emptyStoryLibraries,
  isLiveSetConverted,
  type StoryDocument,
} from "@storytime/schema";

const DEFAULT_TITLE = "Untitled story";
const DEFAULT_VERSION = "1.0.0";

export type MinimalStoryGraphInput = {
  storyId: string;
  title?: string | null;
  /** ISO timestamp for `authoringMeta.liveSetBeatsMigration.convertedAt` (defaults to epoch for bare factory tests). */
  convertedAt?: string;
  /** When false, omit the Live Set migration stamp (legacy orphan / reaction tests). */
  stampLiveSetMigration?: boolean;
};

/** Snake_case structural ids for acts/scenes/beats (BR-10 / BR-29). */
export function structuralEntityId(storyId: string, suffix: string): string {
  let slug = storyId
    .replace(/-/g, "_")
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .toLowerCase()
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!slug.length || !/^[a-z]/.test(slug)) {
    slug = `s_${slug || "story"}`;
  }
  return `${slug}_${suffix}`;
}

type StoryBeat = StoryDocument["beats"][number];
type StoryScene = StoryDocument["scenes"][number];

/** Hand-built test beats must include `beatListeners`; spread this or use `testStoryBeat`. */
export function testStoryBeat(
  beat: Omit<StoryBeat, "beatListeners"> & {
    beatListeners?: StoryBeat["beatListeners"];
  },
): StoryBeat {
  return { beatListeners: [], ...beat };
}

/** Hand-built test scenes must include required schema fields; spread this or use `testStoryScene`. */
export function testStoryScene(
  scene: Omit<StoryScene, "sceneRules" | "attachedSetIds" | "attachedCharacterIds"> & {
    sceneRules?: StoryScene["sceneRules"];
    attachedSetIds?: StoryScene["attachedSetIds"];
    attachedCharacterIds?: StoryScene["attachedCharacterIds"];
  },
): StoryScene {
  return {
    sceneRules: [],
    attachedSetIds: [],
    attachedCharacterIds: [],
    ...scene,
  };
}

export function createMinimalStoryDocument(
  input: MinimalStoryGraphInput,
): StoryDocument {
  const title =
    input.title != null && input.title.trim().length > 0
      ? input.title.trim()
      : DEFAULT_TITLE;
  const actId = structuralEntityId(input.storyId, "act_1");
  const sceneId = structuralEntityId(input.storyId, "scene_1");
  const beatId = structuralEntityId(input.storyId, "beat_1");
  const actSceneEdgeId = structuralEntityId(input.storyId, "edge_act_scene");
  const sceneBeatEdgeId = structuralEntityId(input.storyId, "edge_scene_beat");

  return {
    formatVersion: 1,
    id: input.storyId,
    title,
    version: DEFAULT_VERSION,
    entry: {
      actId,
      sceneId,
      beatId,
    },
    entityAttributeDefinitions: defaultEntityAttributeDefinitions(),
    acts: [
      {
        id: actId,
        name: "Act 1",
        order: 1,
        identity: { idOverride: false },
      },
    ],
    scenes: [
      {
        id: sceneId,
        name: "Scene entry",
        entryBeatId: beatId,
        attachedSetIds: [],
        attachedCharacterIds: [],
        sceneRules: [],
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "" },
        beatListeners: [],
      },
    ],
    edges: {
      actScene: [
        {
          id: actSceneEdgeId,
          fromActId: actId,
          toSceneId: sceneId,
        },
      ],
      sceneBeat: [
        {
          id: sceneBeatEdgeId,
          fromSceneId: sceneId,
          toBeatId: beatId,
        },
      ],
      beat: [],
    },
    libraries: emptyStoryLibraries(),
    randomEncounterAllowances: [],
    clientHints: {},
    ...(input.stampLiveSetMigration === false
      ? {}
      : {
          authoringMeta: {
            liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
              input.convertedAt ?? new Date(0).toISOString(),
            ),
          },
        }),
  };
}

export function isMinimalStoryLiveSetConverted(
  document: StoryDocument,
): boolean {
  return isLiveSetConverted(document);
}

const PLAY_READY_SET_ID = "play_ready_stage";

export const DEFAULT_NEW_STORY_SET_NAME = "New set";

/** Seeds the default Set library entry and attaches it as active on every scene (new-story create). */
export function withDefaultSetOnAllScenes(document: StoryDocument): StoryDocument {
  const setId = structuralEntityId(document.id, "set_1");
  const set = {
    id: setId,
    name: DEFAULT_NEW_STORY_SET_NAME,
    identity: { idOverride: false },
    locations: [],
  };
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: [set],
    },
    scenes: document.scenes.map((scene) => ({
      ...scene,
      attachedSetIds: [setId],
      activeSetId: setId,
    })),
  };
}

/** Satisfies Phase 01 play-ready set assignment for every scene in test fixtures. */
export function satisfySetPlayReadyForAllScenes(
  document: StoryDocument,
): StoryDocument {
  const set = {
    id: PLAY_READY_SET_ID,
    name: "Play ready stage",
    identity: { idOverride: false },
    locations: [],
  };
  return {
    ...document,
    libraries: {
      ...document.libraries,
      sets: [set],
    },
    scenes: document.scenes.map((scene) => ({
      ...scene,
      attachedSetIds: [PLAY_READY_SET_ID],
      activeSetId: PLAY_READY_SET_ID,
    })),
  };
}