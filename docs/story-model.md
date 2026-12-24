# Story Model

Canonical narrative data model for Storytime. Parent: [`overview.md`](./overview.md).

This document defines what a story *is*: hierarchy, graph topology, libraries (characters, attributes, objects, …), gates, effects, Live Set listeners, v1 beat kinds (Move, Timer, …), IDs, and how authored data relates to client-held live state. Encounter details live primarily in [`encounters.md`](./encounters.md); dialog shape in [`dialog-system.md`](./dialog-system.md); package layout in [`api-and-export.md`](./api-and-export.md). Client event dispatch: [`reference-client.md`](./reference-client.md).

**Schema mechanism TBD** (JSON Schema, Zod, TypeScript types, …)—see [`tech-stack.md`](./tech-stack.md). Examples below are illustrative JSON, not a frozen schema.

---

## Principles

1. **Declarative story, imperative client** — The story declares structure, defaults, gates, effects, beat bodies, and (on **Live Set** beats) listener graphs. The client holds current values, dispatches lifecycle and stage events, matches listeners, and walks the graph.
2. **IDs + edges** — Nodes are referenced by stable IDs. Graphs are edge lists (multi-parent and hub returns allowed). Branching topology lives on **scene beat edges**; gated **choice** options are outgoing edges with labels.
3. **Live Set pacing (v1 default)** — **Converted** stories (`isLiveSetConverted` — see below) route event→action logic through **Live Set** `listeners` plus dedicated **Move character(s)**, **Timer**, and narration **`showContinue`** beats. Timers **auto-start** on beat enter and emit `timer.completed` with **`{ timerBeatId }`**. Choreography and pacing delays live on those beats, not on narration `reactions`.
4. **Legacy pacing (pre-migration only)** — Older documents without a conversion stamp may still carry narration **`attachments`** and beat **`reactions`**. The in-editor Story Player keeps the legacy runner until lazy migration classifies or converts the document.
5. **Save = published (v1)** — Persisted story content is what export and outline API serve. No draft branch model yet. Mid-play persistence (including in-flight timers) is a **client** concern, not part of the authored story schema.
6. **Presentation is hint-only** — Assets and client tags help authors and clients bind media; they do not encode engine-specific scene graphs. How the client implements its event bus is likewise not prescribed.
7. **Omit first-class party until decided** — v1 may track characters and “present” via flags/attributes; no formation/party schema until that open question closes.
8. **`formatVersion` vs pacing** — `formatVersion` stays **`1`** for Live Set evolution. Clients distinguish converted vs legacy play using **`isLiveSetConverted`** semantics (leftover legacy play payloads + `authoringMeta.liveSetBeatsMigration`) and story **`version`** for export compatibility — not a format-version bump (**BR-25**, **TQ-02**).

---

## Identity and naming

| Kind | Rule |
| --- | --- |
| **IDs** | Opaque stable strings (UUIDs or `ulid`). Never reuse an ID for a different entity after publish/export of a given story semver if clients may have saves pointing at it. |
| **Keys / slugs** | Optional human-readable keys for attributes, flags, objects (`health`, `has_key_temple`). Unique within their namespace. |
| **Name** | Human-facing identity on Story, Act, Scene, and Beat (stored as story `title` for Story, `name` on hierarchy entities; legacy `title` on load migrates to **Name**). May change without semver major when IDs stay stable (see [`api-and-export.md`](./api-and-export.md)). |
| **Entity ID** | Stable machine identifier (`id` on each entity; Story ID is the document UUID). Used in graphs, export, and dot-path live attribute keys (`scenes.<id>.…`). |

Namespaces for keys (suggested):

- `story.*` — story-scoped flags/attributes
- `character.<characterId>.*` or `characters.<slug>.*` — per-character attributes
- `object.<objectId>` — inventory membership
- `plot.<plotId>` — plot progress enum/state

Exact key syntax is an implementation choice; the model requires **addressable** state slots.

---

## Top-level story document

Conceptual shape of the authored story (also the core of `story.json` in an export):

