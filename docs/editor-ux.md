# Editor UX

Web Story Editor and in-editor Story Player. Parent: [`overview.md`](./overview.md). Data shapes: [`story-model.md`](./story-model.md).

Audience: **solo indie** first; light team sharing. Stack: **React + TypeScript + React Flow (`@xyflow/react`)** — see [`tech-stack.md`](./tech-stack.md).

The editor is primarily a **hypermedia client**: render lean resource `properties`, offer UI only for returned `actions`, navigate via `links` ([`api-and-export.md`](./api-and-export.md)). Avoid duplicating authz (“show Export if owner”)—if `export` is absent, don’t show it.

---

## Product surfaces

| Surface | Job |
| --- | --- |
| **Home / stories** | List owned + team stories; create story |
| **Act / Scene graph** | Top-level narrative map |
| **Scene beat graph** | Drill-in: beats, choices, encounters, hub returns |
| **Libraries** | Attributes (legacy list), objects, plots, **Sets** and **Characters** (scene-left / beat-left in v1), legacy locations, assets |
| **Workspace containers** | Three-region layout (helper / canvas / context column) on story, scene, and beat routes; dedicated beat editor URL for beat bodies |
| **Story Player** | Utilitarian playtest with local state |
| **Project settings** | Title, semver, team share, export |
| **Validation panel** | Warnings/errors for structure and refs |

Primary metaphor: **in-browser node editor** (infinite canvas, nodes, edges), not a spreadsheet of scenes.

---

## Information architecture

```
App shell
├── Story list
└── Story workspace (shared session across nested routes)
    ├── Header: breadcrumb, Save, Play, Story settings
    ├── Story route (/stories/:id)
    │   ├── Structure helper (left)
    │   ├── Canvas: act/scene graph (center)
    │   └── Selected scene (right) — structural Scene fields + Attributes (Name, ID, customs), entry beat, Edit beats
    ├── Scene beat graph route (…/scenes/:sceneId/beats)
    │   ├── Beat graph helper + outline (left); parent scene **Attributes**; **Sets**; **Characters** (create / attach / detach cast for this scene)
    │   ├── Canvas: beat graph (center) — highlight only; Open beat enters editor
    │   └── Highlighted beat summary (right), read-only
    ├── Set editor route (…/sets/:setId) — Name/ID takeover like beat editor; back to scene beat graph
    ├── Character editor route (…/characters/:characterId) — Name/ID + Character-type **Attributes** (right column); back to scene graph or beat editor per entry context
    ├── Beat editor route (…/beats/:beatId)
    │   ├── **Live Set** — Characters, listener list (left); listener canvas (center); Hearable → Emitted → Attributes (right)
    │   ├── **Narration / choice / Move / Timer / cut / change active set** — Characters (left); kind body (center); Attributes + **Emitted by this beat** (right)
    │   └── **Legacy** (`legacy_pacing` only) — transitional Attachments/Reactions until migrated; absent on stamped **complete** stories
    ├── Bottom / drawer: validation (scene + beat routes)
    └── Modes: Edit | Play
```

Keep the first editing viewport as **one composition**: brand/product chrome light; canvas is the hero. Avoid dashboard-of-cards for the main graph. **Beat field edits** happen on the **beat editor route**, not in a persistent right inspector on the scene graph.

---

## Act / Scene graph

### Goals

- Lay out acts and scenes as nodes.
- Draw progression edges, branches, merges, and **returns to hub scenes**.
- Open a scene to edit its beat graph (double-click or “Edit beats”).

### Node presentation

- **Act** — distinct shape/color from scenes; optional grouping band/frame around its scenes (visual only).
- **Scene** — title; badge if `isHub`; optional location label.
- **Edge** — label when useful; hub-return edges styled differently (e.g. dashed / annotated “return”).

### Interactions

- Pan / zoom; multi-select; align helpers optional later.
- Create node from empty canvas or toolbar.
- Connect by drag-from-port; set edge gates/effects in inspector.
- Mark scene as hub from inspector or context menu.
- Delete with dangling-edge warnings.

### Empty state

New story: one act, one hub-friendly scene, one entry beat—so authors aren’t staring at a blank canvas with no legal graph.

---

## Scene beat graph

### Goals

- Author the directed graph of beats inside a scene.
- Support linear flows, choice branches, merges, encounter exits, hub returns, **Live Set** hubs, **Move** / **Timer** beats, and narration **Show Continue**.
- Make encounter exits visible as labeled ports/edges.
- Soft badge when a beat has attachments (timer) or reactions.

### Beat node chrome

Show at a glance:

- Kind icon (`liveSet`, `moveCharacter`, `timer`, `dialog`, `encounter`, `choice`, …)
- Title
- Hub badge if `isHub`; Live Set / Move / Timer badges (listener count, step count, duration, Auto/Continue)
- Soft indicators: has gates, has unresolved validation

