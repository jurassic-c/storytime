import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AttachSetDialog } from "./attach-set-dialog.js";

const library = [
  { id: "foggy_warehouse", name: "Foggy warehouse" },
  { id: "rooftop_chase", name: "Rooftop chase" },
  { id: "harbor_pier", name: "Harbor pier" },
];

describe("AttachSetDialog", () => {
  it("filters by name or id and excludes sets already on the scene", () => {
    render(
      <AttachSetDialog
        open
        librarySets={library}
        attachedSetIds={["harbor_pier"]}
        onOpenChange={() => {}}
        onAttach={() => {}}
      />,
    );

    expect(screen.queryByRole("option", { name: /harbor pier/i })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /foggy warehouse/i })).toBeInTheDocument();

    const search = screen.getByLabelText(/^search$/i);
    expect(search).toBeEnabled();
  });

  it("shows empty library copy and disables attach until selection", async () => {
    const user = userEvent.setup();
    render(
      <AttachSetDialog
        open
        librarySets={[]}
        attachedSetIds={[]}
        onOpenChange={() => {}}
        onAttach={() => {}}
      />,
    );

    expect(screen.getByText(/no other sets in this story yet/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^search$/i)).toBeDisabled();
    expect(screen.getByRole("button", { name: /^attach set$/i })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /^attach set$/i }));
  });

  it("shows all-on-scene empty state", () => {
    render(
      <AttachSetDialog
        open
        librarySets={library}
        attachedSetIds={library.map((set) => set.id)}
        onOpenChange={() => {}}
        onAttach={() => {}}
      />,
    );

    expect(
      screen.getByText(/every story set is already on this scene/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^attach set$/i })).toBeDisabled();
  });

  it("filters options and attaches selected set", async () => {
    const user = userEvent.setup();
    const onAttach = vi.fn();

    render(
      <AttachSetDialog
        open
        librarySets={library}
        attachedSetIds={[]}
        onOpenChange={() => {}}
        onAttach={onAttach}
      />,
    );

    await user.type(screen.getByLabelText(/^search$/i), "rooftop");
    expect(screen.queryByRole("option", { name: /foggy warehouse/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /rooftop chase/i }));

    const attach = screen.getByRole("button", { name: /^attach set$/i });
    expect(attach).toBeEnabled();
    await user.click(attach);

    expect(onAttach).toHaveBeenCalledWith("rooftop_chase");
  });
});