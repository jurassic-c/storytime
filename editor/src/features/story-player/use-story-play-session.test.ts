import { createCompleteLiveSetBeatsMigrationStamp, type StoryDocument } from "@storytime/schema";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useStoryPlaySession } from "./use-story-play-session.js";

function stampedEmptyNarrationDocument(): StoryDocument {
  const actId = "act";
  const sceneId = "scene";
  const beatId = "entry";
  return {
    formatVersion: 1,
    id: "story_empty_narration",
    title: "Empty",
    version: "1.0.0",
    entry: { actId, sceneId, beatId },
    acts: [{ id: actId, name: "Act", order: 1 }],
    scenes: [{ id: sceneId, name: "Scene", entryBeatId: beatId }],
    beats: [
      {
        id: beatId,
        sceneId,
        kind: "narration",
        title: "Entry beat",
        body: { text: "" },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: {
      characters: [],
      attributes: [],
      objects: [],
      plotElements: [],
      locations: [],
      sets: [],
      flags: [],
      assets: [],
    },
    randomEncounterAllowances: [],
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

function legacyPacingNarrationDocument(): StoryDocument {
  const document = stampedEmptyNarrationDocument();
  delete document.authoringMeta;
  const entry = document.beats[0];
  if (entry?.kind === "narration" && entry.body != null && typeof entry.body === "object") {
    entry.body = { ...entry.body, text: "The bridge is watched tonight." };
  }
  return document;
}

describe("useStoryPlaySession presentation ack", () => {
  it("acks empty stamped narration so play hard-stops without copy", async () => {
    const document = stampedEmptyNarrationDocument();
    const { result } = renderHook(() => useStoryPlaySession(document));

    await waitFor(() => {
      expect(result.current.viewModel?.phase).toBe("error");
    });
    expect(result.current.viewModel?.errorMessage).toMatch(/no outgoing path/i);
  });

  it("restartPlay on legacy_pacing returns to entry without terminal phase (T-49)", async () => {
    const document = legacyPacingNarrationDocument();
    const { result } = renderHook(() => useStoryPlaySession(document));

    await waitFor(() => {
      expect(result.current.viewModel?.phase).toBe("terminal");
    });

    act(() => {
      result.current.restartPlay();
    });

    await waitFor(() => {
      expect(result.current.viewModel?.phase).toBe("running");
    });
    expect(result.current.viewModel?.narrationText).toMatch(/bridge is watched tonight/i);
    expect(result.current.viewModel?.contextTitles.beatTitle).toMatch(/entry beat/i);
  });
});