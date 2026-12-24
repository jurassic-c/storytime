/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { createLocationOnSet, createSetAndAttach } from "./story-graph-mutations.js";

describe("createLocationOnSet", () => {
  const base = createTestMinimalStoryDocument("story_loc_mut");
  const sceneId = base.entry.sceneId;
  const withSet = createSetAndAttach(base, sceneId, {
    name: "Harbor pier",
    id: "harbor_pier",
  });

  it("appends nested location with default snake_case id from name", () => {
    const next = createLocationOnSet(withSet, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });

    const set = next.libraries.sets?.find((item) => item.id === "harbor_pier");
    expect(set?.locations).toEqual([
      expect.objectContaining({
        id: "pier_rail",
        name: "Pier rail",
        identity: { idOverride: false },
      }),
    ]);
  });

  it("does not add a duplicate location id on the same set", () => {
    const once = createLocationOnSet(withSet, "harbor_pier", {
      name: "Pier rail",
      id: "pier_rail",
    });
    const twice = createLocationOnSet(once, "harbor_pier", {
      name: "Other rail",
      id: "pier_rail",
    });

    const set = twice.libraries.sets?.find((item) => item.id === "harbor_pier");
    expect(set?.locations).toHaveLength(1);
  });
});