import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { renameEntityId } from "./entity-id-rename.js";
import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";
import { validateSceneEntityIds } from "./entity-scene-id-validation.js";

function documentWithSecondScene(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_rename" });
  const entrySceneId = base.entry.sceneId;
  const entryBeatId = base.entry.beatId;
  const secondSceneId = "harbor_watch";
  const secondBeatId = "harbor_watch_entry";

  return parseStoryDocument({
    ...base,
    scenes: [
      ...base.scenes,
      {
        id: secondSceneId,
        name: "Harbor Watch",
        entryBeatId: secondBeatId,
        identity: { idOverride: false },
      },
    ],
    beats: [
      ...base.beats,
      {
        id: secondBeatId,
        sceneId: secondSceneId,
        kind: "narration",
        title: "Harbor entry",
        body: { text: "" },
      },
    ],
    edges: {
      ...base.edges,
      sceneBeat: [
        ...base.edges.sceneBeat,
        {
          id: `${base.id}_edge_scene_beat_harbor`,
          fromSceneId: secondSceneId,
          toBeatId: secondBeatId,
        },
      ],
    },
    clientHints: {
      editor: {
        layout: {
          actScene: {
            [entrySceneId]: { x: 10, y: 20 },
            [secondSceneId]: { x: 100, y: 200 },
          },
          beat: {
            [entrySceneId]: { [entryBeatId]: { x: 1, y: 2 } },
            [secondSceneId]: { [secondBeatId]: { x: 3, y: 4 } },
          },
        },
      },
    },
  });
}

describe("renameEntityId (scene)", () => {
  it("updates scene id, entry, actScene edges, sceneBeat edges, beat sceneId, and layout keys", () => {
    const before = documentWithSecondScene();
    const oldId = "harbor_watch";
    const newId = "dock_yard";

    const after = renameEntityId(before, "scene", oldId, newId);

    expect(after.scenes.some((scene) => scene.id === oldId)).toBe(false);
    const documentWithGatePath = parseStoryDocument({
      ...before,
      edges: {
        ...before.edges,
        beat: [
          {
            id: "path_gate_scene",
            fromBeatId: before.entry.beatId,
            gates: [{ op: "gt", key: `scenes.${oldId}.tension_level`, value: 0 }],
          },
        ],
      },
    });
    const afterGateRewrite = renameEntityId(documentWithGatePath, "scene", oldId, newId);
    expect(afterGateRewrite.edges.beat[0]?.gates?.[0]).toEqual(
      expect.objectContaining({ key: `scenes.${newId}.tension_level` }),
    );

    expect(after.scenes.find((scene) => scene.id === newId)?.name).toBe(
      "Harbor Watch",
    );

    const renamedBeat = after.beats.find((beat) => beat.id === "harbor_watch_entry");
    expect(renamedBeat?.sceneId).toBe(newId);

    expect(after.entry.sceneId).toBe(before.entry.sceneId);

    expect(
      after.edges.sceneBeat.some((edge) => edge.fromSceneId === newId),
    ).toBe(true);
    expect(
      after.edges.sceneBeat.some((edge) => edge.fromSceneId === oldId),
    ).toBe(false);

    const hints = after.clientHints as {
      editor?: { layout?: { actScene?: Record<string, unknown>; beat?: Record<string, unknown> } };
    };
    expect(hints.editor?.layout?.actScene?.[newId]).toEqual({ x: 100, y: 200 });
    expect(hints.editor?.layout?.actScene?.[oldId]).toBeUndefined();
    expect(hints.editor?.layout?.beat?.[newId]).toBeDefined();
    expect(hints.editor?.layout?.beat?.[oldId]).toBeUndefined();

    expect(validateSceneEntityIds(after)).toEqual([]);
  });

  it("rewrites entry.sceneId when the entry scene is renamed", () => {
    const before = createMinimalStoryDocument({ storyId: "story_entry_rename" });
    const oldEntrySceneId = before.entry.sceneId;
    const newId = "opening_dock";

    const after = renameEntityId(
      parseStoryDocument(before),
      "scene",
      oldEntrySceneId,
      newId,
    );

    expect(after.entry.sceneId).toBe(newId);
    expect(after.edges.actScene[0]?.toSceneId).toBe(newId);
    expect(after.edges.sceneBeat[0]?.fromSceneId).toBe(newId);
  });

  it("is a no-op when old and new ids match", () => {
    const before = documentWithSecondScene();
    const after = renameEntityId(before, "scene", "harbor_watch", "harbor_watch");
    expect(after).toBe(before);
  });

  it("does not rename when the target scene id already exists", () => {
    const before = documentWithSecondScene();
    const entrySceneId = before.entry.sceneId;
    const after = renameEntityId(before, "scene", "harbor_watch", entrySceneId);
    expect(after).toBe(before);
  });
});

