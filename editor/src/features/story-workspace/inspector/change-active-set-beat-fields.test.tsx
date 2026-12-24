import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { addBeat, setChangeActiveSetBeat } from "../story-graph-mutations.js";
import { setupUser } from "@/test/setup-user";

import { ChangeActiveSetBeatFields } from "./change-active-set-beat-fields.js";

describe("ChangeActiveSetBeatFields", () => {
  it("lists attached sets and updates body.setId on change", async () => {
    const user = setupUser();
    let document = createTestMinimalStoryDocument();
    const sceneId = document.entry.sceneId;
    document = {
      ...document,
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["diner_lobby", "booth_closeup"],
              activeSetId: "diner_lobby",
            }
          : scene,
      ),
      libraries: {
        ...document.libraries,
        sets: [
          { id: "diner_lobby", name: "Diner lobby", locations: [] },
          { id: "booth_closeup", name: "Booth close-up", locations: [] },
        ],
      },
    };
    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-1",
      createId: () => "cut-1",
    });

    const onDocumentChange = vi.fn((next: typeof document) => {
      document = next;
    });

    render(
      <ChangeActiveSetBeatFields
        document={document}
        beatId="cut-1"
        onDocumentChange={onDocumentChange}
      />,
    );

    await user.selectOptions(screen.getByRole("combobox", { name: /^set to activate$/i }), "booth_closeup");

    expect(onDocumentChange).toHaveBeenCalled();
    const lastCall = onDocumentChange.mock.calls.at(-1)?.[0] as typeof document;
    expect(setChangeActiveSetBeat(document, "cut-1", "booth_closeup").beats).toEqual(
      lastCall.beats,
    );
  });

  it("shows play-start readout and location override select for scene cast", async () => {
    const user = setupUser();
    let document = createTestMinimalStoryDocument();
    const sceneId = document.entry.sceneId;
    document = {
      ...document,
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["diner_lobby", "booth_closeup"],
              activeSetId: "diner_lobby",
              attachedCharacterIds: ["alice"],
              characterSetPlayStart: {
                alice: {
                  booth_closeup: { present: true, locationId: "booth_seat" },
                },
              },
            }
          : scene,
      ),
      libraries: {
        ...document.libraries,
        characters: [{ id: "alice", name: "Alice" }],
        sets: [
          {
            id: "booth_closeup",
            name: "Booth close-up",
            locations: [
              { id: "booth_seat", name: "Booth seat" },
              { id: "window_side", name: "Window side" },
            ],
          },
          { id: "diner_lobby", name: "Diner lobby", locations: [] },
        ],
      },
    };
    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-1",
      createId: () => "cut-1",
    });
    document = setChangeActiveSetBeat(document, "cut-1", "booth_closeup");

    const onDocumentChange = vi.fn();
    render(
      <ChangeActiveSetBeatFields
        document={document}
        beatId="cut-1"
        onDocumentChange={onDocumentChange}
      />,
    );

    expect(
      screen.getByRole("heading", { name: /start positions on target set/i }),
    ).toBeVisible();
    expect(screen.getByText(/play-start present on this set/i)).toBeVisible();
    expect(screen.getByText(/Alice \(Booth seat\)/i)).toBeVisible();
    expect(screen.getByRole("combobox", { name: /^location override$/i })).toBeVisible();

    await user.selectOptions(
      screen.getByRole("combobox", { name: /^location override$/i }),
      "window_side",
    );
    expect(onDocumentChange).toHaveBeenCalled();
  });
});