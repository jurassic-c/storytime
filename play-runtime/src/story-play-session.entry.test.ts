import { describe, expect, it } from "vitest";

import { createReferenceEntryDocument } from "./fixtures/reference-entry-document.js";
import { StoryPlaySession } from "./story-play-session.js";

describe("StoryPlaySession entry", () => {
  it("starts at document.entry with context titles and narration", () => {
    const document = createReferenceEntryDocument();
    const session = new StoryPlaySession(document);
    const viewModel = session.getViewModel();

    expect(viewModel.position).toEqual(document.entry);
    expect(viewModel.contextTitles).toEqual({
      actTitle: "Act I",
      sceneTitle: "Scene entry",
      beatTitle: "Entry beat",
    });
    expect(viewModel.narrationText).toBe("The bridge is watched tonight.");
    expect(viewModel.phase).toBe("terminal");
  });

  it("uses persisted name fields when title was stripped at save", () => {
    const document = createReferenceEntryDocument("persisted_names");
    document.acts[0] = { id: document.acts[0]!.id, name: "Act I" };
    document.scenes[0] = {
      id: document.scenes[0]!.id,
      name: "Scene entry",
      entryBeatId: document.scenes[0]!.entryBeatId,
    };
    document.beats[0] = {
      ...document.beats[0]!,
      name: "Entry beat",
      title: undefined,
    };

    const session = new StoryPlaySession(document);
    expect(session.getViewModel().contextTitles).toEqual({
      actTitle: "Act I",
      sceneTitle: "Scene entry",
      beatTitle: "Entry beat",
    });
  });

  it("bootstraps empty live state when libraries are empty", () => {
    const document = createReferenceEntryDocument();
    const session = new StoryPlaySession(document);
    const live = session.getLiveState();

    expect(live.attributes.story.id).toBe(document.id);
    expect(Object.keys(live.attributes.scenes).length).toBe(document.scenes.length);
    expect(live.flags.size).toBe(0);
    expect(live.inventory.size).toBe(0);
  });
});