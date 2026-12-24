/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { ENTITY_ID_PATTERN } from "@storytime/schema";

import { createTestMinimalStoryDocument } from "./story-document-types.js";
import {
  getActSceneLayout,
  getBeatLayout,
  getBeatPathAnchors,
  setBeatPathAnchors,
  withActSceneLayout,
} from "./editor-layout.js";
import {
  actSceneFlowEdges,
  addBeat,
  setChangeActiveSetBeat,
  addInScenePath,
  addScene,
  addTimerAttachment,
  setTimerDurationSeconds,
  timerAttachmentsForBeat,
  beatsForScene,
  generateClientId,
  goesToEntryTargets,
  getStoryEntrySceneId,
  inSceneBeatPaths,
  ensureNonChoicePathToBeat,
  setChoicePromptText,
  setNarrationText,
  setNarrationShowContinue,
  setSceneEntryBeat,
  setBeatMachineId,
  setSceneMachineId,
  updateBeatPathTarget,
  deleteBeat,
  deleteBeatPath,
  deleteScene,
  successorBeatIdAfterDelete,
  successorSceneIdAfterDelete,
  setBeatReactions,
  addActAttributeDefinition,
  addStoryAttributeDefinition,
  addSceneAttributeDefinition,
  removeSceneAttributeDefinition,
  setActAttributeValue,
  setStoryAttributeValue,
  setActMachineId,
  setSceneAttributeValue,
} from "./story-graph-mutations.js";
import type { StoryReaction } from "./story-document-types.js";
import {
  listOrphanNarrationPaths,
  pruneUnreferencedOutgoingNarrationEdgesFromBeat,
} from "./orphan-narration-paths.js";

describe("story-graph-mutations seed-beat", () => {
  it("adds a scene with snake_case structural ids by default", () => {
    const base = createTestMinimalStoryDocument();
    const next = addScene(base, { title: "Harbor Watch" });
    const entrySceneId = getStoryEntrySceneId(base);
    const added = next.scenes.find((scene) => scene.id !== entrySceneId);
    expect(added).toBeDefined();
    expect(added!.id).toMatch(ENTITY_ID_PATTERN);
    expect(added!.id).toBe("harbor_watch");
    const entryBeat = next.beats.find((beat) => beat.id === added!.entryBeatId);
    expect(entryBeat).toBeDefined();
    expect(entryBeat!.id).toMatch(ENTITY_ID_PATTERN);
    expect(entryBeat!.id).toBe("harbor_watch_entry");
  });

  it("adds a default narration beat and entryBeatId when adding a scene", () => {
    const base = createTestMinimalStoryDocument();
    const next = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "unused",
    });

    const scene = next.scenes.find((s) => s.id === "scene-2");
    expect(scene).toMatchObject({
      id: "scene-2",
      title: "Scene 2",
      entryBeatId: "beat-2",
    });
    const beat = next.beats.find((b) => b.id === "beat-2");
    expect(beat).toMatchObject({
      id: "beat-2",
      sceneId: "scene-2",
      kind: "narration",
      body: { text: "" },
    });
    expect(beatsForScene(next, "scene-2")).toHaveLength(1);
  });

  it("does not add actScene edges for non-entry scenes", () => {
    const base = createTestMinimalStoryDocument();
    const withTwo = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      createId: () => "x",
    });
    expect(withTwo.edges.actScene).toHaveLength(1);
    expect(getStoryEntrySceneId(withTwo)).toBe(`${base.id}_scene_1`);
    expect(actSceneFlowEdges(withTwo)).toHaveLength(1);
    expect(actSceneFlowEdges(withTwo)[0]?.toSceneId).toBe(`${base.id}_scene_1`);
  });

  it("lists beats for entry beat selector", () => {
    const base = createTestMinimalStoryDocument();
    const withScene = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      createId: () => "x",
    });
    const extraBeat = {
      id: "beat-2b",
      sceneId: "scene-2",
      kind: "narration",
      title: "Alt",
      body: { text: "" },
    };
    const withExtra = {
      ...withScene,
      beats: [...withScene.beats, extraBeat],
    };
    expect(beatsForScene(withExtra, "scene-2").map((b) => b.id)).toEqual([
      "beat-2",
      "beat-2b",
    ]);
    const updated = setSceneEntryBeat(withExtra, "scene-2", "beat-2b");
    expect(
      updated.scenes.find((s) => s.id === "scene-2")?.entryBeatId,
    ).toBe("beat-2b");
  });
});

