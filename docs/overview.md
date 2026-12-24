# Storytime Overview

Storytime is a **fully open-source** game engine and authoring platform for story-driven games in the style of JRPGs. It separates **what happens in the story** from **how that story is rendered**, so authors can design rich narrative structure once and ship it to any number of clients—web, Godot, Unity, a text adventure shell, or a custom engine.

Primary audience for v1: **solo indie** authors (teams exist as a light collaboration feature, not the center of gravity).

The product is broken into two primary parts:

- **Story Editor** — A web-based authoring environment centered on a node editor. Authors structure the whole story independently of final graphics. Assets are stored in Storytime and travel with exports; presentation remains a client concern.
- **Game Client** — Any runtime that consumes a Storytime story and renders it. **Web first**, **Godot second**. Clients are offline-friendly via story export; the authoring API is strict **HATEOAS** (lean resources + only available links/actions). The API does not host live player saves.

A third surface lives inside the editor for authors:

- **Story Player** — A utilitarian, graphics-agnostic playthrough mode so authors can walk the story as a player would, validating branching, dialog, and encounter flow without a full game build.

---

## Goals

1. **Story-first authoring** — Let writers and designers compose acts, scenes, beats, and encounters as first-class data, not as side effects of level layout or script spaghetti.
2. **Client independence** — One story definition should drive many presentations. Graphical fidelity is a client concern; Storytime owns structure, declared attributes, starting values, and gating/traversal rules.
3. **Export-first distribution** — Happy path is a full story snapshot (JSON tree + bundled assets). API access exists to publish/serve the story outline; streaming an evolving story is a known hard problem and not the v1 focus.
4. **Light collaboration** — Accounts and teams so stories can be shared; team members get full story access for now.
5. **Playable validation** — Authors can “play” the story inside the editor before a production client exists.
6. **Open source** — The project is fully open-source.

### Non-goals (initial)

- Becoming a full general-purpose game engine (physics, rendering, audio mixer, etc.).
- Mandating a single combat, inventory, or UI system—those are client concerns. Storytime declares attributes, objects, gates, and encounter *exit contracts*; the client runs the fight/UI and applies resulting state changes.
- Hosting player save games or authoritative live play state—**clients own game state**.
- Real-time co-editing, git-style authorship branching, or a shared multi-language runtime library in v1.
- Replacing specialized screenwriting or cinematic tools; Storytime targets interactive, branchable game narrative.

---

## Conceptual Model

### Hierarchy

Every story is composed of this nested structure:

```
Story
└── Act
    └── Scene
        └── Beat
            └── Encounter (specialized beat: fight or outcome-bearing dialog)
```

| Level | Role | Rough JRPG analogy |
| --- | --- | --- |
| **Story** | The complete narrative project: metadata, semver, cast, declared attributes, objects, assets, and the act/scene graph. | The whole game’s campaign. |
| **Act** | A major structural chapter. Groups scenes and often marks tone, location set, or arc beats. | “Disc 1,” “Chapter III,” “Act 2 — The Capital.” |
| **Scene** | A continuous dramatic unit: a place/time/situation the player occupies until progression moves them on. Contains a **graph** of beats. May act as a **hub** (returnable). | Town square, airship, dungeon floor, cutscene sequence, party meeting. |
| **Beat** | An event or unit of progression within a scene: dialog, discovery, choice, travel trigger, state change, etc. Beats form a **directed graph** in v1 (not only a tree). | “Talk to the elder,” “Choose who speaks,” “Find the key,” “Cutscene: betrayal.” |
| **Encounter** | A specialized beat for fights or dialog exchanges that resolve to a defined **exit state**. Exit states may modify story or character attributes, add/remove inventory or game objects, set flags, and choose which outgoing branch continues. | Boss fight, duel, persuasion exchange, interrogation, contested negotiation. |

Acts group scenes; scenes progress through beats; encounters are beats whose resolution is outcome-driven rather than a simple “continue.”

Authors attach **conditions** (gates), **effects** (state changes), and **labels** so the graph can branch, merge, return to hubs, and mutate story state.

### Topology (v1)

