import type { StoryDocument, StoryEffect } from "@storytime/schema";

import { storyEffectRowInlineError } from "./story-effect-inline-errors.js";
import {
  allAttributeTargetOptions,
  booleanEffectTargets,
  numericEffectTargets,
  objectOptions,
} from "./story-effect-target-options.js";

type StoryEffectListEditorProps = {
  document: StoryDocument;
  effects: StoryEffect[];
  onEffectsChange: (effects: StoryEffect[]) => void;
  listLabel?: string;
  description?: string;
};

const OP_LABELS: Record<string, string> = {
  setFlag: "Set flag",
  setAttribute: "Set attribute",
  increment: "Increment",
  decrement: "Decrement",
  toggle: "Toggle",
  addObject: "Add object",
};

function defaultEffectForOp(op: StoryEffect["op"]): StoryEffect {
  switch (op) {
    case "setFlag":
      return { op: "setFlag", key: "", value: true };
    case "setAttribute":
      return { op: "setAttribute", key: "", value: "" };
    case "increment":
      return { op: "increment", key: "", delta: 1 };
    case "decrement":
      return { op: "decrement", key: "", delta: 1 };
    case "toggle":
      return { op: "toggle", key: "" };
    case "addObject":
      return { op: "addObject", objectId: "", quantity: 1 };
    default:
      return { op: "setFlag", key: "", value: true };
  }
}

function parseInputValue(raw: string): unknown {
  if (raw === "true") {
    return true;
  }
  if (raw === "false") {
    return false;
  }
  if (raw.trim() !== "" && !Number.isNaN(Number(raw))) {
    return Number(raw);
  }
  return raw;
}

