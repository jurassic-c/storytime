# Dialog System

Dialog lines, speakers, choices, and conditions inside beats and encounters. Parent: [`overview.md`](./overview.md). Graph/choices-as-edges: [`story-model.md`](./story-model.md), [`editor-ux.md`](./editor-ux.md).

---

## Role

Dialog is how characters speak. It is usually owned by:

- `kind: "dialog"` beats — conversation and light branching
- `kind: "encounter"` with `encounterType: "dialog"` — contested exchange ending in **exits** ([`encounters.md`](./encounters.md))
- Optional narrated lines on `narration` beats (no speaker)

Storytime stores **text + speaker + gates/effects**. Voice playback, typewriter speed, and balloon layout are client concerns (hints allowed).

**Attachments** (e.g. timers) may hang on narration/dialog body or individual lines; they only **emit** events. The owning **beat** authors **reactions** that decide pacing after a delay (Continue, auto-advance, unlock choices-as-edges). See [`story-model.md`](./story-model.md) — Attachments and reactions. Do not put `onComplete` handlers on the timer object itself.

---

## Core structures

### Line

```json
{
  "id": "line_…",
  "speakerId": "char_…",
  "text": "The bridge is watched tonight.",
  "gates": [],
  "effects": [],
  "assetRefs": { "voice": null, "emotion": "wary" },
  "clientHints": {}
}
```

- `speakerId` null/omitted → narrator / system.
- `gates` — skip line if fail (for conditional asides).
- `effects` — rare on lines; prefer choice/edge/exit effects.

### Dialog script on a beat

```json
{
  "lines": [
    { "id": "line_1", "speakerId": "char_alice", "text": "We should cross now." },
    { "id": "line_2", "speakerId": "char_bob", "text": "Or wait for dawn." }
  ],
  "endMode": "choices_from_edges"
}
```

`endMode`:

| Value | Behavior |
| --- | --- |
| `choices_from_edges` | After lines, show available outgoing edges as choices (default for dialog beats) |
| `continue` | Auto-take the single default outgoing edge |
| `encounter_exits` | After lines, client must resolve encounter exits (encounter-dialog) |

---

## Choices

**v1 preference:** player choices are **graph edges**, not a parallel choice tree baked only inside dialog JSON.

Flow:

1. Play lines on the dialog beat.
2. List outgoing edges whose gates pass.
3. Player picks one; apply edge effects; go to `toId`.

Edge `label` is the choice prompt. Optional: dialog beat stores `prompt` (“What do you do?”).

### Conditional choices

Gate the edge. Do not delete the edge from the story when gated—clients hide/disable at runtime.

### Mid-dialog branching

If authors need a branch *inside* a long conversation without leaving the beat:

- **v1 simple approach:** split into multiple dialog beats (Clearer graph).
- **Later:** nested choice nodes inside `lines` (higher complexity). Prefer graph splits for v1 unless authoring pain demands nesting.

---

## Speakers

Must reference library characters (or narrator). Validation: unknown `speakerId` = error for export.

Portrait: character `assetRefs.portrait` or per-line override in hints.

---

## Conditional lines

Use line `gates` for variants:

- Same beat, two lines with mutually exclusive gates (“if has key” / “if not”).
- Client plays all lines whose gates pass, in order.

Avoid contradictory double-speak unless intentional.

---

## Effects timing

| Moment | Typical use |
| --- | --- |
| Beat `onEnter` | Set “conversation started” flag |
| Attachment emit + beat reaction | After a timer (or similar), follow edge / reveal Continue / apply effects |
| Line effects | Rare; micro flags |
| Edge / choice | Grant item, set plot, change attributes |
| Encounter exit | Contested outcome bucket |

---

## Localization (hooks only in v1)

v1 may ship single-language `text` fields.

Forward-compatible hooks:

- `text` as default locale string
- Optional later: `textKey` / `i18n: { "en": "…", "es": "…" }`

Do not block v1 on a full loc pipeline. Stable line `id`s make later loc tables easier.

---

## Story Player presentation

- Show speaker display name + text
- Optional portrait asset
- Advance control; then choice buttons from edges
- For encounter-dialog: lines then exit buttons

---

## Non-goals (v1)

- Full ink/Yarn-style embedded scripting language
- Lip-sync timelines
- Multi-language editor workflow
- Nested conversation subgraphs inside one beat (unless forced by author feedback)

---

## Open questions

1. Allow `text` markdown / minimal rich text?
2. Multi-speaker simultaneous lines (chorus) needed?
3. Persist “line seen” for once-only gossip gates in v1?
4. Encounter-dialog: require embedded `lines` or exits-only OK?

---

## Related docs

- [`story-model.md`](./story-model.md)
- [`encounters.md`](./encounters.md)
- [`editor-ux.md`](./editor-ux.md)
