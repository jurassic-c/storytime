import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { setupUser } from "@/test/setup-user";

import type { StoryGraphDocument } from "../story-document-types.js";
import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { addBeat, addDialogLineNode } from "../story-graph-mutations.js";
import { MOVE_CHARACTER_EMITTED_EVENT_LABELS } from "./beat-emitted-events-panel.js";
import { BeatContainer } from "./beat-container.js";

function renderBeatContainer(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

function documentWithBeats(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story-bt-1",
    title: "Beat attrs",
    version: "1.0.0",
    entry: {
      actId: "story-bt-1_act_1",
      sceneId: "story-bt-1_scene_1",
      beatId: "narration_entry",
    },
    entityAttributeDefinitions: {
      story: [],
      act: [],
      scene: [],
      beat: [],
      character: [],
    },
    acts: [{ id: "story-bt-1_act_1", title: "Act 1", order: 1 }],
    scenes: [
      {
        id: "story-bt-1_scene_1",
        name: "Harbor",
        title: "Harbor",
        entryBeatId: "narration_entry",
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: "narration_entry",
        sceneId: "story-bt-1_scene_1",
        kind: "narration",
        name: "Bridge watch",
        title: "Bridge watch",
        body: { text: "Fog." },
        identity: { idOverride: false },
      },
      {
        id: "choice_fork",
        sceneId: "story-bt-1_scene_1",
        kind: "choice",
        name: "Fork",
        title: "Fork",
        body: { text: "" },
        identity: { idOverride: false },
      },
    ],
    edges: {
      actScene: [
        {
          id: "edge_act_scene",
          fromActId: "story-bt-1_act_1",
          toSceneId: "story-bt-1_scene_1",
        },
      ],
      sceneBeat: [
        {
          id: "edge_scene_beat",
          fromSceneId: "story-bt-1_scene_1",
          toBeatId: "narration_entry",
        },
      ],
      beat: [],
    },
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
}

describe("BeatContainer attributes", () => {
  it("renders Attributes with Name for narration beats and no Display title in body", () => {
    renderBeatContainer(
      <BeatContainer
        document={documentWithBeats()}
        beatId="narration_entry"
        onDocumentChange={() => {}}
      />,
    );

    const attributes = screen.getByRole("complementary", { name: /^attributes$/i });
    expect(within(attributes).getByLabelText(/^name/i)).toHaveValue("Bridge watch");
    expect(screen.queryByLabelText(/display title/i)).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Bridge watch" })).toBeInTheDocument();
    expect(screen.getByText(/^reactions$/i)).toBeInTheDocument();
  });

  it("updates center heading after debounced Name edit in Attributes", () => {
    vi.useFakeTimers();
    const doc = documentWithBeats();

    function Harness() {
      const [document, setDocument] = useState(doc);
      const [beatId, setBeatId] = useState("narration_entry");
      return (
        <BeatContainer
          document={document}
          beatId={beatId}
          onDocumentChange={setDocument}
          onBeatIdChange={setBeatId}
        />
      );
    }

    renderBeatContainer(<Harness />);

    const attributes = screen.getByRole("complementary", { name: /^attributes$/i });
    fireEvent.change(within(attributes).getByLabelText(/^name/i), {
      target: { value: "Harbor Watch" },
    });

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByRole("heading", { level: 2, name: "Harbor Watch" })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("keeps Name focused while typing and defers beat id rename until blur", () => {
    vi.useFakeTimers();
    try {
      const sceneId = "story-bt-1_scene_1";
      let doc = documentWithBeats();
      doc = addBeat(doc, sceneId, "narration", {
        beatId: "id_initial",
        title: "Narration beat 2",
        createId: () => "id_initial",
      });
      const onBeatIdChange = vi.fn();

      function Harness() {
        const [document, setDocument] = useState(doc);
        const [activeBeatId, setActiveBeatId] = useState("id_initial");
        return (
          <BeatContainer
            document={document}
            beatId={activeBeatId}
            onDocumentChange={setDocument}
            onBeatIdChange={(nextId) => {
              onBeatIdChange(nextId);
              setActiveBeatId(nextId);
            }}
          />
        );
      }

      renderBeatContainer(<Harness />);

      const attributes = screen.getByRole("complementary", { name: /^attributes$/i });
      const nameInput = within(attributes).getByLabelText(/^name/i) as HTMLInputElement;

      nameInput.focus();
      fireEvent.change(nameInput, { target: { value: "Harbor Watch" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(nameInput).toHaveFocus();
      expect(onBeatIdChange).not.toHaveBeenCalled();
      expect(screen.getByRole("heading", { level: 2, name: "Harbor Watch" })).toBeInTheDocument();
      expect(within(attributes).getByLabelText(/^id/i)).toHaveValue("harbor_watch");

      fireEvent.blur(nameInput);
      expect(onBeatIdChange).toHaveBeenCalledWith("harbor_watch");
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Attributes for choice beats", () => {
    renderBeatContainer(
      <BeatContainer
        document={documentWithBeats()}
        beatId="choice_fork"
        onDocumentChange={() => {}}
      />,
    );

    const attributes = screen.getByRole("complementary", { name: /^attributes$/i });
    expect(within(attributes).getByLabelText(/^name/i)).toHaveValue("Fork");
    expect(screen.queryByLabelText(/display title/i)).toBeNull();
  });
});

describe("BeatContainer converted narration", () => {
  it("does not render legacy Attachments or Reactions on stamped narration beats", () => {
    const document = {
      ...documentWithBeats(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    renderBeatContainer(
      <BeatContainer
        document={document}
        beatId="narration_entry"
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.queryByText(/legacy attachments/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /add attachment/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /add reaction/i })).toBeNull();
  });

  it("shows Show Continue, Emitted, and Characters column when stamped complete", () => {
    const document = {
      ...documentWithBeats(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    renderBeatContainer(
      <BeatContainer
        document={document}
        beatId="narration_entry"
        onDocumentChange={() => {}}
      />,
    );

    expect(
      screen.getByRole("complementary", { name: /^characters$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /show continue button/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Emitted by this beat")).toBeInTheDocument();
    expect(screen.getByText("Beat enters")).toBeInTheDocument();
  });
});

describe("BeatContainer Characters", () => {
  it("shows Characters above Attachments on narration beats with beat-editor helper copy", () => {
    renderBeatContainer(
      <BeatContainer
        document={documentWithBeats()}
        beatId="narration_entry"
        onDocumentChange={() => {}}
      />,
    );

    const attachmentsColumn = screen.getByRole("complementary", {
      name: /^attachments$/i,
    });
    expect(within(attachmentsColumn).getByText(/^characters$/i)).toBeInTheDocument();
    expect(
      within(attachmentsColumn).getByText(/same cast as this scene/i),
    ).toBeInTheDocument();
    expect(
      within(attachmentsColumn).getByText(/not only this beat/i),
    ).toBeInTheDocument();

    const createCharacter = within(attachmentsColumn).getByRole("button", {
      name: /^create character$/i,
    });
    const addAttachment = within(attachmentsColumn).getByRole("button", {
      name: /add attachment/i,
    });
    expect(
      createCharacter.compareDocumentPosition(addAttachment) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows Emitted by this beat for converted stamped choice beats", () => {
    const document = {
      ...documentWithBeats(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    renderBeatContainer(
      <BeatContainer
        document={document}
        beatId="choice_fork"
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.getByText("Emitted by this beat")).toBeInTheDocument();
    expect(screen.getByText("Beat enters")).toBeInTheDocument();
  });

  it("shows Characters and Extras in the left column for choice beats", () => {
    renderBeatContainer(
      <BeatContainer
        document={documentWithBeats()}
        beatId="choice_fork"
        onDocumentChange={() => {}}
      />,
    );

    const charactersColumn = screen.getByRole("complementary", {
      name: /^characters$/i,
    });
    expect(
      within(charactersColumn).getByRole("button", { name: /^create character$/i }),
    ).toBeInTheDocument();
    expect(
      within(charactersColumn).getByText(/choice beats have no attachments or reactions/i),
    ).toBeInTheDocument();
  });

  it("create character from beat editor attaches to the parent scene", async () => {
    const user = setupUser();
    const doc = documentWithBeats();

    function Harness() {
      const [document, setDocument] = useState(doc);
      return (
        <BeatContainer
          document={document}
          beatId="narration_entry"
          storyId="story-bt-1"
          onDocumentChange={setDocument}
        />
      );
    }

    renderBeatContainer(<Harness />);

    const attachmentsColumn = screen.getByRole("complementary", {
      name: /^attachments$/i,
    });
    await user.click(
      within(attachmentsColumn).getByRole("button", { name: /^create character$/i }),
    );
    const dialog = screen.getByRole("dialog", { name: /^create character$/i });
    const dialogScope = within(dialog);
    fireEvent.change(dialogScope.getByLabelText(/^name$/i), { target: { value: "Morgan" } });
    await user.click(dialogScope.getByRole("button", { name: /^create character$/i }));

    expect(within(attachmentsColumn).getByText("morgan", { exact: true })).toBeInTheDocument();
  });
});

describe("BeatContainer moveCharacter", () => {
  it("shows move steps editor and move emitted catalog for converted stories", () => {
    const sceneId = "story-bt-1_scene_1";
    let document: StoryGraphDocument = {
      ...documentWithBeats(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
      scenes: documentWithBeats().scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["stage_a"],
              activeSetId: "stage_a",
            }
          : scene,
      ),
      libraries: {
        ...documentWithBeats().libraries,
        sets: [{ id: "stage_a", name: "Stage A", locations: [] }],
      },
    };
    document = addBeat(document, sceneId, "moveCharacter", {
      beatId: "move-1",
      createId: () => "move-1",
    });

    renderBeatContainer(
      <BeatContainer document={document} beatId="move-1" onDocumentChange={() => {}} />,
    );

    expect(
      screen.getByRole("button", { name: /add step — enter set/i }),
    ).toBeInTheDocument();
    for (const label of MOVE_CHARACTER_EMITTED_EVENT_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });
});

describe("BeatContainer changeActiveSet", () => {
  it("shows Emitted lifecycle labels for a converted cut beat", () => {
    const sceneId = "story-1_scene_1";
    let document: StoryGraphDocument = {
      ...createTestMinimalStoryDocument(),
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
      scenes: createTestMinimalStoryDocument().scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["stage_a"],
              activeSetId: "stage_a",
            }
          : scene,
      ),
      libraries: {
        ...createTestMinimalStoryDocument().libraries,
        sets: [{ id: "stage_a", name: "Stage A", locations: [] }],
      },
    };
    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-entry",
      createId: () => "cut-entry",
    });

    renderBeatContainer(
      <BeatContainer document={document} beatId="cut-entry" onDocumentChange={() => {}} />,
    );

    expect(screen.getByText("Emitted by this beat")).toBeInTheDocument();
    expect(screen.getByText("Beat enters")).toBeInTheDocument();
    expect(screen.getByText("Beat ends")).toBeInTheDocument();
  });

  it("shows the start-positions heading for change active set beats", () => {
    const sceneId = "story-1_scene_1";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["stage_a", "stage_b"],
              activeSetId: "stage_a",
              attachedCharacterIds: ["alice"],
              characterSetPlayStart: {
                alice: {
                  stage_b: { present: true, locationId: "seat_a" },
                },
              },
            }
          : scene,
      ),
      libraries: {
        ...document.libraries,
        characters: [{ id: "alice", name: "Alice" }],
        sets: [
          { id: "stage_a", name: "Stage A", locations: [] },
          {
            id: "stage_b",
            name: "Stage B",
            locations: [{ id: "seat_a", name: "Seat A" }],
          },
        ],
      },
    };
    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-entry",
      createId: () => "cut-entry",
    });
    const cut = document.beats.find((beat) => beat.id === "cut-entry")!;
    document = {
      ...document,
      beats: document.beats.map((beat) =>
        beat.id === "cut-entry"
          ? { ...cut, body: { setId: "stage_b" } }
          : beat,
      ),
    };

    renderBeatContainer(
      <BeatContainer document={document} beatId="cut-entry" onDocumentChange={() => {}} />,
    );

    expect(
      screen.getByRole("heading", { name: /start positions on target set/i }),
    ).toBeInTheDocument();
  });

  it("omits the reactions panel in the attributes column", () => {
    const sceneId = "story-1_scene_1";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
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
    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-entry",
      createId: () => "cut-entry",
    });

    renderBeatContainer(
      <BeatContainer document={document} beatId="cut-entry" onDocumentChange={() => {}} />,
    );

    const attributes = screen.getByRole("complementary", { name: /^attributes$/i });
    expect(within(attributes).queryByText(/^reactions$/i)).toBeNull();
  });
});

describe("BeatContainer dialog validation focus", () => {
  it("focuses the dialog line textarea when validationBeatEditorFocus targets a node", () => {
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
      beatId: "dlg-focus",
      createId: () => "dlg-focus",
    });
    document = addDialogLineNode(document, "dlg-focus", { createId: () => "ln1" });
    document = addDialogLineNode(document, "dlg-focus", { createId: () => "ln2" });

    renderBeatContainer(
      <BeatContainer
        document={document}
        beatId="dlg-focus"
        onDocumentChange={() => {}}
        validationBeatEditorFocus={{
          beatId: "dlg-focus",
          dialogNodeId: "ln2",
          token: 1,
        }}
      />,
    );

    expect(screen.getByLabelText(/dialog line 2 text/i)).toHaveFocus();
  });
});