describe("story-graph-mutations generateClientId", () => {
  it("falls back when randomUUID is unavailable", () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", {
      value: {},
      configurable: true,
    });
    expect(generateClientId()).toMatch(/^id_/);
    Object.defineProperty(globalThis, "crypto", {
      value: original,
      configurable: true,
    });
  });
});

describe("story-graph-mutations timer duration", () => {
  it("does not persist timer duration at or below zero seconds", () => {
    const base = createTestMinimalStoryDocument();
    const beatId = base.entry.beatId;
    let doc = addTimerAttachment(base, beatId, {
      attachmentId: "timer-1",
      createId: () => "timer-1",
    });
    doc = setTimerDurationSeconds(doc, beatId, "timer-1", 0);
    let timer = timerAttachmentsForBeat(doc, beatId)[0];
    expect(timer?.durationMs).toBeGreaterThan(0);

    doc = setTimerDurationSeconds(doc, beatId, "timer-1", -3);
    timer = timerAttachmentsForBeat(doc, beatId)[0];
    expect(timer?.durationMs).toBeGreaterThan(0);
  });
});

describe("story-graph-mutations beat paths", () => {
  it("adds choice beat and in-scene paths with labels", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
  const narrationId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "target-a",
      createId: () => "target-a",
    });
    doc = addInScenePath(doc, narrationId, "choice-1", {
      edgeId: "path-default",
      kind: "default",
      createId: () => "path-default",
    });
    doc = addInScenePath(doc, "choice-1", "target-a", {
      edgeId: "path-a",
      label: "A",
      kind: "choice",
      createId: () => "path-a",
    });

    expect(doc.beats.filter((b) => b.sceneId === sceneId)).toHaveLength(3);
    expect(inSceneBeatPaths(doc, sceneId)).toHaveLength(2);
    expect(
      inSceneBeatPaths(doc, sceneId).find((path) => path.label === "A")?.toBeatId,
    ).toBe("target-a");
    expect(getBeatLayout(doc, sceneId)["choice-1"]).toBeDefined();
  });

  it("updates narration body text", () => {
    const base = createTestMinimalStoryDocument();
    const next = setNarrationText(base, base.entry.beatId, "Line one.");
    const body = next.beats.find((b) => b.id === base.entry.beatId)?.body as {
      text: string;
    };
    expect(body.text).toBe("Line one.");
  });

  it("updates choice prompt body text", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = setChoicePromptText(doc, "choice-1", "Which way?");
    const body = doc.beats.find((b) => b.id === "choice-1")?.body as { text: string };
    expect(body.text).toBe("Which way?");
  });

  it("ensureNonChoicePathToBeat reuses or creates a default path", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const fromBeatId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "target-beat",
      createId: () => "target-beat",
    });

    const first = ensureNonChoicePathToBeat(doc, fromBeatId, "target-beat", {
      createId: () => "edge-auto",
    });
    expect(first.edgeId).toBe("edge-auto");
    expect(first.document.edges.beat).toHaveLength(1);

    const second = ensureNonChoicePathToBeat(first.document, fromBeatId, "target-beat");
    expect(second.edgeId).toBe("edge-auto");
    expect(second.document.edges.beat).toHaveLength(1);
  });

  it("sets cross-scene Goes to target from a choice option to another scene entry beat", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "entry-scene-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addBeat(doc, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-a",
      label: "A",
      kind: "choice",
      createId: () => "path-a",
    });
    doc = updateBeatPathTarget(doc, "path-a", "entry-scene-2");

    expect(doc.edges.beat.find((path) => path.id === "path-a")?.toBeatId).toBe(
      "entry-scene-2",
    );
    expect(inSceneBeatPaths(doc, sceneId)).toHaveLength(0);
  });
});

