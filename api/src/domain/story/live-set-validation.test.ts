import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument, testStoryBeat } from "./minimal-story-graph-factory.js";
import {
  validateEmptyLiveSetBeats,
  validateLiveSetListeners,
  validateMoveCharacterBeats,
  validateTimerBeats,
} from "./live-set-validation.js";
import { isStoryPlayReady } from "./story-play-ready.js";
import { storyValidationService } from "./story-validation-service.js";

function baseDoc() {
  const document = createMinimalStoryDocument({ storyId: "story_move_val" });
  const beat = document.beats.find((item) => item.id === document.entry.beatId)!;
  beat.kind = "moveCharacter";
  beat.body = { steps: [] };
  document.authoringMeta = {
    liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
      "2026-01-01T00:00:00.000Z",
    ),
  };
  return document;
}

describe("validateEmptyLiveSetBeats", () => {
  it("warns EMPTY_LIVE_SET when a Live Set has no listeners", () => {
    const document = createMinimalStoryDocument({ storyId: "story_empty_ls" });
    document.beats.push(
      testStoryBeat({
        id: "hub",
        sceneId: document.entry.sceneId,
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [] },
      }),
    );
    document.authoringMeta = {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    };
    const issues = validateEmptyLiveSetBeats(document);
    expect(issues).toEqual([
      expect.objectContaining({ code: "EMPTY_LIVE_SET", beatId: "hub" }),
    ]);
  });
});

describe("validateMoveCharacterBeats", () => {
  it("reports INCOMPLETE_MOVE_BODY for unstamped stories with leftover reactions", () => {
    const doc = baseDoc();
    delete doc.authoringMeta;
    doc.beats.push(
      testStoryBeat({
        id: "narration_hold",
        sceneId: doc.entry.sceneId,
        kind: "narration",
        title: "Hold",
        body: { text: "Wait." },
        reactions: [{ on: "beat.entered", do: [{ op: "revealContinue" }] }],
      }),
    );
    const issues = validateMoveCharacterBeats(doc);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "INCOMPLETE_MOVE_BODY",
        beatId: doc.entry.beatId,
      }),
    ]);
  });

  it("reports INCOMPLETE_MOVE_BODY when a step has blank character or location ids", () => {
    const document = baseDoc();
    document.beats[0]!.body = {
      steps: [
        { op: "enterSet", characterId: "  ", setId: "lobby" },
        {
          op: "moveCharacterToLocation",
          characterId: "bob",
          setId: "lobby",
          locationId: "",
        },
      ],
    };
    expect(validateMoveCharacterBeats(document)).toEqual([
      expect.objectContaining({ code: "INCOMPLETE_MOVE_BODY" }),
    ]);
  });

  it("reports INCOMPLETE_MOVE_BODY when no steps on a converted story", () => {
    const doc = baseDoc();
    const issues = validateMoveCharacterBeats(doc);
    expect(issues).toEqual([
      expect.objectContaining({
        code: "INCOMPLETE_MOVE_BODY",
        beatId: doc.entry.beatId,
      }),
    ]);
  });

  it("passes when every step is complete", () => {
    const document = baseDoc();
    document.beats[0]!.body = {
      steps: [{ op: "enterSet", characterId: "bob", setId: "lobby" }],
    };
    expect(validateMoveCharacterBeats(document)).toHaveLength(0);
  });
});

describe("storyValidationService move integration", () => {
  it("blocks play-ready via INCOMPLETE_MOVE_BODY", () => {
    const result = storyValidationService.validate(baseDoc());
    expect(result.errors.some((issue) => issue.code === "INCOMPLETE_MOVE_BODY")).toBe(
      true,
    );
  });
});

function timerDoc(durationMs?: number) {
  const document = createMinimalStoryDocument({ storyId: "story_timer_val" });
  const sceneId = document.entry.sceneId;
  const beatId = `${document.id}_timer`;
  const beat = document.beats.find((item) => item.id === document.entry.beatId)!;
  beat.id = beatId;
  beat.kind = "timer";
  beat.title = "Timer";
  beat.body = durationMs === undefined ? {} : { durationMs };
  document.entry.beatId = beatId;
  document.scenes = document.scenes.map((scene) =>
    scene.id === sceneId ? { ...scene, entryBeatId: beatId } : scene,
  );
  document.authoringMeta = {
    liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
      "2026-01-01T00:00:00.000Z",
    ),
  };
  return document;
}

function liveSetHubDoc(listenerBody: Record<string, unknown>) {
  const document = createMinimalStoryDocument({ storyId: "story_ls_val" });
  document.beats.push(
    testStoryBeat({
      id: "hub",
      sceneId: document.entry.sceneId,
      kind: "liveSet",
      title: "Hub",
      body: listenerBody,
    }),
  );
  document.authoringMeta = {
    liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
      "2026-01-01T00:00:00.000Z",
    ),
  };
  return document;
}

describe("validateLiveSetListeners", () => {
  it("reports DANGLING_LISTENER_FOLLOW_PATH for unknown edge id", () => {
    const document = liveSetHubDoc({
      listeners: [
        {
          id: "lst_1",
          on: "beat.entered",
          when: { beatId: "hub" },
          graph: {
            nodes: [
              { id: "n_evt", type: "event" },
              { id: "n_fp", type: "followPath", edgeId: "missing" },
            ],
            edges: [{ id: "e1", source: "n_evt", target: "n_fp" }],
          },
        },
      ],
    });
    const issues = validateLiveSetListeners(document);
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "DANGLING_LISTENER_FOLLOW_PATH",
        beatId: "hub",
        message: expect.stringMatching(/no longer exists/i),
      }),
    );
  });

  it("reports DANGLING_LISTENER_BEAT_FILTER when filter beat is missing", () => {
    const document = liveSetHubDoc({
      listeners: [
        {
          id: "lst_1",
          on: "beat.entered",
          when: { beatId: "gone_beat" },
          graph: {
            nodes: [{ id: "n_evt", type: "event" }],
            edges: [],
          },
        },
      ],
    });
    const issues = validateLiveSetListeners(document);
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "DANGLING_LISTENER_BEAT_FILTER",
        beatId: "hub",
      }),
    );
  });

  it("warns LIVE_SET_NO_OUTGOING_PATH when listeners exist but no outgoing edges", () => {
    const document = liveSetHubDoc({
      listeners: [
        {
          id: "lst_1",
          on: "beat.entered",
          when: { beatId: "hub" },
          graph: {
            nodes: [{ id: "n_evt", type: "event" }],
            edges: [],
          },
        },
      ],
    });
    const issues = validateLiveSetListeners(document);
    expect(issues).toEqual([
      expect.objectContaining({ code: "LIVE_SET_NO_OUTGOING_PATH", beatId: "hub" }),
    ]);
  });
});

describe("validateTimerBeats", () => {
  it("reports TIMER_INVALID_DURATION when duration is missing", () => {
    const issues = validateTimerBeats(timerDoc(undefined));
    expect(issues).toEqual([
      expect.objectContaining({
        code: "TIMER_INVALID_DURATION",
        beatId: expect.any(String),
      }),
    ]);
  });

  it("accepts zero duration", () => {
    expect(validateTimerBeats(timerDoc(0))).toHaveLength(0);
  });

  it("blocks play-ready via TIMER_INVALID_DURATION", () => {
    const result = storyValidationService.validate(timerDoc(undefined));
    expect(isStoryPlayReady(result)).toBe(false);
    expect(result.errors.some((issue) => issue.code === "TIMER_INVALID_DURATION")).toBe(
      true,
    );
  });
});