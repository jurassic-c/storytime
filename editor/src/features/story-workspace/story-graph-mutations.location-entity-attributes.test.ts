import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  addLocationAttributeDefinition,
  createLocationOnSet,
  createSetAndAttach,
  setLocationAttributeValue,
} from "./story-graph-mutations.js";

function documentWithLocation() {
  const base = createTestMinimalStoryDocument("story_loc_attrs");
  const sceneId = base.entry.sceneId;
  const withSet = createSetAndAttach(base, sceneId, {
    name: "Harbor pier",
    id: "harbor_pier",
  });
  return createLocationOnSet(withSet, "harbor_pier", {
    name: "Pier rail",
    id: "pier_rail",
  });
}

describe("story-graph-mutations location entity attributes", () => {
  it("addLocationAttributeDefinition appends to entityAttributeDefinitions.location", () => {
    const document = documentWithLocation();
    const next = addLocationAttributeDefinition(document, {
      machineName: "capacity",
      label: "Capacity",
      valueType: "integer",
    });
    expect(next.entityAttributeDefinitions?.location).toEqual([
      { machineName: "capacity", label: "Capacity", valueType: "integer" },
    ]);
  });

  it("setLocationAttributeValue updates nested libraries.sets[].locations[].attributeValues", () => {
    const document = addLocationAttributeDefinition(documentWithLocation(), {
      machineName: "capacity",
      label: "Capacity",
      valueType: "integer",
    });
    const next = setLocationAttributeValue(document, "harbor_pier", "pier_rail", "capacity", 12);
    const location = next.libraries.sets?.[0]?.locations?.[0];
    expect(location?.attributeValues).toEqual({ capacity: 12 });
  });
});