describe("story-graph-mutations deleteScene", () => {
  it("removes the scene, its beats, related edges, cross-scene paths, and layout hints", () => {
    const base = createTestMinimalStoryDocument();
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addBeat(doc, "scene-2", "narration", {
      beatId: "beat-2b",
      createId: () => "beat-2b",
    });
    doc = addInScenePath(doc, "beat-2", "beat-2b", {
      edgeId: "path-in-2",
      createId: () => "path-in-2",
    });
    doc = addBeat(doc, base.entry.sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-cross",
      kind: "choice",
      createId: () => "path-cross",
    });
    doc = updateBeatPathTarget(doc, "path-cross", "beat-2");
    doc = setBeatPathAnchors(doc, "path-in-2", { from: "e", to: "w" });

    expect(getActSceneLayout(doc)["scene-2"]).toBeDefined();

    const next = deleteScene(doc, "scene-2");
    expect(next).not.toBe(doc);
    expect(next.scenes.some((s) => s.id === "scene-2")).toBe(false);
    expect(next.beats.some((b) => b.sceneId === "scene-2")).toBe(false);
    expect(next.edges.beat.some((p) => p.id === "path-in-2" || p.id === "path-cross")).toBe(
      false,
    );
    expect(getActSceneLayout(next)["scene-2"]).toBeUndefined();
    expect(getBeatPathAnchors(next)["path-in-2"]).toBeUndefined();
    expect(getBeatPathAnchors(next)["path-cross"]).toBeUndefined();
    expect(next.scenes.length).toBe(1);
  });

  it("removes cross-scene path anchors when the target scene is deleted", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addBeat(doc, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-cross",
      kind: "choice",
      createId: () => "path-cross",
    });
    doc = updateBeatPathTarget(doc, "path-cross", "beat-2");
    doc = setBeatPathAnchors(doc, "path-cross", { from: "ne", to: "sw" });

    const next = deleteScene(doc, "scene-2");
    expect(next.edges.beat.some((p) => p.id === "path-cross")).toBe(false);
    expect(getBeatPathAnchors(next)["path-cross"]).toBeUndefined();
  });

  it("leaves the document unchanged when only one scene remains", () => {
    const base = createTestMinimalStoryDocument();
    const next = deleteScene(base, base.entry.sceneId);
    expect(next).toBe(base);
  });

  it("reassigns story entry when the entry scene is removed", () => {
    const base = createTestMinimalStoryDocument();
    const withSecond = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    const next = deleteScene(withSecond, base.entry.sceneId);
    expect(next.entry.sceneId).toBe("scene-2");
    expect(next.entry.beatId).toBe("beat-2");
    expect(getStoryEntrySceneId(next)).toBe("scene-2");
  });

  it("successorSceneIdAfterDelete picks next scene in act or outline", () => {
    const base = createTestMinimalStoryDocument();
    const withSecond = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      createId: () => "scene-2",
    });
    expect(successorSceneIdAfterDelete(withSecond, "scene-2")).toBe(base.entry.sceneId);
    expect(successorSceneIdAfterDelete(withSecond, base.entry.sceneId)).toBe("scene-2");
  });
});

