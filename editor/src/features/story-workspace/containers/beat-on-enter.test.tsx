import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { addBeat, setBeatOnEnterEffects } from "../story-graph-mutations.js";
import { BeatWhenEnteredSection } from "../story-effects/beat-when-entered-section.js";
import { BeatContainer } from "./beat-container.js";
import { LiveSetBeatShell } from "../live-set/live-set-beat-shell.js";

function convertedDocument() {
  return {
    ...createTestMinimalStoryDocument(),
    authoringMeta: {
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

describe("BeatWhenEnteredSection hooks", () => {
  it("rerenders from a missing beat id to a present beat without throwing", () => {
    const document = convertedDocument();
    const { rerender } = render(
      <BeatWhenEnteredSection
        document={document}
        beatId="missing-beat"
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.queryByText(/^when entered$/i)).toBeNull();

    expect(() => {
      rerender(
        <BeatWhenEnteredSection
          document={document}
          beatId={document.entry.beatId}
          onDocumentChange={() => {}}
        />,
      );
    }).not.toThrow();

    expect(screen.getByText(/^when entered$/i)).toBeInTheDocument();
  });
});

describe("BeatContainer When entered", () => {
  it("shows collapsed When entered after switching from a beat with onEnter to an empty beat", () => {
    const sceneId = "story-1_scene_1";
    let document = convertedDocument();
    document = {
      ...document,
      entityAttributeDefinitions: {
        ...document.entityAttributeDefinitions!,
        scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
      },
    };
    document = addBeat(document, sceneId, "narration", {
      beatId: "narr-with-effects",
      createId: () => "narr-with-effects",
    });
    document = setBeatOnEnterEffects(document, "narr-with-effects", [
      { op: "increment", key: `scenes.${sceneId}.visit_count`, delta: 1 },
    ]);

    const { rerender } = render(
      <MemoryRouter>
        <BeatContainer
          document={document}
          beatId="narr-with-effects"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: /^add effect$/i })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <BeatContainer
          document={document}
          beatId={document.entry.beatId}
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText(/optional effects when play enters this beat/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^add effect$/i })).toBeNull();
  });

  it("shows collapsed When entered with helper on narration beats", () => {
    const document = convertedDocument();
    render(
      <MemoryRouter>
        <BeatContainer
          document={document}
          beatId={document.entry.beatId}
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/^when entered$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/optional effects when play enters this beat/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^add effect$/i })).toBeNull();
  });

  it("expands When entered and lists effects when onEnter is non-empty", () => {
    const sceneId = "story-1_scene_1";
    let document = convertedDocument();
    document = {
      ...document,
      entityAttributeDefinitions: {
        ...document.entityAttributeDefinitions!,
        scene: [{ machineName: "visit_count", label: "Visits", valueType: "integer" }],
      },
    };
    document = setBeatOnEnterEffects(document, document.entry.beatId, [
      { op: "increment", key: `scenes.${sceneId}.visit_count`, delta: 1 },
    ]);

    render(
      <MemoryRouter>
        <BeatContainer
          document={document}
          beatId={document.entry.beatId}
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: /^add effect$/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^by$/i)).toHaveValue(1);
  });

  it.each([
    ["choice", "choice"],
    ["timer", "timer"],
    ["moveCharacter", "moveCharacter"],
    ["changeActiveSet", "changeActiveSet"],
  ] as const)("shows When entered on %s beats", (kind, addKind) => {
    const sceneId = "story-1_scene_1";
    let document = convertedDocument();
    if (kind === "moveCharacter" || kind === "changeActiveSet") {
      document = {
        ...document,
        scenes: document.scenes.map((scene) =>
          scene.id === sceneId
            ? { ...scene, attachedSetIds: ["stage_a"], activeSetId: "stage_a" }
            : scene,
        ),
        libraries: {
          ...document.libraries,
          sets: [{ id: "stage_a", name: "Stage", locations: [] }],
        },
      };
    }
    document = addBeat(document, sceneId, addKind, {
      beatId: `${kind}-beat`,
      createId: () => `${kind}-beat`,
    });

    render(
      <MemoryRouter>
        <BeatContainer
          document={document}
          beatId={`${kind}-beat`}
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/^when entered$/i)).toBeInTheDocument();
  });
});

describe("LiveSetBeatShell When entered", () => {
  it("shows collapsible When entered in the center column", () => {
    const document = {
      ...convertedDocument(),
      beats: [
        {
          id: "live_hub",
          sceneId: "story-1_scene_1",
          kind: "liveSet",
          name: "Hub",
          body: { listeners: [] },
          identity: { idOverride: false },
        },
      ],
      entry: {
        actId: "story-1_act_1",
        sceneId: "story-1_scene_1",
        beatId: "live_hub",
      },
    };

    render(
      <MemoryRouter>
        <LiveSetBeatShell
          document={document}
          beatId="live_hub"
          onDocumentChange={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/^when entered$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/optional effects when play enters this live set beat/i),
    ).toBeInTheDocument();
  });
});