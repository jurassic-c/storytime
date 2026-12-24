import {
  createCompleteLiveSetBeatsMigrationStamp,
  storyDocumentForExport,
  parseStoryDocumentWithoutMigration,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

describe("storyEffectSchema relative ops", () => {
  it("parses and round-trips increment decrement toggle on Live Set apply", () => {
    const raw = {
      formatVersion: 1,
      id: "story_export_fx",
      title: "Export fx",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_1", beatId: "live_hub" },
      acts: [{ id: "act_1", name: "Act" }],
      scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "live_hub" }],
      beats: [
        {
          id: "live_hub",
          sceneId: "scene_1",
          kind: "liveSet",
          name: "Hub",
          body: {
            listeners: [
              {
                id: "listener_1",
                on: "beat.entered",
                graph: {
                  nodes: [
                    { id: "n_evt", type: "event" },
                    {
                      id: "n_apply",
                      type: "applyEffects",
                      effects: [
                        { op: "increment", key: "scenes.scene_1.fear", delta: 2 },
                        { op: "decrement", key: "visit_counter" },
                        { op: "toggle", key: "scenes.scene_1.lights_on" },
                      ],
                    },
                  ],
                  edges: [{ id: "e1", source: "n_evt", target: "n_apply" }],
                },
              },
            ],
          },
        },
      ],
      edges: { actScene: [], sceneBeat: [], beat: [] },
      entityAttributeDefinitions: {
        story: [],
        act: [],
        scene: [
          { machineName: "fear", label: "Fear", valueType: "integer" },
          { machineName: "lights_on", label: "Lights", valueType: "boolean" },
        ],
        beat: [],
        character: [],
      },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
        sets: [],
      },
      randomEncounterAllowances: [],
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp("2020-01-01T00:00:00.000Z"),
      },
    };

    const parsed = parseStoryDocumentWithoutMigration(raw);
    const exported = storyDocumentForExport(parsed);
    const roundTrip = parseStoryDocumentWithoutMigration(exported);

    const effects = (
      roundTrip.beats[0]?.body as {
        listeners: Array<{
          graph: { nodes: Array<{ effects?: unknown[] }> };
        }>;
      }
    ).listeners[0]?.graph.nodes[1]?.effects;

    expect(effects).toEqual([
      { op: "increment", key: "scenes.scene_1.fear", delta: 2 },
      { op: "decrement", key: "visit_counter" },
      { op: "toggle", key: "scenes.scene_1.lights_on" },
    ]);
    expect(roundTrip.formatVersion).toBe(1);
  });

  it("preserves isElse on beat edges through export round-trip", () => {
    const raw = {
      formatVersion: 1,
      id: "story_else_export",
      title: "Else export",
      version: "1.0.0",
      entry: { actId: "act_1", sceneId: "scene_1", beatId: "beat_entry" },
      acts: [{ id: "act_1", name: "Act", order: 1 }],
      scenes: [{ id: "scene_1", name: "Scene", entryBeatId: "beat_entry" }],
      beats: [
        {
          id: "beat_entry",
          sceneId: "scene_1",
          kind: "narration",
          title: "Entry",
          body: { text: "Hi" },
        },
      ],
      edges: {
        actScene: [{ id: "edge_act_scene", fromActId: "act_1", toSceneId: "scene_1" }],
        sceneBeat: [{ id: "edge_scene_beat", fromSceneId: "scene_1", toBeatId: "beat_entry" }],
        beat: [
          {
            id: "edge_else",
            fromBeatId: "beat_entry",
            toBeatId: "beat_entry",
            isElse: true,
          },
        ],
      },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        sets: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    };

    const parsed = parseStoryDocumentWithoutMigration(raw);
    const exported = storyDocumentForExport(parsed);
    const roundTrip = parseStoryDocumentWithoutMigration(exported);
    expect(roundTrip.edges.beat[0]?.isElse).toBe(true);
  });
});