```json
{
  "formatVersion": 1,
  "id": "story_…",
  "title": "Example Quest",
  "version": "1.2.0",
  "entry": { "actId": "act_…", "sceneId": "scene_…", "beatId": "beat_…" },
  "acts": [],
  "scenes": [],
  "beats": [],
  "edges": {
    "actScene": [],
    "sceneBeat": [],
    "beat": []
  },
  "libraries": {
    "characters": [],
    "attributes": [],
    "objects": [],
    "plotElements": [],
    "sets": [],
    "locations": [],
    "flags": [],
    "assets": []
  },
  "randomEncounterAllowances": [],
  "authoringMeta": {},
  "clientHints": {}
}
```

Notes:

- **Flattened collections + edge lists** are preferred over deep nesting so merges/hub returns stay natural and patches stay small.
- `entry` is the default start position for a new playthrough.
- `formatVersion` is the *schema* version of Storytime’s file format; it remains **`1`** while beat kinds and listener shapes evolve in place. `version` is the **story semver** (content compatibility for client saves).
- **`authoringMeta`** — Editor-only metadata (for example `liveSetBeatsMigration` status, convert summary, leftover codes). Stripped at the documented **export** boundary (`storyDocumentForExport`); not required for play logic in external clients.

---

## Hierarchy

### Act

Major chapter container.

| Field | Purpose |
| --- | --- |
| `id` | Stable ID |
| `name` | **Name** (built-in attribute; legacy `title` migrates on load) |
| `id` | Machine **ID** (snake_case when author-set) |
| `attributeValues` | Per-act custom field values keyed by definition machine name |
| `summary` | Optional author notes |
| `order` | Optional editorial ordering hint for UI (graph position still authoritative for play) |

Acts relate to scenes via `edges.actScene`: `{ fromActId, toSceneId, … }`. Whether acts themselves form a graph or a simple ordered list can stay soft in v1; **scenes and beats must be graphs**.

### Scene

Dramatic unit; often a place/time. May be marked as a **hub**.

| Field | Purpose |
| --- | --- |
| `id` | Stable ID |
| `name` | **Name** (built-in; legacy `title` migrates on load) |
| `id` | Machine **ID** |
| `attributeValues` | Per-scene custom field values |
| `attachedSetIds` | Set library IDs attached to this scene (order preserved; ≥1 required for play-ready) |
| `activeSetId` | The attached Set that is **active** on this scene (must be one of `attachedSetIds` for play-ready) |
| `attachedCharacterIds` | Character library IDs **present on this scene** (order preserved on attach/create; **zero attachments allowed**—does not by itself block play-ready) |
| `locationId` | **Legacy** — optional link to `libraries.locations`; prefer **Sets** for v1 authoring (see Libraries → Sets) |
| `isHub` | If true, return edges into this scene (or its hub beat) are expected/allowed |
| `entryBeatId` | Default beat when entering the scene from outside (if not specified on the edge) |
| `randomEncounterAllowanceIds` | Optional refs to allowances active while in this scene |
| `clientHints` | Tags for client maps/layouts |

### Beat

Unit of progression inside a scene.

| Field | Purpose |
| --- | --- |
| `id` | Stable ID |
| `sceneId` | Owning scene |
| `kind` | See beat kinds below |
| `name` | **Name** (built-in; legacy `title` migrates on load) |
| `id` | Machine **ID** |
| `attributeValues` | Per-beat custom field values |
| `isHub` | Optional; hub beat inside a hub scene (town menu, “what next?”) |
| `enterGates` | Conditions that must pass to *enter* / follow an edge into this beat |
| `onEnter` | Effects applied when the beat becomes current (optional) |
| `onExit` | Effects when leaving (optional; prefer edge/exit effects when clearer) |
| `body` | Kind-specific payload (text, listener graphs, move steps, timer duration, …) |
| `reactions` | **Legacy only** — event → `do` bindings on non–Live Set beats for `legacy_pacing` documents (removed after successful Live Set migration) |
| `clientHints` | Presentation tags |

#### Beat kinds (v1)