describe("story-graph-mutations deleteBeat", () => {
  it("removes beat, paths, attachments, and followEdge reactions on other beats", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
    });
    doc = addInScenePath(doc, base.entry.beatId, "beat-b", {
      edgeId: "path-to-b",
      createId: () => "path-to-b",
    });
    doc = setBeatPathAnchors(doc, "path-to-b", { from: "ne", to: "sw" });
  const reactions: StoryReaction[] = [
      {
        on: "beat.entered",
        do: [{ op: "followEdge", edgeId: "path-to-b" }],
      },
    ];
    doc = setBeatReactions(doc, base.entry.beatId, reactions);

    const next = deleteBeat(doc, "beat-b");
    expect(next).not.toBe(doc);
    expect(next.beats.some((b) => b.id === "beat-b")).toBe(false);
    expect(next.edges.beat.some((p) => p.id === "path-to-b")).toBe(false);
    expect(getBeatPathAnchors(next)["path-to-b"]).toBeUndefined();
    const entry = next.beats.find((b) => b.id === base.entry.beatId);
    expect(entry?.reactions ?? []).toHaveLength(0);
  });

  it("reassigns entryBeatId when the scene entry beat is removed", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
    });
    const next = deleteBeat(doc, base.entry.beatId);
    const scene = next.scenes.find((s) => s.id === sceneId);
    expect(scene?.entryBeatId).toBe("beat-b");
    expect(next.entry.beatId).toBe("beat-b");
  });

  it("removes cross-scene path anchors when the source beat is deleted", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addScene(base, {
      sceneId: "scene-2",
      beatId: "beat-2",
      title: "Scene 2",
      createId: () => "scene-2",
    });
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
    });
    doc = addBeat(doc, sceneId, "choice", {
      beatId: "choice-1",
      createId: () => "choice-1",
    });
    doc = addInScenePath(doc, "choice-1", undefined, {
      edgeId: "path-cross",
      kind: "choice",
      createId: () => "path-cross",
    });
    doc = updateBeatPathTarget(doc, "path-cross", "beat-2");
    doc = setBeatPathAnchors(doc, "path-cross", { from: "s", to: "n" });
    expect(getBeatPathAnchors(doc)["path-cross"]).toEqual({ from: "s", to: "n" });

    const next = deleteBeat(doc, "choice-1");
    expect(next.edges.beat.some((p) => p.id === "path-cross")).toBe(false);
    expect(getBeatPathAnchors(next)["path-cross"]).toBeUndefined();
  });

  it("leaves the document unchanged when it is the last beat in the scene", () => {
    const base = createTestMinimalStoryDocument();
    const next = deleteBeat(base, base.entry.beatId);
    expect(next).toBe(base);
  });

  it("successorBeatIdAfterDelete picks a neighbor beat", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
    });
    expect(successorBeatIdAfterDelete(doc, sceneId, "beat-b")).toBe(base.entry.beatId);
    expect(successorBeatIdAfterDelete(doc, sceneId, base.entry.beatId)).toBe("beat-b");
  });
});

describe("setSceneMachineId rename cascade", () => {
  it("rewrites entry, edges, beat sceneId, and layout when scene id changes", () => {
    const base = createTestMinimalStoryDocument();
    const oldSceneId = base.entry.sceneId;
    const beatId = base.entry.beatId;
    const withLayout = withActSceneLayout(base, {
      [oldSceneId]: { x: 12, y: 34 },
    });

    const next = setSceneMachineId(withLayout, oldSceneId, "renamed_scene", true);

    expect(next.scenes.some((scene) => scene.id === oldSceneId)).toBe(false);
    expect(next.scenes.find((scene) => scene.id === "renamed_scene")?.identity).toEqual(
      { idOverride: true },
    );
    expect(next.entry.sceneId).toBe("renamed_scene");
    expect(next.beats.find((beat) => beat.id === beatId)?.sceneId).toBe(
      "renamed_scene",
    );
    expect(next.edges.actScene[0]?.toSceneId).toBe("renamed_scene");
    expect(getActSceneLayout(next).renamed_scene).toEqual({ x: 12, y: 34 });
  });

  it("does not rename when the target scene id is already taken", () => {
    const base = createTestMinimalStoryDocument();
    const entrySceneId = base.entry.sceneId;
    const withSecond = addScene(base, {
      sceneId: "second_scene",
      beatId: "second_scene_entry",
      title: "Second",
      createId: () => "unused",
    });

    const next = setSceneMachineId(withSecond, "second_scene", entrySceneId, true);

    expect(next.scenes.some((scene) => scene.id === "second_scene")).toBe(true);
    expect(next.scenes.find((scene) => scene.id === "second_scene")?.identity).toEqual(
      { idOverride: true },
    );
  });
});

describe("setActMachineId rename cascade", () => {
  it("rewrites entry actId and actScene edges when act id changes", () => {
    const base = createTestMinimalStoryDocument();
    const oldActId = base.acts[0]!.id;

    const next = setActMachineId(base, oldActId, "renamed_act", true);

    expect(next.acts.some((act) => act.id === oldActId)).toBe(false);
    expect(next.entry.actId).toBe("renamed_act");
    expect(next.edges.actScene[0]?.fromActId).toBe("renamed_act");
    expect(next.acts.find((act) => act.id === "renamed_act")?.identity).toEqual({
      idOverride: true,
    });
  });
});

