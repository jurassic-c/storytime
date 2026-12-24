import {
  createCompleteLiveSetBeatsMigrationStamp,
  emptyStoryLibraries,
  hasLegacyPlayPayload,
  hasLiveSetGraduationSignal,
  isLiveSetConverted,
  withCompleteStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  testStoryBeat,
  testStoryScene,
} from "./minimal-story-graph-factory.js";

function baseDoc(): StoryDocument {
  const beatId = "entry";
  const sceneId = "scene";
  return {
    formatVersion: 1,
    id: "story_stamp",
    title: "Stamp",
    version: "1.0.0",
    entry: { actId: "act", sceneId, beatId },
    acts: [{ id: "act", name: "Act", order: 1 }],
    scenes: [testStoryScene({ id: sceneId, name: "Scene", entryBeatId: beatId })],
    beats: [
      testStoryBeat({
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Hi" },
      }),
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: emptyStoryLibraries(),
    randomEncounterAllowances: [],
    entityAttributeDefinitions: createMinimalStoryDocument({ storyId: "story_stamp" })
      .entityAttributeDefinitions,
  };
}

/** Mirrors `assertPutStoryPlaySeed` in `e2e/helpers/seed-story.ts` — keep in sync. */
function assertPutStoryPlaySeedGuard(
  document: StoryDocument,
  options?: { allowLegacyPacing?: boolean },
): void {
  if (options?.allowLegacyPacing) {
    return;
  }
  if (hasLegacyPlayPayload(document)) {
    return;
  }
  if (document.authoringMeta?.liveSetBeatsMigration?.status === "complete") {
    return;
  }
  if (hasLiveSetGraduationSignal(document)) {
    return;
  }
  throw new Error(
    "PUT story document is reaction-free and unstamped — wrap with withCompleteStamp or add a graduation signal (T-54).",
  );
}

describe("withCompleteStamp", () => {
  it("is idempotent when status is already complete", () => {
    const stamped = withCompleteStamp(baseDoc());
    const again = withCompleteStamp(stamped);
    expect(again).toBe(stamped);
  });

  it("adds complete migration meta when missing", () => {
    const document = withCompleteStamp(baseDoc());
    expect(document.authoringMeta?.liveSetBeatsMigration?.status).toBe("complete");
  });

  it("graduation via moveCharacter beats without stamp", () => {
    const document = baseDoc();
    document.beats[0] = {
      ...document.beats[0]!,
      kind: "moveCharacter",
      body: {
        steps: [{ op: "enterSet", characterId: "bob", setId: "lobby" }],
      },
    };
    expect(hasLiveSetGraduationSignal(document)).toBe(true);
    const stripped = { ...document };
    delete stripped.authoringMeta;
    expect(hasLiveSetGraduationSignal(stripped)).toBe(true);
    document.authoringMeta = {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    };
    const withoutMeta = { ...document };
    delete withoutMeta.authoringMeta;
    expect(withCompleteStamp(withoutMeta).authoringMeta?.liveSetBeatsMigration?.status).toBe(
      "complete",
    );
  });

  it("stays converted via graduation after stripping the stamp", () => {
    const document = baseDoc();
    document.beats[0] = {
      ...document.beats[0]!,
      kind: "moveCharacter",
      body: {
        steps: [{ op: "enterSet", characterId: "bob", setId: "lobby" }],
      },
    };
    document.authoringMeta = {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    };
    const withoutMeta = { ...document };
    delete withoutMeta.authoringMeta;
    expect(isLiveSetConverted(withoutMeta)).toBe(true);
  });

  it("blocks bare PUT docs unless allowLegacyPacing is set", () => {
    const document = baseDoc();
    delete document.authoringMeta;
    expect(() => assertPutStoryPlaySeedGuard(document)).toThrow(/withCompleteStamp/i);
    expect(() =>
      assertPutStoryPlaySeedGuard(document, { allowLegacyPacing: true }),
    ).not.toThrow();
  });
});