| Kind | Role |
| --- | --- |
| `narration` | Author/narrator text; optional **`showContinue`** (hold for Continue); otherwise auto-continue after presentation |
| `dialog` | Conversation (see dialog-system) |
| `choice` | Explicit player choice; each option is an outgoing edge label |
| `liveSet` | **Hub / wait** beat; hosts ordered **`listeners`** (scene-hearable events → follow path and/or apply effects) |
| `moveCharacter` | Ordered **enter set / leave set / move to location** steps (replaces enter/leave/move reactions on converted stories) |
| `timer` | **Duration** (`durationMs`, **0** allowed); auto-starts on enter; emits `timer.completed` with **`timerBeatId`** |
| `changeActiveSet` | Switches scene **active Set** silently; optional per-character location overrides on the target Set |
| `cut` | Applies active-set / location rules at a graph cut point (lifecycle events like other v1 kinds) |
| `state` | Apply effects / check gates; often invisible glue |
| `travel` | Move to another scene/act; may carry location semantics |
| `encounter` | Authored fight or outcome dialog (see encounters) |
| `terminal` | **Legacy runner** end marker for unreactive dead-ends; converted stories use BR-24 hard-stop instead |

Clients may ignore unknown future kinds safely if gates/effects/edges remain understandable—or treat as hard stop; prefer documenting forward-compat in export docs.

### Encounter (specialized beat)

`kind: "encounter"` beats carry encounter payload (type, exits). Full contract: [`encounters.md`](./encounters.md). In the model, an encounter is still a beat node with edges keyed by **exit state IDs**.

---

## Live Set pacing and play events

**Converted** stories keep `formatVersion: 1` but use **Live Set listeners** (on `liveSet` beats only) plus v1 beat bodies for choreography and delays. External clients should treat export packages after migration as **listener-based**, not narration-`reactions`-based (**BR-25**). Story **`version`** semver signals breaking export changes to those clients.

### Conversion and export

| Signal | Meaning |
| --- | --- |
| `authoringMeta.liveSetBeatsMigration.status` | `complete` (converted stamp), `needs_author` (manual rewrite required), or absent with legacy payloads → `legacy_pacing` |
| `isLiveSetConverted(document)` | Runtime/editor gate: Live Set arming, scene-wide listeners, BR-24 traversal, Move/Timer beats |
| Export JSON | `storyDocumentForExport` strips `authoringMeta` and legacy `reactions` / narration `attachments`; persist shape uses `liveSet` listeners and v1 kinds |

New stories created via the API are stamped **`complete`** immediately (no legacy reactions on default narration).

### Scene-hearable events

While play is in a scene, the runtime emits lifecycle and stage events (exact order in play-runtime). **Live Sets** in that scene are **armed** when the scene starts (before the first beat). Listeners match **scene-hearable** names, including:

| Event | Typical meaning |
| --- | --- |
| `beat.entered` / `beat.ended` | Current beat lifecycle (**all** v1 kinds, including cut and choice) |
| `timer.completed` | A **Timer beat** finished — payload `{ timerBeatId }` (converted); legacy runner may still use `{ attachmentId }` |
| `characterEnteredSet` / `characterLeftSet` / `characterEnteredSetLocation` | Frozen stage matrix (see Sets above) |

`scene.start` is **not** in the v1 Live Set hearable catalog for new authoring (legacy reactions may still reference it until migrated).

### Live Set beats (`kind: "liveSet"`)

Only **Live Set** beats host listener graphs.

```json
{
  "id": "hub_bar",
  "kind": "liveSet",
  "sceneId": "scene_plaza",
  "body": {
    "listeners": [
      {
        "id": "listener_1",
        "on": "beat.entered",
        "when": { "beatId": "beat_alice_enters" },
        "graph": {
          "nodes": [
            { "id": "n_event", "type": "event" },
            { "id": "n_follow", "type": "followPath", "edgeId": "edge_to_quest" }
          ],
          "edges": [{ "id": "e1", "source": "n_event", "target": "n_follow" }]
        }
      }
    ]
  }
}
```

| Concept | Rule |
| --- | --- |
| **Wait** | Play **stays** on the Live Set until a listener follow-path runs while play is **on** that beat (on-beat follow) or traversal leaves the hub |
| **Listener order** | Persisted array order; **all** matching listeners may **apply effects**; **at most one** follow-path runs on-beat (**last** matching follow wins on that Live Set) |
| **Off-beat** | Scene-wide matches may **apply effects** while play is on another beat; **follow-path** is skipped off-beat |
| **Conflicts** | Two Live Sets that would both follow on the same event/dispatch → play **hard-stops** (`LIVE_SET_MULTI_FOLLOW_CONFLICT`) |