describe("renameEntityId (act)", () => {
  it("updates act id, entry, actScene edges, layout keys, and gate paths", () => {
    const before = createMinimalStoryDocument({ storyId: "story_act_rename" });
    const oldActId = before.acts[0]!.id;
    const newActId = "opening_act";

    const withLayout = parseStoryDocument({
      ...before,
      clientHints: {
        editor: {
          layout: {
            actScene: {
              [oldActId]: { x: 10, y: 20 },
              [before.entry.sceneId]: { x: 100, y: 40 },
            },
          },
        },
      },
      beats: before.beats.map((beat) => ({
        ...beat,
        enterGates: [{ op: "gt", key: `acts.${oldActId}.chapter`, value: 0 }],
      })),
    });

    const after = renameEntityId(withLayout, "act", oldActId, newActId);

    expect(after.acts.some((act) => act.id === oldActId)).toBe(false);
    expect(after.acts[0]?.id).toBe(newActId);
    expect(after.entry.actId).toBe(newActId);
    expect(after.edges.actScene[0]?.fromActId).toBe(newActId);

    const hints = after.clientHints as {
      editor?: { layout?: { actScene?: Record<string, unknown> } };
    };
    expect(hints.editor?.layout?.actScene?.[newActId]).toEqual({ x: 10, y: 20 });
    expect(hints.editor?.layout?.actScene?.[oldActId]).toBeUndefined();
    expect(after.beats[0]?.enterGates?.[0]).toEqual(
      expect.objectContaining({ key: `acts.${newActId}.chapter` }),
    );
  });
});

describe("renameEntityId (beat)", () => {
  it("updates beat id, entry, scene entryBeatId, edges, and layout keys", () => {
    const before = createMinimalStoryDocument({ storyId: "story_beat_rename" });
    const sceneId = before.entry.sceneId;
    const oldBeatId = before.entry.beatId;
    const secondBeatId = "second_beat";
    const withSecond = parseStoryDocument({
      ...before,
      beats: [
        ...before.beats,
        {
          id: secondBeatId,
          sceneId,
          kind: "narration",
          name: "Second",
          body: { text: "" },
        },
      ],
      edges: {
        ...before.edges,
        beat: [
          {
            id: "path_to_second",
            fromBeatId: oldBeatId,
            toBeatId: secondBeatId,
          },
        ],
      },
      clientHints: {
        editor: {
          layout: {
            beat: {
              [sceneId]: {
                [oldBeatId]: { x: 1, y: 2 },
                [secondBeatId]: { x: 3, y: 4 },
              },
            },
          },
        },
      },
    });

    const newBeatId = "opening_narration";
    const after = renameEntityId(withSecond, "beat", oldBeatId, newBeatId);

    expect(after.beats.some((beat) => beat.id === oldBeatId)).toBe(false);
    expect(after.entry.beatId).toBe(newBeatId);
    expect(after.scenes[0]?.entryBeatId).toBe(newBeatId);
    expect(after.edges.beat[0]?.fromBeatId).toBe(newBeatId);
    expect(after.edges.sceneBeat[0]?.toBeatId).toBe(newBeatId);

    const hints = after.clientHints as {
      editor?: { layout?: { beat?: Record<string, Record<string, unknown>> } };
    };
    expect(hints.editor?.layout?.beat?.[sceneId]?.[newBeatId]).toEqual({ x: 1, y: 2 });
    expect(hints.editor?.layout?.beat?.[sceneId]?.[oldBeatId]).toBeUndefined();

    const documentWithGatePath = parseStoryDocument({
      ...withSecond,
      edges: {
        ...withSecond.edges,
        beat: [
          {
            id: "path_gate_beat",
            fromBeatId: oldBeatId,
            gates: [{ op: "gt", key: `beats.${oldBeatId}.mood`, value: 0 }],
          },
        ],
      },
    });
    const afterGateRewrite = renameEntityId(
      documentWithGatePath,
      "beat",
      oldBeatId,
      newBeatId,
    );
    expect(afterGateRewrite.edges.beat[0]?.gates?.[0]).toEqual(
      expect.objectContaining({ key: `beats.${newBeatId}.mood` }),
    );
  });

  it("rewrites Live Set listener when.beatId and when.timerBeatId (T-11)", () => {
    const base = createMinimalStoryDocument({ storyId: "story_listener_filter_rename" });
    const sceneId = base.entry.sceneId;
    const oldBeatId = "move_beat";
    const timerBeatId = "timer_beat";
    const withLiveSet = parseStoryDocument({
      ...base,
      beats: [
        ...base.beats,
        {
          id: timerBeatId,
          sceneId,
          kind: "timer",
          title: "Timer",
          body: { durationMs: 500 },
        },
        {
          id: oldBeatId,
          sceneId,
          kind: "moveCharacter",
          title: "Move",
          body: { steps: [] },
        },
        {
          id: "hub",
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [
              {
                id: "listener_timer",
                on: "timer.completed",
                when: { timerBeatId, beatId: oldBeatId },
              },
            ],
          },
        },
      ],
    });

    const newBeatId = "walk_beat";
    const after = renameEntityId(withLiveSet, "beat", oldBeatId, newBeatId);

    const hub = after.beats.find((beat) => beat.id === "hub");
    const listeners = (hub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(listeners?.[0]?.when).toEqual({ timerBeatId, beatId: newBeatId });
  });
});