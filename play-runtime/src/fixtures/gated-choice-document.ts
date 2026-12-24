import { emptyStoryLibraries, type StoryDocument } from "@storytime/schema";

import { createReferenceCrossSceneChoiceDocument } from "./reference-cross-scene-document.js";

/** Choice **A** enabled; **B** gated on `harbor_open === true` (initial false). */
export function createGatedChoiceDocument(storyId = "story_gated"): StoryDocument {
  const base = createReferenceCrossSceneChoiceDocument(storyId, { durationMs: 100 });
  const edgeAId = `${storyId}_edge_a`;
  const edgeBId = `${storyId}_edge_b`;
  const scene2EntryId = `${storyId}_beat_s2_entry`;
  const scene2Id = `${storyId}_scene_2`;

  return {
    ...base,
    entityAttributeDefinitions: {
      story: [],
      act: [],
      beat: [],
      character: [],
      scene: [
        {
          machineName: "visit_count",
          label: "Visit count",
          valueType: "integer",
        },
      ],
    },
    libraries: {
      ...emptyStoryLibraries(),
      flags: [{ key: "harbor_open", initial: false }],
    },
    beats: [
      ...base.beats,
      {
        id: `${storyId}_beat_locked`,
        sceneId: base.entry.sceneId,
        kind: "narration",
        title: "Locked",
        body: { text: "No entry." },
      },
    ].map((beat) =>
      beat.id === scene2EntryId
        ? {
            ...beat,
            onEnter: [
              {
                op: "setAttribute",
                key: `scenes.${scene2Id}.visit_count`,
                value: 1,
              },
            ],
          }
        : beat,
    ),
    edges: {
      ...base.edges,
      beat: base.edges.beat.map((edge) => {
        if (edge.id === edgeBId) {
          return {
            ...edge,
            gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }],
          };
        }
        if (edge.id === edgeAId) {
          return {
            ...edge,
            effects: [{ op: "setFlag", key: "took_alley", value: true }],
          };
        }
        return edge;
      }),
    },
  };
}