Listener graph node types: **event**, **stateCondition** (equals / not on flag or attribute path), **followPath** (outgoing scene edge id), **applyEffects** (effect list).

### Move character(s) beat (`kind: "moveCharacter"`)

```json
{
  "id": "beat_move",
  "kind": "moveCharacter",
  "body": {
    "steps": [
      { "op": "enterSet", "characterId": "alice", "setId": "tavern_main_floor" },
      { "op": "moveCharacterToLocation", "characterId": "alice", "setId": "tavern_main_floor", "locationId": "bar_counter" }
    ]
  }
}
```

Steps run in order on enter; emit the same stage events as legacy move reactions. Empty or incomplete steps block Play (`INCOMPLETE_MOVE_BODY`).

### Timer beat (`kind: "timer"`)

```json
{
  "id": "beat_wait",
  "kind": "timer",
  "body": { "durationMs": 3000 }
}
```

- **Auto-starts** when play enters the beat (`durationMs: 0` is legal).
- Emits **`timer.completed`** with **`{ timerBeatId }`** when finished.
- Story Player shows a countdown on the Timer beat view (`timerBeatId` in the play view model); **no** Continue on the Timer beat itself.
- After completion, **BR-24** applies: follow the single passing outgoing edge if exactly one exists.

Cleared / invalid duration blocks Play (`TIMER_INVALID_DURATION`).

### Narration (`showContinue`)

```json
{
  "id": "beat_intro",
  "kind": "narration",
  "body": {
    "text": "The bridge is watched tonight.",
    "showContinue": true
  }
}
```

After copy is presented, play waits for **Continue** when `showContinue` is **true**; otherwise narration **auto-continues** once presentation is acknowledged. Neither mode uses beat `reactions` on converted stories.

### Traversal when a non–Live Set beat finishes (BR-24)

When narration (after Continue or auto-continue), Move steps, Timer completion, or **change active set** / **cut** finishes:

1. Consider only **non–Else** outgoing beat edges in the **same scene** that pass **gates**.
2. **Exactly one** → take it and apply that edge’s **`effects`** (if any) before the target beat’s enter gates and **`onEnter`**.
3. **Zero** passing non–Else edges → if exactly one outgoing edge is marked **`isElse: true`**, take that **Else / fallback** edge (never gate-evaluated) and apply its **`effects`**; otherwise **hard-stop** with **no outgoing path** (**Close** only in Story Player — **TQ-08**).
4. **Two or more** passing non–Else edges → **hard-stops** (`AMBIGUOUS_BEAT_TRAVERSAL`); no tie-break.

At most **one** `isElse` edge per source beat; **Else** is forbidden on **choice** option edges and on **Live Set** exit paths.

**Choice** beats are unchanged at the UI layer: the player picks among **passing** option edges. Options that fail gates are **hidden** at play time; if **none** pass, play **hard-stops** with `NO_AVAILABLE_CHOICE_OPTION`. **Live Set** beats do not auto-finish on BR-24; they wait for listeners.

### Minimal converted example: delay → A/B → two scenes

1. Narration with optional `showContinue` → scene edge.
2. **Timer** beat (`durationMs`) → edge.
3. **Choice** beat; options A and B are labeled outgoing edges → Scene 2 and Scene 3 entry narrations.

Event-driven branches that used to live in narration `reactions` (wait, then follow) are modeled with **Timer** + edges and/or **Live Set** listeners.

### Legacy attachments and reactions (`legacy_pacing`)

Pre-migration documents may still store:

- **`body.attachments`** on narration (timer emitter only; **manual** `startTimer` via reactions).
- **`reactions`** on beats (`startTimer`, `followEdge`, `revealContinue`, enter/leave/move ops, …).

The legacy Story Player runner matches these until `isLiveSetConverted` is true. Authors graduate to Live Set pacing by adding a **Live Set**, **Move**, or **Timer** beat, enabling **`showContinue: true`**, or running **auto-convert** on load (with `needs_author` when the converter cannot prove parity).

Illustrative **legacy** narration timer (do not use on new stories):

