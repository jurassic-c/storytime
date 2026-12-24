import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";
import { render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import type { ValidationBeatEditorFocusState } from "@/features/story-workspace/validation-issue-focus";
import { setupUser } from "@/test/setup-user";

import { LiveSetBeatShell } from "./live-set-beat-shell.js";
import { LiveSetStackedBody } from "./live-set-stacked-body.js";

type Layout = "desktop" | "stacked";

const HUB = "live_hub";

function followListener(id: string, on: "beat.entered" | "timer.completed") {
  return {
    id,
    on,
    ...(on === "beat.entered" ? { when: { beatId: HUB } } : {}),
    graph: { nodes: [{ id: `${id}_evt`, type: "event" as const }], edges: [] },
  };
}

function beatListener(id: string, on: "beat.entered" | "timer.completed") {
  return {
    id,
    on,
    ...(on === "beat.entered" ? { when: { beatId: HUB } } : {}),
    graph: {
      nodes: [
        { id: `${id}_evt`, type: "event" as const },
        {
          id: `${id}_apply`,
          type: "applyEffects" as const,
          effects: [{ op: "setFlag" as const, key: id, value: true }],
        },
      ],
      edges: [{ id: `${id}_edge`, source: `${id}_evt`, target: `${id}_apply` }],
    },
  };
}

function documentWith(options: {
  followIds: string[];
  beatIds: string[];
}): StoryGraphDocument {
  return {
    formatVersion: 1,
    id: "story-regions",
    title: "Regions",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: HUB },
    entityAttributeDefinitions: { story: [], act: [], scene: [], beat: [], character: [] },
    acts: [{ id: "act", title: "Act", order: 1 }],
    scenes: [
      {
        id: "scene",
        name: "Scene",
        title: "Scene",
        entryBeatId: HUB,
        identity: { idOverride: false },
      },
    ],
    beats: [
      {
        id: HUB,
        sceneId: "scene",
        kind: "liveSet",
        title: "Hub",
        body: {
          listeners: options.followIds.map((id, index) =>
            followListener(id, index === 0 ? "beat.entered" : "timer.completed"),
          ),
        },
        beatListeners: options.beatIds.map((id, index) =>
          beatListener(id, index === 0 ? "beat.entered" : "timer.completed"),
        ),
        identity: { idOverride: false },
      },
    ],
    edges: { actScene: [], sceneBeat: [], beat: [] },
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
      liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
        "2026-01-01T00:00:00.000Z",
      ),
    },
  };
}

/** Stateful parent: re-creates the focus object on every render, like the page does. */
function Host({
  layout,
  document,
  initialFocus,
}: {
  layout: Layout;
  document: StoryGraphDocument;
  initialFocus: ValidationBeatEditorFocusState | null;
}) {
  const [focus, setFocus] = useState(initialFocus);
  const [doc, setDoc] = useState(document);
  const beat = doc.beats.find((item) => item.id === HUB)!;
  return (
    <MemoryRouter>
      <button
        type="button"
        onClick={() =>
          setFocus((current) => ({
            beatId: HUB,
            listenerId: "lst_f1",
            token: (current?.token ?? 0) + 1,
          }))
        }
      >
        Re-issue focus
      </button>
      {layout === "desktop" ? (
        <LiveSetBeatShell
          document={doc}
          beatId={HUB}
          onDocumentChange={setDoc}
          validationBeatEditorFocus={focus ? { ...focus } : null}
        />
      ) : (
        <LiveSetStackedBody
          document={doc}
          beat={beat}
          onDocumentChange={setDoc}
          validationBeatEditorFocus={focus ? { ...focus } : null}
        />
      )}
    </MemoryRouter>
  );
}

async function openStackedSections(user: ReturnType<typeof setupUser>) {
  for (const name of ["Beat listeners", "Follow-path listeners"]) {
    const summary = Array.from(window.document.querySelectorAll("summary")).find(
      (node) => node.textContent?.trim() === name,
    );
    expect(summary, `${name} accordion`).toBeTruthy();
    await user.click(summary!);
  }
}

async function renderHost(layout: Layout, host: Parameters<typeof Host>[0]) {
  const user = setupUser();
  render(<Host {...host} />);
  if (layout === "stacked") {
    await openStackedSections(user);
  }
  return user;
}

function selectButtons(index: number) {
  return screen.getAllByRole("button", { name: new RegExp(`^Select listener ${index}:`, "i") });
}

function toolbarMode() {
  return screen.getByTestId("live-set-listener-graph-toolbar").getAttribute("data-toolbar-mode");
}

describe.each<Layout>(["desktop", "stacked"])("Live Set regions (%s)", (layout) => {
  const twoAndTwo = () =>
    documentWith({ followIds: ["lst_f1", "lst_f2"], beatIds: ["bl_1", "bl_2"] });

  it("switches between Beat listeners and Follow-path listeners when selecting", async () => {
    const user = await renderHost(layout, {
      layout,
      document: twoAndTwo(),
      initialFocus: null,
    });
    expect(toolbarMode()).toBe("followPathListeners");

    await user.click(selectButtons(2)[0]!);
    expect(toolbarMode()).toBe("beatListeners");
    expect(selectButtons(2)[0]).toHaveAttribute("aria-current", "true");

    await user.click(selectButtons(2)[1]!);
    expect(toolbarMode()).toBe("followPathListeners");
    expect(selectButtons(2)[1]).toHaveAttribute("aria-current", "true");
  });

  it("refocuses the same validation listener when the issue is clicked again", async () => {
    const user = await renderHost(layout, {
      layout,
      document: twoAndTwo(),
      initialFocus: { beatId: HUB, listenerId: "lst_f1", token: 1 },
    });
    await user.click(selectButtons(2)[0]!);
    expect(toolbarMode()).toBe("beatListeners");

    await user.click(screen.getByRole("button", { name: /re-issue focus/i }));

    expect(toolbarMode()).toBe("followPathListeners");
    expect(selectButtons(1)[1]).toHaveAttribute("aria-current", "true");
  });

  it("defaults to Beat listeners when there are no follow-path listeners", async () => {
    await renderHost(layout, {
      layout,
      document: documentWith({ followIds: [], beatIds: ["bl_1"] }),
      initialFocus: null,
    });
    expect(toolbarMode()).toBe("beatListeners");
    expect(selectButtons(1)[0]).toHaveAttribute("aria-current", "true");
    expect(
      within(screen.getByTestId("live-set-listener-graph-toolbar")).getByText(/^Apply effects$/),
    ).toBeInTheDocument();
  });
});
