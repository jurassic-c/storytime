/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { beatLayoutForCollision, nudgeBeatAddPosition } from "./beat-add-position.js";

describe("beatLayoutForCollision", () => {
  it("includes fallback positions for beats without persisted layout", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const layout = beatLayoutForCollision(base, sceneId);
    expect(layout[base.entry.beatId]).toEqual({ x: 80, y: 180 });
  });
});

describe("nudgeBeatAddPosition", () => {
  it("returns the center when no beats occupy it", () => {
    expect(nudgeBeatAddPosition({ x: 100, y: 200 }, {})).toEqual({ x: 100, y: 200 });
  });

  it("nudges when another beat node box would overlap", () => {
    const position = nudgeBeatAddPosition(
      { x: 100, y: 200 },
      { "beat-a": { x: 120, y: 210 } },
    );
    expect(position).not.toEqual({ x: 100, y: 200 });
  });
});