v1 must support **returnable hubs** (e.g. town square: leave for a quest beat, come back, leave again). Pure trees cannot express that without duplicating or linearizing hubs, so **v1 uses directed graphs**, not trees-only.

Supported shapes:

- **Branching** — one node, many outgoing edges (choices / gates)
- **Merges** — many paths into one shared node (converging storylines)
- **Hub returns** — edges back to a hub node (controlled cycles). The hub is revisited; side content is not necessarily re-run unless authored that way
- **Linear stretches** — still common; a graph may look like a tree in places

Schema and editor should use **node IDs + edge lists** (multi-parent allowed). Validation should flag accidental cycles or illegal loops, but **intentional return-to-hub** is first-class.

### Cross-cutting elements

These elements are not confined to a single node; they appear across the hierarchy and are referenced by beats and encounters:

- **Characters** — Story-scoped **cast library** (built-in **Name** and **ID**, plus Character-type custom fields). Authors attach Characters to **scenes** via ordered `attachedCharacterIds`; presence is scene-scoped in v1 (beat editor shows the parent scene’s cast). Optional opaque fields (`assetRefs`, `clientHints`) may exist on stored records without v1 authoring UI. Characters appear in dialog, scenes, and encounters.
- **Entity attributes** — Named fields on **Story, Act, Scene, Beat, and Character** (built-in **Name** and **ID**, plus author-defined custom fields). Definitions and per-instance values live in the story document JSON; authors edit them in workspace **Attributes** panels, the Character editor, and story settings. Story Player builds initial live attribute state from this nested model (dot-path gates/effects such as `scenes.<id>.tension_level` and `characters.<id>.health`). Legacy **Libraries → Attributes** rows are not the v1 gameplay source.
- **Plot elements** — Named narrative threads, revelations, quests, or arc markers. Beats can advance, stall, or resolve plot elements; the editor and player can surface “active plot” for authors.
- **Objects / items** — Story-relevant things the player can obtain, lose, inspect, or use as keys. The story declares what exists and what effects add/remove; the client holds the live inventory.
- **Dialog** — Lines, choices, speakers, and branching conversation trees, usually owned by beats (and often by encounters). Dialog supports conditions and effects.
- **Sets** — Story-scoped catalog of dramatic stages/environments (Name + ID in v1). Scenes **attach** one or more Sets and designate exactly one **active** Set for play-ready validation. Authored from the scene beat-graph left column; full Set editor route for identity edits. See [`story-model.md`](./story-model.md) (`libraries.sets`, `attachedSetIds`, `activeSetId`).
- **Characters (cast)** — Story-scoped catalog of cast members (Name + ID + `attributeValues` in v1). Scenes **attach** zero or more Characters via `attachedCharacterIds` (order preserved); zero cast does **not** alone block **Play**. Authored from the scene beat-graph and beat editor **Characters** panels; Character editor route for identity + Character-type attributes. See [`story-model.md`](./story-model.md).
- **Locations (legacy)** — Optional `libraries.locations` / scene `locationId` remain in the document for older samples. **Location** (specific positions within a Set) is planned as a **future child of Set**, not a peer catalog; v1 authoring uses Sets instead.
- **Flags / variables** — Boolean or general story state beyond character attributes. Same split: story declares; client holds current values.
- **Assets** — Binaries (images, audio, etc.) **stored in Storytime**, referenced from story nodes, and **included in story export** packages.
- **Live Set beats** — Hub/wait nodes that host ordered **listeners** (event filters → follow path and/or apply effects). Scene-wide matching while armed; only Live Sets carry listener graphs on converted stories.
- **Move character(s) / Timer beats** — Choreography and delays as first-class beat kinds (steps and `durationMs`); Timer auto-starts and emits `timer.completed` with **`timerBeatId`**.
- **Narration Show Continue** — Optional hold for a Continue control; otherwise auto-continue after presentation (**BR-24** edge traversal when the beat finishes).
- **Legacy attachments / reactions** — Pre-migration narration timers and beat-level `reactions` remain playable until lazy convert; **not** used on new stamped stories.

Additional element types may be introduced later (factions, lore entries, …) without changing the core hierarchy.

### Story definition vs live play state

This is the core split between Storytime’s authored data and what a client does at runtime:

