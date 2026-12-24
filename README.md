# Storytime

Storytime is an open-source narrative authoring platform and engine for story-driven games in the style of JRPGs. It separates **what happens in the story** from **how that story is rendered**, allowing authors to design branching narrative structure once and ship it to any client (web, Godot, Unity, or custom engines).

## Overview

- **Story Editor** — A web-based node editor for authoring stories independently of final graphics. Supports Acts, Scenes, Beat graphs (with branching, merges, and returnable hubs), Dialog, Characters, Sets & Locations, custom Attributes, event-driven Reactions, and live validation.
- **Story Player** — A built-in, graphics-agnostic playthrough mode inside the editor for testing branching, gates, timers, dialog, and state changes before a game client exists.
- **Authoring API** — A strict HATEOAS REST API built with Clean/Hexagonal architecture for managing stories, accounts, teams, assets, and exports.
- **Play Runtime & Schema** — Shared TypeScript packages defining the story document schema and client-agnostic playback runtime.

## Repository Structure

```
.
├── api/            # Hono + TypeScript authoring API (Drizzle ORM, PostgreSQL)
├── editor/         # React 19 + Vite + Tailwind + React Flow web editor
├── schema/         # Shared Zod schemas and story types (@storytime/schema)
├── play-runtime/   # Story playback engine (@storytime/play-runtime)
├── e2e/            # Playwright end-to-end test suite
├── nginx/          # Single-origin reverse proxy for local dev and E2E
├── scripts/        # Helper scripts (E2E runner, compose smoke checks)
└── docs/           # Product, story model, UX, API, and architecture docs
```

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/)

All application runtimes, package management, database migrations, and tests run inside Docker Compose.

## Quick Start

1. **(Optional) Configure environment variables:**

   ```bash
   cp .env.example .env
   ```

   `docker-compose.yml` provides local development defaults if you skip this step.

2. **Start the stack:**

   ```bash
   docker compose up --build
   ```

3. **Open the editor:**

   Visit [http://localhost:8080](http://localhost:8080) (served through `nginx` as a single origin for the editor and `/api`).

   Default local development credentials (override in `.env` outside local dev):
   - **Email:** `admin@storytime.local`
   - **Password:** `changeme-dev-only`

### Local Services & Default Ports

| Service    | Default Port | Purpose                                      |
| ---------- | ------------ | -------------------------------------------- |
| `nginx`    | `8080`       | Primary browser entry point (editor + `/api`) |
| `editor`   | `5173`       | Vite dev server                              |
| `api`      | `3000`       | Hono authoring API                           |
| `postgres` | `5432`       | PostgreSQL 16 database                       |
| `minio`    | `9000`       | Local S3-compatible object storage           |

## Running Tests

```bash
# API unit tests
docker compose run --rm api pnpm test

# API typecheck
docker compose run --rm api pnpm typecheck

# Editor unit tests
docker compose run --rm editor pnpm test

# Full Playwright E2E suite (runs inside Docker Compose)
./scripts/e2e.sh run
```

## Documentation

Core design and architecture documentation lives in [`docs/`](./docs/README.md):

- [Overview](./docs/overview.md) — Vision, goals, and conceptual model
- [Story Model](./docs/story-model.md) — Hierarchy, graphs/hubs, libraries, gates, and reactions
- [Editor UX](./docs/editor-ux.md) — Node editor, validation, and Story Player
- [Architecture](./docs/architecture.md) — Clean + Hexagonal API structure
- [API & Export](./docs/api-and-export.md) — HATEOAS authoring API and export format
- [Tech Stack](./docs/tech-stack.md) — Languages, frameworks, and Docker setup

## License

Storytime is released under the [MIT License](./LICENSE).