```json
{
  "id": "beat_intro",
  "kind": "narration",
  "body": {
    "text": "The bridge is watched tonight.",
    "attachments": [{ "id": "att_timer_1", "kind": "timer", "durationMs": 3000 }]
  },
  "reactions": [
    { "on": "beat.entered", "do": [{ "op": "startTimer", "attachmentId": "att_timer_1" }] },
    {
      "on": "timer.completed",
      "when": { "attachmentId": "att_timer_1" },
      "do": [{ "op": "followEdge", "edgeId": "edge_to_choice" }]
    }
  ]
}
```

Player choice remains **edges** ([`dialog-system.md`](./dialog-system.md)).

### Story vs client (converted)

| Authored (story) | Client |
| --- | --- |
| Live Set `listeners` + beat bodies | Arm Live Sets; dispatch events; match listeners; run follow/effects |
| Scene beat edges + gates | BR-24 traversal; choice options |
| Timer `durationMs` | Run countdown; emit `timer.completed` with `timerBeatId` |
| Move `steps` | Apply presence/slots; emit stage events |
| Lifecycle names | Emit at play moments on a client-chosen bus |

---

## Graph topology

### Edge lists

Suggested edge records:

```json
{
  "id": "edge_…",
  "fromId": "beat_a",
  "toId": "beat_b",
  "kind": "default",
  "label": "Ask about the key",
  "exitId": null,
  "gates": [],
  "effects": [],
  "isHubReturn": false
}
```

| Field | Purpose |
| --- | --- |
| `kind` | `default` \| `choice` \| `encounter_exit` \| `travel` \| … |
| `label` | Player- or author-facing label for choices |
| `exitId` | When `kind` is `encounter_exit`, which encounter exit this edge satisfies |
| `gates` | Must pass for this edge to be available |
| `effects` | Applied when this edge is taken |
| `isHubReturn` | Marks intentional return to a hub (validation + UX) |

**Multi-parent** nodes are normal (merges). **Cycles** are allowed when they represent hub returns (or other intentional revisits). Validation policy: see below.

### Layers

| Graph | Nodes | Typical edges |
| --- | --- | --- |
| Act ↔ Scene | acts, scenes | progression between scenes; return to hub scenes |
| Beat | beats within (and rarely across) scenes | choice, gate, encounter exit, hub return, travel |

Travel edges may point at a beat in another scene (or a scene entry beat). Prefer explicit `toId` beat targets to avoid ambiguity.

### Hub rules

1. A **hub scene** and/or **hub beat** is the stable place players return to.
2. Side content is authored as paths that **leave** the hub and **return** via edges with `isHubReturn: true` (or equivalent).
3. Reaching the hub again does **not** automatically reset side-quest nodes; progress is in client state (flags/objects). Gate side paths with “already done” flags as needed.
4. Hubs should expose at least one **progress exit** eventually (edge to later story) unless the hub is the story end.

### Validation (structure)

**Warn (allow save):**

- Unreachable beats from scene entry
- Missing speaker refs, missing asset refs
- Encounter exit with no matching outgoing edge
- Hub with no non-cycle exit anywhere in reachable graph (soft warn)
- **Live Set:** empty listener list (`EMPTY_LIVE_SET` — valid wait), no outgoing path from hub (`LIVE_SET_NO_OUTGOING_PATH`), overlapping unconditioned follow listeners on the same Live Set
- **Legacy only:** attachment/reaction orphan warnings on `legacy_pacing` documents

**Error (block export / play-ready):**

- Dangling `toId` / library refs
- Encounter with zero exits
- Cycle with no exit to non-cycle progress **and** no hub designation (mandatory softlock loop)
- Duplicate IDs
- **Live Set / v1 beats:** dangling listener follow path, multi-edge traversal ambiguity, illegal Move/Timer body, static/runtime multi–Live Set follow conflict, `REACTIONS_ON_NON_LIVE_SET` after migration, `needs_author` migration leftovers

Exact severity can be tuned in the editor; principle: **draft freely, harden for export/player**.

---

## Entity attributes (v1 primary gameplay fields)

Authors declare **custom fields per entity type** (Story, Act, Scene, Beat, Character) in `entityAttributeDefinitions`, with **built-in Name and ID** on each instance. Values live on the story document (`storyAttributeValues` for Story; `attributeValues` on acts/scenes/beats and on library Characters). The editor **Attributes** panels are the authoring surface—not **Libraries → Attributes**.

