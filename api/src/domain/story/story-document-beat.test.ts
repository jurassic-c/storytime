import { narrationBodySchema, storyDocumentSchema } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

describe("story-document beat graph", () => {
  it("round-trips narration and choice beats with in-scene beat paths and layout", () => {
    const base = createMinimalStoryDocument({ storyId: "story-beat" });
    const narrationId = base.entry.beatId;
    const choiceId = "story-beat_choice_1";
    const targetA = "story-beat_beat_a";
    const targetB = "story-beat_beat_b";
    const sceneId = base.entry.sceneId;

    const document = storyDocumentSchema.parse({
      ...base,
      beats: [
        ...base.beats,
        {
          id: choiceId,
          sceneId,
          kind: "choice",
          title: "Next path",
          body: {},
        },
        {
          id: targetA,
          sceneId,
          kind: "narration",
          title: "Path A",
          body: { text: "Outcome A" },
        },
        {
          id: targetB,
          sceneId,
          kind: "narration",
          title: "Path B",
          body: { text: "Outcome B" },
        },
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "path_narration_choice",
            fromBeatId: narrationId,
            toBeatId: choiceId,
            kind: "default",
            label: "default",
          },
          {
            id: "path_choice_a",
            fromBeatId: choiceId,
            toBeatId: targetA,
            kind: "choice",
            label: "A",
          },
          {
            id: "path_choice_b",
            fromBeatId: choiceId,
            toBeatId: targetB,
            kind: "choice",
            label: "B",
          },
        ],
      },
      clientHints: {
        editor: {
          layout: {
            beat: {
              [sceneId]: {
                [narrationId]: { x: 80, y: 200 },
                [choiceId]: { x: 320, y: 200 },
              },
            },
          },
        },
      },
    });

    const narrationBody = narrationBodySchema.parse(
      document.beats.find((b) => b.id === narrationId)?.body,
    );
    narrationBody.text = "The bridge is watched tonight.";

    const roundTrip = storyDocumentSchema.parse(
      JSON.parse(
        JSON.stringify({
          ...document,
          beats: document.beats.map((beat) =>
            beat.id === narrationId
              ? { ...beat, body: narrationBody }
              : beat,
          ),
        }),
      ),
    );

    expect(roundTrip.beats.find((b) => b.id === choiceId)?.kind).toBe("choice");
    expect(roundTrip.edges.beat).toHaveLength(3);
    expect(roundTrip.edges.beat.find((p) => p.label === "A")?.toBeatId).toBe(targetA);
    expect(roundTrip.edges.beat.find((p) => p.label === "B")?.toBeatId).toBe(targetB);
    const beatLayout = (
      roundTrip.clientHints as {
        editor?: { layout?: { beat?: Record<string, Record<string, { x: number; y: number }>> } };
      }
    )?.editor?.layout?.beat?.[sceneId];
    expect(beatLayout?.[choiceId]).toEqual({ x: 320, y: 200 });
  });

  it("round-trips timer attachment and beat.entered startTimer reaction", () => {
    const base = createMinimalStoryDocument({ storyId: "story-timer-rt" });
    const beatId = base.entry.beatId;
    const attachmentId = "att_timer_1";

    const document = storyDocumentSchema.parse({
      ...base,
      beats: [
        {
          ...base.beats[0],
          body: {
            text: "Wait.",
            attachments: [
              {
                id: attachmentId,
                kind: "timer",
                durationMs: 2500,
              },
            ],
          },
          reactions: [
            {
              on: "beat.entered",
              do: [{ op: "startTimer", attachmentId }],
            },
          ],
        },
      ],
    });

    expect(document.beats.find((beat) => beat.id === beatId)?.reactions?.[0]?.on).toBe(
      "beat.entered",
    );
  });
});