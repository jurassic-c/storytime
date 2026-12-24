import {
  convertLiveSetApplyToSceneRules,
  createCompleteLiveSetBeatsMigrationStamp,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { InMemoryStoryRepository } from "../adapters/persistence/in-memory/story-repository.js";
import { createMinimalStoryDocument } from "../domain/story/minimal-story-graph-factory.js";
import {
  formatConversionRunSummary,
  runLiveSetApplyConversion,
} from "./convert-live-set-apply-logic.js";

function withLiveSetApply(document: StoryDocument): StoryDocument {
  const sceneId = document.entry.sceneId;
  document.authoringMeta = {
    liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
      "2026-01-01T00:00:00.000Z",
    ),
  };
  document.beats.push({
    id: "hub_ls",
    sceneId,
    kind: "liveSet",
    title: "Hub",
    beatListeners: [],
    body: {
      listeners: [
        {
          id: "lst_fx",
          on: "beat.entered",
          when: { beatId: document.entry.beatId },
          graph: {
            nodes: [
              { id: "lst_fx_event", type: "event" },
              {
                id: "lst_fx_apply",
                type: "applyEffects",
                effects: [{ op: "setFlag", key: "converted", value: true }],
              },
            ],
            edges: [
              { id: "lst_fx_edge", source: "lst_fx_event", target: "lst_fx_apply" },
            ],
          },
        },
      ],
    },
  });
  return document;
}

describe("runLiveSetApplyConversion", () => {
  it("converts and saves only changed stories; dry-run writes nothing", async () => {
    const repo = new InMemoryStoryRepository();
    const changedDoc = withLiveSetApply(
      createMinimalStoryDocument({ storyId: "story_changed" }),
    );
    const unchangedDoc = createMinimalStoryDocument({ storyId: "story_clean" });
    const now = new Date("2026-06-01T12:00:00.000Z");

    repo.createSync({
      id: "story_changed",
      ownerAccountId: "acct",
      title: "Changed",
      version: changedDoc.version,
      document: changedDoc,
      createdAt: now,
      updatedAt: now,
    });
    repo.createSync({
      id: "story_clean",
      ownerAccountId: "acct",
      title: "Clean",
      version: unchangedDoc.version,
      document: unchangedDoc,
      createdAt: now,
      updatedAt: now,
    });

    const dry = await runLiveSetApplyConversion({
      stories: [
        (await repo.findById("story_changed"))!,
        (await repo.findById("story_clean"))!,
      ],
      storyRepository: repo,
      dryRun: true,
      now,
    });
    expect(dry.storiesChanged).toBe(1);
    expect(dry.storiesWritten).toBe(0);
    expect(
      convertLiveSetApplyToSceneRules((await repo.findById("story_changed"))!.document)
        .changed,
    ).toBe(true);

    const live = await runLiveSetApplyConversion({
      stories: [(await repo.findById("story_changed"))!],
      storyRepository: repo,
      dryRun: false,
      now,
    });
    expect(live.storiesWritten).toBe(1);

    const after = (await repo.findById("story_changed"))!;
    expect(
      convertLiveSetApplyToSceneRules(after.document).changed,
    ).toBe(false);

    const formatted = formatConversionRunSummary(dry);
    expect(formatted).toMatch(/story_changed/);
    expect(formatted).toMatch(/dry-run/i);
  });
});