import {
  parseStoryDocument,
  renameCharacterId,
  renameEntityId,
  renameLocationId,
  renameSetId,
  type StoryDocument,
} from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createMinimalStoryDocument } from "./minimal-story-graph-factory.js";

function br28LiveSetUsageFixture(): StoryDocument {
  const base = createMinimalStoryDocument({ storyId: "story_br28_rename" });
  const sceneId = base.entry.sceneId;
  const setId = "harbor_pier";
  const locationId = "pier_rail";
  const characterId = "alice";
  const timerBeatId = "timer_wait";
  const filterBeatId = "move_beat";

  return parseStoryDocument({
    ...base,
    libraries: {
      ...base.libraries,
      characters: [{ id: characterId, name: "Alice" }],
      sets: [
        {
          id: setId,
          name: "Harbor pier",
          identity: { idOverride: false },
          locations: [
            { id: locationId, name: "Pier rail", identity: { idOverride: false } },
          ],
        },
      ],
    },
    beats: [
      ...base.beats,
      {
        id: timerBeatId,
        sceneId,
        kind: "timer",
        title: "Wait",
        body: { durationMs: 1000 },
      },
      {
        id: filterBeatId,
        sceneId,
        kind: "moveCharacter",
        title: "Walk the rail",
        body: {
          steps: [
            { op: "enterSet", characterId, setId },
            {
              op: "moveCharacterToLocation",
              characterId,
              setId,
              locationId,
            },
            { op: "leaveSet", characterId, setId },
          ],
        },
      },
      {
        id: "hub_live_set",
        sceneId,
        kind: "liveSet",
        title: "Listeners",
        body: {
          listeners: [
            {
              id: "listener_loc",
              on: "characterEnteredSetLocation",
              when: { characterId, setId, locationId },
            },
            {
              id: "listener_timer",
              on: "timer.completed",
              when: { timerBeatId, beatId: filterBeatId },
            },
            {
              id: "listener_beat",
              on: "beat.entered",
              when: { beatId: filterBeatId },
            },
          ],
        },
      },
    ],
  });
}

