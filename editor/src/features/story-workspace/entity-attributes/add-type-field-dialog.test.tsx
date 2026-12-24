import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AddTypeFieldDialog } from "./add-type-field-dialog.js";

describe("AddTypeFieldDialog", () => {
  it("slugs label to machine name and rejects duplicate reserved names", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    render(
      <AddTypeFieldDialog
        open
        storyTitle="Moonlit Crossing"
        existingMachineNames={["tension_level"]}
        onOpenChange={() => {}}
        onAdd={onAdd}
      />,
    );

    await user.type(screen.getByLabelText(/^label$/i), "Tension level");
    expect(screen.getByLabelText(/^machine name$/i)).toHaveValue("tension_level");

    await user.click(screen.getByRole("button", { name: /add field/i }));
    expect(screen.getByText(/already used on scene/i)).toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/^machine name$/i));
    await user.type(screen.getByLabelText(/^machine name$/i), "name");
    await user.click(screen.getByRole("button", { name: /add field/i }));
    expect(screen.getByText(/reserved/i)).toBeInTheDocument();
  });

  it("persists boolean No as false via parent handler contract", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();

    render(
      <AddTypeFieldDialog
        open
        storyTitle="Story"
        existingMachineNames={[]}
        onOpenChange={() => {}}
        onAdd={onAdd}
      />,
    );

    await user.type(screen.getByLabelText(/^label$/i), "Visited");
    await user.selectOptions(screen.getByLabelText(/^value type$/i), "boolean");
    await user.click(screen.getByRole("button", { name: /add field/i }));

    expect(onAdd).toHaveBeenCalledWith({
      label: "Visited",
      machineName: "visited",
      valueType: "boolean",
    });
  });
});