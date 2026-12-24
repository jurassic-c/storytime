import { storyDocumentSchema, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  satisfySetPlayReadyForAllScenes,
  structuralEntityId,
  testStoryBeat,
} from "./minimal-story-graph-factory.js";
import {
  listOrphanNarrationPaths,
  pruneOrphanNarrationPaths,
} from "./orphan-narration-paths.js";
import { storyValidationService } from "./story-validation-service.js";

function documentWithTimerAndStartReaction(options: {
  includeCompletionReaction?: boolean;
  startOn?: "beat.entered" | "scene.start";
}): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story-timer" });
  const beatId = base.entry.beatId;
  const sceneId = base.entry.sceneId;
  const attachmentId = "att_timer_1";
  const choiceId = "story-timer_choice_1";
  const pathId = "path_to_choice";

  const beats = [
    {
      id: beatId,
      sceneId,
      kind: "narration",
      title: "Bridge watch",
      body: {
        text: "Wait.",
        attachments: [
          {
            id: attachmentId,
            kind: "timer",
            durationMs: 3000,
            anchor: "body",
            emits: "timer.completed",
          },
        ],
      },
      reactions: [
        {
          on: options.startOn ?? "beat.entered",
          do: [{ op: "startTimer" as const, attachmentId }],
        },
        ...(options.includeCompletionReaction
          ? [
              {
                on: "timer.completed" as const,
                when: { attachmentId },
                do: [{ op: "followEdge" as const, edgeId: pathId }],
              },
            ]
          : []),
      ],
    },
    {
      id: choiceId,
      sceneId,
      kind: "choice",
      title: "Next path",
      body: {},
    },
  ];

  return storyDocumentSchema.parse({
    ...base,
    beats,
    edges: {
      ...base.edges,
      beat: [
        {
          id: pathId,
          fromBeatId: beatId,
          toBeatId: choiceId,
          kind: "default",
        },
      ],
    },
  });
}