| Concept | Document location |
| --- | --- |
| Type-wide field definitions | `entityAttributeDefinitions.{story,act,scene,beat,character}` |
| Story instance values | `storyAttributeValues` + story `title` as Story **Name** |
| Act / scene / beat values | `attributeValues` on each entity |
| Gate/effect keys | Dot paths into the **live attribute tree** (e.g. `scenes.opening_scene.tension_level`) |

**Story Player** and export consumers initialize runtime attribute state from this nested model (`bootstrapLiveAttributes` in play-runtime)—**not** from `libraries.attributes` rows (legacy stub; non-empty rows may emit validation warnings only). When story **export** ships, `story.json` in the package will carry the same document shape and bootstrap contract—no separate attribute sidecar.

**Character-type** definitions follow the same pattern as Scene/Beat: authors add fields under **Character fields for all characters** on the Character editor and set per-instance values on each library entry.

Server-side optional JSONB data migration normalizes legacy `title` → `name` and strips deprecated `title` keys on persisted stories; the editor migrates on load as well.

---

## Libraries

### Characters

Story-scoped **cast library**: each Character is a catalog entry authors create once and **attach to scenes** where that cast member is present. v1 authoring uses the scene beat-graph and beat editor **Characters** panels (not a separate global Libraries sidebar). Character edit uses a main-content takeover route (`…/characters/:characterId`) parallel to the Set editor.

```json
{
  "id": "alice",
  "name": "Alice",
  "identity": { "idOverride": false },
  "attributeValues": {
    "health": 50
  }
}
```

- **`id`** — machine **ID** (snake_case; same Name/ID override rules as other entities).
- **`name`** — author-facing **Name** (empty Name may emit an `EMPTY_ENTITY_NAME` validation **warning**, not a play-ready blocker by itself).
- **`attributeValues`** — per-Character custom field values keyed by definition machine name.
- **`identity.idOverride`** — when true, **Name** edits no longer auto-sync **ID** (see entity-attributes).
- Optional opaque fields such as **`assetRefs`** / **`clientHints`** on stored documents are **preserved** without v1 authoring UI (forward compatibility).

Custom stats use **Character-type** definitions in `entityAttributeDefinitions.character`. Live gates/effects reference paths such as **`characters.alice.health`**: Story Player seeds a `characters` map from library entries + `attributeValues` at play start (`bootstrapLiveAttributes`).

- IDs must be unique within `libraries.characters`.
- Scenes reference Characters via **`attachedCharacterIds`** only (ordered list of library Character IDs—not nested Character documents on the scene).
- **Detach** removes a scene attachment only; the library entry remains (no v1 library delete).
- **Orphan** attachment IDs (ID listed on a scene but missing from the library) **allow Save**; validation emits play-ready **`errors`** (`SCENE_UNKNOWN_CHARACTER_ID`) until the author detaches or fixes the ref.

### Attributes (legacy library row — not v1 gameplay source)

The `libraries.attributes` array is a **legacy** declarative slot. **v1 authoring** uses **entity attributes** (above). Story Player ignores library attribute rows for live bootstrap; authors should define fields on Story/Act/Scene/Beat in the workspace or story settings.

Illustrative legacy shape (may remain empty):

```json
{
  "id": "attr_…",
  "key": "health",
  "scope": "character",
  "characterId": "char_…",
  "valueType": "number",
  "initial": 50
}
```

Live current values for **entity** attributes are seeded from instance `attributeValues` at play start (unset customs omitted; `false` and `0` are authored values).

### Objects / items

```json
{
  "id": "obj_…",
  "key": "temple_key",
  "displayName": "Temple Key",
  "stackable": false,
  "assetRefs": {},
  "clientHints": {}
}
```

Inventory is client-side: a multiset of object IDs (and quantities if stackable).

### Flags

Story-scoped booleans or simple values for gates without full attribute ceremony.

```json
{
  "id": "flag_…",
  "key": "elder_spoken",
  "valueType": "boolean",
  "initial": false
}
```

### Plot elements

```json
{
  "id": "plot_…",
  "key": "find_the_heir",
  "displayName": "Find the heir",
  "states": ["inactive", "active", "resolved"],
  "initial": "inactive"
}
```

