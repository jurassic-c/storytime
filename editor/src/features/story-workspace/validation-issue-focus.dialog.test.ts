import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  resolveValidationBeatEditorFocus,
  validationIssueUsesBeatEditor,
} from "./validation-issue-focus.js";

describe("validation focus for dialog beats", () => {
  it("routes EMPTY_DIALOG_LINE_TEXT to the line textarea via dialogNodeId", () => {
    const base = createTestMinimalStoryDocument();
    const document = {
      ...base,
      beats: [
        ...base.beats,
        {
          id: "dlg",
          sceneId: base.entry.sceneId,
          kind: "dialog",
          name: "Dialog",
          title: "Dialog",
          body: { nodes: [] },
          beatListeners: [],
        },
      ],
    };
    const issue = {
      code: "EMPTY_DIALOG_LINE_TEXT",
      message: "Dialog line text cannot be empty.",
      beatId: "dlg",
      path: "beats/dlg/body/nodes/ln1/text",
    };
    expect(validationIssueUsesBeatEditor(issue)).toBe(true);
    expect(resolveValidationBeatEditorFocus(document, issue)).toEqual({
      beatId: "dlg",
      dialogNodeId: "ln1",
    });
  });
});