describe("addStoryAttributeDefinition", () => {
  it("stores the definition and value on storyAttributeValues", () => {
    const base = createTestMinimalStoryDocument("story-root-attrs");
    const withDefinition = addStoryAttributeDefinition(base, {
      machineName: "difficulty_label",
      label: "Difficulty label",
      valueType: "string",
    });
    expect(withDefinition.entityAttributeDefinitions?.story).toHaveLength(1);
    const withValue = setStoryAttributeValue(withDefinition, "difficulty_label", "Normal");
    expect(withValue.storyAttributeValues?.difficulty_label).toBe("Normal");
  });
});

describe("addActAttributeDefinition", () => {
  it("stores the definition and allows per-act values", () => {
    const base = createTestMinimalStoryDocument();
    const actId = base.acts[0]!.id;
    const withDefinition = addActAttributeDefinition(base, {
      machineName: "chapter_index",
      label: "Chapter index",
      valueType: "integer",
    });
    expect(withDefinition.entityAttributeDefinitions?.act).toHaveLength(1);
    const withValue = setActAttributeValue(withDefinition, actId, "chapter_index", 3);
    expect(withValue.acts[0]?.attributeValues?.chapter_index).toBe(3);
  });
});

describe("setBeatMachineId rename cascade", () => {
  it("rewrites entry, scene entryBeatId, and beat edges when beat id changes", () => {
    const base = createTestMinimalStoryDocument();
    const oldBeatId = base.entry.beatId;
    const sceneId = base.entry.sceneId;

    const next = setBeatMachineId(base, oldBeatId, "renamed_beat", true);

    expect(next.beats.some((beat) => beat.id === oldBeatId)).toBe(false);
    expect(next.entry.beatId).toBe("renamed_beat");
    expect(next.scenes[0]?.entryBeatId).toBe("renamed_beat");
    expect(next.edges.sceneBeat[0]?.toBeatId).toBe("renamed_beat");
    expect(next.beats.find((beat) => beat.id === "renamed_beat")?.identity).toEqual({
      idOverride: true,
    });
    expect(next.beats.find((beat) => beat.id === "renamed_beat")?.sceneId).toBe(sceneId);
  });
});

describe("story-graph-mutations removeSceneAttributeDefinition", () => {
  it("removes instance values for false and zero (falsy but present)", () => {
    const storyId = "story-remove-def";
    let document = addSceneAttributeDefinition(createTestMinimalStoryDocument(storyId), {
      machineName: "visited",
      label: "Visited",
      valueType: "boolean",
    });
    document = addSceneAttributeDefinition(document, {
      machineName: "tension_level",
      label: "Tension",
      valueType: "integer",
    });
    const sceneId = document.scenes[0]!.id;
    document = setSceneAttributeValue(document, sceneId, "visited", false);
    document = setSceneAttributeValue(document, sceneId, "tension_level", 0);

    document = removeSceneAttributeDefinition(document, "visited");
    expect(document.scenes[0]?.attributeValues?.visited).toBeUndefined();
    expect(document.scenes[0]?.attributeValues?.tension_level).toBe(0);

    document = removeSceneAttributeDefinition(document, "tension_level");
    expect(document.scenes[0]?.attributeValues).toBeUndefined();
    expect(
      document.entityAttributeDefinitions?.scene?.some((d) => d.machineName === "visited"),
    ).toBe(false);
    expect(
      document.entityAttributeDefinitions?.scene?.some(
        (d) => d.machineName === "tension_level",
      ),
    ).toBe(false);
  });

  it("adds changeActiveSet beat with scene active set as default body.setId", () => {
    let document = createTestMinimalStoryDocument();
    const sceneId = document.entry.sceneId;
    document = {
      ...document,
      scenes: document.scenes.map((scene) =>
        scene.id === sceneId
          ? {
              ...scene,
              attachedSetIds: ["stage_a", "stage_b"],
              activeSetId: "stage_b",
            }
          : scene,
      ),
    };

    document = addBeat(document, sceneId, "changeActiveSet", {
      beatId: "cut-1",
      createId: () => "cut-1",
    });

    const cut = document.beats.find((beat) => beat.id === "cut-1");
    expect(cut?.kind).toBe("changeActiveSet");
    expect(cut?.body).toEqual({ setId: "stage_b" });
  });

  it("setChangeActiveSetBeat updates body.setId", () => {
    let document = createTestMinimalStoryDocument();
    document = addBeat(document, document.entry.sceneId, "changeActiveSet", {
      beatId: "cut-1",
      createId: () => "cut-1",
    });
    document = setChangeActiveSetBeat(document, "cut-1", "booth_closeup");
    expect(document.beats.find((beat) => beat.id === "cut-1")?.body).toEqual({
      setId: "booth_closeup",
    });
  });

  it("clears cut overrides when Set to activate changes", () => {
    let document = createTestMinimalStoryDocument();
    document = addBeat(document, document.entry.sceneId, "changeActiveSet", {
      beatId: "cut-1",
      createId: () => "cut-1",
    });
    document = {
      ...document,
      beats: document.beats.map((beat) =>
        beat.id === "cut-1"
          ? {
              ...beat,
              body: {
                setId: "stage_a",
                characterLocationOverrides: { alice: "booth_seat" },
              },
            }
          : beat,
      ),
    };
    document = setChangeActiveSetBeat(document, "cut-1", "stage_b");
    expect(document.beats.find((beat) => beat.id === "cut-1")?.body).toEqual({
      setId: "stage_b",
    });
  });

  it("labels cross-scene Goes to targets from Name, not legacy title fields", () => {
    const storyId = "story_goes_to";
    let document = createTestMinimalStoryDocument(storyId);
    document = addBeat(document, document.entry.sceneId, "choice");
    const choiceBeatId = document.beats.find((beat) => beat.kind === "choice")!.id;
    document = addScene(document);
    const scene2 = document.scenes[1]!;
    scene2.name = "Scene 2";
    delete (scene2 as { title?: string }).title;
    const entryBeat2 = document.beats.find(
      (beat) => beat.id === scene2.entryBeatId,
    )!;
    entryBeat2.name = "Entry beat — Scene 2";
    delete (entryBeat2 as { title?: string }).title;

    const targets = goesToEntryTargets(document, choiceBeatId);
    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Entry beat — Scene 2 — Scene 2 entry",
        }),
      ]),
    );
  });
});

