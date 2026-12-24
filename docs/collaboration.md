# Collaboration

Accounts, teams, sharing, and concurrent-edit awareness. Parent: [`overview.md`](./overview.md). API notes: [`api-and-export.md`](./api-and-export.md). UX: [`editor-ux.md`](./editor-ux.md).

Primary audience remains **solo indie**; teams are a light feature.

---

## Accounts

- Anyone authoring needs an **account**.
- Account can create stories and create teams.
- Auth mechanism TBD ([`tech-stack.md`](./tech-stack.md)).

---

## Stories and ownership

- Creating a story sets the creator as **owner**.
- Owner can delete the story, manage team sharing, and export.
- v1: no transfer-ownership flow required; nice-to-have later.

---

## Teams

- An account-holder creates a **team** (name + membership).
- Members are other account-holders (invite by email/username—mechanism TBD).
- A story may be **shared with a team**.

### Permissions (v1)

Role vocabulary can remain **owner / editor / viewer** for future use, but **v1 behavior is:**

> If you are on a team that has access to the story, you have **full story permissions** (read, edit, upload assets, export).

| Actor | Access |
| --- | --- |
| Owner | Full + delete / unshare |
| Team member (shared team) | Full edit/export (same as editor) |
| Non-member | None |

True **viewer**-only restriction is deferred. Do not build complex per-act ACLs in v1.

**HTTP expression:** permissions are not a parallel “roles” blob the UI interprets for every button. The HATEOAS API **omits** links/actions the caller cannot use (e.g. no `deleteStory` for non-owners). See [`api-and-export.md`](./api-and-export.md).

---

## Concurrent editing

### Non-goals

- Realtime CRDT/OT
- Live cursors
- Field-level merge

### v1 behavior

- **Last-write-wins** (ideally with `updatedAt` / ETag so the editor can warn before clobbering).
- Conflicts are acceptable risk for small teams.

### Presence indicator (nice-to-have)

Awareness only:

- Heartbeat: “user U is editing story S” (optionally scene/beat id).
- UI: “Alex is editing” in chrome; no locks.
- Stale presence expires after short TTL (e.g. 60s without heartbeat).

Presence must not block saves.

---

## Invitations (sketch)

1. Owner/member creates invite to team.
2. Invitee accepts → membership.
3. Owner attaches story to team (or creates story in team context).

Exact invite UX TBD; keep minimal (link or email).

---

## Security notes

- All story mutations authenticated + authorized (owner or team member).
- Exports inherit story ACL (no accidental public leak unless a future publish flag exists).
- Asset URLs should be authorized or short-lived signed links.

---

## Future (out of scope now)

- Viewer / commenter roles
- Per-act ownership
- Guest links
- Realtime co-editing
- Audit log of edits

---

## Open questions

1. Can a story belong to multiple teams?
2. Team admin vs member distinction needed in v1?
3. Presence scope: story-level only for v1?
4. Account deletion: what happens to owned stories?

---

## Related docs

- [`editor-ux.md`](./editor-ux.md)
- [`api-and-export.md`](./api-and-export.md)
