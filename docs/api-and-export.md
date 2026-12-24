# API and Export

How stories leave Storytime and how clients obtain them. Parent: [`overview.md`](./overview.md). Payload shape: [`story-model.md`](./story-model.md). Stack: [`tech-stack.md`](./tech-stack.md). Code shape: [`architecture.md`](./architecture.md) (HATEOAS lives in the HTTP adapter; affordance rules in application/domain).

**Happy path for play:** downloadable export package.  
**Happy path for authoring:** strict **HATEOAS** HTTP API—self-discoverable, lean resources, only available links/actions per request.  
API does **not** host player save games.

---

## Responsibilities split

| Storytime API | Editor (HTTP client) | Game client |
| --- | --- | --- |
| Auth, teams, hypermedia story resources | Follow `links`, invoke `actions`, render lean props | Load export / optional download link |
| Decide **which** affordances exist (authz, state) | Do **not** re-encode authz rules | Hold **all** play state |
| Asset upload + storage | Use upload/download actions when offered | Bind assets from package |
| Build export; link when allowed | Trigger export action; download | Semver-aware update checks |
| Story semver metadata | Bump/version actions when offered | Accept/reject package updates |

Streaming an evolving story to mid-play game clients is a **known hard problem**; v1 does not optimize for it.

---

## HATEOAS HTTP API (authoring / outline)

### Principles

1. **Hypermedia as the engine of application state** — After authentication, clients start at an API entry resource and discover everything else through returned `links` and `actions`.
2. **Affordances are filtered per request** — If the user cannot delete a story, omit `delete`. If export is blocked by validation errors, omit `export` (or return an action that only returns validation detail—prefer omit + link to `validation`).
3. **Lean representations** — Each resource exposes only fields needed to identify, display, and act. Prefer summaries in collections; full graph payloads only where an action/link explicitly serves them (e.g. `getStoryDocument` / editor load).
4. **Backend-heavy logic** — Permission, “is exportable?”, conflict tokens, available transitions live in the API. The React app is primarily a hypermedia consumer + renderer (plus React Flow as an editor for story graph data loaded via those affordances).
5. **Stable link relation / action names** — Clients key off `rel` / `name` (e.g. `export`, `updateStory`), not hardcoded URL path patterns. Hrefs may change.

### Profile (Siren-inspired, lean)

