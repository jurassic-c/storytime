import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  createTestMinimalStoryDocument,
  type StoryReaction,
} from "../story-document-types.js";
import { createCompleteLiveSetBeatsMigrationStamp } from "@storytime/schema";

import {
  addBeat,
  addInScenePath,
  addTimerAttachment,
  ensureNonChoicePathToBeat,
  setBeatReactions,
  timerAttachmentsForBeat,
} from "../story-graph-mutations.js";
import { BeatReactionsInspector } from "./beat-reactions.js";

function ReactionsHarness({
  initialDocument,
  beatId: beatIdProp,
  onReactionsChange = () => {},
  onDocumentChange = () => {},
}: {
  initialDocument: ReturnType<typeof createTestMinimalStoryDocument>;
  beatId?: string;
  onReactionsChange?: ReturnType<typeof vi.fn>;
  onDocumentChange?: ReturnType<typeof vi.fn>;
}) {
  const [document, setDocument] = useState(initialDocument);
  const beatId = beatIdProp ?? initialDocument.entry.beatId;
  return (
    <BeatReactionsInspector
      document={document}
      beatId={beatId}
      onReactionsChange={(nextBeatId, reactions) => {
        setDocument((current) => setBeatReactions(current, nextBeatId, reactions));
        onReactionsChange(nextBeatId, reactions);
      }}
      onDocumentChange={(next) => {
        setDocument(next);
        onDocumentChange(next);
        const beat = next.beats.find((item) => item.id === beatId);
        if (beat?.reactions) {
          onReactionsChange(beatId, beat.reactions);
        }
      }}
    />
  );
}

function createMergeDisagreementFixture() {
  const entryBeatId = "entry-beat";
  const mergeBeatId = "merge-beat";
  const sceneId = "scene-1";
  let document = createTestMinimalStoryDocument();
  document = {
    ...document,
    entry: { ...document.entry, sceneId, beatId: entryBeatId },
    scenes: [
      {
        id: sceneId,
        name: "Scene",
        entryBeatId,
        attachedSetIds: ["diner_lobby", "booth_closeup"],
        activeSetId: "diner_lobby",
        attachedCharacterIds: [],
      },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId,
        kind: "narration",
        title: "Entry",
        body: { text: "Start" },
      },
      {
        id: "cut_booth",
        sceneId,
        kind: "changeActiveSet",
        title: "Cut booth",
        body: { setId: "booth_closeup" },
      },
      {
        id: "cut_lobby",
        sceneId,
        kind: "changeActiveSet",
        title: "Cut lobby",
        body: { setId: "diner_lobby" },
      },
      {
        id: mergeBeatId,
        sceneId,
        kind: "narration",
        title: "Merge",
        body: { text: "Join" },
      },
    ],
    edges: {
      ...document.edges,
      beat: [
        { id: "e1", fromBeatId: entryBeatId, toBeatId: "cut_booth" },
        { id: "e2", fromBeatId: entryBeatId, toBeatId: "cut_lobby" },
        { id: "e3", fromBeatId: "cut_booth", toBeatId: mergeBeatId },
        { id: "e4", fromBeatId: "cut_lobby", toBeatId: mergeBeatId },
      ],
    },
    libraries: {
      ...document.libraries,
      sets: [
        {
          id: "diner_lobby",
          name: "Diner lobby",
          locations: [{ id: "counter_stool", name: "Counter stool" }],
        },
        { id: "booth_closeup", name: "Booth" },
      ],
      characters: [{ id: "bob", name: "Bob" }],
    },
  };
  return { document, mergeBeatId };
}