### Encounter nodes

- Larger or distinct node.
- **Exit ports** named by exit label (`victory`, `flee`, …)—each port = edge `kind: encounter_exit`.
- Clicking the node opens encounter exit list in inspector (see [`encounters.md`](./encounters.md)).

### Hub authoring

- Toggle `isHub` on a beat (often the scene’s “plaza” menu beat).
- Creating an edge *into* a hub beat offers to mark `isHubReturn`.
- Validation calls out cycles that aren’t hub-related and have no progress exit.

### Connection Edit (scene beat graph)

Authors **highlight a path** on the scene beat graph (not a beat node). The toolbar shows **Edit connection** as the primary action; **Open beat** stays disabled until a beat is selected. Double-clicking a path or pressing **Enter** while a path is selected opens the **Connection Edit** modal (full-viewport sheet below **1024px**).

The modal edits one outgoing path: **gate conditions** (AND rows, including equals / not equals), optional **Else / fallback** (mutually exclusive with gates on that path—gate rows disable while Else is on), and an ordered **path effects** list (`StoryEffectListEditor`: set, increment, decrement, toggle on story / character / scene / `locations.<id>` attributes). Focus lands on the gate summary region when the modal opens; **Escape** with unsaved edits prompts to discard.

Validation warnings for overlapping or ungated forks (`AMBIGUOUS_BEAT_TRAVERSAL`, `AMBIGUOUS_GATE_OVERLAP`) focus the source beat and open Connection Edit on the highlighted path. When the path's source beat is in another scene, the editor navigates there and selects the beat; activate the warning again to open Connection Edit.

`DUPLICATE_LISTENER_ID` (warning) means two listeners in one scene share an id across Scene rules, beat listeners, and Live Set listeners. Activating it focuses the offending listener: the Scene rules page with that rule selected, or the beat editor with that beat listener or Live Set listener selected.

Canvas connect: drag from a port to another beat's port, or tap a port and then a target port. Drops snap to a port within 64px so a second fork edge from the same port stays easy to land at fit-to-view zoom and on touch. A connection that ends on the beat it started from is rejected (no self-loop paths).

### Scene rules and beat listeners (event-driven effects)

| Surface | Scope | Follow path? |
| --- | --- | --- |
| **Scene rules** (`…/scenes/:sceneId/scene-rules`) | Scene-wide **apply effects** on hearable events while play remains in the scene | No |
| **Beat listeners** (dock on every beat kind, including Live Set) | **Apply effects** only while that beat is active (`beat.entered` … `beat.ended`) | No |
| **Follow-path listeners** (Live Set beat only) | **Follow path** only while play is on that Live Set | Yes |

**Dispatch order (play):** on one event, **beat listeners** on the active beat run first, then **scene rules**; order within each group is the persisted list order. **`scene.start` is not delivered to beat listeners** (scene rules may still hear scene-level events).

**When entered** (collapsible on all beat kinds) runs path effects as part of beat enter—not a separate listener host.

Legacy scene-wide **apply** on Live Set graphs is **not** authored in v1; use **Scene rules**. Local dev databases that still have old rows can run the one-off converter (`docker compose run --rm api pnpm convert:live-set-apply --dry-run`, then without `--dry-run`) before opening stories in a build that rejects Live Set apply effects.

### Choice UX

For `choice` beats, each **option** is an outgoing **path** (stored as a graph edge in the model). Edit option labels in the inspector or on the canvas; optional gate per option; path **effects** and gates are edited via **Connection Edit** (not only the choice inspector). Avoid a second parallel “choices array” in the UI unless the schema needs both—prefer **paths / options as choices**.

**Author-facing copy:** use **option**, **path**, **Goes to**, **Go to → …**, and **Continue to → …**—not “edge” or “Follow edge” in primary chrome, inspector fields, reaction **Then** menus, or validation messages.

---

## Libraries pane

Searchable lists; drag onto canvas where refs make sense (e.g. speaker onto dialog beat), or pick from inspector dropdowns.

| Library | Key actions |
| --- | --- |
| Characters | v1: manage from scene beat-graph / beat editor **Characters** accordions (not this global list); create, attach, detach scene cast; **Edit** opens Character editor route |
| Attributes (library) | Legacy list — v1 gameplay fields are authored per entity in **Attributes** panels (see entity attributes in [`story-model.md`](./story-model.md)) |
| Objects | Create; stackable; icon asset |
| Plot elements | States + initial |
| Locations | **Set-nested only** — create/edit/delete from the **Set** editor and Location takeover route; no global Locations library list |
| Assets | Upload, preview, replace, see referrers |

Assets: upload to Storytime storage; show usage count; block delete if referenced (or warn and clear refs).

