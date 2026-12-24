import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DialogLinesPanel } from "./dialog-lines-panel";

describe("DialogLinesPanel", () => {
  it("mounts an aria-live region before the first line is announced", () => {
    render(
      <DialogLinesPanel
        transcript={[]}
        currentLine={{ speakerLabel: "Narrator", text: "Opening line." }}
      />,
    );

    expect(screen.getByRole("region", { name: /conversation/i })).toBeInTheDocument();
    const liveRegion = document.querySelector("[aria-live='polite']");
    expect(liveRegion).toBeInTheDocument();
    expect(screen.queryByText("Opening line.")).toBeNull();

    return waitFor(() => {
      expect(screen.getByText("Opening line.")).toBeInTheDocument();
    });
  });
});