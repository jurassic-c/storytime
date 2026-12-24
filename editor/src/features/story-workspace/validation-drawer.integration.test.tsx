import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BeatCanvas } from "./beat-canvas.js";
import { ValidationDrawer } from "./validation-drawer.js";
import type { StoryGraphDocument } from "./story-document-types.js";
import { setupUser } from "@/test/setup-user";

const document: StoryGraphDocument = {
  formatVersion: 1,
  id: "story-vd",
  title: "Untitled",
  version: "1.0.0",
  entry: {
    actId: "story-vd_act_1",
    sceneId: "story-vd_scene_1",
    beatId: "story-vd_beat_1",
  },
  acts: [{ id: "story-vd_act_1", title: "Act 1", order: 1 }],
  scenes: [
    {
      id: "story-vd_scene_1",
      title: "Scene 1",
      entryBeatId: "story-vd_beat_1",
    },
  ],
  beats: [
    {
      id: "story-vd_beat_1",
      sceneId: "story-vd_scene_1",
      kind: "narration",
      title: "Bridge watch",
      body: { text: "Hi" },
    },
    {
      id: "story-vd_beat_2",
      sceneId: "story-vd_scene_1",
      kind: "choice",
      title: "Fork",
    },
  ],
  edges: { actScene: [], sceneBeat: [], beat: [] },
  libraries: {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    flags: [],
    assets: [],
  },
  randomEncounterAllowances: [],
};

describe("validation drawer canvas focus", () => {
  it("selects beat when validation row is activated", async () => {
    const onSelectBeat = vi.fn();
    const user = setupUser();

    render(
      <div>
        <BeatCanvas
          document={document}
          sceneId="story-vd_scene_1"
          selectedBeatId={null}
          focusBeatId={null}
          onSelectBeat={onSelectBeat}
          onAddBeat={vi.fn()}
          onNodePositionChange={vi.fn()}
          onConnectBeats={vi.fn()}
        />
        <ValidationDrawer
          errors={[
            {
              code: "MISSING_PATH_TARGET",
              message: "Choice option A has no Goes to target.",
              beatId: "story-vd_beat_2",
            },
          ]}
          warnings={[]}
          onIssueActivate={(issue) => {
            if (issue.beatId) {
              onSelectBeat(issue.beatId);
            }
          }}
        />
      </div>,
    );

    await user.click(
      screen.getByRole("button", {
        name: /choice option a has no goes to target/i,
      }),
    );

    expect(onSelectBeat).toHaveBeenCalledWith("story-vd_beat_2");
  });
});