describe("setBeatReactions", () => {
  it("prunes unreferenced outgoing edges when reactions are cleared", () => {
    const sceneId = "scene-1";
    const entryId = "entry";
    const lobbyId = "lobby";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      entry: { ...document.entry, sceneId, beatId: entryId },
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          name: "Entry",
          title: "Entry",
          body: { text: "" },
          reactions: [
            {
              when: "beat.entered",
              do: [{ op: "followEdge", edgeId: "edge_lobby" }],
            },
          ],
        },
        {
          id: lobbyId,
          sceneId,
          kind: "narration",
          name: "Lobby",
          title: "Lobby",
          body: { text: "" },
        },
      ],
      edges: {
        ...document.edges,
        beat: [
          { id: "edge_lobby", fromBeatId: entryId, toBeatId: lobbyId, kind: "default" },
        ],
      },
    };

    document = setBeatPathAnchors(document, "edge_lobby", { from: "s", to: "n" });

    document = setBeatReactions(document, entryId, []);

    expect(document.edges.beat).toHaveLength(0);
    expect(listOrphanNarrationPaths(document)).toHaveLength(0);
    expect(getBeatPathAnchors(document)).toEqual({});
  });
});

describe("narration fork topology without followEdge", () => {
  it("keeps multiple outgoing edges from entry when reactions are empty (no story-wide prune on save)", () => {
    const sceneId = "scene-1";
    const entryId = "entry";
    const cutAId = "cut-a";
    const cutBId = "cut-b";
    const document = {
      ...createTestMinimalStoryDocument(),
      entry: { ...createTestMinimalStoryDocument().entry, sceneId, beatId: entryId },
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          name: "Entry",
          title: "Entry",
          body: { text: "" },
          reactions: [],
        },
        {
          id: cutAId,
          sceneId,
          kind: "cut",
          name: "Cut A",
          title: "Cut A",
          body: { setId: "stage_a" },
        },
        {
          id: cutBId,
          sceneId,
          kind: "cut",
          name: "Cut B",
          title: "Cut B",
          body: { setId: "stage_b" },
        },
      ],
      edges: {
        ...createTestMinimalStoryDocument().edges,
        beat: [
          { id: "edge_a", fromBeatId: entryId, toBeatId: cutAId, kind: "default" },
          { id: "edge_b", fromBeatId: entryId, toBeatId: cutBId, kind: "default" },
        ],
      },
    };

    const outgoing = document.edges.beat.filter(
      (path) => path.fromBeatId === entryId && path.kind !== "choice",
    );
    expect(outgoing).toHaveLength(2);
    expect(listOrphanNarrationPaths(document)).toHaveLength(2);
  });
});

