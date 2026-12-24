import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { createSetAndAttach } from "../story-graph-mutations.js";
import { SetContainer } from "./set-container.js";

describe("SetContainer", () => {
  it("renders identity fields for a library set", () => {
    const base = createTestMinimalStoryDocument("story_set_container");
    const sceneId = base.entry.sceneId;
    const document = createSetAndAttach(base, sceneId, {
      name: "Harbor pier",
      id: "harbor_pier",
    });

    render(
      <SetContainer
        document={document}
        storyId="story_set_container"
        sceneId={sceneId}
        setId="harbor_pier"
        storyTitle="Test story"
        onDocumentChange={() => {}}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: /harbor pier/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^id/i)).toBeInTheDocument();
    expect(screen.getByText(/no locations yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^create location$/i })).toBeInTheDocument();
  });
});