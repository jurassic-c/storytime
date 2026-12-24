# Tech Stack

Mutable preferences for Storytime implementation. Edit freely; overview defers here. Product docs: [`README.md`](./README.md).

## Constraints from overview

- Fully open-source
- Web editor + Story Player first; Godot client second
- Monorepo folders (no forced early repo split)
- **`@storytime/play-runtime`** — shared TypeScript play engine for the web Story Player (editor-vendored; Godot clients reimplement per [`reference-client.md`](./reference-client.md))
- API: auth, teams, story CRUD, assets, outline + export (no player save hosting)
- Export: JSON document tree + assets in `.tar.gz` or `.zip`
- **All runtime environments (dev, staging, prod) run via Docker + Docker Compose** — minimal host dependencies (Docker only)

## Preferences

| Area | Preference | Notes |
| --- | --- | --- |
| Editor UI framework | **React** | Web Story Editor + Story Player |
| Editor language | **TypeScript** | |
| Node graph canvas | **React Flow (`@xyflow/react`)** | See [Editor UI](#editor-ui-react--react-flow) |
| App / inspector UI | **Tailwind CSS + shadcn/ui** (Radix primitives) | Chrome only—not the graph canvas |
| Bundler / app meta | **Vite** | `editor/` SPA (dev server runs in Compose) |
| Runtime (JS) | **Node.js LTS** | Inside containers; Bun optional later |
| API language | **TypeScript** | Same language as editor; share types in monorepo |
| API style | **Strict HATEOAS** (hypermedia) | Self-discoverable; only available links/actions per request |
| Hypermedia profile | **Siren-inspired lean JSON** | `links` + `actions` + minimal `properties`; see api-and-export |
| API framework | **Hono** | Fits custom hypermedia responses; not tRPC/GraphQL |
| Database | **PostgreSQL** | Users, teams, stories, asset metadata |
| DB access | **Drizzle ORM** | Typed SQL-friendly ORM; migrations via drizzle-kit |
| Asset storage | **S3-compatible API** | MinIO in Compose by default; any S3 via `.env` |
| Auth | **First-party IdP + BFF** (in `api/`) | OAuth2 token issue/revoke **in-process**; hypermedia `POST /api/auth/*`; **HttpOnly** session cookie on nginx origin; see [Auth](#auth-first-party-idp--bff) |
| Schema / types | **Zod + TypeScript** | Runtime validation; optional JSON Schema export from Zod later |
| Export archive | **`.zip`** (canonical) | Wider client support than tar.gz alone; may still accept tar.gz later |
| Local / deploy runtime | **Docker + Docker Compose** | See [Docker & environments](#docker--environments) |
| Config overrides | **`.env`** (+ optional Compose override files) | Per-environment; see below |
| Godot client | **Godot 4.x** | Second priority after web; may run on host for engine tooling |
| Packaging / monorepo | **pnpm workspaces** | Used **inside** images/containers; Optional **Turborepo** later |
| Code architecture | **Clean + Hexagonal** | Ports/adapters; see [`architecture.md`](./architecture.md) |

## Code architecture: Clean + Hexagonal

**Locked:** implement backend code (especially `api/`) with **Clean Architecture** and **Hexagonal (ports & adapters)** style.

- **Domain / application** inward; **Hono, Drizzle, S3/MinIO, IdP/BFF auth adapters, zip** are adapters.
- Depend on **interfaces (ports)** — e.g. `StoryRepository`, `AssetStore` — not concrete drivers.
- **Swap implementations** by environment at the composition root (Compose/`.env`): MinIO vs cloud S3, real Postgres vs test doubles, etc.
- HATEOAS serializers and route handlers are **driving adapters**; they call use cases, then map to lean hypermedia.

Full layering, port examples, and folder sketch: [`architecture.md`](./architecture.md).

Stack libraries below are **default adapter choices**, not domain dependencies.

## Editor UI: React + React Flow

**Locked preference:** build the web editor on **React + TypeScript**, with the act/scene and beat canvases on **[React Flow](https://xyflow.com/)** (`@xyflow/react`, MIT, xyflow).

### Why this stack

- Storytime’s hardest UI problem is a **custom node graph** (hubs, merges, labeled edges, encounter exit ports)—not a generic admin CRUD screen.
- React Flow is a mature, widely used library for exactly that: custom node/edge components, connection handles, pan/zoom, and **controlled** `nodes` / `edges` state.
- Storytime already owns story state, gates, and traversal (Story Player / clients). We do **not** need a graph *execution* framework (e.g. Rete.js dataflow). React Flow stays a rendering/interaction layer over our model.

### How it maps to the story model

| React Flow | Storytime ([`story-model.md`](./story-model.md)) |
| --- | --- |
| Nodes | Acts, scenes, beats (custom node types per kind) |
| Edges | `edges.*` records (`fromId`, `toId`, gates, labels, `exitId`, hub return) |
| Handles / ports | Choice outs, encounter exit ports |
| Canvas position | Editor-only layout (`clientHints` or parallel layout map)—not required for play |

Keep the **canonical story document** (IDs, edges, libraries) as source of truth. Sync a React Flow view model for editing; on save, persist story data (and layout hints), not React Flow–only structures as the sole schema.

### Editor chrome

- **Vite** scaffolds and serves the React SPA.
- **Tailwind + shadcn/ui** for shell, inspector forms, dialogs, and settings. shadcn copies Radix-based components into the repo (MIT)—good defaults without a heavy design-system lock-in. The **graph canvas stays React Flow**, not shadcn.

### Alternatives considered (editor)

- **Rete.js** — stronger when the lib should execute the graph; unnecessary for v1.
- **Svelte/Vue Flow** — fine cousins; we’re standardizing on one React editor codebase.
- **MUI / Chakra for everything** — workable, but heavier and easier to fight for a canvas-centric app.

## API, data, and auth

### Strict HATEOAS (locked)

The HTTP API (editor/authoring/outline—not the offline game export file) is **hypermedia-driven**:

- Every response includes **only the links and actions available** to the current principal in the current state (authz, validation readiness, resource lifecycle).
- The API is **self-discoverable** from an entry URL; clients follow `links` / invoke `actions` rather than hardcoding route tables for business operations.
- Resource bodies are **clean and lean**—only fields the client needs to render or submit; no kitchen-sink DTOs.
- **Authorization and workflow logic live on the backend.** The React editor mostly: render properties, offer buttons/forms for returned `actions`, navigate `links`.

**Re-evaluated defaults under this constraint:**

| Keep / choose | Why |
| --- | --- |
| **Hono** | Thin HTTP layer; we own response shape. Hypermedia is a representation concern, not a reason to adopt a heavy framework. |
| **Zod** | Validate lean resource + `links`/`actions` envelopes server-side (and optionally client-side). |
| REST-ish resources + hypermedia controls | Natural fit for “what can I do next?” |

| Avoid as primary API | Why |
| --- | --- |
| **tRPC / RPC** | Procedure-centric; clients hardcode procedures; weak “only available affordances” story. |
| **GraphQL** as the editor contract | Client-driven queries invert the model; affordance filtering is awkward vs server-provided actions. |
| OpenAPI-as-client-SDK codegen of every path | Fine for *documenting* entry points; must not replace runtime link following. |

Game **export packages** (`.zip` + `story.json`) remain plain files for offline clients—they are not HATEOAS documents. HATEOAS applies to the **live HTTP API**. Full profile: [`api-and-export.md`](./api-and-export.md).

### TypeScript + Hono

- One language across `editor/`, `api/`, and shared `schema/` packages reduces context switching for a solo/small team.
- **Hono** remains the default: popular, minimal, strong TypeScript DX—emit Siren-inspired JSON, set link relations, filter actions per request. No Nest/Spring HATEOAS requirement.

### PostgreSQL + Drizzle

- **PostgreSQL** is the default relational choice for users, teams, ACL, story rows, and asset metadata.
- **Drizzle** stays close to SQL, has solid TypeScript inference, and light migrations—less magic than Prisma while still mainstream. (Prisma remains a fine swap if the team prefers it.)

### Story document storage

Prefer a **document-ish** approach for story content (e.g. JSON/JSONB column for the story graph payload, plus relational metadata: owner, team, semver, timestamps). Matches “whole-document save” and export of `story.json` without over-normalizing beats into dozens of tables in v1.

### Assets: S3-compatible

- Blobs in **S3-compatible** object storage; metadata in Postgres.
- **MinIO** (or LocalStack/similar) for local and self-host Docker Compose; AWS S3 / R2 / etc. in cloud.
- Keep a thin `AssetStore` interface so disk-only mode can exist for tiny installs if needed later—default path is S3 API.

### Auth: first-party IdP + BFF

Storytime v1 auth is implemented **inside `api/`**, not via a third-party auth framework (e.g. Better Auth).

- **IdP (identity provider)** — accounts (issuer + subject), **bcrypt** password hashes (**cost ≥ 12**), and **OAuth2 access/refresh token** issue, refresh, and revoke as in-process services (`OAuthTokenService`). **No** public `POST /oauth/token` (or similar) through nginx in v1—by design, the browser never receives provider tokens.
- **BFF (session broker)** — same process exposes hypermedia actions (`POST /api/auth/register`, `login`, `sign-out`). After credential validation, the BFF stores OAuth tokens server-side and sets an **HttpOnly** session cookie (`storytime_session`, **Path=/**) for the SPA. Default session TTL is **7 days absolute** (`SESSION_TTL_SECONDS` in `.env`).
- **Browser entry** — operators and E2E use the **nginx** origin: `http://localhost:${NGINX_PORT}` (see `.env.example`); API calls are same-origin `/api/…` with `credentials: 'include'`.
- **Bootstrap** — fresh installs seed a dev operator account from `BOOTSTRAP_USER_*` in `.env` (see feature ops notes).
- Authorization for stories: owner or team member → full access (see [`collaboration.md`](./collaboration.md)).
- **Permissions appear as hypermedia:** omit `actions`/`links` the caller cannot use (e.g. no `delete` action for non-owners). Do not rely on the UI alone to hide forbidden operations.

### Schema: Zod + TypeScript

- Define **lean resource representations** and the shared `links` / `actions` envelope in **Zod** (and inferred TS types).
- Validate request bodies for named actions; validate outbound hypermedia documents.
- Reuse story-domain Zod for export `story.json` where overlapping; keep API view-models separate when the HTTP resource is a subset of the full story document.
- Optionally emit **JSON Schema** from Zod for external docs—secondary to runtime hypermedia.

## Monorepo tooling

- **pnpm workspaces** — widely used, strict by default, efficient linking for `editor`, `api`, `schema`, `tools`.
- **Turborepo** — add when build/test pipelines benefit from caching; not required on day one.
- Shared package (e.g. `schema/` or `packages/shared`) for Zod models and constants imported by editor and API.

Illustrative layout (aligns with overview):

```
storytime/
├── docs/
├── editor/                       # Vite + React + React Flow + shadcn (hypermedia client)
├── api/                          # Clean/Hexagonal: domain, use cases, adapters (Hono, Drizzle, …)
├── schema/                       # Zod: edge DTOs + story document schemas
├── play-runtime/                 # @storytime/play-runtime — story graph playtest engine (editor modal)
├── clients/                      # Godot later; optional standalone web
├── tools/                        # export helpers, etc.
├── docker-compose.yml            # default dev: bind-mounts + Vite/API hot reload
├── docker-compose.prod.yml       # optional: image-only (no bind-mounts)
├── docker-compose.dev.yml        # compat stub (overrides merged into base)
├── .env.example                  # committed sample; copy to .env
└── .env                          # local overrides (gitignored)
```

## Docker & environments

**Principle:** the stack runs **entirely under Docker Compose**. Developers and operators should need little more than Docker installed and a couple of compose commands—no mandatory local Node/Postgres/MinIO installs for the happy path.

### Day-one UX (target)

```bash
cp .env.example .env          # once; edit only if you want overrides
docker compose up --build     # hot-reload dev: bind-mounted editor/ + api/
```

Image-only (baked `COPY` sources, no host mounts):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build
```

Sane defaults in Compose + `.env.example` should bring up editor, API, Postgres, and MinIO with working URLs/credentials out of the box.

On API container start, when `DATABASE_URL` is set, the entrypoint runs `pnpm db:migrate` (Drizzle schema + tracked data migrations) with brief Postgres readiness retries before serving. Unset `DATABASE_URL` skips migrate (e.g. in-memory auth tests). Manual `docker compose run --rm api pnpm db:migrate` remains valid.

### Config layering

| Layer | Role |
| --- | --- |
| `docker-compose.yml` | Default **dev** stack: bind-mounted `editor/` + `api/`, `pnpm dev`, named `node_modules` / pnpm-store volumes |
| `.env` / `.env.<environment>` | Overrides ports, secrets, public URLs, bucket names, feature flags, image tags |
| `docker-compose.prod.yml` | Opt-in image-only / no bind-mounts (uses sources baked at image build time) |
| Other `docker-compose.<environment>.yml` | Staging, CI tweaks, or extra sidecars when `.env` is not enough |

Compose merge example (prod / image-only):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up --build
```

Mount sanity smoke after `docker compose up -d`:

```bash
./scripts/compose-dev-mount-smoke.sh
```

### Services (default Compose stack)

| Service | Purpose |
| --- | --- |
| `nginx` | Reverse proxy: `/` → editor, `/api/` → API (browser / E2E entry; see `NGINX_PORT`) |
| `editor` | Vite `pnpm dev` (default bind-mounted); image-only `pnpm dev` with `docker-compose.prod.yml` (static nginx/Caddy later if needed) |
| `api` | Hono API |
| `postgres` | PostgreSQL |
| `minio` | S3-compatible asset storage |
| `e2e` | Playwright tests (**Compose profile `e2e`**—not started by plain `docker compose up`; use `./scripts/e2e.sh run`) |

App containers talk to `postgres` / `minio` on the Compose network. Host-published ports come from `.env` (e.g. `EDITOR_PORT`, `API_PORT`).

### Environment files

- Commit **`.env.example`** with safe placeholder defaults (and comments).
- Gitignore **`.env`**, **`.env.local`**, **`.env.production`**, etc.
- Never bake production secrets into images or compose files—inject via env / secrets.

### What stays outside Docker (acceptable)

- Editing code on the host (bind-mounted into containers in **dev**).
- Godot editor / game tooling for `clients/godot` (engine UX is poor in containers); the **web stack** remains Compose-first.
- Optional: running unit tests on the host later—but CI should still use Docker for parity.

### Cloud / “managed” deploys

Still Compose-shaped where practical (single VM + Compose, or Swarm/Kubernetes later). Managed Postgres/R2 is an **`.env` swap** (connection strings / S3 endpoints), not a different app architecture. Avoid requiring a vendor-specific control plane to develop.

## Export

- Canonical download format: **`.zip`** containing `manifest.json`, `story.json`, and `assets/` ([`api-and-export.md`](./api-and-export.md)).
- Generated by the API (or editor calling the API) from DB + object store.

## Non-preferences / deferred

- Godot/npm consumption of `@storytime/play-runtime` (TS runtime is editor + future TS clients only today)
- Realtime collaboration stack
- Player save/sync backend
- NestJS / Spring-style heavy frameworks for v1
- tRPC or GraphQL as the primary editor/authoring API
- MongoDB as primary store (Postgres JSONB covers document needs)
- Auth0/Clerk as the only auth path (SaaS-centric; optional later, not default)
- “Install Node/Postgres/MinIO on the host” as the primary documented workflow (Compose is primary)
- Fat frontend that re-implements authz (“show Export if role === …”) instead of trusting returned actions
- Use cases importing Drizzle/Hono/S3 SDKs directly (bypass ports)

## Open decisions / easy swaps

These are defaults, not dogma:

1. **Prisma instead of Drizzle** — if you want a more guided ORM UX.
2. **Fastify instead of Hono** — equally sane Node API choice.
3. **SQLite for ultra-minimal single-node demos** — possible later behind Drizzle; Postgres remains the documented default.
4. Exact set of `docker-compose.*.yml` files (dev/staging/prod) and Makefile script names.
5. Whether `editor/` is served as pure static or also under a light Next.js shell—**Vite SPA is the default**; change only if SSR becomes necessary.
