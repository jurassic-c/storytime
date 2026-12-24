# Encounters

Encounter beats, exit states, and random-encounter allowances. Parent: [`overview.md`](./overview.md). Model home: [`story-model.md`](./story-model.md).

---

## Definition

An **encounter** is a specialized beat (`kind: "encounter"`) representing:

- a **fight**, or
- an **outcome-bearing dialog exchange** (contested conversation, interrogation, negotiation)

Play reaches an authored encounter **deterministically** (subject to gates). Resolution is choosing one declared **exit state**, which applies effects and continues along the matching graph edge(s).

Storytime does **not** simulate combat. The client runs presentation/rules and maps the result onto an exit.

---

## Authored encounter payload

Illustrative beat body:

```json
{
  "encounterType": "fight",
  "summary": "Duel with the gate captain",
  "exits": [
    {
      "id": "exit_win",
      "key": "victory",
      "label": "Victory",
      "effects": [
        { "op": "setAttribute", "attributeId": "attr_health_alice", "mode": "add", "value": -10 }
      ]
    },
    {
      "id": "exit_flee",
      "key": "flee",
      "label": "Flee",
      "effects": []
    },
    {
      "id": "exit_lose",
      "key": "defeat",
      "label": "Defeat",
      "effects": [
        { "op": "setFlag", "flagId": "flag_captured", "value": true }
      ]
    }
  ],
  "clientHints": {
    "enemyTags": ["gate_captain"],
    "arena": "bridge"
  }
}
```

`encounterType`: `fight` | `dialog` (extensible later: `puzzle`, etc.).

### Exit state contract

Each exit **must**:

| Requirement | Notes |
| --- | --- |
| Stable `id` | Edges bind via `exitId` |
| Human `label` | Story Player buttons; client may map to UI |
| Optional `key` | Stable slug for clients (`victory`) |
| `effects[]` | May be empty |
| Graph continuation | ≥1 outgoing edge with `kind: "encounter_exit"` and matching `exitId` |

Optional: `gates` on the exit itself if only some outcomes are legal given state (rare; usually client only offers valid exits).

### Effects on exit

Exits may:

- Modify story or character **attributes**
- **Add/remove** inventory objects
- Set **flags** / plot states
- Anything else in the shared effect vocabulary

Edge-level effects may also run when the exit’s edge is taken—prefer putting narrative consequences on the **exit** for clarity; use edge effects for routing-only side work if needed.

---

## Graph binding

```
[Encounter beat]
    --exit_win-->  [Beat: celebrate]
    --exit_flee--> [Beat: back to hub]  (isHubReturn)
    --exit_lose--> [Beat: prison scene travel]
```

Validation errors:

- Exit with no edge
- Edge `exitId` pointing at missing exit
- Zero exits on an encounter beat

---

## Dialog encounters vs dialog beats

| | `kind: dialog` | `kind: encounter` + `encounterType: dialog` |
| --- | --- | --- |
| Purpose | Conversation / info / light choices | Contested exchange with discrete **outcomes** |
| Completion | Continue / choice edges | Must pick an **exit** |
| Client | Show lines | May use same UI but must report an exit |

Authors: use encounter-dialog when the scene needs win/lose/persuade semantics and state changes tied to those buckets. Use normal dialog for chatter and simple branches (those branches are ordinary edges, not exits).

Dialog line format: [`dialog-system.md`](./dialog-system.md). An encounter may embed a dialog script as `clientHints` or a `dialog` field; v1 can keep embedded dialog optional and let clients invent fight/dialog UI from exits alone.

---

## Client handoff protocol

Conceptual sequence:

1. Client enters encounter beat (enter gates passed; `onEnter` applied).
2. Client presents fight/dialog UX (engine-specific).
3. Client determines outcome → maps to an exit `id` or `key`.
4. Client applies exit `effects`, then takes the corresponding outgoing edge (edge gates must pass; if not, client should pick another legal exit or use a defined fallback—**author should keep exits solvable**).
5. Play continues at `toId`.

Story Player: skip simulation; show exit buttons.

No shared runtime library in v1—each client implements this loop; document parity with Story Player.

---

## Random encounter allowances

### Role

The story declares **where/when random encounters may occur**. The client decides whether/when to fire, which template to use, and how to present them. Authored encounter beats remain the deterministic path.

### Allowance record

```json
{
  "id": "rea_forest",
  "label": "Forest roads",
  "gates": [],
  "templateIds": ["tmpl_wolves", "tmpl_bandits"],
  "resumePolicy": "return_to_graph_position",
  "clientHints": {
    "suggestedFrequency": "medium",
    "suppressInStoryPlayer": true
  }
}
```

Attached via scene / location / travel beat references (`randomEncounterAllowanceIds`).

### Templates

Reusable exit contracts for random fights (not placed on the main graph):

```json
{
  "id": "tmpl_wolves",
  "encounterType": "fight",
  "exits": [
    { "id": "exit_win", "key": "victory", "label": "Victory", "effects": [] },
    { "id": "exit_lose", "key": "defeat", "label": "Defeat", "effects": [
      { "op": "setAttribute", "attributeId": "attr_health_alice", "mode": "add", "value": -15 }
    ]}
  ],
  "clientHints": { "enemyTags": ["wolves"] }
}
```

Random encounters typically **pause** the graph, apply exit effects, then **resume** the same position (`resumePolicy: return_to_graph_position`). They should not require bespoke graph edges unless the author wants a special softlock/death route—then use an authored encounter or an exit effect that `goto`s a beat.

### Story Player

May ignore random allowances or offer a debug “fire random template” control. Default: don’t interrupt author playtests with RNG.

---

## Death / softlock / game-over

Not a separate engine mode in v1. Model as:

- Exit → travel to a “game over” terminal beat, or
- Exit effects set `health` to 0 + gate main progress, or
- Client-specific handling when no legal exit remains (should be rare; validate)

---

## Non-goals (v1)

- Turn data, damage formulas, initiative
- Procedural enemy generation rules inside Storytime
- Server-authoritative PvP or encounter resolution

---

## Open questions

1. Are templates a top-level library collection in `story.json`?
2. Can random encounters ever force a graph jump without `goto` effects?
3. Minimum required exits for fights (must every fight have flee)?
4. Shared exit key vocabulary (`victory` / `defeat` / `flee`) as convention or enforced enum?

---

## Related docs

- [`story-model.md`](./story-model.md)
- [`dialog-system.md`](./dialog-system.md)
- [`editor-ux.md`](./editor-ux.md)
- [`reference-client.md`](./reference-client.md)
