import { describe, expect, it } from "vitest";

import { canMarkPathAsElse } from "./beat-path-connection-rules.js";
import { createTestMinimalStoryDocument } from "./story-document-types.js";
import { addInScenePath, updateBeatPathConnection } from "./story-graph-mutations.js";

describe("updateBeatPathConnection", () => {
  it("sets isElse and clears gates on the path", () => {
    const document = createTestMinimalStoryDocument();
    const entryId = document.entry.beatId;
    const targetId = "conn_mut_target";
    const withTarget = {
      ...document,
      beats: [
        ...document.beats,
        {
          id: targetId,
          sceneId: document.entry.sceneId,
          kind: "narration" as const,
          title: "Target",
          body: { text: "" },
        },
      ],
    };
    const withPath = addInScenePath(withTarget, entryId, targetId);
    const pathId = withPath.edges.beat.find((path) => path.fromBeatId === entryId)?.id;
    expect(pathId).toBeDefined();
    const updated = updateBeatPathConnection(withPath, pathId!, {
      isElse: true,
      effects: [{ op: "setFlag", key: "x", value: true }],
    });
    const path = updated.edges.beat.find((item) => item.id === pathId);
    expect(path?.isElse).toBe(true);
    expect(path?.gates).toBeUndefined();
    expect(path?.effects).toEqual([{ op: "setFlag", key: "x", value: true }]);
  });

  function forkDocument() {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const beat = (id: string) => ({
      id,
      sceneId,
      kind: "narration" as const,
      title: id,
      body: { text: "" },
    });
    let document = { ...base, beats: [...base.beats, beat("t_a"), beat("t_b")] };
    document = addInScenePath(document, base.entry.beatId, "t_a");
    document = addInScenePath(document, base.entry.beatId, "t_b");
    const idFor = (to: string) => document.edges.beat.find((path) => path.toBeatId === to)!.id;
    return { document, pathA: idFor("t_a"), pathB: idFor("t_b") };
  }

  it("replaces the first Else when a second sibling path becomes Else", () => {
    const { document, pathA, pathB } = forkDocument();
    const first = updateBeatPathConnection(document, pathA, { isElse: true });
    const second = updateBeatPathConnection(first, pathB, { isElse: true });
    const elseIds = second.edges.beat.filter((path) => path.isElse).map((path) => path.id);
    expect(elseIds).toEqual([pathB]);
  });
});

describe("canMarkPathAsElse", () => {
  it("allows Else on an in-scene narration path", () => {
    const base = createTestMinimalStoryDocument();
    const document = addInScenePath(
      {
        ...base,
        beats: [
          ...base.beats,
          {
            id: "t_n",
            sceneId: base.entry.sceneId,
            kind: "narration" as const,
            title: "t",
            body: { text: "" },
          },
        ],
      },
      base.entry.beatId,
      "t_n",
    );
    const pathId = document.edges.beat[0]!.id;
    expect(canMarkPathAsElse(document, pathId)).toEqual({ allowed: true });
  });

  it("rejects Else for choice and Live Set source beats, and for unknown paths", () => {
    const base = createTestMinimalStoryDocument();
    const withKind = (kind: "choice" | "liveSet") => {
      const document = {
        ...base,
        beats: base.beats.map((beat) =>
          beat.id === base.entry.beatId ? { ...beat, kind } : beat,
        ),
        edges: {
          ...base.edges,
          beat: [
            {
              id: "p1",
              fromBeatId: base.entry.beatId,
              toBeatId: base.entry.beatId,
            },
          ],
        },
      } as unknown as typeof base;
      return canMarkPathAsElse(document, "p1");
    };
    expect(withKind("choice")).toMatchObject({ allowed: false, reason: expect.stringMatching(/choice/i) });
    expect(withKind("liveSet")).toMatchObject({ allowed: false, reason: expect.stringMatching(/live set/i) });
    expect(canMarkPathAsElse(base, "missing")).toEqual({ allowed: false });
  });
});