describe("beat-reactions inspector", () => {
  it("wires Beat enters to Start timer without redundant event title", () => {
    const onReactionsChange = vi.fn();
    let document = createTestMinimalStoryDocument();
    document = addTimerAttachment(document, document.entry.beatId);

    render(
      <ReactionsHarness
        initialDocument={document}
        onReactionsChange={onReactionsChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));

    const attachmentId = timerAttachmentsForBeat(document, document.entry.beatId)[0]!
      .id;
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: `startTimer:${attachmentId}` },
    });

    expect(onReactionsChange).toHaveBeenCalled();
    const lastCall = onReactionsChange.mock.calls.at(-1);
    const reactions = lastCall?.[1] as Array<{ on: string; do: unknown[] }>;
    expect(reactions.some((r) => r.on === "beat.entered")).toBe(true);
    expect(reactions[0]?.do[0]).toEqual(
      expect.objectContaining({ op: "startTimer" }),
    );
    expect(screen.queryByText(/^event$/i)).toBeNull();
  });

  it("shows Timer filter only when When is Timer completes", () => {
    let document = createTestMinimalStoryDocument();
    document = addTimerAttachment(document, document.entry.beatId);

    render(<ReactionsHarness initialDocument={document} />);

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    expect(screen.queryByLabelText(/^timer$/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/^when$/i), {
      target: { value: "timer.completed" },
    });
    expect(screen.getByLabelText(/^timer$/i)).toBeInTheDocument();
  });

  it("round-trips Reveal Continue with On continue followEdge and auto-creates path", () => {
    const onDocumentChange = vi.fn();
    const base = createTestMinimalStoryDocument();
    const sceneId = base.entry.sceneId;
    const narrationId = base.entry.beatId;
    let doc = addBeat(base, sceneId, "narration", {
      beatId: "hub-beat",
      title: "Hub",
      createId: () => "hub-beat",
    });

    render(
      <ReactionsHarness
        initialDocument={doc}
        beatId={narrationId}
        onDocumentChange={onDocumentChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: "revealContinue" },
    });
    expect(screen.getByLabelText(/on continue/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/on continue/i), {
      target: { value: "goToBeat:hub-beat" },
    });

    expect(onDocumentChange).toHaveBeenCalled();
    const saved = onDocumentChange.mock.calls.at(-1)?.[0] as typeof doc;
    const reactions = saved.beats.find((b) => b.id === narrationId)?.reactions;
    expect(reactions?.[0]?.do[0]).toEqual({ op: "revealContinue" });
    expect(reactions?.[0]?.do[1]).toEqual(
      expect.objectContaining({ op: "followEdge" }),
    );
    const edgeId = (reactions?.[0]?.do[1] as { edgeId: string }).edgeId;
    const edge = saved.edges.beat.find((item) => item.id === edgeId);
    expect(edge?.toBeatId).toBe("hub-beat");
    expect(edge?.kind).not.toBe("choice");
  });

  it("prunes stale outgoing edges when On continue is rewired to another beat", () => {
    const onDocumentChange = vi.fn();
    const sceneId = "scene-1";
    const entryId = "entry";
    const lobbyId = "lobby";
    const colbyId = "colby";
    let doc = createTestMinimalStoryDocument();
    doc = {
      ...doc,
      entry: { ...doc.entry, sceneId, beatId: entryId },
      scenes: [{ id: sceneId, name: "Scene", entryBeatId: entryId }],
      beats: [
        {
          id: entryId,
          sceneId,
          kind: "narration",
          name: "Entry",
          title: "Entry",
          body: { text: "Start" },
        },
        {
          id: lobbyId,
          sceneId,
          kind: "narration",
          name: "Lobby options",
          title: "Lobby options",
          body: { text: "" },
        },
        {
          id: colbyId,
          sceneId,
          kind: "narration",
          name: "Colby enters lobby",
          title: "Colby enters lobby",
          body: { text: "" },
        },
      ],
      edges: {
        ...doc.edges,
        beat: [
          {
            id: "edge_lobby",
            fromBeatId: entryId,
            toBeatId: lobbyId,
            kind: "default",
          },
        ],
      },
    };
    doc = setBeatReactions(doc, entryId, [
      {
        when: "beat.entered",
        do: [
          { op: "revealContinue" },
          { op: "followEdge", edgeId: "edge_lobby" },
        ],
      },
    ]);

    render(
      <ReactionsHarness initialDocument={doc} beatId={entryId} onDocumentChange={onDocumentChange} />,
    );

    fireEvent.change(screen.getByLabelText(/on continue/i), {
      target: { value: `goToBeat:${colbyId}` },
    });

    const saved = onDocumentChange.mock.calls.at(-1)?.[0] as typeof doc;
    const outgoing = saved.edges.beat.filter(
      (path) => path.fromBeatId === entryId && path.kind !== "choice",
    );
    expect(outgoing).toHaveLength(1);
    expect(outgoing[0]?.toBeatId).toBe(colbyId);
  });

  it("prunes orphan outgoing edges when the only reaction is removed", () => {
    const sceneId = "scene-1";
    const entryId = "entry";
    const lobbyId = "lobby";
    let doc = createTestMinimalStoryDocument();
    doc = {
      ...doc,
      entry: { ...doc.entry, sceneId, beatId: entryId },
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
      ],
      edges: {
        ...doc.edges,
        beat: [
          {
            id: "edge_lobby",
            fromBeatId: entryId,
            toBeatId: lobbyId,
            kind: "default",
          },
        ],
      },
    };
    doc = setBeatReactions(doc, entryId, [
      {
        when: "beat.entered",
        do: [
          { op: "revealContinue" },
          { op: "followEdge", edgeId: "edge_lobby" },
        ],
      },
    ]);

    const onDocumentChange = vi.fn();
    function ContainerStyleHarness() {
      const [document, setDocument] = useState(doc);
      return (
        <BeatReactionsInspector
          document={document}
          beatId={entryId}
          onReactionsChange={(id, reactions) => {
            const next = setBeatReactions(document, id, reactions);
            setDocument(next);
            onDocumentChange(next);
          }}
          onDocumentChange={(next) => {
            setDocument(next);
            onDocumentChange(next);
          }}
        />
      );
    }
    render(<ContainerStyleHarness />);

    fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));

    const saved = onDocumentChange.mock.calls.at(-1)?.[0] as typeof doc;
    expect(saved.edges.beat.filter((path) => path.fromBeatId === entryId)).toHaveLength(
      0,
    );
  });

  it("shows a readout with the full Then option label under the Then select", () => {
    let document = createTestMinimalStoryDocument();
    document = addTimerAttachment(document, document.entry.beatId);

    render(<ReactionsHarness initialDocument={document} />);

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: `startTimer:${timerAttachmentsForBeat(document, document.entry.beatId)[0]!.id}` },
    });

    expect(
      screen.getByText("Start timer → Timer on this beat", {
        selector: ".select-readout",
      }),
    ).toBeInTheDocument();
  });

  it("adds Enter set Then with default set pre-filled from scene activeSetId", () => {
    const onReactionsChange = vi.fn();
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      libraries: {
        ...document.libraries,
        sets: [{ id: "diner_lobby", name: "Diner lobby" }],
        characters: [{ id: "bob", name: "Bob" }],
      },
      scenes: document.scenes.map((scene) =>
        scene.id === document.entry.sceneId
          ? {
              ...scene,
              attachedSetIds: ["diner_lobby"],
              activeSetId: "diner_lobby",
            }
          : scene,
      ),
    };

    render(
      <ReactionsHarness
        initialDocument={document}
        onReactionsChange={onReactionsChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: "enterSet" },
    });

    expect(onReactionsChange).toHaveBeenCalled();
    const reactions = onReactionsChange.mock.calls.at(-1)?.[1] as StoryReaction[];
    expect(reactions[0]?.do[0]).toEqual({
      op: "enterSet",
      characterId: "bob",
      setId: "diner_lobby",
    });
    expect(screen.getByText(/Default set ·/i)).toBeInTheDocument();
  });

  it("shows default set varies by branch when merge paths disagree", () => {
    const { document, mergeBeatId } = createMergeDisagreementFixture();

    render(
      <ReactionsHarness initialDocument={document} beatId={mergeBeatId} />,
    );

    expect(screen.getByText(/Default set varies by branch/i)).toBeInTheDocument();
    expect(screen.queryByText(/Default set ·/i)).toBeNull();
  });

  it("does not pre-fill set on Enter or Move Then when merge paths disagree", () => {
    const onReactionsChange = vi.fn();
    const { document, mergeBeatId } = createMergeDisagreementFixture();

    render(
      <ReactionsHarness
        initialDocument={document}
        beatId={mergeBeatId}
        onReactionsChange={onReactionsChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: "enterSet" },
    });

    let reactions = onReactionsChange.mock.calls.at(-1)?.[1] as StoryReaction[];
    expect(reactions[0]?.do[0]).toEqual({
      op: "enterSet",
      characterId: "bob",
      setId: "",
    });

    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: "moveCharacterToLocation" },
    });

    reactions = onReactionsChange.mock.calls.at(-1)?.[1] as StoryReaction[];
    expect(reactions[0]?.do[0]).toEqual({
      op: "moveCharacterToLocation",
      characterId: "bob",
      setId: "",
      locationId: "",
    });
  });

  it("adds Move character to location Then with default set and location", () => {
    const onReactionsChange = vi.fn();
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      libraries: {
        ...document.libraries,
        sets: [
          {
            id: "diner_lobby",
            name: "Diner lobby",
            locations: [{ id: "counter_stool", name: "Counter stool" }],
          },
        ],
        characters: [{ id: "bob", name: "Bob" }],
      },
      scenes: document.scenes.map((scene) =>
        scene.id === document.entry.sceneId
          ? {
              ...scene,
              attachedSetIds: ["diner_lobby"],
              activeSetId: "diner_lobby",
            }
          : scene,
      ),
    };

    render(
      <ReactionsHarness
        initialDocument={document}
        onReactionsChange={onReactionsChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: "moveCharacterToLocation" },
    });

    const reactions = onReactionsChange.mock.calls.at(-1)?.[1] as StoryReaction[];
    expect(reactions[0]?.do[0]).toEqual({
      op: "moveCharacterToLocation",
      characterId: "bob",
      setId: "diner_lobby",
      locationId: "counter_stool",
    });
    expect(screen.getByText(/auto-enter/i)).toBeInTheDocument();
  });

  it("shows Character and Set filters for Character entered set When", () => {
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      libraries: {
        ...document.libraries,
        sets: [{ id: "diner_lobby", name: "Lobby" }],
        characters: [{ id: "bob", name: "Bob" }],
      },
      scenes: document.scenes.map((scene) =>
        scene.id === document.entry.sceneId
          ? { ...scene, attachedSetIds: ["diner_lobby"], activeSetId: "diner_lobby" }
          : scene,
      ),
    };

    render(<ReactionsHarness initialDocument={document} />);
    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^when$/i), {
      target: { value: "characterEnteredSet" },
    });

    expect(screen.getAllByLabelText(/^character$/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/not at scene start/i)).toBeInTheDocument();
  });

  it("omits nested Reveal Continue from On continue options", () => {
    let doc = createTestMinimalStoryDocument();
    doc = addTimerAttachment(doc, doc.entry.beatId);

    render(<ReactionsHarness initialDocument={doc} />);
    fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
    fireEvent.change(screen.getByLabelText(/^then$/i), {
      target: { value: "revealContinue" },
    });

    const onContinue = screen.getByLabelText(/on continue/i);
    const options = Array.from(onContinue.querySelectorAll("option")).map(
      (option) => option.textContent,
    );
    expect(options.some((label) => label?.includes("Reveal Continue"))).toBe(false);
  });
});

