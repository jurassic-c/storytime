import {
  defaultEntityAttributeDefinitions,
  emptyStoryLibraries,
  migrateLiveSetBeatsOnLoad,
  MIGRATION_AMBIGUOUS_FOLLOW_CODE,
  MIGRATION_CONTINUE_WITH_WAIT_CODE,
  MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
  MIGRATION_SHARED_WAIT_EVENT_CODE,
  MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE,
  MIGRATION_TIMER_WAIT_GRAPH_CODE,
  MIGRATION_UNSCOPED_EVENT_CODE,
  MIGRATION_WAIT_EXTRA_EDGES_CODE,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

const CONVERTED_AT = "2026-06-15T12:00:00.000Z";

function narrationHost(
  overrides: Partial<StoryDocument["beats"][number]> = {},
): StoryDocument["beats"][number] {
  return {
    id: "entry",
    sceneId: "scene",
    kind: "narration",
    title: "Entry",
    body: { text: "Hi" },
    beatListeners: [],
    ...overrides,
  };
}

function minimalDoc(beat: StoryDocument["beats"][number]): StoryDocument {
  return {
    formatVersion: 1,
    id: "story_timer_leftovers",
    title: "Leftovers",
    version: "1.0.0",
    entry: { actId: "act", sceneId: "scene", beatId: beat.id },
    acts: [{ id: "act", name: "Act", order: 1 }],
    scenes: [
      {
        id: "scene",
        name: "Scene",
        entryBeatId: beat.id,
        attachedSetIds: [],
        attachedCharacterIds: [],
        sceneRules: [],
      },
    ],
    beats: [beat],
    edges: { actScene: [], sceneBeat: [], beat: [] },
    libraries: emptyStoryLibraries(),
    entityAttributeDefinitions: defaultEntityAttributeDefinitions(),
    randomEncounterAllowances: [],
  };
}

function timerWaitBeat(edgeId = "edge_choice"): StoryDocument["beats"][number] {
  const attachmentId = "att_timer";
  return narrationHost({
    body: {
      text: "Watched",
      attachments: [
        { id: attachmentId, kind: "timer", durationMs: 300, emits: "timer.completed" },
      ],
    },
    reactions: [
      { on: "beat.entered", do: [{ op: "startTimer", attachmentId }] },
      {
        on: "timer.completed",
        when: { attachmentId },
        do: [{ op: "followEdge", edgeId }],
      },
    ],
  });
}

describe("live-set-beats-migration leftovers", () => {
  it("flags timer-wait shape with MIGRATION_TIMER_WAIT_GRAPH only", () => {
    const document = minimalDoc(timerWaitBeat());
    const before = JSON.stringify(document.beats);

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(codes).toEqual([MIGRATION_TIMER_WAIT_GRAPH_CODE]);
    expect(JSON.stringify(migrated.beats)).toBe(before);
  });

  it("flags attachment-only narration with empty reactions as MIGRATION_TIMER_ATTACHMENT_UNPROVEN only", () => {
    const beat = narrationHost({
      body: {
        text: "Lonely",
        attachments: [{ id: "att_lonely", kind: "timer", durationMs: 1000 }],
      },
      reactions: [],
    });
    const document = minimalDoc(beat);
    const before = JSON.stringify(document.beats);

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const leftovers = migrated.authoringMeta?.liveSetBeatsMigration?.leftovers ?? [];

    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(leftovers.map((item) => item.code)).toEqual([
      MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE,
    ]);
    expect(leftovers[0]?.beatId).toBe("entry");
    expect(JSON.stringify(migrated.beats)).toBe(before);
  });

  it("does not emit UNPROVEN for timer-wait hosts when attachments are present (T-45)", () => {
    const document = minimalDoc(timerWaitBeat());
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).not.toContain(MIGRATION_TIMER_ATTACHMENT_UNPROVEN_CODE);
  });

  it("flags unscoped beat.entered follow with MIGRATION_IMMEDIATE_ENTER_FOLLOW", () => {
    const beat = narrationHost({
      reactions: [
        {
          on: "beat.entered",
          do: [{ op: "followEdge", edgeId: "edge_hub" }],
        },
      ],
    });
    const document = {
      ...minimalDoc(beat),
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [{ id: "edge_hub", fromBeatId: beat.id, toBeatId: "hub" }],
      },
      beats: [beat, narrationHost({ id: "hub", title: "Hub" })],
    };
    const before = JSON.stringify(document.beats);

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(codes).toEqual([MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE]);
    expect(JSON.stringify(migrated.beats)).toBe(before);
    expect(migrated.beats.some((item) => item.kind === "liveSet")).toBe(false);
  });

  it("flags scoped beat.entered follow with MIGRATION_IMMEDIATE_ENTER_FOLLOW", () => {
    const beat = narrationHost({
      reactions: [
        {
          on: "beat.entered",
          when: { characterId: "alice" },
          do: [{ op: "followEdge", edgeId: "edge_next" }],
        },
      ],
    });
    const document = minimalDoc(beat);
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).toEqual([MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE]);
  });

  it("flags scene.start follow on entry beat with MIGRATION_IMMEDIATE_ENTER_FOLLOW", () => {
    const beat = narrationHost({
      reactions: [
        {
          on: "scene.start",
          do: [{ op: "followEdge", edgeId: "edge_choice" }],
        },
      ],
    });
    const document = minimalDoc(beat);
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).toEqual([MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE]);
  });

  it("flags revealContinue + followEdge with both immediate-enter and continue-with-wait", () => {
    const beat = narrationHost({
      reactions: [
        {
          on: "beat.entered",
          do: [
            { op: "revealContinue" },
            { op: "followEdge", edgeId: "edge_hub" },
          ],
        },
      ],
    });
    const document = minimalDoc(beat);
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).toEqual([
      MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
      MIGRATION_CONTINUE_WITH_WAIT_CODE,
    ]);
  });

  it("flags two wait hosts sharing an event with MIGRATION_SHARED_WAIT_EVENT", () => {
    const hostA = narrationHost({ id: "host_a", title: "Host A" });
    const hostB = narrationHost({ id: "host_b", title: "Host B" });
    hostA.reactions = [
      {
        on: "characterEnteredSetLocation",
        do: [{ op: "followEdge", edgeId: "edge_a" }],
      },
    ];
    hostB.reactions = [
      {
        on: "characterEnteredSetLocation",
        do: [{ op: "followEdge", edgeId: "edge_b" }],
      },
    ];
    const document: StoryDocument = {
      ...minimalDoc(hostA),
      beats: [hostA, hostB],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: "edge_a", fromBeatId: "host_a", toBeatId: "host_b" },
          { id: "edge_b", fromBeatId: "host_b", toBeatId: "host_a" },
        ],
      },
    };
    const before = JSON.stringify(document.beats);

    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(codes).toContain(MIGRATION_SHARED_WAIT_EVENT_CODE);
    expect(JSON.stringify(migrated.beats)).toBe(before);
  });

  it("flags wait host with extra outgoing edges", () => {
    const beat = narrationHost({
      reactions: [
        {
          on: "characterEnteredSet",
          when: { characterId: "alice", setId: "stage" },
          do: [{ op: "followEdge", edgeId: "edge_followed" }],
        },
      ],
    });
    const other = narrationHost({ id: "other", title: "Other" });
    const document: StoryDocument = {
      ...minimalDoc(beat),
      beats: [beat, other],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: "edge_followed", fromBeatId: beat.id, toBeatId: other.id },
          { id: "edge_extra", fromBeatId: beat.id, toBeatId: other.id },
        ],
      },
    };
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).toContain(MIGRATION_WAIT_EXTRA_EDGES_CODE);
  });

  it("flags follow-free beat.entered reaction with when filter as MIGRATION_UNSCOPED_EVENT", () => {
    const beat = narrationHost({
      reactions: [
        {
          on: "beat.entered",
          when: { characterId: "alice" },
          do: [{ op: "enterSet", characterId: "alice", setId: "stage" }],
        },
      ],
    });
    const document = minimalDoc(beat);
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).toContain(MIGRATION_UNSCOPED_EVENT_CODE);
  });

  it("flags the same edge followed from two hosts as MIGRATION_AMBIGUOUS_FOLLOW", () => {
    const hostA = narrationHost({ id: "host_a", title: "Host A" });
    const hostB = narrationHost({ id: "host_b", title: "Host B" });
    hostA.reactions = [
      {
        on: "characterLeftSet",
        do: [{ op: "followEdge", edgeId: "edge_shared" }],
      },
    ];
    hostB.reactions = [
      {
        on: "characterEnteredSet",
        do: [{ op: "followEdge", edgeId: "edge_shared" }],
      },
    ];
    const document: StoryDocument = {
      ...minimalDoc(hostA),
      beats: [hostA, hostB],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [{ id: "edge_shared", fromBeatId: "host_a", toBeatId: "host_b" }],
      },
    };
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);
    const codes =
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.map((item) => item.code) ?? [];

    expect(codes).toContain(MIGRATION_AMBIGUOUS_FOLLOW_CODE);
  });

  it("mixed immediate-enter on entry and wait host stays needs_author with zero liveSet beats", () => {
    const entry = narrationHost({
      id: "entry",
      reactions: [
        {
          on: "scene.start",
          do: [{ op: "followEdge", edgeId: "edge_bad" }],
        },
      ],
    });
    const waiter = narrationHost({
      id: "waiter",
      title: "Waiter",
      reactions: [
        {
          on: "characterLeftSet",
          do: [{ op: "followEdge", edgeId: "edge_wait" }],
        },
      ],
    });
    const document: StoryDocument = {
      ...minimalDoc(entry),
      beats: [entry, waiter],
      edges: {
        actScene: [],
        sceneBeat: [],
        beat: [
          { id: "edge_bad", fromBeatId: "entry", toBeatId: "waiter" },
          { id: "edge_wait", fromBeatId: "waiter", toBeatId: "entry" },
        ],
      },
    };
    const migrated = migrateLiveSetBeatsOnLoad(document, CONVERTED_AT);

    expect(migrated.authoringMeta?.liveSetBeatsMigration?.status).toBe("needs_author");
    expect(
      migrated.authoringMeta?.liveSetBeatsMigration?.leftovers.some(
        (item) => item.code === MIGRATION_IMMEDIATE_ENTER_FOLLOW_CODE,
      ),
    ).toBe(true);
    expect(migrated.beats.some((item) => item.kind === "liveSet")).toBe(false);
  });
});