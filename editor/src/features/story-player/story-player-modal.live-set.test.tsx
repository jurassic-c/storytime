import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";

import { StoryPlayerModal } from "./story-player-modal";

function liveSetHubStoryResponse() {
  const storyId = "story-live-set-hub";
  const actId = "act1";
  const sceneId = "scene1";
  const hubId = "hub1";
  const setId = "set_bar";

  return {
    class: ["story"],
    properties: {
      id: storyId,
      title: "Neon Bar",
      version: "1.0.0",
      updatedAt: "2026-01-01T00:00:00.000Z",
      document: {
        formatVersion: 1,
        id: storyId,
        title: "Neon Bar",
        version: "1.0.0",
        entry: { actId, sceneId, beatId: hubId },
        acts: [{ id: actId, title: "Act I", order: 1 }],
        scenes: [
          {
            id: sceneId,
            title: "The bar",
            entryBeatId: hubId,
            attachedSetIds: [setId],
            activeSetId: setId,
            attachedCharacterIds: ["alice", "bob"],
            characterSetPlayStart: {
              alice: { [setId]: { present: true, locationId: "booth_b" } },
              bob: { [setId]: { present: false } },
            },
          },
        ],
        beats: [
          {
            id: hubId,
            sceneId,
            kind: "liveSet",
            title: "Bar floor (live)",
            attributeValues: { client_npc_mode: "hub_rotate_targets" },
            body: { listeners: [] },
          },
        ],
        edges: {
          actScene: [{ id: "e1", fromActId: actId, toSceneId: sceneId }],
          sceneBeat: [{ id: "e2", fromSceneId: sceneId, toBeatId: hubId }],
          beat: [],
        },
        libraries: {
          characters: [
            { id: "alice", name: "Alice" },
            { id: "bob", name: "Bob" },
          ],
          sets: [
            {
              id: setId,
              name: "Neon Bar",
              locations: [
                { id: "booth_a", name: "Booth A" },
                { id: "booth_b", name: "Booth B" },
              ],
            },
          ],
          attributes: [],
          objects: [],
          plotElements: [],
          locations: [],
          flags: [],
          assets: [],
        },
        randomEncounterAllowances: [],
        authoringMeta: {
          liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
            "2026-01-01T00:00:00.000Z",
          ),
        },
      },
    },
    links: [],
    actions: [],
  };
}

describe("StoryPlayerModal Live Set stage actions", () => {
  it("shows stage action controls when play starts on a liveSet beat", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => liveSetHubStoryResponse(),
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-live-set-hub"
        storyTitle="Neon Bar"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/live on stage/i)).toBeVisible();
    });
    expect(screen.getByLabelText(/alice — stage action/i)).toBeVisible();
    expect(screen.getByLabelText(/bob — stage action/i)).toBeVisible();
    expect(screen.getByText(/beat attributes \(read-only\)/i)).toBeVisible();
  });
});