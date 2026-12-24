import { expect, type Page } from "@playwright/test";

export async function createStoryViaApi(
  page: Page,
): Promise<{ storyId: string; title: string; document: Record<string, unknown> }> {
  const response = await page.request.post("/api/stories", { data: {} });
  if (!response.ok()) {
    throw new Error(`API create story failed: ${response.status()} ${await response.text()}`);
  }
  const body = await response.json();
  return {
    storyId: body.properties.id as string,
    title: body.properties.title as string,
    document: body.properties.document as Record<string, unknown>,
  };
}

type PutStoryDocumentOptions = {
  allowLegacyPacing?: boolean;
};

function documentHasLegacyPlayPayload(document: Record<string, unknown>): boolean {
  const beats = Array.isArray(document.beats) ? document.beats : [];
  for (const raw of beats) {
    if (raw == null || typeof raw !== "object") {
      continue;
    }
    const beat = raw as {
      kind?: string;
      body?: unknown;
      reactions?: unknown[];
    };
    if ((beat.reactions?.length ?? 0) > 0) {
      return true;
    }
    if (beat.kind === "narration" && beat.body != null && typeof beat.body === "object") {
      const attachments = (beat.body as { attachments?: unknown }).attachments;
      if (Array.isArray(attachments) && attachments.length > 0) {
        return true;
      }
    }
  }
  return false;
}

function documentHasPlaySeedStamp(document: Record<string, unknown>): boolean {
  const meta = document.authoringMeta as
    | { liveSetBeatsMigration?: { status?: string } }
    | undefined;
  if (meta?.liveSetBeatsMigration?.status === "complete") {
    return true;
  }
  const beats = Array.isArray(document.beats) ? document.beats : [];
  for (const raw of beats) {
    if (raw == null || typeof raw !== "object") {
      continue;
    }
    const beat = raw as { kind?: string; body?: unknown };
    if (beat.kind === "liveSet" || beat.kind === "moveCharacter" || beat.kind === "timer") {
      return true;
    }
    if (beat.kind === "narration" && beat.body != null && typeof beat.body === "object") {
      if ((beat.body as { showContinue?: boolean }).showContinue === true) {
        return true;
      }
    }
  }
  return false;
}

export function assertPutStoryPlaySeed(
  document: Record<string, unknown>,
  options?: PutStoryDocumentOptions,
): void {
  if (options?.allowLegacyPacing) {
    return;
  }
  if (documentHasLegacyPlayPayload(document)) {
    return;
  }
  if (documentHasPlaySeedStamp(document)) {
    return;
  }
  throw new Error(
    "PUT story document is reaction-free and unstamped — wrap with withCompleteStamp or add a graduation signal (T-54).",
  );
}

export async function putStoryDocument(
  page: Page,
  storyId: string,
  title: string,
  document: unknown,
  options?: PutStoryDocumentOptions,
): Promise<void> {
  assertPutStoryPlaySeed(document as Record<string, unknown>, options);
  const response = await page.request.put(`/api/stories/${storyId}`, {
    data: {
      title,
      document,
    },
  });
  if (!response.ok()) {
    throw new Error(`API PUT story failed: ${response.status()} ${await response.text()}`);
  }
}

export async function openStoryWorkspace(page: Page, storyId: string): Promise<void> {
  await page.goto(`/stories/${storyId}`);
  await expect(page.getByRole("region", { name: /story workspace/i })).toBeVisible({
    timeout: 30_000,
  });
  // Read the story envelope once through the page's session. Intercepting the SPA's own
  // GET races with navigation ("No data found for resource"), so request it directly.
  const loaded = await page.request.get(`/api/stories/${storyId}`);
  if (!loaded.ok()) {
    throw new Error(`API GET story failed: ${loaded.status()} ${await loaded.text()}`);
  }
  const body = (await loaded.json()) as { actions?: Array<{ name: string }> };
  expect(body).toHaveProperty("properties");
  expect(body).toHaveProperty("links");
  expect(body).toHaveProperty("actions");
  const actionNames = (body.actions ?? []).map((action) => action.name);
  if (actionNames.includes("play")) {
    await expect(page.getByRole("button", { name: /play story/i })).toBeEnabled({
      timeout: 30_000,
    });
  }
}

export type SeedOpenStoryOptions = {
  holdEntryNarration?: boolean;
};

export function holdEntryNarrationOnDocument<T extends Record<string, unknown>>(
  document: T,
): T {
  const entryBeatId = (document.entry as { beatId?: string })?.beatId;
  if (!entryBeatId || !Array.isArray(document.beats)) {
    return document;
  }
  return {
    ...document,
    beats: (document.beats as Array<Record<string, unknown>>).map((beat) => {
      if (beat.id !== entryBeatId || beat.kind !== "narration") {
        return beat;
      }
      const body =
        beat.body != null && typeof beat.body === "object"
          ? { ...(beat.body as Record<string, unknown>) }
          : { text: "" };
      return {
        ...beat,
        body: { ...body, showContinue: true },
      };
    }),
  };
}

export async function seedOpenStory(
  page: Page,
  options?: SeedOpenStoryOptions,
): Promise<string> {
  const { storyId, title, document } = await createStoryViaApi(page);
  let nextDocument = satisfySetPlayReadyDocument(document);
  if (options?.holdEntryNarration) {
    nextDocument = holdEntryNarrationOnDocument(nextDocument);
  }
  await putStoryDocument(page, storyId, title, nextDocument);
  await openStoryWorkspace(page, storyId);
  return storyId;
}

