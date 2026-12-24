import { emptyStoryLibraries, type StoryDocument } from "@storytime/schema";

/** Minimal persisted document mirroring API default story graph shape. */
export function createReferenceEntryDocument(
  storyId = "story_ref",
): StoryDocument {
  const actId = `${storyId}_act_1`;
  const sceneId = `${storyId}_scene_1`;
  const beatId = `${storyId}_beat_1`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Moonlit Crossing",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    acts: [{ id: actId, title: "Act I", order: 1 }],
    scenes: [{ id: sceneId, title: "Scene entry", entryBeatId: beatId }],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "The bridge is watched tonight." },
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_edge_act`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [
        { id: `${storyId}_edge_scene`, fromSceneId: sceneId, toBeatId: beatId },
      ],
      beat: [],
    },
    libraries: emptyStoryLibraries(),
    randomEncounterAllowances: [],
  };
}