import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ChoiceOptionsList } from "./choice-options-list";
import { setupUser } from "@/test/setup-user";

describe("ChoiceOptionsList", () => {
  it("renders option labels when session is waiting on a choice beat", async () => {
    const user = setupUser();
    const onSelect = vi.fn();

    render(
      <ChoiceOptionsList
        choices={[
          { edgeId: "edge-a", label: "A", disabled: false },
          { edgeId: "edge-b", label: "B", disabled: false },
        ]}
        onSelectPath={onSelect}
      />,
    );

    expect(screen.getByRole("group", { name: /choose an option/i })).toBeInTheDocument();
    expect(screen.getByText("Options")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^A$/ }));
    expect(onSelect).toHaveBeenCalledWith("edge-a");
  });

  it("renders gated options with readable reasons and full-opacity disabled styling", () => {
    const { container } = render(
      <ChoiceOptionsList
        choices={[
          { edgeId: "edge-a", label: "A", disabled: false },
          {
            edgeId: "edge-b",
            label: "B",
            disabled: true,
            reason: "Unavailable — gate not satisfied",
          },
        ]}
        onSelectPath={() => {}}
      />,
    );

    const gatedButton = screen.getByRole("button", { name: /B/i });
    expect(gatedButton).toBeDisabled();
    expect(screen.getByText("Unavailable — gate not satisfied")).toHaveClass("text-muted-foreground");
    expect(gatedButton.className).toContain("disabled:opacity-100");
    expect(container.querySelector(".gate-reason")).toBeTruthy();
  });
});