Effects may set plot state; editor/player can list active plots for authors.

### Sets (dramatic stage / environment)

Story-scoped catalog of **Sets** — the dramatic stage or environment a scene can use (e.g. tavern floor, moving car interior). Authors manage Sets from the **scene beat-graph** editor (create, attach to scene, pick **active** Set). v1 Set records carry **Name** and machine **ID** only; visuals and in-player stage rendering are client concerns.

```json
{
  "id": "tavern_main_floor",
  "name": "Tavern main floor",
  "identity": { "idOverride": false }
}
```

- IDs must be unique within `libraries.sets` and match the same snake_case rules as other entity IDs.
- **New stories** created via the API include one default Set (**Name** `New set`, structural **ID** like other entities, e.g. `{story}_set_1`) in `libraries.sets`, attached and **active** on each scene in the initial graph so the default scene is play-ready without extra author steps.
- Scenes reference Sets via `attachedSetIds` and `activeSetId` (not via nested Set documents on the scene).
- **Locations** (spots *within* a Set — e.g. driver’s seat vs shotgun) are **nested** under each Set in `libraries.sets[].locations[]`, not a separate top-level catalog. See **Set-nested Locations** below.

### Set-nested Locations (v1)

Each Set may define zero or more **Location** records (Name + machine **ID**, optional Location-type entity attributes):

```json
{
  "id": "tavern_main_floor",
  "name": "Tavern main floor",
  "locations": [
    {
      "id": "bar_counter",
      "name": "Bar counter",
      "identity": { "idOverride": false }
    }
  ]
}
```

**Play-start presence and slots** live on the scene as `characterSetPlayStart`: outer keys are Character IDs, inner keys are attached Set IDs, values carry `present` (explicit boolean) and optional `locationId` when present. This is **authoring state** for hub scenes; it is applied **silently** when play enters a scene (no enter/leave events). **Enter set**, **leave set**, and **move character to location** beat reactions change presence/slots at play time and emit the frozen events below.

**Change active set** beats (`kind: "changeActiveSet"`) switch the runtime active Set **silently** and may set per-cast **location overrides** on the target Set only (`characterLocationOverrides`). On converted stories, enter/leave choreography belongs on **Move** beats; timed waits on **Timer** beats; event wiring on scene **Live Set** listeners — not on narration `reactions`.

**Frozen play events** (payload fields are stable for export consumers):

| Event | When emitted |
| --- | --- |
| `characterEnteredSet` | Character becomes present on a Set via enter/move (not on bootstrap or cut) |
| `characterLeftSet` | Character becomes not present on a Set via leave (clears that Set’s slot) |
| `characterEnteredSetLocation` | Character’s Location slot on a Set changes via move (and after auto-enter when needed) |

### Locations (legacy top-level catalog)

`libraries.locations` and scene-level `locationId` remain in the document for older samples and forward compatibility. **v1 authoring** nests Locations under Sets; there is no separate Locations library UI. Do not migrate legacy entries automatically into Set-nested Locations.

Illustrative legacy shape (may remain empty):

```json
{
  "id": "loc_…",
  "key": "capital_plaza",
  "displayName": "Capital Plaza",
  "clientHints": {}
}
```

### Assets

Metadata in the story; bytes live in storage / export `assets/` folder.

```json
{
  "id": "asset_…",
  "filename": "alice_portrait.png",
  "contentType": "image/png",
  "path": "assets/alice_portrait.png",
  "tags": ["portrait"]
}
```

See [`api-and-export.md`](./api-and-export.md) for bundling.

---

## Gates (conditions)

Gates are predicates over **live** client state. Evaluated by the client (and Story Player).

Illustrative expression forms (pick one concrete encoding at implement time):

```json
{
  "op": "and",
  "args": [
    { "op": "gt", "left": { "attr": "attr_health_alice" }, "right": 60 },
    { "op": "hasObject", "objectId": "obj_temple_key" }
  ]
}
```

Required capabilities for v1:

| Capability | Example |
| --- | --- |
| Compare attribute | `health > 60` |
| Flag / plot state | `elder_spoken == true` |
| Inventory | `has temple_key` |
| Conjunction / disjunction / not | compose above |
| Optional: beat visited | if client tracks history |

