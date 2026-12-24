import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DefinitionRemoveBlockedDialog } from "./definition-remove-blocked-dialog.js";
import { EditTypeFieldDialog } from "./edit-type-field-dialog.js";

const baseDefinition = {
  machineName: "tension_level",
  label: "Tension level",
  valueType: "integer" as const,
};

describe("EditTypeFieldDialog", () => {
  it("locks machine name when definition is in use", () => {
    render(
      <EditTypeFieldDialog
        open
        definition={baseDefinition}
        machineNameLocked
        onOpenChange={() => {}}
        onSave={() => {}}
      />,
    );

    const machineInput = screen.getByLabelText(/machine name/i);
    expect(machineInput).toBeDisabled();
    expect(
      screen.getByText(/locked while any scene has a value or story content references/i),
    ).toBeInTheDocument();
  });

  it("requires confirm when value type changes", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <EditTypeFieldDialog
        open
        definition={baseDefinition}
        machineNameLocked
        onOpenChange={() => {}}
        onSave={onSave}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/value type/i), "string");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/existing values may need re-entry/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /confirm save/i }));
    expect(onSave).toHaveBeenCalledWith("tension_level", {
      label: "Tension level",
      valueType: "string",
    });
  });

  it("saves machine name when unlocked", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <EditTypeFieldDialog
        open
        definition={baseDefinition}
        machineNameLocked={false}
        existingMachineNames={["tension_level"]}
        onOpenChange={() => {}}
        onSave={onSave}
      />,
    );

    const machineInput = screen.getByLabelText(/machine name/i);
    expect(machineInput).toBeEnabled();
    await user.clear(machineInput);
    await user.type(machineInput, "scene_tension");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(onSave).toHaveBeenCalledWith("tension_level", {
      label: "Tension level",
      valueType: "integer",
      machineName: "scene_tension",
    });
  });
});

describe("DefinitionRemoveBlockedDialog", () => {
  it("shows blocked remove copy when referenced", () => {
    render(
      <DefinitionRemoveBlockedDialog
        open
        label="Tension level"
        machineName="tension_level"
        onOpenChange={() => {}}
      />,
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText(/can't remove/i)).toBeInTheDocument();
    expect(screen.getByText(/tension_level/)).toBeInTheDocument();
    expect(screen.getByText(/validation panel/i)).toBeInTheDocument();
  });
});