| Story (authored, declarative) | Client / Story Player (live) |
| --- | --- |
| Structure: acts, scenes, beat graphs, encounters | Current position in the graph |
| Entity attribute definitions and instance values on the document | **Current** nested attribute state (Story Player / clients) |
| Object catalog; effects that add/remove them | Current inventory |
| Gating logic on nodes/edges (e.g. enter only if `health > 60`) | Evaluate gates against live state; allow or block traversal |
| Encounter definitions and **exit states** (outcomes → effects + next branch) | Run the fight/dialog UX; pick/apply an exit; mutate local state |
| Live Set **listeners**, Move steps, Timer bodies, narration **showContinue** | Arm Live Sets, dispatch events, match listeners, run Move/Timer beats, BR-24 traversal |
| Legacy **attachments** / **reactions** (if `legacy_pacing`) | Legacy runner: `startTimer`, `followEdge`, `revealContinue`, … |
| Assets and presentation hints | Bind to real graphics, audio, combat systems |
| Story **semver** (compatibility signal for updates) | Decide whether a downloaded update is safe for an in-progress save |

**Example:** Player character Alice has a `health` attribute. The story starts her at `50`. Later she may take medicine: an effect (or encounter exit) sets `health` to `75`—the **client stores** the new current value. A later “Judo competition” node is gated `health > 60`. The **story specifies** the gate; the **client evaluates** it using Alice’s live health and either enters the node or does not.

So: Storytime is not a combat simulator. It specifies *what can change* and *what gates progression*. The client modifies local values and applies gating and graph-traversal logic. The in-editor Story Player is a client in this sense (utilitarian UI, stubbed fights). **Storytime never stores that live play state**—only the story outline (and assets).

### Encounters and exit states

Encounters are specialized beats, typically:

- A **fight**, or
- A **dialog exchange** that is contested / outcome-bearing (not just linear chatter)

Each encounter defines one or more **exit states**. An exit state should be able to:

- Apply effects: modify story or character attributes, add/remove inventory or game objects, set flags/plot state
- Select (or constrain) which outgoing edge continues
- Optionally carry a label the client maps to presentation (“victory,” “flee,” “persuaded,” “failed”)

How the client *produces* an exit (turn-based combat, quick-time, pure choice menu) is outside Storytime. The contract is: given this encounter, the client reports/applies one of the declared exits.

#### Authored vs client-driven random encounters

Two complementary modes:

| Mode | Who decides *that* an encounter happens | Behavior |
| --- | --- | --- |
| **Authored encounters** | The story graph | Placed as explicit encounter beats. They occur **deterministically** when play reaches that node (subject to normal gates). |
| **Client-driven random encounters** | The client, within story permission | The story **declares where/when** random encounters *may* occur (e.g. on a scene, location, travel beat, or marked stretch of exploration). Frequency, enemy picks, and presentation are client concerns; the story only opens the window and defines what outcomes can feed back (allowed encounter templates / exit contracts, effects on attributes and inventory, whether the main graph pauses and resumes, etc.). |

Random encounters do not replace authored ones. Boss fights, scripted ambushes, and key dialog contests stay as deterministic authored nodes. Random allowance is an opt-in region the client may use—not a guarantee that a fight will fire on every step.

### Story state and progression (live)

A playthrough maintains **on the client**:

- Current position in the graph (act / scene / beat)
- Current attribute values (initialized from story defaults)
- Inventory of story objects
- Flags / variables / plot progress
- Optional: party / present characters (model TBD)
- Optional: history of completed beats / choices (for debugging, conditional dialog, analytics)

Progression on **converted** stories combines **graph edges** (choices, BR-24 auto-advance) with **scene-hearable events** matched by **Live Set** listeners. **Timer** and **Move** beats encode delays and stage choreography; narration **Show Continue** controls pacing holds. Legacy stories still use beat **reactions** until migrated.

---

## Story Editor

The Story Editor is a web application. At the top level it presents an **in-browser node editor** for constructing **graphs** of scenes grouped by acts, including hub returns and merges.

### Authoring surfaces (expected)

