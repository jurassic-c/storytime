import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "../story-document-types.js";
import { BeatEmittedEventsPanel } from "./beat-emitted-events-panel.js";

describe("BeatEmittedEventsPanel", () => {
  it("lists narration lifecycle labels", () => {
    const document = createTestMinimalStoryDocument();
    const beatId = document.entry.beatId;
    render(<BeatEmittedEventsPanel document={document} beatId={beatId} />);
    expect(screen.getByText("Beat enters")).toBeVisible();
    expect(screen.getByText("Beat ends")).toBeVisible();
  });

  it("lists dialog lifecycle labels", () => {
    const document = createTestMinimalStoryDocument();
    const dialogId = "dialog_emitted";
    document.beats.push({
      id: dialogId,
      sceneId: document.entry.sceneId,
      kind: "dialog",
      name: "Talk",
      title: "Talk",
      body: { nodes: [] },
      identity: { idOverride: false },
    });
    render(<BeatEmittedEventsPanel document={document} beatId={dialogId} />);
    expect(screen.getByText("Beat enters")).toBeVisible();
    expect(screen.getByText("Beat ends")).toBeVisible();
  });

  it("lists choice lifecycle labels", () => {
    const document = createTestMinimalStoryDocument();
    const choiceId = "choice_emitted";
    document.beats.push({
      id: choiceId,
      sceneId: document.entry.sceneId,
      kind: "choice",
      name: "Fork",
      title: "Fork",
      body: { text: "" },
      identity: { idOverride: false },
    });
    render(<BeatEmittedEventsPanel document={document} beatId={choiceId} />);
    expect(screen.getByText("Beat enters")).toBeVisible();
    expect(screen.getByText("Beat ends")).toBeVisible();
  });

  it("lists change active set lifecycle labels only", () => {
    const document = createTestMinimalStoryDocument();
    const cutId = "cut_emitted";
    document.beats.push({
      id: cutId,
      sceneId: document.entry.sceneId,
      kind: "changeActiveSet",
      name: "Cut",
      title: "Cut",
      body: { setId: "stage_a" },
      identity: { idOverride: false },
    });
    render(<BeatEmittedEventsPanel document={document} beatId={cutId} />);
    expect(screen.getByText("Beat enters")).toBeVisible();
    expect(screen.getByText("Beat ends")).toBeVisible();
    expect(screen.queryByText("Timer finished")).toBeNull();
    expect(screen.queryByText("Character entered set")).toBeNull();
  });

  it("lists timer beat lifecycle and timer finished labels", () => {
    const document = createTestMinimalStoryDocument();
    const timerId = "timer_emitted";
    document.beats.push({
      id: timerId,
      sceneId: document.entry.sceneId,
      kind: "timer",
      name: "Countdown",
      title: "Countdown",
      body: { durationMs: 1000 },
      identity: { idOverride: false },
    });
    render(<BeatEmittedEventsPanel document={document} beatId={timerId} />);
    expect(screen.getByText("Timer finished")).toBeVisible();
  });
});