function entityIdRoot(storyId: string): string {
  return `story_${storyId.replace(/-/g, "_")}`;
}

function emptyLibraries() {
  return {
    characters: [],
    attributes: [],
    objects: [],
    plotElements: [],
    locations: [],
    sets: [] as Array<{ id: string; name: string }>,
    flags: [] as Array<{ key: string; initial: boolean }>,
    assets: [],
  };
}

const PLAY_READY_SET_ID = "play_ready_stage";

export type TwoSceneSetGapSeed = {
  document: Record<string, unknown>;
  sceneOneId: string;
  sceneTwoId: string;
};

/** Scene 1 has an attached active set; scene 2 exists with no set attachments (play-ready error). */
export function seedTwoSceneSetAssignmentGap(
  document: Record<string, unknown>,
): TwoSceneSetGapSeed {
  const doc = document as {
    acts?: Array<{ id: string }>;
    scenes: Array<{
      id: string;
      name?: string;
      title?: string;
      entryBeatId: string;
      attachedSetIds?: string[];
      activeSetId?: string;
    }>;
    libraries: { sets?: Array<{ id: string; name: string; identity?: { idOverride: boolean } }> };
    beats: Array<Record<string, unknown>>;
    edges: {
      sceneBeat: Array<Record<string, string>>;
      actScene?: Array<Record<string, string>>;
    };
  };

  const sceneOne = doc.scenes[0]!;
  const idRoot = sceneOne.id.replace(/_scene_1$/, "");
  const sceneTwoId = `${idRoot}_scene_2`;
  const sceneTwoBeatId = `${idRoot}_beat_2`;
  const actId = doc.acts?.[0]?.id;
  doc.libraries.sets = [{ id: "harbor_pier", name: "Harbor pier", identity: { idOverride: false } }];
  sceneOne.attachedSetIds = ["harbor_pier"];
  sceneOne.activeSetId = "harbor_pier";
  if (!doc.scenes.some((scene) => scene.id === sceneTwoId)) {
    doc.scenes.push({
      id: sceneTwoId,
      name: "Scene 2",
      title: "Scene 2",
      entryBeatId: sceneTwoBeatId,
      attachedSetIds: [],
    });
    doc.beats.push({
      id: sceneTwoBeatId,
      sceneId: sceneTwoId,
      kind: "narration",
      name: "Scene 2 entry",
      title: "Scene 2 entry",
      body: { text: "" },
    });
    doc.edges.sceneBeat.push({
      id: `${idRoot}_edge_scene_2_beat`,
      fromSceneId: sceneTwoId,
      toBeatId: sceneTwoBeatId,
    });
    const actScene = doc.edges.actScene ?? [];
    if (actId && !actScene.some((edge) => edge.toSceneId === sceneTwoId)) {
      actScene.push({
        id: `${idRoot}_edge_act_s2`,
        fromActId: actId,
        toSceneId: sceneTwoId,
      });
      doc.edges.actScene = actScene;
    }
  }

  return { document: doc, sceneOneId: sceneOne.id, sceneTwoId };
}

export type TwoSceneCharacterOrphanSeed = {
  document: Record<string, unknown>;
  sceneOneId: string;
  sceneTwoId: string;
};

/** Scene 1 is play-ready with sets; scene 2 has an orphan character attachment (play-ready error). */
export type SlotWithoutPresenceSeed = {
  document: Record<string, unknown>;
  sceneId: string;
  setId: string;
  characterId: string;
};

/** Injects inconsistent play-start slot data (present false + locationId) for validation focus E2E. */
export function seedSlotWithoutPresenceWarning(
  document: Record<string, unknown>,
): SlotWithoutPresenceSeed {
  const doc = document as {
    scenes: Array<{
      id: string;
      attachedSetIds?: string[];
      activeSetId?: string;
      attachedCharacterIds?: string[];
      characterSetPlayStart?: Record<
        string,
        Record<string, { present: boolean; locationId?: string }>
      >;
    }>;
    libraries: {
      sets?: Array<{
        id: string;
        name: string;
        locations?: Array<{ id: string; name: string }>;
      }>;
      characters?: Array<{ id: string; name: string }>;
    };
  };

  const setId = "harbor_pier";
  const characterId = "alice";
  const scene = doc.scenes[0]!;
  doc.libraries.sets = [
    {
      id: setId,
      name: "Harbor pier",
      locations: [{ id: "pier_rail", name: "Pier rail" }],
    },
  ];
  doc.libraries.characters = [{ id: characterId, name: "Alice" }];
  scene.attachedSetIds = [setId];
  scene.activeSetId = setId;
  scene.attachedCharacterIds = [characterId];
  scene.characterSetPlayStart = {
    [characterId]: {
      [setId]: { present: false, locationId: "pier_rail" },
    },
  };

  return {
    document: doc as Record<string, unknown>,
    sceneId: scene.id,
    setId,
    characterId,
  };
}

