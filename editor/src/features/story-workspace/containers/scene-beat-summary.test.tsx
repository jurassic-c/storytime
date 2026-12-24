import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import {
  SceneBeatSummary,
  SceneBeatSummaryEmptyState,
  SCENE_BEAT_EMPTY_COPY,
} from "./scene-beat-summary.js";

describe("SceneBeatSummary", () => {
  it("renders read-only kind, id, title, and hint", () => {
    const document = createTestMinimalStoryDocument();
    const beatId = document.entry.beatId;
    render(
      <SceneBeatSummary
        document={document}
        beatId={beatId}
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.getByRole("heading", { level: 3, name: /entry beat/i })).toBeInTheDocument();
    expect(screen.getByText(/narration beat/i)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(beatId))).toBeInTheDocument();
    expect(screen.getByText(/details are edited in the beat editor/i)).toBeInTheDocument();
  });

  it("shows empty copy when no beat is selected", () => {
    render(<SceneBeatSummaryEmptyState />);
    expect(screen.getByText(SCENE_BEAT_EMPTY_COPY)).toBeInTheDocument();
  });
});