function thenFollowEdgeLabels(
  document: ReturnType<typeof createTestMinimalStoryDocument>,
  beatId: string,
): string[] {
  render(<ReactionsHarness initialDocument={document} beatId={beatId} />);
  fireEvent.click(screen.getByRole("button", { name: /add reaction/i }));
  const then = screen.getByLabelText(/^then$/i);
  return Array.from(then.querySelectorAll("option"))
    .map((option) => option.textContent ?? "")
    .filter((label) => label.includes("→"));
}

describe("BeatReactionsInspector path exit labels", () => {
  it('labels a lines-only dialog plain path as "Continue to → …"', () => {
    const sceneId = "story-1_scene_1";
    const targetId = "narration_exit";
    let document = createTestMinimalStoryDocument();
    document = {
      ...document,
      authoringMeta: {
        liveSetBeatsMigration: createCompleteLiveSetBeatsMigrationStamp(
          "2026-01-01T00:00:00.000Z",
        ),
      },
    };
    document = addBeat(document, sceneId, "dialog", {
      beatId: "dlg_lines",
      createId: () => "dlg_lines",
    });
    document = addBeat(document, sceneId, "narration", {
      beatId: targetId,
      createId: () => targetId,
      title: "Next beat",
    });
    document = addInScenePath(document, "dlg_lines", targetId, {
      edgeId: "edge_default",
      createId: () => "edge_default",
    });

    const labels = thenFollowEdgeLabels(document, "dlg_lines");

    expect(labels).toContain("Continue to → Next beat");
  });

  it('labels a choice option path as "Go to → …"', () => {
    const sceneId = "story-1_scene_1";
    const targetId = "branch_target";
    let document = createTestMinimalStoryDocument();
    document = addBeat(document, sceneId, "narration", {
      beatId: targetId,
      createId: () => targetId,
      title: "Branch",
    });
    document = addBeat(document, sceneId, "choice", {
      beatId: "choice_fork",
      createId: () => "choice_fork",
    });
    document = addInScenePath(document, "choice_fork", targetId, {
      edgeId: "edge_choice",
      kind: "choice",
      label: "A",
      createId: () => "edge_choice",
    });

    const labels = thenFollowEdgeLabels(document, "choice_fork");

    expect(labels).toContain("Go to → Branch");
  });

  it('labels a choice beat synthetic default path as "Continue to → …"', () => {
    const sceneId = "story-1_scene_1";
    const targetId = "merge_target";
    let document = createTestMinimalStoryDocument();
    document = addBeat(document, sceneId, "narration", {
      beatId: targetId,
      createId: () => targetId,
      title: "Merge",
    });
    document = addBeat(document, sceneId, "choice", {
      beatId: "choice_merge",
      createId: () => "choice_merge",
    });
    document = ensureNonChoicePathToBeat(document, "choice_merge", targetId, {
      createId: () => "edge_default_merge",
    }).document;

    const labels = thenFollowEdgeLabels(document, "choice_merge");

    expect(labels).toContain("Continue to → Merge");
  });
});