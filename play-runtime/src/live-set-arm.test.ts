import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createArmedLiveSetSet } from "./live-set-arming.js";
import { StoryPlaySession } from "./story-play-session.js";

function chainToLiveSetDoc(): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const entryId = "entry";
  const hubId = "hub";
  return {
    formatVersion: 1,
    id: "story_ls_hub",
    title: "Hub",
    version: "1.0.0",
    entry: { actId, sceneId, beatId: entryId },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
    beats: [
      {
        id: entryId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Go." },
      },
      {
        id: hubId,
        sceneId,
        kind: "liveSet",
        title: "Hub",
        body: { listeners: [] },
      },
    ],
    edges: {
      actScene: [],
      sceneBeat: [],
      beat: [{ id: "edge_entry_hub", fromBeatId: entryId, toBeatId: hubId }],
    },
    libraries: emptyStoryLibraries(),
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("Live Set arming and wait", () => {
  it("arms Live Sets in the scene on enter", () => {
    const session = new StoryPlaySession(chainToLiveSetDoc(), undefined, {
      presentationAck: "immediate",
    });
    expect(createArmedLiveSetSet(chainToLiveSetDoc(), "scene")).toEqual(
      new Set(["hub"]),
    );
    session.acknowledgeBeatPresented();
    const view = session.getViewModel();
    expect(view.beatKind).toBe("liveSet");
    expect(view.phase).toBe("running");
  });

  it("exposes a dispatch queue on converted sessions", () => {
    const session = new StoryPlaySession(chainToLiveSetDoc(), undefined, {
      presentationAck: "immediate",
    });
    expect(session.getDispatchQueueDepth()).toBe(0);
  });
});