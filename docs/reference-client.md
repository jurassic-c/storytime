# Reference Clients

How official/example clients consume Storytime stories. Parent: [`overview.md`](./overview.md). Package: [`api-and-export.md`](./api-and-export.md). Model: [`story-model.md`](./story-model.md).

**Priority:** (1) Web — including in-editor Story Player, (2) Godot.

**No shared runtime library in v1.** Each client implements load → init state → gate eval → attachments/events → graph walk → encounter exits. Behavior should match this doc and the Story Player.

Story contracts for Live Set listeners, v1 beat kinds, and legacy pacing: [`story-model.md`](./story-model.md). The client chooses its own event bus (DOM events, signals, in-memory queue, …); the story file does not prescribe the mechanism.

**Client migration (BR-25):** Export packages use **`formatVersion: 1`** with **Live Set** listener graphs and without narration `reactions` / timer **attachments** after conversion. Treat story **`version`** (semver) as the compatibility signal for saves — not a `formatVersion` bump. Clients that matched narration `reactions` must switch to **scene Live Set `listeners`** and Timer/Move beats. **`authoringMeta`** is editor-only and is omitted from export JSON.

---

## Common client pipeline

```
Load package (zip/tar) or outline+assets
        ↓
Parse manifest + story.json
        ↓
New game? → init live state from initials + entry position
Continue? → load local save (validate vs story semver)
        ↓
Loop:
  Branch: isLiveSetConverted(story) ?
    Converted:
      Arm scene Live Sets on scene enter
      Resolve current beat; apply onEnter
      Run kind handler (narration + showContinue, moveCharacter steps,
        timer auto-start, liveSet wait, choice, cut, changeActiveSet, …)
      Dispatch lifecycle / stage events (beat.entered/ended, timer.completed
        with { timerBeatId }, characterEnteredSet*, …)
      Match armed Live Set listeners → apply effects; on-beat follow-path
        when play is on that Live Set
      When non–Live Set beat finishes → BR-24 (0/1/many **non–Else** gated outgoing edges; optional single **Else** when zero pass; apply path **effects** before enter)
    Legacy:
      Match beat reactions; startTimer for attachments; same events with
        { attachmentId } on timer.completed where applicable
  On choice / encounter exit → apply effects, move position
  Persist save locally (client policy—including in-flight timers)
```

On **converted** stories, **only Live Set beats** host listener graphs; pacing delays use **Timer** beats and **showContinue**, not narration `reactions`.

### Event-driven listener dispatch order (converted)

For one scene hearable event, the reference client matches listeners from a **single pre-effect snapshot** (state conditions evaluated against live state at dispatch start; mid-dispatch mutations do not add listeners to that turn). Then:

1. **Beat listeners** on the active beat window — apply effects only (group 1).
2. **Scene rules** on the scene — apply effects only (group 2).
3. **Live Set follow-path listeners** — **follow path** selection only when play is currently on that Live Set beat (group 3). Live Set graphs do **not** apply effects; scene-wide apply belongs in scene rules, beat-local apply in beat listeners.

Within each group, listener list order is the apply/follow order. At most one follow path wins per dispatch (last matching listener on the current Live Set when multiple would follow).

---

## Responsibilities checklist

| Task | Required |
| --- | --- |
| Load export archive | Yes |
| Initialize attributes/flags/objects/plot from `initial` | Yes |
| Evaluate gates on edges/beats/lines | Yes |
| Apply effects | Yes |
| Live Set listener match + on-beat follow / apply effects | Yes (converted) |
| Move / Timer beat handlers; `timer.completed` **`timerBeatId`** | Yes (converted) |
| BR-24 traversal after non–Live Set beat finishes | Yes (converted) |
| Legacy attachments + beat `reactions` | Yes when `legacy_pacing` only |
| Dialog + choices-as-edges | Yes |
| Encounter exit selection + effects | Yes |
| Hub returns | Yes |
| Local save/load | Yes |
| Semver-aware story update | Yes (see api-and-export) |
| Random encounters within allowances | Optional for reference clients |
| Fancy combat | No (stub exits OK) |
| Server play sync | No |
| Particular event-bus library | No (client choice) |

---

## Web client

### In-editor Story Player

First playable surface. Utilitarian UI; exit buttons for encounters; debug state drawer. See [`editor-ux.md`](./editor-ux.md).

### Standalone web reference (optional early)

Same rules as Story Player, possibly thinner chrome, loads a local export or downloaded package. Proves clients outside the editor without Godot yet.

---

## Godot client (second)

Goals:

- Import/load a Storytime export from disk (or user-selected zip).
- Map characters/assets to Godot resources via `clientHints` + asset files where possible.
- Implement the same gate/effect/edge loop in GDScript (or C#).
- Stub encounters with a simple outcome menu matching exit labels.
- Persist saves with `ConfigFile`, JSON, or Godot resources—**local only**.

Non-goals for the first Godot sample: polished JRPG battle system, online API login, random encounter frequency tuning.

Suggested project location: `clients/godot/` in the monorepo.

---

## Save format (client-local)

Follow the live-state sketch in [`story-model.md`](./story-model.md). Always store:

- `storyId`, `storyVersion` (semver string)
- `position`
- attribute/flag/plot/inventory maps

On loading a new package, run the update algorithm in [`api-and-export.md`](./api-and-export.md).

---

## Parity with Story Player

When behavior diverges, **Story Player + these docs** win until a shared library exists. Add regression cases as a markdown checklist (later: golden JSON playthrough scripts).

Minimum parity cases:

1. Gated edge hidden when `health` too low; visible after medicine effect
2. Encounter three exits route to three different beats
3. Hub return edge restores hub beat without resetting flags
4. MAJOR semver bump refuses in-place update
5. Converted: narration → **Timer beat** → choice A/B → two scene entry beats (`timerBeatId` in `timer.completed`)
6. Narration **`showContinue: true`** hold vs auto-continue; BR-24 dead-end shows error + Close only (**TQ-08**)
7. Legacy-only regression: narration timer **attachment** + `reactions` until export is migrated
8. Choice options that fail gates are **not offered**; all gated out → `NO_AVAILABLE_CHOICE_OPTION`
9. Post-choice narration fork: exclusive gates + **Else** fallback; path **`effects`** on auto-traverse

---

## Open questions

1. Ship standalone web client in v1 or only Story Player?
2. Godot 4.x only?
3. Do reference clients implement random allowances or document as extension?
4. Sample story pack in-repo for CI-less manual tests?
5. Story Player shows Timer-**beat** countdown (`timerBeatId`); legacy attachment countdown only on `legacy_pacing`.

---

## Related docs

- [`api-and-export.md`](./api-and-export.md)
- [`encounters.md`](./encounters.md)
- [`editor-ux.md`](./editor-ux.md)
- [`tech-stack.md`](./tech-stack.md)
