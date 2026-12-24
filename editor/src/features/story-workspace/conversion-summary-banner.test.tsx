import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";

import {
  ConversionSummaryBanner,
  shouldShowConversionSummaryBanner,
} from "./conversion-summary-banner";

function minimalDocument(): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story_banner",
    title: "Banner test",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: "entry" },
    acts: [{ id: "act", name: "Act", order: 1 }],
    scenes: [{ id: "scene", name: "Scene", entryBeatId: "entry" }],
    beats: [
      {
        id: "entry",
        sceneId: "scene",
        kind: "narration",
        title: "Opening narration",
        body: { text: "Hi" },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: { characters: [], attributes: [], objects: [], sets: [] },
    randomEncounterAllowances: [],
  };
}

describe("ConversionSummaryBanner", () => {
  it("shows the upgrade banner when conversion created Move beats", () => {
    const document = {
      ...minimalDocument(),
      authoringMeta: {
        liveSetBeatsMigration: {
          convertedAt: "2026-06-15T12:00:00.000Z",
          status: "complete" as const,
          summary: {
            moveBeatsCreated: 1,
            timerBeatsCreated: 0,
            liveSetsCreated: 0,
            reactionsMapped: 1,
            skipped: 0,
          },
          leftovers: [],
        },
      },
    };

    expect(shouldShowConversionSummaryBanner(document.authoringMeta.liveSetBeatsMigration)).toBe(
      true,
    );

    render(
      <MemoryRouter>
        <ConversionSummaryBanner storyId="story_banner" document={document} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("live-set-migration-banner")).toHaveTextContent(
      /Story upgraded to Live Set beats/i,
    );
    expect(screen.getByLabelText(/conversion summary/i)).toHaveTextContent(/1 Move beats/);
  });

  it("lists leftovers when migration needs author attention", () => {
    const document = {
      ...minimalDocument(),
      authoringMeta: {
        liveSetBeatsMigration: {
          convertedAt: "2026-06-15T12:00:00.000Z",
          status: "needs_author" as const,
          summary: {
            moveBeatsCreated: 0,
            timerBeatsCreated: 0,
            liveSetsCreated: 0,
            reactionsMapped: 0,
            skipped: 0,
          },
          leftovers: [
            {
              code: "MIGRATION_NEEDS_AUTHOR",
              message: "Legacy follow-path reactions need a manual Live Set rewrite before Play.",
              beatId: "entry",
            },
          ],
        },
      },
    };

    render(
      <MemoryRouter>
        <ConversionSummaryBanner storyId="story_banner" document={document} />
      </MemoryRouter>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(/need your attention/i);
    expect(screen.getByText(/Opening narration/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open beat/i })).toHaveAttribute(
      "href",
      "/stories/story_banner/scenes/scene/beats/entry",
    );
  });

  it("does not render an Open beat link for a leftover whose beat no longer exists", () => {
    const document = {
      ...minimalDocument(),
      authoringMeta: {
        liveSetBeatsMigration: {
          convertedAt: "2026-06-15T12:00:00.000Z",
          status: "needs_author" as const,
          summary: {
            moveBeatsCreated: 0,
            timerBeatsCreated: 0,
            liveSetsCreated: 0,
            reactionsMapped: 0,
            skipped: 0,
          },
          leftovers: [
            { code: "MIGRATION_NEEDS_AUTHOR", message: "Gone.", beatId: "missing_beat" },
          ],
        },
      },
    };

    render(
      <MemoryRouter>
        <ConversionSummaryBanner storyId="story_banner" document={document} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("link", { name: /open beat/i })).not.toBeInTheDocument();
  });
});