export function seedTwoSceneCharacterOrphanGap(
  document: Record<string, unknown>,
): TwoSceneCharacterOrphanSeed {
  const withSets = seedTwoSceneSetAssignmentGap(document);
  const doc = withSets.document as {
    scenes: Array<{
      id: string;
      attachedCharacterIds?: string[];
    }>;
  };
  const sceneOne = doc.scenes.find((scene) => scene.id === withSets.sceneOneId);
  if (sceneOne) {
    sceneOne.attachedCharacterIds = [];
  }
  const sceneTwo = doc.scenes.find((scene) => scene.id === withSets.sceneTwoId);
  if (sceneTwo) {
    sceneTwo.attachedCharacterIds = ["missing_hero"];
  }
  return {
    document: withSets.document,
    sceneOneId: withSets.sceneOneId,
    sceneTwoId: withSets.sceneTwoId,
  };
}

/** Adds a second scene with no set attachments; scene one is unchanged. */
export function addSecondSceneWithoutSetAssignments(
  document: Record<string, unknown>,
): Record<string, unknown> {
  const doc = document as {
    acts?: Array<{ id: string }>;
    scenes: Array<{
      id: string;
      name?: string;
      title?: string;
      entryBeatId: string;
      attachedSetIds?: string[];
      activeSetId?: string;
    }>;
    beats: Array<Record<string, unknown>>;
    edges: {
      sceneBeat: Array<Record<string, string>>;
      actScene?: Array<Record<string, string>>;
    };
  };

  const sceneOne = doc.scenes[0]!;
  const idRoot = sceneOne.id.replace(/_scene_1$/, "");
  const sceneTwoId = `${idRoot}_scene_2`;
  const sceneTwoBeatId = `${idRoot}_beat_2`;
  const actId = doc.acts?.[0]?.id;
  if (doc.scenes.some((scene) => scene.id === sceneTwoId)) {
    return doc;
  }

  doc.scenes.push({
    id: sceneTwoId,
    name: "Scene 2",
    title: "Scene 2",
    entryBeatId: sceneTwoBeatId,
    attachedSetIds: [],
  });
  doc.beats.push({
    id: sceneTwoBeatId,
    sceneId: sceneTwoId,
    kind: "narration",
    name: "Scene 2 entry",
    title: "Scene 2 entry",
    body: { text: "" },
  });
  doc.edges.sceneBeat.push({
    id: `${idRoot}_edge_scene_2_beat`,
    fromSceneId: sceneTwoId,
    toBeatId: sceneTwoBeatId,
  });
  const actScene = doc.edges.actScene ?? [];
  if (actId && !actScene.some((edge) => edge.toSceneId === sceneTwoId)) {
    actScene.push({
      id: `${idRoot}_edge_act_s2`,
      fromActId: actId,
      toSceneId: sceneTwoId,
    });
    doc.edges.actScene = actScene;
  }

  return doc;
}