describe("pruneUnreferencedOutgoingNarrationEdgesFromBeat", () => {
  it("keeps scene-graph edges on converted stamped stories without reaction followEdge", () => {
    const sceneId = "scene-1";
    const entryId = "entry";
    const choiceId = "choice_fork";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: {
          convertedAt: "2026-01-01T00:00:00.000Z",
          status: "complete",
          summary: {
            moveBeatsCreated: 0,
            timerBeatsCreated: 0,
            liveSetsCreated: 0,
            reactionsMapped: 0,
            skipped: 0,
          },
          leftovers: [],
        },
      },
      entry: { ...document.entry, sceneId, beatId: entryId },
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          name: "Entry",
          title: "Entry",
          body: { text: "Hi" },
        },
        {
          id: choiceId,
          sceneId,
          kind: "choice",
          name: "Fork",
          title: "Fork",
          body: { text: "" },
        },
      ],
      edges: {
        ...document.edges,
        beat: [
          { id: "edge_entry_choice", fromBeatId: entryId, toBeatId: choiceId },
          { id: "edge_orphan", fromBeatId: entryId, toBeatId: choiceId },
        ],
      },
    };
  document = setBeatReactions(document, entryId, []);
    expect(
      document.edges.beat.filter((path) => path.fromBeatId === entryId),
    ).toHaveLength(2);
  });

  it("removes orphan non-choice outgoing edges from a narration beat after rewire", () => {
    const sceneId = "scene-1";
    const entryId = "entry";
    const lobbyId = "lobby";
    const colbyId = "colby";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      entry: { ...document.entry, sceneId, beatId: entryId },
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          name: "Entry",
          title: "Entry",
          body: { text: "" },
        },
        {
          id: lobbyId,
          sceneId,
          kind: "narration",
          name: "Lobby",
          title: "Lobby",
          body: { text: "" },
        },
        {
          id: colbyId,
          sceneId,
          kind: "narration",
          name: "Colby",
          title: "Colby",
          body: { text: "" },
        },
      ],
      edges: {
        ...document.edges,
        beat: [
          { id: "edge_lobby", fromBeatId: entryId, toBeatId: lobbyId, kind: "default" },
        ],
      },
    };
    document = addInScenePath(document, entryId, colbyId, {
      edgeId: "edge_colby",
      createId: () => "edge_colby",
    });
    const reactions: StoryReaction[] = [
      {
        when: "beat.entered",
        do: [{ op: "followEdge", edgeId: "edge_colby" }],
      },
    ];
    document = setBeatReactions(document, entryId, reactions);
    document = pruneUnreferencedOutgoingNarrationEdgesFromBeat(document, entryId);

    const outgoing = document.edges.beat.filter(
      (path) => path.fromBeatId === entryId && path.kind !== "choice",
    );
    expect(outgoing).toHaveLength(1);
    expect(outgoing[0]?.id).toBe("edge_colby");
  });

  it("keeps choice edges and edges still referenced by reactions", () => {
    const sceneId = "scene-1";
    const choiceId = "choice_fork";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      entry: { ...document.entry, sceneId, beatId: choiceId },
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: choiceId }],
      beats: [
        {
          id: choiceId,
          sceneId,
          kind: "choice",
          name: "Fork",
          title: "Fork",
          body: { text: "" },
        },
        {
          id: "path_a",
          sceneId,
          kind: "narration",
          name: "A",
          title: "A",
          body: { text: "" },
        },
        {
          id: "path_b",
          sceneId,
          kind: "narration",
          name: "B",
          title: "B",
          body: { text: "" },
        },
      ],
      edges: {
        ...document.edges,
        beat: [
          { id: "edge_a", fromBeatId: choiceId, toBeatId: "path_a", kind: "choice" },
          { id: "edge_b", fromBeatId: choiceId, toBeatId: "path_b", kind: "choice" },
        ],
      },
    };
    document = setBeatReactions(document, choiceId, [
      {
        when: "beat.entered",
        do: [{ op: "followEdge", edgeId: "edge_a" }],
      },
    ]);
    const pruned = pruneUnreferencedOutgoingNarrationEdgesFromBeat(document, choiceId);
    expect(pruned.edges.beat).toHaveLength(2);
  });
});

