import type { GateExpression } from "@storytime/schema";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { GateConditionRows } from "./gate-condition-rows.js";

function ControlledParent({
  initial,
  onChange,
}: {
  initial?: GateExpression[];
  onChange?: (gates: GateExpression[] | undefined) => void;
}) {
  const [gates, setGates] = useState<GateExpression[] | undefined>(initial);
  return (
    <GateConditionRows
      gates={gates}
      onGatesChange={(next) => {
        onChange?.(next);
        setGates(next);
      }}
    />
  );
}

const keyInputs = () => screen.getAllByLabelText(/key \/ path/i) as HTMLInputElement[];

describe("GateConditionRows", () => {
  it("adds a second editable row that stays visible before gates are serialized", async () => {
    render(<GateConditionRows gates={[]} onGatesChange={vi.fn()} />);
    expect(keyInputs()).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: /add gate/i }));
    expect(keyInputs()).toHaveLength(2);
  });

  it("keeps the new row when a gate already exists and the parent feeds gates back", async () => {
    render(
      <ControlledParent initial={[{ op: "eq", source: "flag", key: "a", value: true }]} />,
    );
    expect(keyInputs()).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: /add gate/i }));
    expect(keyInputs()).toHaveLength(2);
  });

  it("keeps focus and the full value while typing a multi-character key", async () => {
    const onChange = vi.fn();
    render(<ControlledParent onChange={onChange} />);
    const input = keyInputs()[0]!;
    await userEvent.type(input, "hasKey");
    expect(keyInputs()[0]).toBe(input);
    expect(input).toHaveFocus();
    expect(input).toHaveValue("hasKey");
    expect(onChange).toHaveBeenLastCalledWith([
      { op: "eq", source: "flag", key: "hasKey", value: "" },
    ]);
  });

  it("keeps a value typed before the key and a row whose key is cleared", async () => {
    render(<ControlledParent />);
    const value = screen.getAllByLabelText(/^value$/i)[0] as HTMLInputElement;
    await userEvent.type(value, "yes");
    expect(value).toHaveValue("yes");
    await userEvent.type(keyInputs()[0]!, "k");
    await userEvent.clear(keyInputs()[0]!);
    expect(keyInputs()).toHaveLength(1);
    expect(screen.getAllByLabelText(/^value$/i)[0]).toHaveValue("yes");
  });
});
