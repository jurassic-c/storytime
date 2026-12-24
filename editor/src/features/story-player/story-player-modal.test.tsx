import { render, screen, waitFor } from "@testing-library/react";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE,
  PLAYTEST_UNSUPPORTED_BEAT_MESSAGE,
} from "@storytime/play-runtime";

import {
  STORY_PLAYER_START_FAILURE_MESSAGE,
} from "./story-player-copy";
import { StoryPlayerModal } from "./story-player-modal";
import { setupUser } from "@/test/setup-user";

const minimalStoryResponse = {
  class: ["story"],
  properties: {
    id: "story-1",
    title: "Moonlit Crossing",
    version: "1.0.0",
    updatedAt: "2026-01-01T00:00:00.000Z",
    document: {
      formatVersion: 1,
      id: "story-1",
      title: "Moonlit Crossing",
      version: "1.0.0",
      entry: { actId: "act1", sceneId: "scene1", beatId: "beat1" },
      acts: [{ id: "act1", title: "Act I", order: 1 }],
      scenes: [{ id: "scene1", title: "Scene entry", entryBeatId: "beat1" }],
      beats: [
        {
          id: "beat1",
          sceneId: "scene1",
          kind: "narration",
          title: "Entry beat",
          body: { text: "The bridge is watched tonight." },
        },
      ],
      edges: {
        actScene: [{ id: "e1", fromActId: "act1", toSceneId: "scene1" }],
        sceneBeat: [{ id: "e2", fromSceneId: "scene1", toBeatId: "beat1" }],
        beat: [],
      },
      libraries: {
        characters: [],
        attributes: [],
        objects: [],
        plotElements: [],
        locations: [],
        flags: [],
        assets: [],
      },
      randomEncounterAllowances: [],
    },
  },
  links: [],
  actions: [],
};