export function withCompleteStamp<T extends Record<string, unknown>>(document: T): T {
  const existing = document.authoringMeta;
  if (
    existing != null &&
    typeof existing === "object" &&
    (existing as { liveSetBeatsMigration?: { status?: string } }).liveSetBeatsMigration
      ?.status === "complete"
  ) {
    return document;
  }
  return {
    ...document,
    authoringMeta: {
      ...(typeof existing === "object" && existing != null ? existing : {}),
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
  };
}

export function satisfySetPlayReadyDocument<T extends Record<string, unknown>>(document: T): T {
  const set = { id: PLAY_READY_SET_ID, name: "Play ready stage", identity: { idOverride: false } };
  const libraries = (document.libraries as Record<string, unknown>) ?? {};
  const scenes = Array.isArray(document.scenes) ? document.scenes : [];
  return {
    ...document,
    libraries: { ...libraries, sets: [set] },
    scenes: scenes.map((scene) => ({
      ...(scene as Record<string, unknown>),
      attachedSetIds: [PLAY_READY_SET_ID],
      activeSetId: PLAY_READY_SET_ID,
    })),
  };
}

export function stripMigrationStamp<T extends Record<string, unknown>>(document: T): T {
  const { authoringMeta: _removed, ...rest } = document;
  const entryBeatId = (rest.entry as { beatId?: string } | undefined)?.beatId;
  const beats = Array.isArray(rest.beats) ? rest.beats : [];
  const updatedBeats = beats.map((raw) => {
    if (raw == null || typeof raw !== "object") {
      return raw;
    }
    const beat = raw as { id?: string; kind?: string; body?: unknown };
    if (beat.id !== entryBeatId || beat.kind !== "narration") {
      return raw;
    }
    const body =
      beat.body != null && typeof beat.body === "object"
        ? { ...(beat.body as Record<string, unknown>) }
        : {};
    body.text = "The bridge is watched tonight.";
    return { ...beat, body };
  });
  return { ...rest, beats: updatedBeats } as T;
}

/** Legacy timer-wait graph for Phase 17 migration assert-blocked specs (T-44). */
export function createReferenceCrossSceneTimerWaitDocument(
  storyId: string,
  options: { durationMs?: number; gated?: boolean; tensionLevelPathGate?: boolean } = {},
) {
  const durationMs = options.durationMs ?? 300;
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const scene1Id = `${root}_scene_1`;
  const scene2Id = `${root}_scene_2`;
  const scene3Id = `${root}_scene_3`;
  const entryBeatId = `${root}_beat_entry`;
  const choiceBeatId = `${root}_beat_choice`;
  const scene2EntryId = `${root}_beat_s2_entry`;
  const scene3EntryId = `${root}_beat_s3_entry`;
  const attachmentId = `${root}_att_timer`;
  const pathEdgeId = `${root}_edge_to_choice`;
  const edgeAId = `${root}_edge_a`;
  const edgeBId = `${root}_edge_b`;

  const libraries = emptyLibraries();
  if (options.gated) {
    libraries.flags = [{ key: "harbor_open", initial: false }];
  }

  return satisfySetPlayReadyDocument({
    formatVersion: 1,
    id: storyId,
    title: "Untitled story",
    version: "1.0.0",
    entry: { actId, sceneId: scene1Id, beatId: entryBeatId },
    acts: [{ id: actId, title: "Act 1", order: 1 }],
    scenes: [
      { id: scene1Id, title: "Scene entry", entryBeatId },
      { id: scene2Id, title: "Scene 2", entryBeatId: scene2EntryId },
      { id: scene3Id, title: "Scene 3", entryBeatId: scene3EntryId },
    ],
    beats: [
      {
        id: entryBeatId,
        sceneId: scene1Id,
        kind: "narration",
        title: "Entry beat",
        body: {
          text: "The bridge is watched tonight.",
          attachments: [
            {
              id: attachmentId,
              kind: "timer",
              durationMs,
              emits: "timer.completed",
            },
          ],
        },
        reactions: [
          {
            on: "beat.entered",
            do: [{ op: "startTimer", attachmentId }],
          },
          {
            on: "timer.completed",
            when: { attachmentId },
            do: [{ op: "followEdge", edgeId: pathEdgeId }],
          },
        ],
      },
      {
        id: choiceBeatId,
        sceneId: scene1Id,
        kind: "choice",
        title: "Choice beat",
        body: {},
      },
      {
        id: scene2EntryId,
        sceneId: scene2Id,
        kind: "narration",
        title: "Scene 2 entry",
        body: { text: "You took the alley." },
      },
      {
        id: scene3EntryId,
        sceneId: scene3Id,
        kind: "narration",
        title: "Scene 3 entry",
        body: { text: "You followed the harbor road." },
      },
    ],
    edges: {
      actScene: [
        { id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: scene1Id },
        { id: `${root}_edge_act_s2`, fromActId: actId, toSceneId: scene2Id },
        { id: `${root}_edge_act_s3`, fromActId: actId, toSceneId: scene3Id },
      ],
      sceneBeat: [
        { id: `${root}_edge_scene_beat`, fromSceneId: scene1Id, toBeatId: entryBeatId },
        { id: `${root}_edge_sb2`, fromSceneId: scene2Id, toBeatId: scene2EntryId },
        { id: `${root}_edge_sb3`, fromSceneId: scene3Id, toBeatId: scene3EntryId },
      ],
      beat: [
        { id: pathEdgeId, fromBeatId: entryBeatId, toBeatId: choiceBeatId },
        {
          id: edgeAId,
          fromBeatId: choiceBeatId,
          toBeatId: scene2EntryId,
          kind: "choice",
          label: "A",
        },
        {
          id: edgeBId,
          fromBeatId: choiceBeatId,
          toBeatId: scene3EntryId,
          kind: "choice",
          label: "B",
          ...(options.tensionLevelPathGate
            ? {
                gates: [
                  {
                    op: "gt",
                    key: `scenes.${scene1Id}.tension_level`,
                    value: 0,
                  },
                ],
              }
            : options.gated
              ? { gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }] }
              : {}),
        },
      ],
    },
    libraries,
    randomEncounterAllowances: [],
    clientHints: {},
  });
}

