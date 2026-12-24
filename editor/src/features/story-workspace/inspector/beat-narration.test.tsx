import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { BeatNarrationInspector } from "./beat-narration.js";

describe("beat-narration inspector", () => {
  it("persists narration text changes via callback", () => {
    const onNarrationTextChange = vi.fn();
    const base = createTestMinimalStoryDocument();

    render(
      <BeatNarrationInspector
        document={base}
        beatId={base.entry.beatId}
        onNarrationTextChange={onNarrationTextChange}
      />,
    );

    const field = screen.getByLabelText(/narration text/i);
    fireEvent.change(field, { target: { value: "Wait in the shadows." } });
    expect(onNarrationTextChange).toHaveBeenCalledWith(
      base.entry.beatId,
      "Wait in the shadows.",
    );
  });

  it("does not use edge vocabulary in the inspector", () => {
    const base = createTestMinimalStoryDocument();
    render(
      <BeatNarrationInspector
        document={base}
        beatId={base.entry.beatId}
        onNarrationTextChange={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /add path/i })).toBeNull();
    expect(screen.queryByText(/outgoing paths/i)).toBeNull();
    expect(screen.queryByLabelText(/^go to$/i)).toBeNull();
    expect(screen.queryByText(/\bedge\b/i)).toBeNull();
  });
});