Avoid turning the library into a heavy “CMS.” Favor fast create + inspector edit.

---

## Workspace containers and inspector fields

Story, scene beat graph, and beat editor each use an **`EditorContainerShell`** at desktop widths (`lg+`, from 1024px): complementary **Structure**, **Selected scene**, **Beat graph**, **Highlighted beat**, **Characters**, **Listeners**, **Hearable**, **Emitted**, or **Extras** columns with a scrollable center canvas or form. Below 1024px, stacks use accordions and outline sheets per screen spec (story **Scene** accordion, scene **Highlighted beat** accordion, beat **Characters** / **Emitted** accordions on converted kinds).

Authors **highlight** beats on the scene graph, then **Open beat** (toolbar, outline, or double-click) to edit narration/choice bodies on the beat route; **Back to scene graph** returns with highlight and unsaved draft intact.

### Inspector (field groups)

Context-sensitive field editors live in container columns (or stacked accordions). Identity (**Name**, **ID**) and custom fields for Story/Act/Scene/Beat live in **Attributes** groups (built-in Name/ID plus type-wide custom definitions). Structural-only fields stay in **Scene** / beat body columns—not a separate Display title.

Then by selection:

| Selection | Fields |
| --- | --- |
| Story (settings) | **Attributes**: Name, read-only Story ID (copy), story custom fields |
| Act / Scene (workspace) | **Attributes** column + structural group (hub, entry beat, Edit beats, …) |
| Scene (beat graph route) | Left column (desktop): beat graph helper → parent scene **Attributes** → **Sets** → **Characters** (play-start **Present on set** / **Location on this set** per attached Set via **Set context**); narrow layout stacks **Attributes**, **Sets**, and **Characters** accordions |
| Beat (editor) | **Characters** (scene cast) + kind-specific left column; center **body**; right **Attributes** + **Emitted** (converted kinds) |
| Scene (structural) | Hub flag, location, entry beat, random allowances |
| Beat (body) | Kind, hub flag, enter gates, onEnter effects; narration **Show Continue**; Move steps; Timer duration; Live Set listeners; legacy **attachments/reactions** only when `legacy_pacing` |
| Path / choice option | Choice label, **Goes to**, gates, effects, hub-return flag, exit binding (graph **edge** in the model) |
| Encounter beat | Type (fight/dialog), exits list, templates |
| Character (editor route) | **Name**, **ID** (rename cascades scene attachments + `characters.<id>` gate/effect keys), Character-type custom fields (**Attributes** column) |
| Legacy attr / object | Library fields |

### Live Set listener authoring (follow-path only)

Live Set beats split listener UI into **Beat listeners** (same dock as other kinds—scoped to the active beat) and **Follow-path listeners** (left/center lists + graph). Follow-path graphs support **event**, **state condition**, and **follow path** only—no **apply effects** on that graph (scene-wide apply → **Scene rules**).

- **Add listener** from the sequence list or by clicking a row in **Hearable in this scene** (stage, lifecycle, `timer.completed`, … — not `scene.start` in v1 catalog).
- **Follow path** picks outgoing edges from this Live Set only; empty picker → **Add path on scene graph**.
- Reorder follow-path rows via the **Listeners** list (drag handles); keyboard navigation per product a11y spec (44px touch targets below 1024px).
- Footnote on the Live Set editor explains **Follow path** vs **Beat listeners** vs **Scene rules** scope.

### Move / Timer / narration (converted)

- **Move character(s)** — ordered steps (enter / leave / move to location); Emitted lists stage lifecycle labels.
- **Timer** — **Duration (seconds)** in UI → `durationMs` in JSON; **0** allowed; cleared field blocks Play.
- **Narration** — **Show Continue** checkbox; default off (auto-continue after presentation).

Legacy **Attachments / Reactions** panels appear only on **`legacy_pacing`** stories until migration; new stories do not show them.

### Migration banner

- **`complete`** — informational summary after auto-convert (Live Sets created, reactions mapped).
- **`needs_author`** — Play disabled; lists leftover codes (`MIGRATION_TIMER_WAIT_GRAPH`, …) with deep links to beats.
- **`legacy_pacing`** — inline note: classic narration pacing until the author adds Live Set / Move / Timer / Show Continue.

### Gates / effects editors

- Structured builder (add condition row) for v1—not a raw code editor as the only path.
- Preview in plain language: “Alice.health > 60 AND has Temple Key”.
- Advanced JSON/source toggle optional later.

---

## Validation

| Severity | When | UX |
| --- | --- | --- |
| Hint | Style / reachability soft issues | Quiet list |
| Warning | Unreachable beats, unused exits, hub with weak egress | Badge on node + list |
| Error | Dangling refs, encounter with no exits, softlock loop | Block **Play-ready / Export**; allow save |