export function createReferenceCrossSceneDocument(
  storyId: string,
  options: { durationMs?: number; gated?: boolean; tensionLevelPathGate?: boolean } = {},
) {
  const durationMs = options.durationMs ?? 300;
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const scene1Id = `${root}_scene_1`;
  const scene2Id = `${root}_scene_2`;
  const scene3Id = `${root}_scene_3`;
  const entryBeatId = `${root}_beat_entry`;
  const timerBeatId = `${root}_beat_timer`;
  const choiceBeatId = `${root}_beat_choice`;
  const scene2EntryId = `${root}_beat_s2_entry`;
  const scene3EntryId = `${root}_beat_s3_entry`;
  const edgeEntryTimerId = `${root}_edge_entry_timer`;
  const edgeTimerChoiceId = `${root}_edge_timer_choice`;
  const edgeAId = `${root}_edge_a`;
  const edgeBId = `${root}_edge_b`;

  const libraries = emptyLibraries();
  if (options.gated) {
    libraries.flags = [{ key: "harbor_open", initial: false }];
  }

  return withCompleteStamp(
    satisfySetPlayReadyDocument({
      formatVersion: 1,
      id: storyId,
      title: "Untitled story",
      version: "1.0.0",
      entry: { actId, sceneId: scene1Id, beatId: entryBeatId },
      acts: [{ id: actId, title: "Act 1", order: 1 }],
      scenes: [
        { id: scene1Id, title: "Scene entry", entryBeatId },
        { id: scene2Id, title: "Scene 2", entryBeatId: scene2EntryId },
        { id: scene3Id, title: "Scene 3", entryBeatId: scene3EntryId },
      ],
      beats: [
        {
          id: entryBeatId,
          sceneId: scene1Id,
          kind: "narration",
          title: "Entry beat",
          body: {
            text: "The bridge is watched tonight.",
            showContinue: true,
          },
        },
        {
          id: timerBeatId,
          sceneId: scene1Id,
          kind: "timer",
          title: "Countdown",
          body: { durationMs },
        },
        {
          id: choiceBeatId,
          sceneId: scene1Id,
          kind: "choice",
          title: "Choice beat",
          body: {},
        },
        {
          id: scene2EntryId,
          sceneId: scene2Id,
          kind: "narration",
          title: "Scene 2 entry",
          body: { text: "You took the alley.", showContinue: true },
        },
        {
          id: scene3EntryId,
          sceneId: scene3Id,
          kind: "narration",
          title: "Scene 3 entry",
          body: { text: "You followed the harbor road.", showContinue: true },
        },
      ],
      edges: {
        actScene: [
          { id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: scene1Id },
          { id: `${root}_edge_act_s2`, fromActId: actId, toSceneId: scene2Id },
          { id: `${root}_edge_act_s3`, fromActId: actId, toSceneId: scene3Id },
        ],
        sceneBeat: [
          { id: `${root}_edge_scene_beat`, fromSceneId: scene1Id, toBeatId: entryBeatId },
          { id: `${root}_edge_sb2`, fromSceneId: scene2Id, toBeatId: scene2EntryId },
          { id: `${root}_edge_sb3`, fromSceneId: scene3Id, toBeatId: scene3EntryId },
        ],
        beat: [
          { id: edgeEntryTimerId, fromBeatId: entryBeatId, toBeatId: timerBeatId },
          { id: edgeTimerChoiceId, fromBeatId: timerBeatId, toBeatId: choiceBeatId },
          {
            id: edgeAId,
            fromBeatId: choiceBeatId,
            toBeatId: scene2EntryId,
            kind: "choice",
            label: "A",
          },
          {
            id: edgeBId,
            fromBeatId: choiceBeatId,
            toBeatId: scene3EntryId,
            kind: "choice",
            label: "B",
            ...(options.tensionLevelPathGate
              ? {
                  gates: [
                    {
                      op: "gt",
                      key: `scenes.${scene1Id}.tension_level`,
                      value: 0,
                    },
                  ],
                }
              : options.gated
                ? { gates: [{ op: "eq", source: "flag", key: "harbor_open", value: true }] }
                : {}),
          },
        ],
      },
      libraries,
      randomEncounterAllowances: [],
      clientHints: {},
    }),
  );
}

export function createCutChoiceLifecycleDocument(
  storyId: string,
  baseDocument: Record<string, unknown>,
) {
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const sceneId = `${root}_scene_1`;
  const entryBeatId = `${root}_beat_entry`;
  const cutBeatId = `${root}_beat_cut`;
  const afterCutBeatId = `${root}_beat_after_cut`;
  const edgeEntryCutId = `${root}_edge_entry_cut`;
  const edgeCutAfterId = `${root}_edge_cut_after`;

  const doc = satisfySetPlayReadyDocument(baseDocument) as {
    id: string;
    entry: { actId: string; sceneId: string; beatId: string };
    acts: Array<{ id: string; title: string; order: number }>;
    scenes: Array<{
      id: string;
      title: string;
      entryBeatId: string;
      attachedSetIds?: string[];
      activeSetId?: string;
      attachedCharacterIds?: string[];
      characterSetPlayStart?: Record<
        string,
        Record<string, { present: boolean; locationId?: string }>
      >;
    }>;
    beats: Array<{
      id: string;
      sceneId: string;
      kind: string;
      title: string;
      body?: Record<string, unknown>;
    }>;
    edges: {
      actScene: Array<{ id: string; fromActId: string; toSceneId: string }>;
      sceneBeat: Array<{ id: string; fromSceneId: string; toBeatId: string }>;
      beat: Array<{ id: string; fromBeatId: string; toBeatId: string }>;
    };
    libraries: {
      sets?: Array<{ id: string; name: string; locations?: Array<{ id: string; name: string }> }>;
      characters?: Array<{ id: string; name: string }>;
    };
  };

  const scene = doc.scenes[0]!;
  doc.acts = [{ id: actId, title: "Act 1", order: 1 }];
  doc.entry = { actId, sceneId, beatId: entryBeatId };
  scene.id = sceneId;
  scene.title = "Lobby and booth";
  scene.entryBeatId = entryBeatId;
  scene.attachedSetIds = ["diner_lobby", "booth_closeup"];
  scene.activeSetId = "diner_lobby";
  scene.attachedCharacterIds = ["alice"];
  scene.characterSetPlayStart = {
    alice: {
      diner_lobby: { present: true, locationId: "counter_stool" },
      booth_closeup: { present: true, locationId: "booth_seat" },
    },
  };

  doc.libraries.sets = [
    {
      id: "diner_lobby",
      name: "Diner lobby",
      locations: [{ id: "counter_stool", name: "Counter stool" }],
    },
    {
      id: "booth_closeup",
      name: "Booth close-up",
      locations: [{ id: "booth_seat", name: "Booth seat" }],
    },
  ];
  doc.libraries.characters = [{ id: "alice", name: "Alice" }];

  doc.beats = [
    {
      id: entryBeatId,
      sceneId,
      kind: "narration",
      title: "Entry beat",
      body: { text: "Lobby opening — tap Continue to cut.", showContinue: true },
    },
    {
      id: cutBeatId,
      sceneId,
      kind: "changeActiveSet",
      title: "Cut to booth",
      body: { setId: "booth_closeup" },
    },
    {
      id: afterCutBeatId,
      sceneId,
      kind: "narration",
      title: "After cut",
      body: { text: "After the camera cut.", showContinue: true },
    },
  ];

  doc.edges = {
    actScene: [{ id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: sceneId }],
    sceneBeat: [{ id: `${root}_edge_scene_beat`, fromSceneId: sceneId, toBeatId: entryBeatId }],
    beat: [
      { id: edgeEntryCutId, fromBeatId: entryBeatId, toBeatId: cutBeatId },
      { id: edgeCutAfterId, fromBeatId: cutBeatId, toBeatId: afterCutBeatId },
    ],
  };

  return withCompleteStamp(doc);
}

