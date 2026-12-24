import { emptyStoryLibraries, type StoryDocument } from "@storytime/schema";

import { createReferenceTimerToChoiceDocument } from "./reference-timer-choice-document.js";

/** Timer → choice beat with options **A** / **B** to Scene 2 / Scene 3 entry beats. */
export function createReferenceCrossSceneChoiceDocument(
  storyId = "story_cross",
  options: { durationMs?: number; includeRevealContinue?: boolean } = {},
): StoryDocument {
  const durationMs = options.durationMs ?? 500;
  const base = createReferenceTimerToChoiceDocument(storyId, { durationMs });
  const actId = `${storyId}_act_1`;
  const scene1Id = `${storyId}_scene_1`;
  const scene2Id = `${storyId}_scene_2`;
  const scene3Id = `${storyId}_scene_3`;
  const choiceBeatId = `${storyId}_beat_choice`;
  const scene2EntryId = `${storyId}_beat_s2_entry`;
  const scene3EntryId = `${storyId}_beat_s3_entry`;
  const edgeAId = `${storyId}_edge_a`;
  const edgeBId = `${storyId}_edge_b`;

  const entryBeat = base.beats.find((beat) => beat.id === base.entry.beatId);
  if (!entryBeat?.reactions) {
    throw new Error("fixture: entry beat reactions missing");
  }

  const timerReaction = entryBeat.reactions.find((r) => r.on === "timer.completed");
  if (!timerReaction) {
    throw new Error("fixture: timer.completed reaction missing");
  }

  if (options.includeRevealContinue) {
    timerReaction.do = [
      { op: "revealContinue" },
      ...timerReaction.do.filter((action) => action.op === "followEdge"),
    ];
  }

  return {
    ...base,
    scenes: [
      base.scenes[0]!,
      {
        id: scene2Id,
        title: "Scene 2",
        entryBeatId: scene2EntryId,
      },
      {
        id: scene3Id,
        title: "Scene 3",
        entryBeatId: scene3EntryId,
      },
    ],
    beats: [
      ...base.beats,
      {
        id: scene2EntryId,
        sceneId: scene2Id,
        kind: "narration",
        title: "Scene 2 entry",
        body: { text: "You took the alley." },
      },
      {
        id: scene3EntryId,
        sceneId: scene3Id,
        kind: "narration",
        title: "Scene 3 entry",
        body: { text: "You followed the harbor road." },
      },
    ],
    edges: {
      actScene: [
        ...base.edges.actScene,
        { id: `${storyId}_edge_act_s2`, fromActId: actId, toSceneId: scene2Id },
        { id: `${storyId}_edge_act_s3`, fromActId: actId, toSceneId: scene3Id },
      ],
      sceneBeat: [
        ...base.edges.sceneBeat,
        { id: `${storyId}_edge_sb2`, fromSceneId: scene2Id, toBeatId: scene2EntryId },
        { id: `${storyId}_edge_sb3`, fromSceneId: scene3Id, toBeatId: scene3EntryId },
      ],
      beat: [
        ...base.edges.beat,
        {
          id: edgeAId,
          fromBeatId: choiceBeatId,
          toBeatId: scene2EntryId,
          kind: "choice",
          label: "A",
        },
        {
          id: edgeBId,
          fromBeatId: choiceBeatId,
          toBeatId: scene3EntryId,
          kind: "choice",
          label: "B",
        },
      ],
    },
    libraries: emptyStoryLibraries(),
    randomEncounterAllowances: [],
  };
}