Gates appear on:

- Edges (availability)
- Beats (`enterGates`)
- Dialog lines / choices (see dialog-system)
- Random encounter allowances (region active only if…)

Failing a gate hides or blocks that option; it should not crash the client.

---

## Effects

Effects mutate live client state when applied (on edge take, beat enter, encounter exit, dialog choice).

| Effect | Purpose |
| --- | --- |
| `setAttribute` | Set/add/multiply numeric or set bool/string/enum |
| `setFlag` | Set flag value |
| `setPlotState` | Set plot element state |
| `addObject` / `removeObject` | Inventory changes |
| `goto` | Optional hard jump (prefer normal edges; useful for rare special cases) |

Illustrative:

```json
{ "op": "setAttribute", "attributeId": "attr_health_alice", "mode": "set", "value": 75 }
```

```json
{ "op": "addObject", "objectId": "obj_temple_key", "quantity": 1 }
```

Effects are **data**. Clients apply them; Storytime does not run a server-side simulator for player saves.

---

## Client live state (not part of story file)

Minimum play state a client should persist:

```json
{
  "storyId": "story_…",
  "storyVersion": "1.2.0",
  "position": { "actId": "…", "sceneId": "…", "beatId": "…" },
  "attributes": { "attr_…": 75 },
  "flags": { "flag_…": true },
  "plot": { "plot_…": "active" },
  "inventory": { "obj_…": 1 },
  "visitedBeatIds": ["beat_…"],
  "history": []
}
```

Initialization: build nested live attribute tree from the story document (`bootstrapLiveAttributes`—entity instances and custom values); set `position` to story `entry`. Legacy flat maps keyed only by library attribute IDs are **not** used for v1 play in Storytime.

Party / formation: **omitted** until decided—clients may use custom fields under an extension bag if needed.

---

## Random encounter allowances

Allowances are **not** encounter instances. They mark where a client *may* start a random encounter.

```json
{
  "id": "rea_…",
  "label": "Forest roads",
  "gates": [],
  "templateIds": ["enc_template_…"],
  "clientHints": { "suggestedFrequency": "medium" }
}
```

Attach to scenes, locations, or travel beats via references. Templates and exit contracts: [`encounters.md`](./encounters.md).

---

## Client hints vs narrative data

| Narrative (portable) | Client hints (optional) |
| --- | --- |
| IDs, text, gates, effects, exits | Engine tags, map coordinates, animation names |
| Attribute keys and initials | UI widget prefs |
| Asset refs by ID | How to shader-tint a sprite |

Clients must be able to play with hints stripped (Story Player does). Hints must not be the only place critical gates/effects live.

---

## Extensibility

- Unknown beat kinds / effect ops: document client behavior (ignore vs fail).
- `clientHints` and optional `extensions` objects for per-engine data. Editor canvas presentation may store node positions under `clientHints.editor.layout.beat[sceneId][beatId]` and per-path connection anchors under `clientHints.editor.layout.beatPath[pathId]` (`from` / `to`: `n` | `ne` | `e` | `se` | `s` | `sw` | `w` | `nw`); these hints do not change `edges.beat` rows.
- `formatVersion` bumps when breaking the **file envelope** schema; Live Set listener/timer/move shapes may evolve at **`formatVersion: 1`** with client impact documented under story `version` (**TQ-02**). Story `version` bumps when breaking/saving content compatibility.

---

## Open questions

1. **Party / formation** — first-class or client-only?
2. **Gate/effect AST** — JSON ops (as above) vs small expression language vs both?
3. **Cross-scene beat edges** — always go through travel beats, or free edges?
4. **Visited-state** — required in v1 model for gates, or optional client feature?
5. **Act-level graph** — required, or scenes as one big graph with act as label?
6. **Listener hosts beyond Live Set** — scene-level listeners later?
7. **BR-24 restart** — Story Player uses **Close** only on converted dead-ends (**TQ-08**); optional Play again is product scope.

---

## Related docs

- [`overview.md`](./overview.md)
- [`encounters.md`](./encounters.md)
- [`dialog-system.md`](./dialog-system.md)
- [`editor-ux.md`](./editor-ux.md)
- [`reference-client.md`](./reference-client.md)
- [`api-and-export.md`](./api-and-export.md)
