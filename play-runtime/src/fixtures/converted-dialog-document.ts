import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";

export type ConvertedDialogDocumentOptions = {
  nodes?: StoryDocument["beats"][number]["body"];
  exitToBeatId?: string;
  afterText?: string;
  characters?: StoryDocument["libraries"]["characters"];
};

/** Minimal converted story with entry on a lines-only dialog beat and optional plain exit. */
export function createConvertedDialogDocument(
  overrides: ConvertedDialogDocumentOptions = {},
): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const dialogBeatId = "dlg";
  const targetBeatId = overrides.exitToBeatId ?? "after";
  const nodes =
    overrides.nodes ??
    ({
      nodes: [
        { kind: "line", id: "l1", text: "First line." },
        { kind: "line", id: "l2", text: "Second line." },
      ],
    } as const);

  return {
    formatVersion: 1,
    id: "story_dialog",
    title: "Dialog play",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: dialogBeatId },
    acts: [{ id: actId, name: "Act I", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene", entryBeatId: dialogBeatId }],
    beats: [
      {
        id: dialogBeatId,
        sceneId,
        kind: "dialog",
        title: "Conversation",
        body: nodes,
      },
      {
        id: targetBeatId,
        sceneId,
        kind: "narration",
        title: "After dialog",
        body: { text: overrides.afterText ?? "After." },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [
        {
          id: "edge_exit",
          fromBeatId: dialogBeatId,
          toBeatId: targetBeatId,
          kind: "default",
        },
      ],
    },
    libraries: {
      ...emptyStoryLibraries(),
      characters: overrides.characters ?? emptyStoryLibraries().characters,
    },
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}