export async function seedCutChoiceLifecycleStory(page: Page): Promise<{
  storyId: string;
  sceneId: string;
}> {
  const created = await createStoryViaApi(page);
  const document = createCutChoiceLifecycleDocument(created.storyId, created.document);
  await putStoryDocument(page, created.storyId, created.title, document);
  const sceneId = (document as { entry: { sceneId: string } }).entry.sceneId;
  await openStoryWorkspace(page, created.storyId);
  return { storyId: created.storyId, sceneId };
}

export async function seedReferenceCrossSceneStory(
  page: Page,
  options: { durationMs?: number; gated?: boolean } = {},
): Promise<string> {
  const created = await createStoryViaApi(page);
  const document = createReferenceCrossSceneDocument(created.storyId, options);
  await putStoryDocument(page, created.storyId, created.title, document);
  await openStoryWorkspace(page, created.storyId);
  return created.storyId;
}

export function createContinueHubDocument(storyId: string) {
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const sceneId = `${root}_scene_1`;
  const entryBeatId = `${root}_beat_1`;
  const hubBeatId = `${root}_beat_hub`;
  const pathEdgeId = `${root}_edge_hub`;

  return withCompleteStamp(
    satisfySetPlayReadyDocument({
      formatVersion: 1,
      id: storyId,
      title: "Untitled story",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: entryBeatId },
      acts: [{ id: actId, title: "Act 1", order: 1 }],
      scenes: [{ id: sceneId, title: "Scene entry", entryBeatId }],
      beats: [
        {
          id: entryBeatId,
          sceneId,
          kind: "narration",
          title: "Entry beat",
          body: { text: "Pause here before the hub.", showContinue: true },
        },
        {
          id: hubBeatId,
          sceneId,
          kind: "narration",
          title: "Hub beat",
          body: { text: "You arrived at the hub.", showContinue: true },
        },
      ],
      edges: {
        actScene: [{ id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: sceneId }],
        sceneBeat: [
          { id: `${root}_edge_scene_beat`, fromSceneId: sceneId, toBeatId: entryBeatId },
        ],
        beat: [{ id: pathEdgeId, fromBeatId: entryBeatId, toBeatId: hubBeatId }],
      },
      libraries: emptyLibraries(),
      randomEncounterAllowances: [],
      clientHints: {},
    }),
  );
}

export function createChoicePromptDocument(storyId: string) {
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const sceneId = `${root}_scene_1`;
  const entryBeatId = `${root}_beat_1`;
  const choiceBeatId = `${root}_beat_choice`;
  const nextBeatId = `${root}_beat_3`;
  const toChoiceId = `${root}_edge_to_choice`;
  const optionId = `${root}_edge_forward`;

  return withCompleteStamp(
    satisfySetPlayReadyDocument({
      formatVersion: 1,
      id: storyId,
      title: "Untitled story",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: entryBeatId },
      acts: [{ id: actId, title: "Act 1", order: 1 }],
      scenes: [{ id: sceneId, title: "Scene entry", entryBeatId }],
      beats: [
        {
          id: entryBeatId,
          sceneId,
          kind: "narration",
          title: "Entry beat",
          body: { text: "" },
        },
        {
          id: choiceBeatId,
          sceneId,
          kind: "choice",
          title: "Choice beat",
          body: { text: "Which way will you go?" },
        },
        {
          id: nextBeatId,
          sceneId,
          kind: "narration",
          title: "Narration beat 3",
          body: { text: "Forward." },
        },
      ],
      edges: {
      actScene: [{ id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: sceneId }],
      sceneBeat: [{ id: `${root}_edge_scene_beat`, fromSceneId: sceneId, toBeatId: entryBeatId }],
      beat: [
        { id: toChoiceId, fromBeatId: entryBeatId, toBeatId: choiceBeatId },
        {
          id: optionId,
          fromBeatId: choiceBeatId,
          toBeatId: nextBeatId,
          kind: "choice",
          label: "Forward",
        },
      ],
    },
      libraries: emptyLibraries(),
      randomEncounterAllowances: [],
      clientHints: {},
    }),
  );
}

const BAR_HUB_SET_ID = "set_bar";
const BAR_BOOTH_A = "loc_booth_a";
const BAR_BOOTH_B = "loc_booth_b";