Not full Spring HAL ceremony—**Storytime hypermedia JSON** inspired by [Siren](https://github.com/kevinswiber/siren):

```json
{
  "class": ["story"],
  "properties": {
    "id": "story_…",
    "title": "Example Quest",
    "version": "1.2.0",
    "updatedAt": "2026-05-01T12:00:00Z"
  },
  "links": [
    { "rel": ["self"], "href": "/api/stories/story_…" },
    { "rel": ["validation"], "href": "/api/stories/story_…/validation" }
  ],
  "actions": [
    {
      "name": "updateStory",
      "method": "PUT",
      "href": "/api/stories/story_…",
      "type": "application/json",
      "fields": [
        { "name": "title", "type": "text" },
        { "name": "document", "type": "application/json" }
      ]
    },
    {
      "name": "export",
      "method": "POST",
      "href": "/api/stories/story_…/export"
    }
  ]
}
```

| Element | Role |
| --- | --- |
| `properties` | Lean data for UI |
| `links` | Safe navigational GETs (self, collection, related) |
| `actions` | State-changing or parameterized operations currently allowed (`method`, `href`, optional `fields`) |

Content-Type: e.g. `application/vnd.storytime.siren+json` (exact string TBD; document when implementing).

Binary downloads (export zip, asset bytes) are the **result** of following an action/link—not hypermedia entities themselves.

### Client rules (editor)

- Bootstrap from one documented entry URL (e.g. `GET /api/`).
- Render controls only for returned `actions`; navigate only via `links` (bookmarks of `self` hrefs OK within a session).
- Do not assume `export` always exists—absence means unavailable.
- Treat unknown `actions` / `rel`s as ignorable for forward compatibility.

### Server rules

- Compute affordances after authz and domain checks on **every** response.
- Never advertise an action the server would reject (except rare race → `409`/`403` with a fresh representation).
- Keep collection items lean (`id`, `title`, `version` + `self` link); avoid embedding full `story.json` in list responses.

### Relation to OpenAPI

Optional OpenAPI describing the **entry point** and media type is fine for humans. Generated SDKs that hardcode every business path are **not** the consumption model—the editor should remain hypermedia-driven.

---

## Export package

### Format

Archive: **`.zip` or `.tar.gz`** (support at least one in v1; document which is canonical—prefer `.zip` for universal client ease unless tooling prefers tar.gz).

Suggested layout:

```
story-export/
├── manifest.json          # package metadata + semver + content hash
├── story.json             # full story document (see story-model)
└── assets/
    ├── <assetId>_or_filename.png
    └── …
```

### `manifest.json` (illustrative)

```json
{
  "formatVersion": 1,
  "storyId": "story_…",
  "title": "Example Quest",
  "version": "1.2.0",
  "createdAt": "2026-05-01T12:00:00Z",
  "storyDocument": "story.json",
  "assetsDir": "assets",
  "compatibleSaveMajors": [1],
  "contentHash": "sha256:…"
}
```

- `version` — story semver (same as in `story.json`).
- `contentHash` — hash of `story.json` + asset bytes (order-normalized); helps clients detect identical packages.
- Assets referenced by `story.json` **must** be present under `assets/`; export fails validation if missing.

### `story.json`

Full authored document per [`story-model.md`](./story-model.md): acts, scenes, beats, edges, libraries, allowances, etc. Asset entries use paths relative to package root (e.g. `assets/alice_portrait.png`).

**Event-driven effects (v1):** export includes per-scene **`sceneRules`** (ordered listener graphs; apply/state nodes only—no `followPath`), per-beat **`beatListeners`** (same graph shape; beat-active scope in play), beat **`onEnter`** effect lists, and beat-path **`effects`**, **`gates`**, and optional **`isElse`** on `edges.beat`. Live Set beats still store **follow-path** listener graphs under `beats[].body.listeners` (follow-only in v1—no apply nodes). Relative attribute ops (`increment`, `decrement`, `toggle`) and keys under `locations.<locationId>.<attr>` round-trip in export; `formatVersion` remains **1** with these fields present. **`authoringMeta`** and other editor-only migration hints are stripped for game export per existing rules—do not rely on them in shipped packages.

**Local conversion (dev):** moving legacy Live Set **apply** rows into `sceneRules` is a one-off CLI, not an export/migration field:

```bash
docker compose run --rm api pnpm convert:live-set-apply --dry-run
docker compose run --rm api pnpm convert:live-set-apply
```

**Sets (v1):** export includes `libraries.sets[]` (Set **Name** + **ID**, nested `locations[]`, optional Location-type `attributeValues`) and per-scene `attachedSetIds` / `activeSetId` / `characterSetPlayStart` (presence + per-Set `locationId` slots). **Change active set** beats include `body.setId` and optional `characterLocationOverrides`. Beat `reactions` may include `enterSet`, `leaveSet`, and `moveCharacterToLocation` actions and listeners on `characterEnteredSet`, `characterLeftSet`, and `characterEnteredSetLocation`. Consumers should treat empty Set or Location **Name** as draft warnings in validation, not play-ready blockers alone. Legacy top-level `libraries.locations` and scene `locationId` may still appear on older documents; new authoring nests Locations under Sets.

**Characters (v1):** export includes `libraries.characters[]` (Character **Name**, machine **ID**, optional `attributeValues`, and optional opaque fields preserved from authored JSON) and per-scene `attachedCharacterIds` (ordered list). Story Player consumers should bootstrap live `characters.<id>.<field>` paths from library entries. Empty Character **Name** may surface as an `EMPTY_ENTITY_NAME` validation warning, not a sole play-ready blocker. Orphan scene attachment IDs (listed on a scene but absent from the library) are play-ready **errors**; zero scene attachments do not by themselves fail play-ready.

### Generation

- Editor: “Export” builds archive from current saved story + stored assets.
- API: `POST/GET` export endpoint returns the archive (or a signed download URL).
- Export should run **play-ready validation** (errors block; warnings may warn in UI but still allow export with confirmation).

---

## Story semver (compatibility)

Semver on the **story content**, not the Storytime app release.

### Intent

Clients may offer players an updated story package while keeping an in-progress save **only when the update is non-breaking** for that save.

### Proposed rules (v1 policy)

| Bump | Author meaning | Client guidance |
| --- | --- | --- |
| **MAJOR** (`1.x → 2.0`) | Breaking for existing saves | Do **not** auto-apply over saves pinned to previous major. Offer “new game” with new package; keep old package for old saves if retained. |
| **MINOR** (`1.2 → 1.3`) | Additive / safe narrative expansion | May apply over saves on same major if client checks pass (below). |
| **PATCH** (`1.2.0 → 1.2.1`) | Fixes, typo, balancing within same structure | Safe to apply when same major (and minor policy satisfied). |

### What counts as breaking (author checklist)

Treat as **MAJOR** if you:

- Remove or repurpose beat/scene/act **IDs** players may be on
- Remove attribute/flag/object **IDs** referenced by existing saves
- Change the meaning of an exit ID so old saves would apply wrong effects
- Delete or hard-gate the only path out of a hub in a way that softlocks old positions
- Rename keys that clients persisted instead of IDs (prefer IDs in saves)

Treat as **MINOR** if you:

- Add new acts/scenes/beats/edges unreachable until new flags
- Add attributes/objects with defaults
- Add dialog lines, non-breaking gates on new content
- Add assets

Treat as **PATCH** if you:

- Fix typos, adjust copy
- Replace asset bytes without ID change
- Adjust non-logical clientHints

### Client update algorithm (recommended)

Given save with `storyVersion` and new package `version`:

1. Parse semver; if **major differs**, refuse in-place update.
2. If major matches, optionally verify `position.beatId` (and inventory/attr IDs) still exist in new `story.json`.
3. If missing IDs → treat as incompatible (even if author forgot to bump major).
4. If OK → load new package; keep live state; rematerialize missing *new* initials only for newly added attrs/flags (do not reset existing values).
5. Record new `storyVersion` on save.

### Editor helpers

- Show current version; buttons bump major/minor/patch.
- On export, soft-remind if structural deletes occurred since last bump (best-effort diff)—nice-to-have.

### Non-goals

- Git history, branches, or per-node authorship versions
- Server-side migration scripts for player saves

---

## Outline / authoring resources

“Outline” means the **authored story data** (and asset URLs), not playthrough state. Surfaced as hypermedia resources, not as a fixed RPC list the UI must memorize.

### Capability areas (affordances, not a client route map)

| Area | Example link/action names |
| --- | --- |
| Entry / auth | `login`, `register`, `me`, `stories` |
| Stories | `createStory`, `updateStory`, `deleteStory`, document get/put |
| Libraries / assets | upload, delete, metadata `self` |
| Teams | create, invite, shareStory |
| Export | `export` → zip download |
| Presence | optional heartbeat action |
| Validation | `validation` link when play-ready/export status matters |

**v1 persistence style:** prefer **document put** of the story graph (`updateStory` with document field)—simple, fits solo indie. Granular beat CRUD can appear later as additional actions if needed.

### Public / game download

Still link-driven where possible (e.g. metadata resource with `downloadExport` when allowed). No player-progress endpoints in v1.

### Authz (v1) expressed as hypermedia

- Owner: full control → include delete/share/admin actions.
- Team member: full edit/export → include update/export; omit owner-only actions if any.
- Others: `404`/`403` on the resource; no affordances leaked.

See [`collaboration.md`](./collaboration.md).

---

## Assets

- Stored by Storytime (DB metadata + blob store).
- Referenced by ID in the story document.
- Included by value in export under `assets/`.
- Outline API may return temporary URLs for editor preview and for online downloaders; exports must not depend on live URLs to remain playable offline.

---

## Streaming / piecemeal (explicitly de-prioritized)

Fetching acts one-at-a-time against a **mutating** story while players have saves creates:

- Mid-play ID disappearance
- Semver races
- Partial graph inconsistency

v1 stance: **ship complete packages**. If outline is fetched online, treat it as “download whole story.json (+ assets)” equivalent to export, not live chapter streaming.

---

## Error / conflict semantics

- **Last-write-wins** on story updates; optimistic concurrency via `updatedAt` or ETag recommended so the editor can warn “story changed on server.”
- Export of invalid graph: `400` with validation payload.
- Missing asset on export: fail.

---

## Open questions

1. Exact media type string and whether to stay Siren-compatible vs a Storytime-only profile.
2. Whole-document save vs granular entity actions for v1 beyond document put?
3. Public unauthenticated download of published exports, or always auth/token?
4. Should `compatibleSaveMajors` stay explicit in manifest, or is semver major enough alone?
5. Content-addressed asset filenames vs original filenames in the bundle?
6. How the React Flow editor caches `self` hrefs vs always re-fetching the story resource after each action?

---

## Related docs

- [`story-model.md`](./story-model.md)
- [`reference-client.md`](./reference-client.md)
- [`collaboration.md`](./collaboration.md)
- [`tech-stack.md`](./tech-stack.md)
- [`architecture.md`](./architecture.md)
