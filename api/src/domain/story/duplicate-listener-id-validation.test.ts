import { parseStoryDocument, type StoryDocument } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import {
  createMinimalStoryDocument,
  testStoryBeat,
} from "./minimal-story-graph-factory.js";
import { storyValidationService } from "./story-validation-service.js";
import { validateDuplicateListenerIds } from "./duplicate-listener-id-validation.js";

describe("validateDuplicateListenerIds", () => {
  it("warns when the same listener id appears on scene rules and a beat in one scene", () => {
    const base = createMinimalStoryDocument({ storyId: "story_dup_listener" });
    const sceneId = base.entry.sceneId;
    const document: StoryDocument = {
      ...base,
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              sceneRules: [
                {
                  id: "shared_listener",
                  on: "beat.entered",
                  graph: {
                    nodes: [
                      { id: "n_evt", type: "event" },
                      {
                        id: "n_apply",
                        type: "applyEffects",
                        effects: [{ op: "setFlag", key: "x", value: true }],
                      },
                    ],
                    edges: [{ id: "e1", source: "n_evt", target: "n_apply" }],
                  },
                },
              ],
            }
          : scene,
      ),
      beats: [
        ...base.beats,
        testStoryBeat({
          id: "story_dup_listener_move",
          sceneId,
          kind: "moveCharacter",
          title: "Move",
          body: { steps: [] },
          beatListeners: [
            {
              id: "shared_listener",
              on: "beat.entered",
              graph: {
                nodes: [
                  { id: "n_evt2", type: "event" },
                  {
                    id: "n_apply2",
                    type: "applyEffects",
                    effects: [{ op: "setFlag", key: "y", value: true }],
                  },
                ],
                edges: [{ id: "e2", source: "n_evt2", target: "n_apply2" }],
              },
            },
          ],
        }),
      ],
    };

    const issues = validateDuplicateListenerIds(parseStoryDocument(document));
    expect(issues).toEqual([
      expect.objectContaining({
        code: "DUPLICATE_LISTENER_ID",
        sceneId,
        message: expect.stringMatching(/shared_listener/i),
      }),
    ]);
    const wired = storyValidationService.validate(parseStoryDocument(document));
    expect(wired.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DUPLICATE_LISTENER_ID" }),
      ]),
    );
  });

  it("warns when scene rules and Live Set listeners reuse an id in one scene", () => {
    const base = createMinimalStoryDocument({ storyId: "story_dup_ls" });
    const sceneId = base.entry.sceneId;
    const hubId = "story_dup_ls_hub";
    const document: StoryDocument = {
      ...base,
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              sceneRules: [{ id: "rule_a", on: "beat.entered", graph: { nodes: [], edges: [] } }],
            }
          : scene,
      ),
      beats: [
        ...base.beats,
        testStoryBeat({
          id: hubId,
          sceneId,
          kind: "liveSet",
          title: "Hub",
          body: {
            listeners: [{ id: "rule_a", on: "beat.entered", graph: { nodes: [], edges: [] } }],
          },
        }),
      ],
    };

    expect(validateDuplicateListenerIds(parseStoryDocument(document))).toEqual([
      expect.objectContaining({
        code: "DUPLICATE_LISTENER_ID",
        sceneId,
        beatId: hubId,
      }),
    ]);
  });

  it("does not warn when listener ids are unique across hosts in a scene", () => {
    const base = createMinimalStoryDocument({ storyId: "story_unique_listeners" });
    const sceneId = base.entry.sceneId;
    const document: StoryDocument = {
      ...base,
      scenes: base.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              sceneRules: [{ id: "rule_only", on: "beat.entered", graph: { nodes: [], edges: [] } }],
            }
          : scene,
      ),
      beats: [
        ...base.beats,
        testStoryBeat({
          id: "story_unique_listeners_move",
          sceneId,
          kind: "narration",
          title: "Extra",
          body: { text: "" },
          beatListeners: [
            { id: "beat_only", on: "beat.entered", graph: { nodes: [], edges: [] } },
          ],
        }),
      ],
    };

    expect(validateDuplicateListenerIds(parseStoryDocument(document))).toEqual([]);
  });
});