/** Bar-hub Live Set play fixture (ux §3, trd appendix listener JSON). */
export function createBarHubPlayDocument(
  storyId: string,
  baseDocument: Record<string, unknown>,
): Record<string, unknown> {
  const root = entityIdRoot(storyId);
  const doc = satisfySetPlayReadyDocument(baseDocument) as {
    entry: { actId: string; sceneId: string; beatId: string };
    acts: Array<{ id: string; title: string; order: number }>;
    scenes: Array<Record<string, unknown>>;
    beats: Array<Record<string, unknown>>;
    edges: { beat: Array<Record<string, unknown>> };
    libraries: Record<string, unknown>;
  };

  const sceneId = doc.entry.sceneId;
  const entryBeatId = doc.entry.beatId;
  const hubId = `${root}_bar_live`;
  const chainId = `${root}_story_chain`;
  const welcomeId = `${root}_welcome_back`;

  const scene = doc.scenes.find((item) => item.id === sceneId);
  if (scene) {
    scene.attachedSetIds = [BAR_HUB_SET_ID];
    scene.activeSetId = BAR_HUB_SET_ID;
    scene.attachedCharacterIds = ["alice", "bob"];
    scene.characterSetPlayStart = {
      alice: { [BAR_HUB_SET_ID]: { present: true, locationId: BAR_BOOTH_B } },
      bob: { [BAR_HUB_SET_ID]: { present: false } },
    };
  }

  const barPhaseCondition = {
    op: "not",
    gate: { op: "eq", source: "flag", key: "bar_phase", value: 2 },
  };

  if (scene) {
    scene.sceneRules = [
      {
        id: `${root}_rule_chain_fx`,
        on: "characterEnteredSetLocation",
        when: {
          characterId: "alice",
          setId: BAR_HUB_SET_ID,
          locationId: BAR_BOOTH_A,
        },
        stateCondition: barPhaseCondition,
        graph: {
          nodes: [
            { id: "n_rule_evt", type: "event" },
            {
              id: "n_rule_cond",
              type: "stateCondition",
              condition: barPhaseCondition,
            },
            {
              id: "n_rule_fx",
              type: "applyEffects",
              effects: [
                { op: "setFlag", key: "bar_phase", value: 2 },
                { op: "setFlag", key: "chain_visited", value: true },
              ],
            },
          ],
          edges: [
            { id: "e_rule1", source: "n_rule_evt", target: "n_rule_cond" },
            { id: "e_rule2", source: "n_rule_cond", target: "n_rule_fx" },
          ],
        },
      },
    ];
  }

  doc.libraries = {
    ...(doc.libraries as object),
    characters: [
      { id: "alice", name: "Alice" },
      { id: "bob", name: "Bob" },
    ],
    sets: [
      {
        id: BAR_HUB_SET_ID,
        name: "Neon Bar",
        locations: [
          { id: BAR_BOOTH_A, name: "Booth A" },
          { id: BAR_BOOTH_B, name: "Booth B" },
        ],
      },
    ],
    flags: [
      { key: "bar_phase", initial: 0 },
      { key: "chain_visited", initial: false },
    ],
  };

  const entryBeat = doc.beats.find((beat) => beat.id === entryBeatId);
  if (entryBeat && typeof entryBeat.body === "object" && entryBeat.body) {
    entryBeat.body = { ...(entryBeat.body as object), showContinue: true };
  }

  doc.beats.push(
    {
      id: hubId,
      sceneId,
      kind: "liveSet",
      title: "Bar floor (live)",
      name: "Bar floor (live)",
      attributeValues: { client_npc_mode: "hub_rotate_targets" },
      body: {
        listeners: [
          {
            id: `${root}_lst_chain`,
            on: "characterEnteredSetLocation",
            when: {
              characterId: "alice",
              setId: BAR_HUB_SET_ID,
              locationId: BAR_BOOTH_A,
            },
            stateCondition: barPhaseCondition,
            graph: {
              nodes: [
                { id: "n_evt", type: "event" },
                {
                  id: "n_cond",
                  type: "stateCondition",
                  condition: barPhaseCondition,
                },
                { id: "n_fp", type: "followPath", edgeId: `${root}_edge_hub_chain` },
              ],
              edges: [
                { id: "e1", source: "n_evt", target: "n_cond" },
                { id: "e2", source: "n_cond", target: "n_fp" },
              ],
            },
          },
          {
            id: `${root}_lst_welcome`,
            on: "beat.entered",
            when: { beatId: hubId },
            stateCondition: {
              op: "eq",
              source: "flag",
              key: "chain_visited",
              value: true,
            },
            graph: {
              nodes: [
                { id: "n_w", type: "event" },
                {
                  id: "n_wc",
                  type: "stateCondition",
                  condition: {
                    op: "eq",
                    source: "flag",
                    key: "chain_visited",
                    value: true,
                  },
                },
                { id: "n_wfp", type: "followPath", edgeId: `${root}_edge_hub_welcome` },
              ],
              edges: [
                { id: "e_w1", source: "n_w", target: "n_wc" },
                { id: "e_w2", source: "n_wc", target: "n_wfp" },
              ],
            },
          },
        ],
      },
    },
    {
      id: chainId,
      sceneId,
      kind: "narration",
      title: "Story chain",
      name: "Story chain",
      body: { text: "You followed the story chain away from the bar." },
    },
    {
      id: welcomeId,
      sceneId,
      kind: "narration",
      title: "Welcome back",
      name: "Welcome back",
      body: { text: "Welcome back to the bar floor.", showContinue: true },
    },
  );

  doc.entry = { ...doc.entry, beatId: hubId };
  if (scene) {
    scene.entryBeatId = hubId;
  }

  doc.edges.beat.push(
    { id: `${root}_edge_entry_hub`, fromBeatId: entryBeatId, toBeatId: hubId, kind: "default" },
    { id: `${root}_edge_hub_chain`, fromBeatId: hubId, toBeatId: chainId, kind: "default" },
    { id: `${root}_edge_chain_hub`, fromBeatId: chainId, toBeatId: hubId, kind: "default" },
    { id: `${root}_edge_hub_welcome`, fromBeatId: hubId, toBeatId: welcomeId, kind: "default" },
  );

  return withCompleteStamp(doc);
}