describe("StoryPlayerModal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows loading then running with entry narration", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => minimalStoryResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    expect(screen.getByText(/starting playtest/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByText("The bridge is watched tonight."),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/Act I/)).toBeInTheDocument();
    expect(screen.getByText(/Scene entry/)).toBeInTheDocument();
  });

  it("does not close when clicking the overlay scrim", async () => {
    const user = setupUser();
  const onOpenChange = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => minimalStoryResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={onOpenChange}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    const overlay = document.querySelector('[data-state="open"][class*="bg-black"]');
    expect(overlay).toBeTruthy();
    await user.click(overlay as Element);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows terminal status and Play again footer on a dead-end entry beat", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => minimalStoryResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/end of playtest path/i)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /^play again$/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^close$/i })).toHaveLength(1);
  });

  it("Play again restarts without closing the modal", async () => {
    const user = setupUser();
    const onOpenChange = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => minimalStoryResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={onOpenChange}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/end of playtest path/i)).toBeInTheDocument();
    });

    const dialog = screen.getByRole("dialog");
    await user.click(screen.getByRole("button", { name: /^play again$/i }));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    await expect(dialog).toBeVisible();
    expect(
      screen.getByText("The bridge is watched tonight."),
    ).toBeInTheDocument();
  });

  it("shows start-failure footer actions without header Close and focuses Try again", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("network"));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText(STORY_PLAYER_START_FAILURE_MESSAGE),
      ).toBeInTheDocument();
    });

    expect(screen.getAllByRole("button", { name: /^close$/i })).toHaveLength(1);
    const tryAgain = screen.getByRole("button", { name: /^try again$/i });
    await waitFor(() => {
      expect(tryAgain).toHaveFocus();
    });
  });

  it("retries play fetch when Try again is clicked after start failure", async () => {
    const user = setupUser();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue({
        ok: true,
        json: async () => minimalStoryResponse,
      });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^try again$/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^try again$/i }));

    await waitFor(() => {
      expect(
        screen.getByText("The bridge is watched tonight."),
      ).toBeInTheDocument();
    });
  });

  it("shows playtest error alert with Close and Play again for unsupported beats", async () => {
    const unsupportedResponse = {
      ...minimalStoryResponse,
      properties: {
        ...minimalStoryResponse.properties,
        document: {
          ...minimalStoryResponse.properties.document,
          beats: minimalStoryResponse.properties.document.beats.map((beat) =>
            beat.id === "beat1" ? { ...beat, kind: "__unsupported_test_kind__" } : beat,
          ),
        },
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => unsupportedResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        PLAYTEST_UNSUPPORTED_BEAT_MESSAGE,
      );
    });
    expect(screen.getAllByRole("button", { name: /^close$/i })).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: /^play again$/i }),
    ).toBeInTheDocument();
  });

  it("does not show empty narration placeholder on choice beats without prompt", async () => {
    const choiceResponse = {
      ...minimalStoryResponse,
      properties: {
        ...minimalStoryResponse.properties,
        document: {
          ...minimalStoryResponse.properties.document,
          beats: [
            {
              id: "beat1",
              sceneId: "scene1",
              kind: "choice",
              title: "Choice beat",
              body: {},
            },
            {
              id: "beat2",
              sceneId: "scene1",
              kind: "narration",
              title: "After choice",
              body: { text: "You chose." },
            },
          ],
          edges: {
            ...minimalStoryResponse.properties.document.edges,
            beat: [
              {
                id: "edge-a",
                fromBeatId: "beat1",
                toBeatId: "beat2",
                kind: "choice",
                label: "Go",
              },
            ],
          },
        },
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => choiceResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^go$/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/no narration text/i)).toBeNull();
  });

  it("returns focus to the play trigger after Close", async () => {
    const user = setupUser();
    const playRef = createRef<HTMLButtonElement>();
    const onOpenChange = vi.fn();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => minimalStoryResponse,
      }),
    );

    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button ref={playRef} type="button">
            Play story
          </button>
          <StoryPlayerModal
            open={open}
            playHref="/api/stories/story-1"
            storyTitle="Moonlit Crossing"
            onOpenChange={(nextOpen) => {
              onOpenChange(nextOpen);
              setOpen(nextOpen);
            }}
            returnFocusRef={playRef}
          />
        </>
      );
    }

    render(<Harness />);

    await user.click(screen.getByRole("button", { name: /^close$/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(playRef.current).toHaveFocus();
    });
  });

  it("shows an alert with Close and Play again when dialog entry has no lines", async () => {
    const user = setupUser();
    const emptyDialogResponse = {
      ...minimalStoryResponse,
      properties: {
        ...minimalStoryResponse.properties,
        document: {
          ...minimalStoryResponse.properties.document,
          entry: { actId: "act1", sceneId: "scene1", beatId: "dlg" },
          beats: [
            {
              id: "dlg",
              sceneId: "scene1",
              kind: "dialog",
              title: "Empty dialog",
              body: { nodes: [] },
            },
          ],
          authoringMeta: {
            liveSetBeatsMigration: {
              status: "complete",
              migratedAt: "2026-01-01T00:00:00.000Z",
            },
          },
        },
      },
    };
    const dialogWithLinesResponse = {
      ...emptyDialogResponse,
      properties: {
        ...emptyDialogResponse.properties,
        document: {
          ...emptyDialogResponse.properties.document,
          beats: [
            {
              id: "dlg",
              sceneId: "scene1",
              kind: "dialog",
              title: "Talk",
              body: {
                nodes: [{ kind: "line", id: "l1", text: "Fixed line." }],
              },
            },
          ],
        },
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => emptyDialogResponse,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => dialogWithLinesResponse,
        }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE,
      );
    });
    expect(screen.getAllByRole("button", { name: /^close$/i })).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: /^play again$/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^play again$/i }));

    await waitFor(() => {
      expect(screen.getByText("Fixed line.")).toBeInTheDocument();
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders dialog transcript structure and focuses Continue after each line", async () => {
    const user = setupUser();
    const dialogPlayResponse = {
      ...minimalStoryResponse,
      properties: {
        ...minimalStoryResponse.properties,
        document: {
          ...minimalStoryResponse.properties.document,
          entry: { actId: "act1", sceneId: "scene1", beatId: "dlg" },
          beats: [
            {
              id: "dlg",
              sceneId: "scene1",
              kind: "dialog",
              title: "Talk",
              body: {
                nodes: [
                  { kind: "line", id: "l1", text: "Line one." },
                  { kind: "line", id: "l2", text: "Line two." },
                ],
              },
            },
            {
              id: "after",
              sceneId: "scene1",
              kind: "narration",
              title: "After",
              body: { text: "After dialog.", showContinue: true },
            },
          ],
          edges: {
            ...minimalStoryResponse.properties.document.edges,
            beat: [{ id: "exit", fromBeatId: "dlg", toBeatId: "after", kind: "default" }],
          },
          authoringMeta: {
            liveSetBeatsMigration: {
              status: "complete",
              migratedAt: "2026-01-01T00:00:00.000Z",
            },
          },
        },
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => dialogPlayResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Line one.")).toBeInTheDocument();
    });
    expect(document.querySelector("[aria-live='polite']")).toBeInTheDocument();
    expect(screen.getByText("Narrator")).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: /conversation so far/i }),
    ).toBeNull();

    const continueButton = screen.getByRole("button", { name: /^continue$/i });
    await waitFor(() => {
      expect(continueButton).toHaveFocus();
    });

    await user.click(continueButton);

    await waitFor(() => {
      expect(
        screen.getByRole("list", { name: /conversation so far/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Line one.")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("Line two.")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^continue$/i }));

    await waitFor(() => {
      expect(screen.getByLabelText("Current position")).toHaveTextContent(/after/i);
    });
    expect(screen.getByText("After dialog.")).toBeInTheDocument();
  });

  it("omits timer-finished and wall-clock footer copy when awaiting Continue", async () => {
    const continueResponse = {
      properties: {
        id: "story-1",
        title: "Moonlit Crossing",
        document: {
          ...minimalStoryResponse.properties.document,
          beats: [
            {
              id: "beat1",
              sceneId: "scene1",
              kind: "narration",
              title: "Opening",
              body: { text: "The rain stops.", showContinue: true },
            },
            {
              id: "beat2",
              sceneId: "scene1",
              kind: "narration",
              title: "Next",
              body: { text: "You step outside." },
            },
          ],
          edges: {
            ...minimalStoryResponse.properties.document.edges,
            beat: [{ id: "eb1", fromBeatId: "beat1", toBeatId: "beat2" }],
          },
        },
      },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => continueResponse,
      }),
    );

    render(
      <StoryPlayerModal
        open
        playHref="/api/stories/story-1"
        storyTitle="Moonlit Crossing"
        onOpenChange={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^continue$/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/timer finished/i)).toBeNull();
    expect(screen.queryByText(/wall-clock timer/i)).toBeNull();
  });
});