describe("BR-28 live set rename integration (T-25)", () => {
  it("rewrites moveCharacter steps and Live Set listener when filters on location rename", () => {
    const setId = "harbor_pier";
    const locationId = "pier_rail";
    const nextLocationId = "dock_rail";
    const before = br28LiveSetUsageFixture();

    const after = renameLocationId(before, setId, locationId, nextLocationId);

    const move = after.beats.find((beat) => beat.id === "move_beat");
    expect(move?.body).toEqual({
      steps: [
        { op: "enterSet", characterId: "alice", setId },
        {
          op: "moveCharacterToLocation",
          characterId: "alice",
          setId,
          locationId: nextLocationId,
        },
        { op: "leaveSet", characterId: "alice", setId },
      ],
    });

    const hub = after.beats.find((beat) => beat.id === "hub_live_set");
    const listeners = (hub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(listeners?.[0]?.when).toEqual({
      characterId: "alice",
      setId,
      locationId: nextLocationId,
    });
  });

  it("rewrites moveCharacter steps and listener characterId on character rename", () => {
    const before = br28LiveSetUsageFixture();
    const after = renameCharacterId(before, "alice", "alice_captain");

    const move = after.beats.find((beat) => beat.id === "move_beat");
    expect(move?.body).toEqual({
      steps: [
        { op: "enterSet", characterId: "alice_captain", setId: "harbor_pier" },
        {
          op: "moveCharacterToLocation",
          characterId: "alice_captain",
          setId: "harbor_pier",
          locationId: "pier_rail",
        },
        { op: "leaveSet", characterId: "alice_captain", setId: "harbor_pier" },
      ],
    });

    const hub = after.beats.find((beat) => beat.id === "hub_live_set");
    const listeners = (hub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(listeners?.[0]?.when).toEqual(
      expect.objectContaining({ characterId: "alice_captain" }),
    );
  });

  it("rewrites moveCharacter steps and listener setId on set rename", () => {
    const before = br28LiveSetUsageFixture();
    const after = renameSetId(before, "harbor_pier", "dock_yard");

    const move = after.beats.find((beat) => beat.id === "move_beat");
    expect(move?.body).toEqual({
      steps: [
        { op: "enterSet", characterId: "alice", setId: "dock_yard" },
        {
          op: "moveCharacterToLocation",
          characterId: "alice",
          setId: "dock_yard",
          locationId: "pier_rail",
        },
        { op: "leaveSet", characterId: "alice", setId: "dock_yard" },
      ],
    });

    const hub = after.beats.find((beat) => beat.id === "hub_live_set");
    const listeners = (hub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(listeners?.[0]?.when).toEqual(
      expect.objectContaining({ setId: "dock_yard" }),
    );
  });

  it("does not rewrite move steps or listeners scoped to a different set", () => {
    const before = br28LiveSetUsageFixture();
    const sceneId = before.entry.sceneId;
    const withSecondSet = parseStoryDocument({
      ...before,
      libraries: {
        ...before.libraries,
        sets: [
          ...(before.libraries.sets ?? []),
          {
            id: "other_pier",
            name: "Other pier",
            identity: { idOverride: false },
            locations: [
              { id: "pier_rail", name: "Rail copy", identity: { idOverride: false } },
            ],
          },
        ],
      },
      beats: [
        ...before.beats,
        {
          id: "other_move",
          sceneId,
          kind: "moveCharacter",
          title: "Other walk",
          body: {
            steps: [
              {
                op: "moveCharacterToLocation",
                characterId: "alice",
                setId: "other_pier",
                locationId: "pier_rail",
              },
            ],
          },
        },
        {
          id: "other_hub",
          sceneId,
          kind: "liveSet",
          title: "Other hub",
          body: {
            listeners: [
              {
                id: "other_listener",
                on: "characterEnteredSetLocation",
                when: { setId: "other_pier", locationId: "pier_rail" },
              },
            ],
          },
        },
      ],
    });

    const after = renameLocationId(withSecondSet, "harbor_pier", "pier_rail", "dock_rail");

    const otherMove = after.beats.find((beat) => beat.id === "other_move");
    expect(otherMove?.body).toEqual({
      steps: [
        {
          op: "moveCharacterToLocation",
          characterId: "alice",
          setId: "other_pier",
          locationId: "pier_rail",
        },
      ],
    });

    const otherHub = after.beats.find((beat) => beat.id === "other_hub");
    const otherListeners = (otherHub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(otherListeners?.[0]?.when).toEqual({
      setId: "other_pier",
      locationId: "pier_rail",
    });
  });

  it("rewrites listener locationId when when.setId is omitted", () => {
    const before = br28LiveSetUsageFixture();
    const sceneId = before.entry.sceneId;
    const withOmittedSetId = parseStoryDocument({
      ...before,
      beats: [
        ...before.beats.filter((beat) => beat.id !== "hub_live_set"),
        {
          id: "hub_live_set",
          sceneId,
          kind: "liveSet",
          title: "Listeners",
          body: {
            listeners: [
              {
                id: "listener_any_set",
                on: "characterEnteredSetLocation",
                when: { characterId: "alice", locationId: "pier_rail" },
              },
            ],
          },
        },
      ],
    });

    const after = renameLocationId(withOmittedSetId, "harbor_pier", "pier_rail", "dock_rail");

    const hub = after.beats.find((beat) => beat.id === "hub_live_set");
    const listeners = (hub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(listeners?.[0]?.when).toEqual({
      characterId: "alice",
      locationId: "dock_rail",
    });
  });

  it("rewrites listener beatId and timerBeatId on beat rename", () => {
    const before = br28LiveSetUsageFixture();
    const afterSchema = renameEntityId(before, "beat", "move_beat", "walk_rail");
    expect(afterSchema.beats.some((beat) => beat.id === "move_beat")).toBe(false);

    const hub = afterSchema.beats.find((beat) => beat.id === "hub_live_set");
    const listeners = (hub?.body as { listeners?: Array<{ when?: unknown }> })?.listeners;
    expect(listeners?.[1]?.when).toEqual({
      timerBeatId: "timer_wait",
      beatId: "walk_rail",
    });
    expect(listeners?.[2]?.when).toEqual({ beatId: "walk_rail" });
  });
});