describe("narration body mutations", () => {
  it("keeps showContinue when narration text changes", () => {
    const base = createTestMinimalStoryDocument();
    const beatId = base.entry.beatId;
    const withContinue = setNarrationShowContinue(base, beatId, true);
    const updated = setNarrationText(withContinue, beatId, "Updated copy.");

    const body = updated.beats.find((beat) => beat.id === beatId)?.body as {
      text?: string;
      showContinue?: boolean;
    };
    expect(body.text).toBe("Updated copy.");
    expect(body.showContinue).toBe(true);
  });
});

describe("deleteBeatPath", () => {
  it("removes the targeted beat edge and leaves other edges intact", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const entryId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat_mid",
      createId: () => "beat_mid",
    });
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "beat_end",
      createId: () => "beat_end",
    });
    doc = addInScenePath(doc, entryId, "beat_end", {
      edgeId: "edge_direct",
      createId: () => "edge_direct",
    });
    doc = addInScenePath(doc, "beat_mid", "beat_end", {
      edgeId: "edge_mid_end",
      createId: () => "edge_mid_end",
    });

    const next = deleteBeatPath(doc, "edge_direct");
    expect(next.edges.beat.map((edge) => edge.id)).toEqual(["edge_mid_end"]);
  });

  it("clears followEdge references in Live Set listeners and legacy reactions", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "liveSet", {
      beatId: "beat_hub",
      createId: () => "beat_hub",
    });
    doc = addBeat(doc, sceneId, "narration", {
      beatId: "beat_next",
      createId: () => "beat_next",
    });
    doc = addInScenePath(doc, "beat_hub", "beat_next", {
      edgeId: "edge_hub_next",
      createId: () => "edge_hub_next",
    });
    doc = {
      ...doc,
      beats: doc.beats.map((beat) =>
        beat.id === "beat_hub"
          ? {
              ...beat,
              body: {
                listeners: [
                  {
                    id: "listener_1",
                    on: "beat.entered",
                    follow: { edgeId: "edge_hub_next" },
                  },
                ],
              },
            }
          : beat,
      ),
    };

    const next = deleteBeatPath(doc, "edge_hub_next");
    expect(next.edges.beat).toHaveLength(0);
    const hub = next.beats.find((beat) => beat.id === "beat_hub");
    const listeners = (hub?.body as { listeners?: Array<{ follow?: { edgeId: string } }> })
      ?.listeners;
    expect(listeners?.[0]?.follow).toBeUndefined();
  });

  it("returns the same document when pathId does not exist", () => {
    const base = createTestMinimalStoryDocument();
    expect(deleteBeatPath(base, "missing_edge")).toBe(base);
  });

  it("removes the anchor entry when a path is deleted", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
    });
    doc = addInScenePath(doc, base.entry.beatId, "beat-b", {
      edgeId: "edge-ab",
      createId: () => "edge-ab",
    });
    doc = setBeatPathAnchors(doc, "edge-ab", { from: "s", to: "n" });
    const next = deleteBeatPath(doc, "edge-ab");
    expect(getBeatPathAnchors(next)["edge-ab"]).toBeUndefined();
  });
});

describe("beat path presentation anchors", () => {
  it("keeps edges.beat rows identical when anchors are set alongside addInScenePath", () => {
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "beat-b",
      createId: () => "beat-b",
    });
    const plain = addInScenePath(doc, base.entry.beatId, "beat-b", {
      edgeId: "edge-ab",
      kind: "default",
      createId: () => "edge-ab",
    });
    const withAnchors = setBeatPathAnchors(plain, "edge-ab", {
      from: "s",
      to: "n",
    });
    expect(withAnchors.edges.beat).toEqual(plain.edges.beat);
    expect(JSON.stringify(withAnchors.edges.beat[0])).toBe(
      JSON.stringify(plain.edges.beat[0]),
    );
  });
});