export type ConvertedDialogDocumentOptions = {
  nodes?: Array<{ id: string; text: string; speakerId?: string | null }>;
  paths?: Array<{
    id: string;
    fromBeatId?: string;
    toBeatId: string;
    kind?: string;
    label?: string;
  }>;
  characters?: Array<{ id: string; name: string }>;
  activeSetId?: string;
  dialogBeatId?: string;
  targetBeatId?: string;
};

export function createConvertedDialogDocument(
  storyId: string,
  options: ConvertedDialogDocumentOptions = {},
) {
  const root = entityIdRoot(storyId);
  const actId = `${root}_act_1`;
  const sceneId = `${root}_scene_1`;
  const dialogBeatId = options.dialogBeatId ?? `${root}_beat_dialog`;
  const targetBeatId = options.targetBeatId ?? `${root}_beat_after`;
  const activeSetId = options.activeSetId ?? `${root}_set_main`;

  const libraries = emptyLibraries();
  if (options.characters?.length) {
    libraries.characters = options.characters;
  }
  libraries.sets = [
    {
      id: activeSetId,
      name: "Main set",
      locations: [{ id: `${root}_loc`, name: "Main" }],
    },
  ];

  const nodes =
    options.nodes ?? [
      { id: `${root}_line_1`, text: "First line." },
      { id: `${root}_line_2`, text: "Second line." },
    ];

  const paths =
    options.paths ?? [
      {
        id: `${root}_edge_exit`,
        fromBeatId: dialogBeatId,
        toBeatId: targetBeatId,
        kind: "default",
      },
    ];

  return withCompleteStamp(
    satisfySetPlayReadyDocument({
      formatVersion: 1,
      id: storyId,
      title: "Untitled story",
      version: "1.0.0",
      entry: { actId, sceneId, beatId: dialogBeatId },
      acts: [{ id: actId, title: "Act 1", order: 1 }],
      scenes: [
        {
          id: sceneId,
          title: "Scene",
          entryBeatId: dialogBeatId,
          attachedSetIds: [activeSetId],
          activeSetId,
          attachedCharacterIds: options.characters?.map((character) => character.id) ?? [],
        },
      ],
      beats: [
        {
          id: dialogBeatId,
          sceneId,
          kind: "dialog",
          title: "Dialog beat",
          body: {
            nodes: nodes.map((node) => ({
              kind: "line",
              id: node.id,
              text: node.text,
              ...(node.speakerId !== undefined ? { speakerId: node.speakerId } : {}),
            })),
          },
        },
        {
          id: targetBeatId,
          sceneId,
          kind: "narration",
          title: "After dialog",
          body: { text: "After.", showContinue: true },
        },
      ],
      edges: {
        actScene: [{ id: `${root}_edge_act_scene`, fromActId: actId, toSceneId: sceneId }],
        sceneBeat: [
          { id: `${root}_edge_scene_dialog`, fromSceneId: sceneId, toBeatId: dialogBeatId },
        ],
        beat: paths.map((path) => ({
          id: path.id,
          fromBeatId: path.fromBeatId ?? dialogBeatId,
          toBeatId: path.toBeatId,
          ...(path.kind ? { kind: path.kind } : {}),
          ...(path.label ? { label: path.label } : {}),
        })),
      },
      libraries,
      randomEncounterAllowances: [],
      clientHints: {},
    }),
  );
}

export async function seedBarHubPlayStory(page: Page): Promise<{
  storyId: string;
  sceneId: string;
  hubBeatId: string;
}> {
  const created = await createStoryViaApi(page);
  const document = createBarHubPlayDocument(created.storyId, created.document);
  await putStoryDocument(page, created.storyId, created.title, document);
  const sceneId = (document as { entry: { sceneId: string } }).entry.sceneId;
  const hubBeatId = (document as { beats: Array<{ id: string; kind: string }> }).beats.find(
    (beat) => beat.kind === "liveSet",
  )!.id;
  return { storyId: created.storyId, sceneId, hubBeatId };
}

export async function seedDocumentStory(
  page: Page,
  build: (storyId: string) => unknown,
): Promise<string> {
  const created = await createStoryViaApi(page);
  await putStoryDocument(page, created.storyId, created.title, build(created.storyId));
  await openStoryWorkspace(page, created.storyId);
  return created.storyId;
}
