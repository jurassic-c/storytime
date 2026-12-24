import { describe, expect, it } from "vitest";

import { resolveAttributePath, setAttributePath } from "./attribute-path-resolver.js";
import type { LiveAttributeTree } from "./live-state-bootstrap.js";

function sampleTree(): LiveAttributeTree {
  return {
    story: { id: "story_1", name: "Story", quest_phase: "start" },
    acts: { act_1: { id: "act_1", name: "Act" } },
    scenes: {
      opening_scene: { id: "opening_scene", name: "Open", tension_level: 2 },
    },
    beats: {},
    characters: {
      alice: { id: "alice", name: "Alice", resolve: 3 },
    },
    locations: {
      loc_cellar: { id: "loc_cellar", name: "Cellar", visits: 2 },
    },
  };
}

describe("attribute-path-resolver", () => {
  it("resolves story, act, and scene field paths", () => {
    const tree = sampleTree();
    expect(resolveAttributePath(tree, "story.quest_phase")).toBe("start");
    expect(resolveAttributePath(tree, "acts.act_1.name")).toBe("Act");
    expect(resolveAttributePath(tree, "scenes.opening_scene.tension_level")).toBe(2);
    expect(resolveAttributePath(tree, "scenes.missing.tension_level")).toBeUndefined();
    expect(resolveAttributePath(tree, "characters.alice.name")).toBe("Alice");
    expect(resolveAttributePath(tree, "characters.alice.resolve")).toBe(3);
  });

  it("sets values on existing entity objects only", () => {
    const tree = sampleTree();
    expect(
      setAttributePath(tree, "scenes.opening_scene.tension_level", 5),
    ).toBe(true);
    expect(tree.scenes.opening_scene.tension_level).toBe(5);
    expect(setAttributePath(tree, "scenes.unknown.field", 1)).toBe(false);
    expect(setAttributePath(tree, "characters.alice.name", "Alicia")).toBe(true);
    expect(tree.characters.alice.name).toBe("Alicia");
  });

  it("resolves and sets location-scoped attribute paths", () => {
    const tree = sampleTree();
    expect(resolveAttributePath(tree, "locations.loc_cellar.visits")).toBe(2);
    expect(resolveAttributePath(tree, "locations.unknown.visits")).toBeUndefined();
    expect(setAttributePath(tree, "locations.loc_cellar.visits", 5)).toBe(true);
    expect(tree.locations.loc_cellar.visits).toBe(5);
    expect(setAttributePath(tree, "locations.unknown.visits", 1)).toBe(false);
  });
});