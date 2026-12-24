import {
  convertLiveSetApplyToSceneRules,
  createEmptyLiveSetApplyConversionSummary,
  type LiveSetApplyConversionSummary,
} from "@storytime/schema";

import type { StoryRecord, StoryRepository } from "../domain/ports/story-repository.js";

export type StoryConversionOutcome = {
  storyId: string;
  title: string;
  changed: boolean;
  summary: LiveSetApplyConversionSummary;
};

export type ConversionRunSummary = {
  storiesScanned: number;
  storiesChanged: number;
  storiesWritten: number;
  liveSetsLeftEmpty: number;
  liveSetsSkippedUnparseable: number;
  dryRun: boolean;
  outcomes: StoryConversionOutcome[];
};

export async function runLiveSetApplyConversion(input: {
  stories: StoryRecord[];
  storyRepository: StoryRepository;
  dryRun: boolean;
  now?: Date;
}): Promise<ConversionRunSummary> {
  const now = input.now ?? new Date();
  const outcomes: StoryConversionOutcome[] = [];
  let storiesChanged = 0;
  let storiesWritten = 0;

  for (const story of input.stories) {
    const { document, changed, summary } = convertLiveSetApplyToSceneRules(
      story.document,
    );
    if (changed) {
      storiesChanged += 1;
      if (!input.dryRun) {
        await input.storyRepository.update({
          id: story.id,
          title: story.title,
          document,
          updatedAt: now,
        });
        storiesWritten += 1;
      }
    }
    outcomes.push({
      storyId: story.id,
      title: story.title,
      changed,
      summary,
    });
  }

  const aggregateSkipped = outcomes.reduce(
    (total, outcome) => total + outcome.summary.liveSetsSkippedUnparseable,
    0,
  );
  const aggregateEmpty = outcomes.reduce(
    (total, outcome) => total + outcome.summary.liveSetsLeftEmpty,
    0,
  );

  return {
    storiesScanned: input.stories.length,
    storiesChanged,
    storiesWritten: input.dryRun ? 0 : storiesWritten,
    dryRun: input.dryRun,
    liveSetsSkippedUnparseable: aggregateSkipped,
    liveSetsLeftEmpty: aggregateEmpty,
    outcomes,
  };
}

export function formatConversionRunSummary(summary: ConversionRunSummary): string {
  const lines: string[] = [
    `Live Set apply → Scene rules conversion${summary.dryRun ? " (dry-run)" : ""}`,
    `Stories scanned: ${summary.storiesScanned}`,
    `Stories changed: ${summary.storiesChanged}`,
    `Stories written: ${summary.storiesWritten}`,
    `Live Sets left empty: ${summary.liveSetsLeftEmpty}`,
  ];
  if (summary.liveSetsSkippedUnparseable > 0) {
    lines.push(`Live Sets skipped (unparseable body): ${summary.liveSetsSkippedUnparseable}`);
  }

  for (const outcome of summary.outcomes) {
    if (!outcome.changed) {
      continue;
    }
    const parts = [
      `sceneRulesCreated=${outcome.summary.sceneRulesCreated}`,
      `listenersMoved=${outcome.summary.listenersMoved}`,
      `listenersSplit=${outcome.summary.listenersSplit.length}`,
      `listenersRenamed=${outcome.summary.listenersRenamed.length}`,
      `liveSetsLeftEmpty=${outcome.summary.liveSetsLeftEmpty}`,
    ];
    lines.push(`- ${outcome.storyId} (${outcome.title}): ${parts.join(", ")}`);
    for (const rename of outcome.summary.listenersRenamed) {
      lines.push(`    renamed ${rename.from} → ${rename.to}`);
    }
    for (const split of outcome.summary.listenersSplit) {
      lines.push(
        `    split ${split.fromId} → scene rule ${split.sceneRuleId}, follow ${split.followListenerId}`,
      );
    }
  }

  if (summary.storiesChanged === 0) {
    lines.push("No stories required conversion.");
  }

  return lines.join("\n");
}