1. **Act / Scene graph** — Primary canvas: nodes for acts and scenes, edges for progression, branches, merges, and returns to hub scenes.
2. **Scene beat editor** — Drill into a scene to edit its beat graph: events, dialog nodes, condition forks, encounter nodes, edges back to hub beats.
3. **Library / asset panes** — **Sets** and **Characters** (v1 scene-left / beat-left cast + stage catalogs), objects, plot elements, legacy location rows in export only, dialog snippets, and **uploaded assets** stored by Storytime—referenced from nodes rather than duplicated.
4. **Inspectors** — Per-node property panels for metadata, gates, effects, encounter exits, and client hints.
5. **Story Player** — Play-mode overlay or route that walks the same data with utilitarian UI (text, speaker labels, choice buttons, encounter exit stubs) and **local** live state.
6. **Project / sharing settings** — Story metadata, semver, team access, and export.

### Beat modeling notes (v1)

Beats are the workhorse of interactivity. A beat **graph** inside a scene should support at least:

- Linear continuation
- Branching on player choice
- Branching on story state (attributes, objects, flags)
- **Live Set** hubs, **Move** / **Timer** beats, narration **Show Continue**, and scene beat **edges** (legacy attachments/reactions only on unmigrated docs)
- Encounter nodes with multiple exit states → different outgoing edges
- **Merges** — multiple beats flowing into one shared beat
- **Hub returns** — edges back to a hub beat/scene so the player can leave and come back without duplicating the hub
- Terminal beats that end the scene (or act / story), or edges that leave a hub toward the next major progression when the story allows

Hub authoring should feel intentional (mark a node as a hub / allow return edges), not like an accidental infinite loop. Validation should distinguish **allowed hub cycles** from **broken cycles** (e.g. mandatory loop with no exit).

The editor should make **illegal or orphaned structure** visible (unreachable beats, missing speakers, dangling references, exits with no effects/branch) without blocking every draft save—validation is for publish / play readiness.

### Save = published (v1)

For v1 there is **no draft/publish workflow and no git-style story versioning**. Nodes that are saved are the live story content (what export and the outline API serve). Leave schema/product room for a fuller authorship workflow later; do not build branching revisions now.

### Story Player (author playthrough)

The Story Player is a reference client inside the editor:

- Initialize live attributes from the story document entity model (`bootstrapLiveAttributes`—not `libraries.attributes`)
- Show current act/scene context
- Present dialog and choices structurally
- For encounters, let the author pick a declared exit (or run a trivial stub) and apply that exit’s effects
- Evaluate gates and traverse the graph (including returning to hubs)
- Display live state (attributes, objects, flags) **locally only**
- Allow scrubbing / jumping for debugging (author-only affordances that production clients may omit)

This is not the shipped game experience; it verifies *story logic* under the same definition-vs-live-state split as production clients. Traversal rules live in the editor/player implementation for now—**no shared runtime library in v1**.

---

## Collaboration and accounts

The editor supports basic user management:

- Each **account-holder** can create stories.
- Each account-holder can create a **team** of other account-holders.
- Stories may be shared with teams.

### Permissions (v1)

- Target role vocabulary can stay **owner / editor / viewer**, but **for now, being on the team grants full story permissions** (effectively editor-level access for all members). Refine true viewer restrictions later if needed.
- Story **owner** remains the account that created/owns the story (team admin semantics can follow).

### Concurrent editing (v1)

- **No real-time co-editing** (no CRDT/OT, no live cursors).
- Last-write-wins (or simple per-node save) is acceptable; conflicts are a known limitation, not a v1 blocker.
- Nice-to-have: an **indicator that somebody else is editing** the story (or a node) concurrently—awareness only, not locking/merge.

---

## Distribution and runtime consumption

### Happy path: story export

The primary distribution path is an **exported snapshot**:

- A **JSON document tree** describing the story (structure, attributes, gates, effects, encounter exits, asset references, semver, etc.)
- **Assets bundled** alongside into a **`.tar.gz` or `.zip`** package

Clients ship with, download, or load this package and run entirely on local play state.

### API role (v1)

The Storytime HTTP API is **strict HATEOAS**: self-discoverable, lean representations, and **only the links/actions available** for the current user and resource state. It covers auth, teams, story authoring (outline/document), assets, and export. Business rules and authz live on the backend; the editor consumes affordances and renders them.