export function StoryEffectListEditor({
  document,
  effects,
  onEffectsChange,
  listLabel = "Effects",
  description,
}: StoryEffectListEditorProps) {
  const objects = objectOptions(document);
  const attributeTargets = allAttributeTargetOptions(document);
  const numericTargets = numericEffectTargets(document);
  const booleanTargets = booleanEffectTargets(document);

  const updateAt = (index: number, next: StoryEffect) => {
    onEffectsChange(effects.map((effect, rowIndex) => (rowIndex === index ? next : effect)));
  };

  const removeAt = (index: number) => {
    onEffectsChange(effects.filter((_, rowIndex) => rowIndex !== index));
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= effects.length) {
      return;
    }
    const next = [...effects];
    const [row] = next.splice(index, 1);
    next.splice(target, 0, row!);
    onEffectsChange(next);
  };

  return (
    <div className="space-y-3">
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {listLabel}
        </h4>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
      </div>
      <ol className="space-y-3">
        {effects.map((effect, index) => {
          const inlineError = storyEffectRowInlineError(document, effect);
          const rowId = `story-effect-row-${index}`;
          return (
            <li
              key={`effect-row-${index}`}
              className={`rounded-md border bg-background p-3 ${inlineError ? "border-destructive/50" : "border-border"}`}
            >
              <div className="flex flex-wrap items-start gap-2">
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    className="min-h-11 min-w-11 rounded border border-border px-2 text-xs disabled:opacity-40"
                    aria-label="Move effect up"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="min-h-11 min-w-11 rounded border border-border px-2 text-xs disabled:opacity-40"
                    aria-label="Move effect down"
                    disabled={index === effects.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </button>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                      <label
                        className="text-xs font-medium text-muted-foreground"
                        htmlFor={`${rowId}-op`}
                      >
                        Effect
                      </label>
                      <select
                        id={`${rowId}-op`}
                        className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={effect.op}
                        onChange={(event) => {
                          const op = event.target.value as StoryEffect["op"];
                          updateAt(index, defaultEffectForOp(op));
                        }}
                      >
                        {Object.entries(OP_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {effect.op === "setFlag" ? (
                      <>
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-flag-key`}
                          >
                            Flag
                          </label>
                          <input
                            id={`${rowId}-flag-key`}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={effect.key ?? ""}
                            onChange={(event) =>
                              updateAt(index, { ...effect, key: event.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-flag-value`}
                          >
                            Value
                          </label>
                          <input
                            id={`${rowId}-flag-value`}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={effect.value == null ? "" : String(effect.value)}
                            onChange={(event) =>
                              updateAt(index, {
                                ...effect,
                                value: parseInputValue(event.target.value),
                              })
                            }
                          />
                        </div>
                      </>
                    ) : null}

                    {effect.op === "setAttribute" ? (
                      <>
                        <div className="space-y-1 sm:col-span-2">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-attribute`}
                          >
                            Attribute
                          </label>
                          <select
                            id={`${rowId}-attribute`}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={
                              attributeTargets.find((option) => option.key === effect.key)?.id ??
                              ""
                            }
                            onChange={(event) => {
                              const option = attributeTargets.find(
                                (item) => item.id === event.target.value,
                              );
                              updateAt(index, { ...effect, key: option?.key ?? "" });
                            }}
                          >
                            <option value="">Select attribute…</option>
                            {attributeTargets.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1 sm:col-span-3">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-attribute-value`}
                          >
                            Value
                          </label>
                          <input
                            id={`${rowId}-attribute-value`}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={effect.value == null ? "" : String(effect.value)}
                            onChange={(event) =>
                              updateAt(index, {
                                ...effect,
                                value: parseInputValue(event.target.value),
                              })
                            }
                          />
                        </div>
                      </>
                    ) : null}

                    {effect.op === "increment" || effect.op === "decrement" ? (
                      <>
                        <div className="space-y-1 sm:col-span-2">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-numeric-target`}
                          >
                            Target (numeric)
                          </label>
                          <select
                            id={`${rowId}-numeric-target`}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={
                              numericTargets.find((option) => option.key === effect.key)?.id ?? ""
                            }
                            onChange={(event) => {
                              const option = numericTargets.find(
                                (item) => item.id === event.target.value,
                              );
                              updateAt(index, { ...effect, key: option?.key ?? "" });
                            }}
                          >
                            <option value="">Select target…</option>
                            {numericTargets.map((option) => (
                              <option key={option.id} value={option.id}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-delta`}
                          >
                            By
                          </label>
                          <input
                            id={`${rowId}-delta`}
                            type="number"
                            step="any"
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={effect.delta ?? ""}
                            onChange={(event) => {
                              const raw = event.target.value;
                              if (raw === "") {
                                updateAt(index, { ...effect, delta: undefined });
                                return;
                              }
                              const parsed = Number(raw);
                              if (Number.isFinite(parsed)) {
                                updateAt(index, { ...effect, delta: parsed });
                              }
                            }}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground sm:col-span-3">
                          Unset numeric attributes are treated as 0 at play time.
                        </p>
                      </>
                    ) : null}

                    {effect.op === "toggle" ? (
                      <div className="space-y-1 sm:col-span-2">
                        <label
                          className="text-xs font-medium text-muted-foreground"
                          htmlFor={`${rowId}-toggle-target`}
                        >
                          Target (boolean)
                        </label>
                        <select
                          id={`${rowId}-toggle-target`}
                          className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                          value={
                            booleanTargets.find((option) => option.key === effect.key)?.id ?? ""
                          }
                          onChange={(event) => {
                            const option = booleanTargets.find(
                              (item) => item.id === event.target.value,
                            );
                            updateAt(index, { ...effect, key: option?.key ?? "" });
                          }}
                        >
                          <option value="">Select target…</option>
                          {booleanTargets.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    {effect.op === "addObject" ? (
                      <>
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-object`}
                          >
                            Object
                          </label>
                          <select
                            id={`${rowId}-object`}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={effect.objectId ?? ""}
                            onChange={(event) =>
                              updateAt(index, { ...effect, objectId: event.target.value })
                            }
                          >
                            <option value="">Select object…</option>
                            {objects.map((object) => (
                              <option key={object.id} value={object.id}>
                                {object.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label
                            className="text-xs font-medium text-muted-foreground"
                            htmlFor={`${rowId}-quantity`}
                          >
                            Quantity
                          </label>
                          <input
                            id={`${rowId}-quantity`}
                            type="number"
                            min={1}
                            className="w-full min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={effect.quantity ?? 1}
                            onChange={(event) =>
                              updateAt(index, {
                                ...effect,
                                quantity: Number(event.target.value) || 1,
                              })
                            }
                          />
                        </div>
                      </>
                    ) : null}
                  </div>
                  {inlineError ? (
                    <p className="text-sm text-destructive" role="alert">
                      {inlineError}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="min-h-11 rounded-md border border-border px-3 text-sm"
                  onClick={() => removeAt(index)}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="min-h-11 rounded-md border border-dashed border-border px-3 text-sm"
        onClick={() => onEffectsChange([...effects, defaultEffectForOp("setFlag")])}
      >
        Add effect
      </button>
    </div>
  );
}