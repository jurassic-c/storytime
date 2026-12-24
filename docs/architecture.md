# Architecture

Code organization for Storytime services (especially `api/`). Parent: [`overview.md`](./overview.md). Stack choices: [`tech-stack.md`](./tech-stack.md). HTTP shape: [`api-and-export.md`](./api-and-export.md).

**Locked approach:** **Clean Architecture** + **Hexagonal Architecture** (ports & adapters). Domain and application logic do not depend on frameworks, databases, or object stores. Concrete implementations sit behind **interfaces (ports)** and are selected by composition root / environment.

---

## Goals

1. **Swap implementations** without rewriting use cases (Postgres ↔ test double, MinIO ↔ S3, in-memory vs Drizzle auth stores).
2. **Environment-specific wiring** via Docker/Compose + `.env` (same ports, different adapters or config).
3. **Keep the domain pure** — story rules, authz decisions for affordances, export validation orchestration live inward; Hono/Drizzle/S3 stay outward.
4. **Testability** — use cases runnable with in-memory adapters.

---

## Layers (Clean)

Dependencies point **inward** only.

```
┌─────────────────────────────────────────┐
│  Adapters (interfaces / frameworks)     │  Hono routes, HATEOAS serializers,
│  "driving" + "driven"                   │  Drizzle repos, S3/MinIO, IdP/BFF auth,
└─────────────────┬───────────────────────┘  clock, zip builder, …
                  │ implements / calls
┌─────────────────▼───────────────────────┐
│  Application (use cases / interactors)  │  CreateStory, UpdateStoryDocument,
│                                         │  ExportStory, ComputeAffordances, …
└─────────────────┬───────────────────────┘
                  │ depends on
┌─────────────────▼───────────────────────┐
│  Domain                                 │  Entities/value objects, domain
│                                         │  services, port *interfaces*
└─────────────────────────────────────────┘
```

| Layer | Contains | Must not contain |
| --- | --- | --- |
| **Domain** | Story/team/user concepts, invariants, port interfaces | Hono, Drizzle, Zod-as-HTTP, S3 SDK, env reads |
| **Application** | Use cases; orchestrates ports; transaction boundaries | Framework HTTP types; SQL |
| **Adapters** | HTTP, persistence, blob store, auth provider, zip I/O | Business rules duplicated from domain |

Shared **Zod** schemas may live in `schema/` for serialization at the edges; map to/from domain types in adapters—do not let HTTP DTOs leak into domain entities.

---

## Hexagonal view (ports & adapters)

### Driving adapters (inbound)

- Hono HTTP + HATEOAS presentation
- CLI/tools (export helpers, migrations runners) if any
- Future: workers

### Driven ports (outbound interfaces)

Examples (illustrative names):

| Port | Purpose | Example adapters |
| --- | --- | --- |
| `StoryRepository` | Load/save story aggregate / document | `DrizzleStoryRepository` |
| `AssetStore` | Put/get/delete bytes | `S3AssetStore`, `MinioAssetStore` |
| `UserRepository` / `TeamRepository` | Identity & collaboration | Drizzle adapters |
| `BffSessionRepository` / `OAuthTokenService` / account ports | Principal resolution, server-side tokens, credentials | In-memory adapters (tests); Drizzle + bcrypt IdP (dev/prod) |
| `ExportPackager` | Build zip | Archiver-based adapter |
| `Clock` / `IdGenerator` | Time & IDs | System clock; UUID |

Use cases depend on **ports**, never on adapter classes.

### Composition root

Wire concrete adapters in one place (e.g. `api/src/main.ts` or `infrastructure/composition`):

- Read env (`ASSET_STORE=s3`, connection strings).
- Construct adapters.
- Inject into use cases.
- Mount Hono handlers that call use cases and map results → hypermedia.

Docker/Compose changes **which adapter/config** is constructed—not the use-case code.

---

## Suggested `api/` shape

```
api/src/
├── domain/           # entities, value objects, port interfaces
├── application/      # use cases
├── adapters/
│   ├── http/         # Hono routes, HATEOAS mappers
│   ├── persistence/  # Drizzle
│   ├── storage/      # S3/MinIO
│   └── auth/         # IdP (bcrypt, OAuth token service), BFF session cookie
└── main.ts           # composition root
```

Names can vary; the dependency rule must not.

---

## Editor (`editor/`)

The React app is a **driving UI** over the HATEOAS API. Prefer:

- Thin API client that follows links/actions
- UI state for canvas (React Flow) separate from server authz

Full Clean/Hexagonal inside every React feature is optional; **do** keep server I/O behind a small gateway module so transport can change. The **strict** ports/adapters mandate applies first to **`api/`** (and later shared domain packages if extracted).

---

## Alignment with other decisions

| Decision | Fit |
| --- | --- |
| HATEOAS | HTTP adapter maps use-case results → lean `properties`/`links`/`actions`; affordance filtering is application/domain, not “if button in React”. |
| Drizzle / S3 / IdP+BFF auth | Driven adapters behind ports; no third-party auth library at the domain boundary. |
| Docker environments | Same ports; different adapter config or implementations per `.env`. |
| No shared game runtime v1 | Game clients stay outside this hexagon; they consume export files. |

---

## Non-goals

- Enterprise ceremony (endless abstract factories) — ports where swap/test value is real.
- Putting Hono types in domain.
- Skipping the composition root and importing Drizzle from use cases “just this once.”

---

## Related docs

- [`tech-stack.md`](./tech-stack.md)
- [`api-and-export.md`](./api-and-export.md)