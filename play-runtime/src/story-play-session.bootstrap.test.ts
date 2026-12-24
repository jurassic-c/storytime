import { describe, expect, it, vi } from "vitest";

import type { StoryDocument } from "@storytime/schema";

import { FakeClock } from "./clock.js";
import { createReferenceCrossSceneChoiceDocument } from "./fixtures/reference-cross-scene-document.js";
import * as reactionRunner from "./reaction-runner.js";
import { StoryPlaySession } from "./story-play-session.js";

function playStartEntryDocument(): StoryDocument {
  const storyId = "story_bootstrap";
  const actId = `${storyId}_act_1`;
  const sceneId = `${storyId}_scene_1`;
  const beatId = `${storyId}_beat_entry`;

  return {
    formatVersion: 1,
    id: storyId,
    title: "Bootstrap",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    acts: [{ id: actId, title: "Act I", order: 1 }],
    scenes: [
      {
        id: sceneId,
        title: "Scene entry",
        entryBeatId: beatId,
        attachedSetIds: ["play_ready_stage"],
        activeSetId: "play_ready_stage",
        attachedCharacterIds: ["alice"],
        characterSetPlayStart: {
          alice: { play_ready_stage: { present: true } },
        },
      },
    ],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "Start." },
        reactions: [
          {
            on: "characterEnteredSet",
            do: [{ op: "followEdge", edgeId: "should_not_run" }],
          },
        ],
      },
    ],
    edges: {
      actScene: [{ id: `${storyId}_edge_as`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${storyId}_edge_sb`, fromSceneId: sceneId, toBeatId: beatId }],
      beat: [],
    },
    libraries: {
      characters: [{ id: "alice", name: "Alice" }],
      sets: [{ id: "play_ready_stage", name: "Stage", locations: [] }],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      flags: [],
      assets: [],
    },
    randomEncounterAllowances: [],
  };
}

describe("StoryPlaySession play-start bootstrap", () => {
  it("does not dispatch characterEnteredSet events on scene entry", () => {
    const spy = vi.spyOn(reactionRunner, "runReactionsForEvent");
    const document = playStartEntryDocument();

    const session = new StoryPlaySession(document);

    const characterSetEvents = spy.mock.calls
      .map((call) => call[1] as string)
      .filter((event) => event === "characterEnteredSet" || event === "characterEnteredSetLocation");

    expect(characterSetEvents).toEqual([]);
    expect(session.getViewModel().stageCast).toEqual([
      { characterId: "alice", characterName: "Alice" },
    ]);

    spy.mockRestore();
  });

  it("re-applies play-start when cross-scene navigation changes scenes", () => {
    const document = createReferenceCrossSceneChoiceDocument("story_cross_bootstrap", {
      durationMs: 100,
    });
    const scene1 = document.scenes[0]!;
    const scene2 = document.scenes[1]!;
    scene1.attachedSetIds = ["play_ready_stage"];
    scene1.activeSetId = "play_ready_stage";
    scene1.attachedCharacterIds = ["hero"];
    scene1.characterSetPlayStart = {
      hero: { play_ready_stage: { present: true, locationId: "spot_a" } },
    };

    scene2.attachedSetIds = ["play_ready_stage"];
    scene2.activeSetId = "play_ready_stage";
    scene2.attachedCharacterIds = ["hero"];
    scene2.characterSetPlayStart = {
      hero: { play_ready_stage: { present: false } },
    };

    document.libraries.sets = [
      {
        id: "play_ready_stage",
        name: "Stage",
        locations: [{ id: "spot_a", name: "Spot A" }],
      },
    ];
    document.libraries.characters = [{ id: "hero", name: "Hero" }];

    const clock = new FakeClock(0);
    const session = new StoryPlaySession(document, clock);
    expect(session.getViewModel().stageCast).toEqual([
      {
        characterId: "hero",
        characterName: "Hero",
        locationId: "spot_a",
        locationName: "Spot A",
      },
    ]);

    clock.advance(100);
    session.tick();

    session.selectPath(`${document.id}_edge_a`);

    expect(session.getViewModel().contextTitles.sceneTitle).toMatch(/scene 2/i);
    expect(session.getViewModel().stageCast).toEqual([]);
  });

  it("restart() reloads entry-scene play-start stage roster after cross-scene navigation", () => {
    const document = createReferenceCrossSceneChoiceDocument("story_cross_restart", {
      durationMs: 100,
    });
    const scene1 = document.scenes[0]!;
    const scene2 = document.scenes[1]!;
    scene1.attachedSetIds = ["play_ready_stage"];
    scene1.activeSetId = "play_ready_stage";
    scene1.attachedCharacterIds = ["hero"];
    scene1.characterSetPlayStart = {
      hero: { play_ready_stage: { present: true, locationId: "spot_a" } },
    };

    scene2.attachedSetIds = ["play_ready_stage"];
    scene2.activeSetId = "play_ready_stage";
    scene2.attachedCharacterIds = ["hero"];
    scene2.characterSetPlayStart = {
      hero: { play_ready_stage: { present: false } },
    };

    document.libraries.sets = [
      {
        id: "play_ready_stage",
        name: "Stage",
        locations: [{ id: "spot_a", name: "Spot A" }],
      },
    ];
    document.libraries.characters = [{ id: "hero", name: "Hero" }];

    const clock = new FakeClock(0);
    const session = new StoryPlaySession(document, clock);
    clock.advance(100);
    session.tick();
    session.selectPath(`${document.id}_edge_a`);
    expect(session.getViewModel().stageCast).toEqual([]);

    session.restart();

    expect(session.getViewModel().position).toEqual(document.entry);
    expect(session.getViewModel().stageCast).toEqual([
      {
        characterId: "hero",
        characterName: "Hero",
        locationId: "spot_a",
        locationName: "Spot A",
      },
    ]);
  });
});