Panel: filterable list; click focuses the relevant inspector field. **Orphan scene Character** errors (`SCENE_UNKNOWN_CHARACTER_ID`) navigate to the scene beat graph and expand the **Characters** accordion. Location/presence warnings (`SLOT_WITHOUT_PRESENCE`, `DANGLING_LOCATION_ON_SET`, …) open **Characters** with the matching **Set context**; Set-library Location issues (`DUPLICATE_LOCATION_ID`, …) open the nested **Location** editor; beat-scoped move/cut warnings focus the beat graph selection.

**Save always allowed** (v1 save = published content—authors can save broken WIP). **Export** and **Play** (strict mode) respect errors.

---

## Story Player

Mode toggle: **Edit ↔ Play** (same story data).

### Play chrome

- Current act / scene / beat title
- Main panel: narration / dialog / choices
- **Timer beat** countdown (`M:SS`, `aria-live`) when on a `timer` beat; legacy attachment timers only on `legacy_pacing`
- **Live Set** stage-action dropdowns per character (enter / leave / move) while on a Live Set beat
- Side or drawer: **live state** (attributes, inventory, flags, plot)—editable for debugging
- Encounter: list declared exits as buttons (author picks outcome)
- Debug: jump to beat, reset state to initials, step back if feasible

### Behavior

- Init live attributes via `bootstrapLiveAttributes`; position from story `entry` (or last debug jump).
- Branch on **`isLiveSetConverted`**: converted path uses Live Set dispatch, Move/Timer beat handlers, BR-24 edge traversal, `beat.entered` / `beat.ended`; legacy path keeps reaction-runner semantics.
- Narration: present copy; optional **Continue** when `showContinue`; then finish beat and apply BR-24.
- **Timer** beat: auto-start; show countdown; advance after completion when exactly one edge passes gates.
- Evaluate gates; hide/disable unavailable choices.
- **Dead-end** on converted stories: `role="alert"` error, **Close** only (no **Play again** / `terminal` footer — **TQ-08**). Legacy dead-ends may still show **Play again**.
- No server save of play state (local debug persistence is optional client policy).

### Utilitarian look

Graphics-agnostic: text, speaker names, optional portrait assets if present. Not a shippable game skin—clarity over spectacle.

---

## Project settings

- Title, description
- **Story semver** (manual bump; helpers: “bump patch/minor/major”)
- Team sharing (see [`collaboration.md`](./collaboration.md))
- Export download (see [`api-and-export.md`](./api-and-export.md))
- Danger: delete story

Semver education one-liner in UI: major = breaking for saves; minor/patch = safer updates.

---

## Collaboration UX (light)

- Share story with a team from settings.
- **Presence indicator** (nice-to-have): “Alex is editing” / “Alex on Scene: Plaza”—awareness only, no locks.
- No realtime cursors or live field sync. Saves are last-write-wins; optional “newer version on server” toast on save conflict if API supports `updatedAt` checks.

Details: [`collaboration.md`](./collaboration.md).

---

## Responsiveness

- Desktop authoring from **1024px** uses three-region containers on story, scene, and beat workspaces.
- **Below 1024px**, story/scene/beat workspaces stack: center graph or beat body first; outline via sheet/FAB or top bar; scene/beat context in collapsed `<details>` accordions; beat editor uses a sticky **Back to scene graph** bar and in-flow **Outline** (not a fixed FAB over fields).
- Header compact labels may use a **767px** breakpoint; container stacking follows **1023px**.
- Story Player and library browsing should remain usable on narrow screens.

---

## Motion / polish (light)

Intentional, sparse:

1. Canvas enter / node spawn—short, readable
2. Mode switch Edit → Play—clear context change
3. Validation error focus—brief highlight on offending node

Avoid noise: no constant particle fields or glow stacks.

---

## Non-goals (editor v1)

- Realtime multiplayer editing
- Git-style branches / PR review UI
- Full localization workspace
- In-editor combat simulator beyond exit picking
- Mobile-first graph authoring

---

## Implementation notes

- Graph canvases use **React Flow**; custom node types for acts/scenes/beats; edges sync to story `edges` (see tech-stack).
- Autosave vs explicit save: either works; if autosave, debounce and show sync status (matters with last-write-wins).
- Keep Play logic in one module so Godot/web clients can mirror behavior from docs even without a shared package.

---

## Open questions

1. Autosave vs manual save as default?
2. Single canvas with dig-down vs separate routes for act vs beat graphs?
3. How aggressive to be blocking Play on warnings vs only errors?
4. Presence: story-level only, or per-node?

---

## Related docs

- [`story-model.md`](./story-model.md)
- [`encounters.md`](./encounters.md)
- [`collaboration.md`](./collaboration.md)
- [`api-and-export.md`](./api-and-export.md)
