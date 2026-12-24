import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { createCharacterAndAttach } from "../story-graph-mutations.js";
import { ContainerColumn } from "./container-column.js";
import { SceneCharactersPanel } from "./scene-characters-panel.js";
import { SIDEBAR_WIDTH_CLAMP } from "./sidebar-width.js";

describe("ContainerColumn", () => {
  it("applies pixel width at fields min without horizontal clip on Characters actions", () => {
    let document = createTestMinimalStoryDocument("col-char");
    const sceneId = document.entry.sceneId;
    document = createCharacterAndAttach(document, sceneId, {
      name: "Alyssa Vale",
      id: "alyssa",
      idOverride: false,
    });

    const { container } = render(
      <MemoryRouter>
        <ContainerColumn
          slot="left"
          complementaryLabel="Beat graph"
          widthVariant="fields"
          pixelWidth={SIDEBAR_WIDTH_CLAMP.fields.min}
          columnId="test-left-col"
          resizableDesktop
        >
          <SceneCharactersPanel
            document={document}
            sceneId={sceneId}
            onDocumentChange={() => {}}
          />
        </ContainerColumn>
      </MemoryRouter>,
    );

    const aside = screen.getByRole("complementary", { name: /beat graph/i });
    expect(aside).toHaveStyle({ width: `${SIDEBAR_WIDTH_CLAMP.fields.min}px` });
    expect(aside).toHaveAttribute("id", "test-left-col");

    const asideEl = aside as HTMLElement;
    expect(asideEl.scrollWidth).toBeLessThanOrEqual(asideEl.clientWidth + 1);
    expect(container.querySelector(".overflow-x-auto")).toBeNull();
  });
});