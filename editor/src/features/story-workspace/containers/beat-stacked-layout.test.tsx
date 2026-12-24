import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { setupUser } from "@/test/setup-user";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { addBeat, addDialogLineNode } from "../story-graph-mutations.js";
import { MOVE_CHARACTER_EMITTED_EVENT_LABELS } from "./beat-emitted-events-panel.js";
import { BeatStackedLayout } from "./beat-stacked-layout.js";

describe("BeatStackedLayout dialog", () => {
  it("renders DialogBeatEditor for a converted dialog beat", () => {
    const sceneId = "story-1_scene_1";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    document = addBeat(document, sceneId, "dialog", {
      beatId: "dlg-stacked",
      createId: () => "dlg-stacked",
    });
    document = addDialogLineNode(document, "dlg-stacked", { createId: () => "ln1" });

    render(
      <MemoryRouter>
        <BeatStackedLayout
          document={document}
          beatId="dlg-stacked"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Conversation")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add dialog line/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/dialog line 1 text/i)).toBeInTheDocument();
  });

  it("focuses the dialog line textarea when validation focus targets a node", () => {
    const sceneId = "story-1_scene_1";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    document = addBeat(document, sceneId, "dialog", {
      beatId: "dlg-stacked",
      createId: () => "dlg-stacked",
    });
    document = addDialogLineNode(document, "dlg-stacked", { createId: () => "ln1" });
    document = addDialogLineNode(document, "dlg-stacked", { createId: () => "ln2" });

    render(
      <MemoryRouter>
        <BeatStackedLayout
          document={document}
          beatId="dlg-stacked"
          onDocumentChange={() => {}}
          validationBeatEditorFocus={{
            beatId: "dlg-stacked",
            dialogNodeId: "ln2",
            token: 3,
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText(/dialog line 2 text/i)).toHaveFocus();
  });
});

describe("BeatStackedLayout moveCharacter", () => {
  it("shows move step cards and emitted accordion copy", async () => {
    const user = setupUser();
    const sceneId = "story-1_scene_1";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["stage_a"],
              activeSetId: "stage_a",
            }
          : scene,
      ),
      libraries: {
        ...document.libraries,
        sets: [{ id: "stage_a", name: "Stage A", locations: [] }],
      },
    };
    document = addBeat(document, sceneId, "moveCharacter", {
      beatId: "move-stacked",
      createId: () => "move-stacked",
    });

    render(
      <MemoryRouter>
        <BeatStackedLayout
          document={document}
          beatId="move-stacked"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: /add step — enter set/i })).toBeInTheDocument();
    expect(screen.getByText("Characters")).toBeInTheDocument();
    await user.click(screen.getByText("Emitted by this beat"));
    for (const label of MOVE_CHARACTER_EMITTED_EVENT_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});