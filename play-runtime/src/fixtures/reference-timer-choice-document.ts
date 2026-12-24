import {
  emptyStoryLibraries,
  type StoryDocument,
  type TimerAttachment,
} from "@storytime/schema";

export type ReferenceTimerFixtureOptions = {
  durationMs?: number;
  /** Use scene.start instead of beat.entered to start the timer */
  startOnSceneStart?: boolean;
  /** When set, adds a second timer started on the same lifecycle event */
  secondTimerDurationMs?: number;
};

/** Entry narration → timer → followEdge → in-scene choice beat (options not rendered in Phase 03). */
export function createReferenceTimerToChoiceDocument(
  storyId = "story_timer",
  options: ReferenceTimerFixtureOptions = {},
): StoryDocument {
  const durationMs = options.durationMs ?? 42_000;
  const actId = `${storyId}_act_1`;
  const sceneId = `${storyId}_scene_1`;
  const entryBeatId = `${storyId}_beat_entry`;
  const choiceBeatId = `${storyId}_beat_choice`;
  const attachmentId = `${storyId}_att_timer`;
  const pathEdgeId = `${storyId}_edge_to_choice`;
  const startEvent = options.startOnSceneStart ? "scene.start" : "beat.entered";

  const attachments: TimerAttachment[] = [
    {
      id: attachmentId,
      kind: "timer",
      durationMs,
      emits: "timer.completed",
    },
  ];

  const startDo: { op: "startTimer"; attachmentId: string }[] = [
    { op: "startTimer", attachmentId },
  ];

  if (options.secondTimerDurationMs != null) {
    const secondId = `${storyId}_att_timer_2`;
    attachments.push({
      id: secondId,
      kind: "timer",
      durationMs: options.secondTimerDurationMs,
      emits: "timer.completed",
    });
    startDo.push({ op: "startTimer", attachmentId: secondId });
  }

  return {
    formatVersion: 1,
    id: storyId,
    title: "Moonlit Crossing",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act I", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene 1 — Watch",
        entryBeatId,
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Bridge watch",
        body: {
          text: "The bridge is watched tonight.",
          attachments,
        },
        reactions: [
          {
            on: startEvent,
            do: startDo,
          },
          {
            on: "timer.completed",
            when: { attachmentId },
            do: [{ op: "followEdge", edgeId: pathEdgeId }],
          },
        ],
      },
      {
        id: choiceBeatId,
        sceneId,
        kind: "choice",
        title: "Choice beat",
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_edge_act`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_edge_scene`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [
        {
          id: pathEdgeId,
          fromBeatId: entryBeatId,
          toBeatId: choiceBeatId,
        },
      ],
    },
    libraries: emptyStoryLibraries(),
    randomEncounterAllowances: [],
  };
}