It does **not**:

- Store or sync player save games
- Act as an authoritative play server

Piecemeal/streaming consumption of an **evolving** live story is a **known complication** (especially with semver and in-progress client saves). It is acknowledged but **not the v1 happy path**. Offline **export packages** remain plain zip+JSON, not hypermedia.

### Story semver (compatibility, not git)

Stories carry a **semver-style version** so clients can offer updates without a full git authorship model:

- Authors bump version as the story changes.
- Clients may let players continue on updated story packages when the update is **non-breaking** relative to what their save expects.
- Clients should **not** silently apply updates that declare a **breaking** change (major bump or explicit compatibility flag—exact rules TBD in `api-and-export.md`).
- This is **package compatibility versioning**, not draft branches, PRs, or node-level history. Full git-style authorship remains a possible later feature; v1 save-is-published stays.

Streaming + evolving versions remains an open hard problem; export packages are how we avoid most of it for now.

### Client contract (conceptual)

A Game Client is responsible for:

- Loading a story export (JSON tree + assets); optionally fetching outline/export via API
- Initializing and **persisting all live play state locally**
- Binding Storytime elements and assets to local presentation (sprites, UI, VO, combat)
- Evaluating gates and walking the beat graph (client-implemented; mirror Story Player behavior by convention/docs)
- Live Set listener dispatch, Move/Timer beat execution, `timer.completed` with `timerBeatId`; legacy reaction matching when `legacy_pacing`
- Running encounter presentation and applying declared exit states
- Honoring story semver when offering updates to players

Storytime (editor + backend + schema) is responsible for:

- Canonical story structure, assets, and story semver metadata
- Declaring attributes, defaults, gates, effects, Live Set listeners / v1 beat kinds, encounter exits, random-allowance regions
- Auth, teams, editor persistence (saved story = published content)
- HATEOAS authoring API (filtered affordances) and export packages (JSON + bundled assets)
- In-editor Story Player for author validation

**No shared runtime library in v1**—start simple. Document rules; implement traversal in the Story Player (and again in each client) until a library is justified.

### Client priority

1. **Web** (including in-editor Story Player as the first playable surface)
2. **Godot** reference/example client next

---

## Suggested repository layout (monorepo)

Treat the project initially as a monorepo. Each top-level folder except `docs` is a logical package that may later become its own git repository. **No special constraints** forcing early splits (IP, partial open-sourcing, etc.)—the whole project is open-source; split only when packaging convenience warrants it.

Illustrative layout (names provisional):

```
storytime/
├── docs/                 # Product and design docs (this folder)
├── editor/               # Web Story Editor + Story Player UI
├── api/                  # Clean/Hexagonal + HATEOAS auth, stories, assets, export
├── schema/               # Zod / shared edge schemas (see tech-stack)
├── clients/              # Reference clients (web first, Godot second)
└── tools/                # Export helpers, validators, migration helpers
```

A `runtime/` shared library package is **deferred** (not a v1 deliverable). Reintroduce when multiple clients need one implementation.

`docs` stays documentation-only. Stack preferences live in [`tech-stack.md`](./tech-stack.md) and will be revised there.

---

## Feature document map

Use this overview as the seed. Follow-on docs expand each area without re-litigating the whole vision. Index: [`README.md`](./README.md).

| Doc | Scope |
| --- | --- |
| [`story-model.md`](./story-model.md) | Hierarchy, attributes, gates/effects, attachments/reactions, encounter exits, IDs; directed graphs, hubs, merges |
| [`editor-ux.md`](./editor-ux.md) | Node editor UX, beat editor, libraries, assets, validation, Story Player, presence indicator |
| [`encounters.md`](./encounters.md) | Fight vs dialog encounters, exit-state schema, authored vs random-allowance regions, client handoff |
| [`dialog-system.md`](./dialog-system.md) | Speakers, choices, localization hooks, conditional lines |
| [`collaboration.md`](./collaboration.md) | Accounts, teams, owner + team-full-access, concurrent-edit indicator |
| [`api-and-export.md`](./api-and-export.md) | HATEOAS authoring API, export zip + JSON tree, assets, story semver |
| [`reference-client.md`](./reference-client.md) | Web first, then Godot—consumption without a shared runtime |
| [`tech-stack.md`](./tech-stack.md) | Languages, frameworks, DB, hosting, Docker |
| [`architecture.md`](./architecture.md) | Clean + Hexagonal, ports/adapters, `api/` layout |