describe("storyValidationService", () => {
  it("reports ORPHAN_TIMER_COMPLETION when timer has no completion reaction on the beat", () => {
    const document = documentWithTimerAndStartReaction({
      includeCompletionReaction: false,
    });

    const result = storyValidationService.validate(document);

    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ORPHAN_TIMER_COMPLETION",
          attachmentId: "att_timer_1",
          beatId: document.entry.beatId,
        }),
      ]),
    );
  });

  it("accepts beat.entered and scene.start for startTimer reactions", () => {
    for (const startOn of ["beat.entered", "scene.start"] as const) {
      const document = documentWithTimerAndStartReaction({
        includeCompletionReaction: true,
        startOn,
      });

      const result = storyValidationService.validate(document);

      expect(result.warnings.find((w) => w.code === "ORPHAN_TIMER_COMPLETION")).toBeUndefined();
      expect(result.warnings.find((w) => w.code === "TIMER_NEVER_STARTED")).toBeUndefined();
    }
  });

  it("does not report MISSING_PATH_TARGET for a stray choice path from a non-option beat", () => {
    const base = createMinimalStoryDocument({ storyId: "story-stray-choice-edge" });
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    const document = {
      ...base,
      edges: {
        ...base.edges,
        beat: [
          {
            id: "stray_choice",
            fromBeatId: narrationId,
            kind: "choice",
            label: "Orphan",
          },
        ],
      },
    } as StoryDocument;

    const result = storyValidationService.validate(document);

    expect(
      result.errors.filter((issue) => issue.code === "MISSING_PATH_TARGET"),
    ).toEqual([]);
  });

  it("reports MISSING_PATH_TARGET when a choice path has no Goes to beat", () => {
    const base = createMinimalStoryDocument({ storyId: "story-missing-target" });
    const sceneId = base.entry.sceneId;
    const choiceId = "choice-missing";
    const document = {
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: choiceId,
          sceneId,
          kind: "choice",
          title: "Fork",
          body: {},
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "path_a",
            fromBeatId: choiceId,
            kind: "choice",
            label: "A",
          },
        ],
      },
    } as StoryDocument;

    const result = storyValidationService.validate(document);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "MISSING_PATH_TARGET",
          edgeId: "path_a",
        }),
      ]),
    );
  });

  it("reports DANGLING_PATH_TARGET when a path points at a missing beat", () => {
    const base = createMinimalStoryDocument({ storyId: "story-dangling" });
    const sceneId = base.entry.sceneId;
    const choiceId = "choice-dangle";
    const document = {
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: choiceId,
          sceneId,
          kind: "choice",
          title: "Fork",
          body: {},
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "path_b",
            fromBeatId: choiceId,
            toBeatId: "beat_that_does_not_exist",
            kind: "choice",
            label: "B",
          },
        ],
      },
    } as StoryDocument;

    const result = storyValidationService.validate(document);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "DANGLING_PATH_TARGET",
          edgeId: "path_b",
        }),
      ]),
    );
  });

  it("reports UNKNOWN_FOLLOW_EDGE and INVALID_FOLLOW_EDGE for bad reaction targets", () => {
    const base = createMinimalStoryDocument({ storyId: "story-follow" });
    const beatId = base.entry.beatId;
    const sceneId = base.entry.sceneId;
    const otherBeatId = "other_beat";
    const validPathId = "path_valid";
    const document = storyDocumentSchema.parse({
      ...base,
      beats: [
        {
          id: beatId,
          sceneId,
          kind: "narration",
          title: "Narration",
          body: { text: "" },
          reactions: [
            {
              on: "beat.entered",
              do: [{ op: "followEdge" as const, edgeId: "missing_path" }],
            },
            {
              on: "timer.completed",
              when: { attachmentId: "att_1" },
              do: [{ op: "followEdge" as const, edgeId: validPathId }],
            },
          ],
        },
        {
          id: otherBeatId,
          sceneId,
          kind: "narration",
          title: "Other",
          body: { text: "" },
        },
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: validPathId,
            fromBeatId: otherBeatId,
            toBeatId: beatId,
            kind: "default",
          },
        ],
      },
    });

    const result = storyValidationService.validate(document);

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "UNKNOWN_FOLLOW_EDGE", beatId }),
        expect.objectContaining({ code: "INVALID_FOLLOW_EDGE", beatId, edgeId: validPathId }),
      ]),
    );
  });

  it("reports TIMER_NEVER_STARTED when no reaction starts the timer story-wide", () => {
    const base = createMinimalStoryDocument({ storyId: "story-never" });
    const beatId = base.entry.beatId;
    const document = {
      ...base,
      beats: [
        testStoryBeat({
          id: beatId,
          sceneId: base.entry.sceneId,
          kind: "narration",
          title: "Lonely timer",
          body: {
            text: "",
            attachments: [
              {
                id: "att_lonely",
                kind: "timer",
                durationMs: 1000,
              },
            ],
          },
          reactions: [],
        }),
      ],
    } as StoryDocument;

    const result = storyValidationService.validate(document);

    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "TIMER_NEVER_STARTED",
          attachmentId: "att_lonely",
        }),
      ]),
    );
  });

  it("reports ORPHAN_NARRATION_PATH for unreferenced narration non-choice paths", () => {
    const base = createMinimalStoryDocument({ storyId: "story_orphan_warn" });
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    const targetId = structuralEntityId("story_orphan_warn", "beat_2");
    const orphanPathId = "path_orphan_warn";
    const referencedPathId = "path_referenced_warn";
    const document = satisfySetPlayReadyForAllScenes({
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: targetId,
          sceneId,
          kind: "narration",
          title: "Next",
          body: { text: "next" },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: referencedPathId,
            fromBeatId: narrationId,
            toBeatId: targetId,
            kind: "default",
          },
          {
            id: orphanPathId,
            fromBeatId: narrationId,
            toBeatId: targetId,
          },
        ],
      },
    });
    document.beats[0] = {
      ...document.beats[0]!,
      reactions: [
        {
          on: "beat.entered",
          do: [{ op: "followEdge" as const, edgeId: referencedPathId }],
        },
      ],
    };

    const result = storyValidationService.validate(document);

    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "ORPHAN_NARRATION_PATH",
          edgeId: orphanPathId,
          beatId: narrationId,
        }),
      ]),
    );
    expect(result.errors.some((issue) => issue.code === "ORPHAN_NARRATION_PATH")).toBe(false);
  });

  it("emits no ORPHAN_NARRATION_PATH warnings after prune", () => {
    const base = createMinimalStoryDocument({
      storyId: "story_orphan_pruned",
      stampLiveSetMigration: false,
    });
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    const targetId = structuralEntityId("story_orphan_pruned", "beat_2");
    const document = {
      ...base,
      beats: [
        ...base.beats,
        testStoryBeat({
          id: targetId,
          sceneId,
          kind: "narration",
          title: "Next",
          body: { text: "next" },
        }),
      ],
      edges: {
        ...base.edges,
        beat: [
          {
            id: "path_orphan_only",
            fromBeatId: narrationId,
            toBeatId: targetId,
          },
        ],
      },
    };

    expect(listOrphanNarrationPaths(document)).toHaveLength(1);
    const pruned = pruneOrphanNarrationPaths(document);
    const result = storyValidationService.validate(pruned.document);

    expect(
      result.warnings.find((warning) => warning.code === "ORPHAN_NARRATION_PATH"),
    ).toBeUndefined();
  });

  it("warns when a scene entry beat has empty narration text", () => {
    const base = createMinimalStoryDocument({ storyId: "story-empty-entry" });
    const document: StoryDocument = {
      ...base,
      beats: base.beats.map((beat) =>
        beat.id === base.entry.beatId
          ? { ...beat, body: { text: "" } }
          : beat,
      ),
    };

    const result = storyValidationService.validate(document);

    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "EMPTY_ENTRY_BEAT_NARRATION",
          beatId: base.entry.beatId,
        }),
      ]),
    );
  });
});