---

## Decisions locked in

1. **Encounters** — Specialized beats: fights or outcome-bearing dialog. Resolution via declared **exit states** (attributes, inventory/objects, flags, branch continuation).
2. **Topology** — **Directed graphs in v1**, including **merges** and **returnable hubs** (not trees-only).
3. **Simulation split** — Story declares attributes, starting values, gates, effects, exits. **Client** holds live values and applies gating + traversal.
4. **Authored vs random encounters** — Authored beats are **deterministic**. Story **declares where random encounters may occur**; client fires within that allowance.
5. **Permissions** — Owner / editor / viewer is enough vocabulary; **v1: team membership = full story permissions**.
6. **Co-editing** — **No realtime**. Optional indicator that someone else is editing concurrently.
7. **Authorship versioning** — **None in v1**. Saved nodes are published. Leave room for git-style workflow later.
8. **Assets** — **Stored in Storytime** and **included in story export**.
9. **Shared runtime** — **Not in v1**. Start simple; Story Player + per-client logic.
10. **Play state** — **Clients solely** store game state. API publishes story outline/export only.
11. **Authoring API** — **Strict HATEOAS**: lean resources; only available links/actions per request; backend owns authz/workflow; editor consumes affordances.
12. **Snapshot format** — **JSON document tree + assets** in **`.zip`** (canonical).
13. **Story updates** — **Semver-style** story versions for client compatibility (continue on non-breaking updates; avoid breaking). Streaming evolving stories is a known issue; **export is the happy path**.
14. **Clients** — **Web first**, **Godot second**.
15. **Audience** — **Solo indie** (teams supported lightly).
16. **License posture** — **Fully open-source**.
17. **Stack** — Preferences and choices live in **`tech-stack.md`** (mutable).
18. **Repo splits** — No hard constraint to split early; monorepo folders may become repos later for convenience only.
19. **Docker** — Dev/runtime via Docker Compose; host commands are not the primary workflow.
20. **Code architecture** — **Clean + Hexagonal**; implementations behind ports; swap adapters per environment.
21. **Live Set pacing** — Converted stories at **`formatVersion: 1`** use **Live Set listeners** (listeners on `liveSet` beats only), **Move** / **Timer** beats, and narration **`showContinue`**. Timer beats **auto-start** and emit `timer.completed` with **`timerBeatId`**. Legacy **attachments/reactions** remain for **`legacy_pacing`** until migration. Export strips `authoringMeta` and legacy play fields; clients key breaking changes off story **`version`** (**BR-25**, **BR-27**).

---

## Open questions / human input needed

### Narrative model

- **Party / formation model** — First-class in the story format, or left to clients with Storytime only tracking “characters present”? *(not sure yet)*

### Technical

- **Schema source of truth** — JSON Schema, TypeScript types, protobuf, Zod, etc.? *(no strong preference yet—decide in `tech-stack.md` / `story-model.md` when implementing)*
- Exact **semver compatibility rules** for story packages (what constitutes breaking vs non-breaking for in-progress saves)—spell out in `api-and-export.md`.

### Remaining tensions

- **Graphics-agnostic story vs stored assets** — Assets are in-product now; still draw a line between *narrative references* and *client-only presentation* so exports stay useful across engines.
- **Hub cycle vs infinite loop** — Need clear authoring/validation rules so return-to-hub is easy but mandatory no-exit loops are caught.
- **Team = full access** vs future viewer role — Simple now; may need tightening when non-editor collaborators appear.

---

## Next steps

1. Resolve party / formation when ready; otherwise omit first-class party from v1 schema (already omitted in story-model draft).
2. Review supporting drafts (see [`README.md`](./README.md)); fill in [`tech-stack.md`](./tech-stack.md) preferences.
3. Decide schema source of truth and freeze illustrative JSON into `schema/` when implementation starts.
4. Build toward editor + Story Player + export before a Godot client.
