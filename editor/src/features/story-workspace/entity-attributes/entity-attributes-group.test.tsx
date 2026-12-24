import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { EntityAttributesGroup } from "./entity-attributes-group.js";

describe("EntityAttributesGroup", () => {
  it("debounces Name into ID when idOverride is false", () => {
    vi.useFakeTimers();
    const onNameChange = vi.fn();
    const onEntityIdChange = vi.fn();

    render(
      <EntityAttributesGroup
        name="Opening"
        entityId="opening"
        idOverride={false}
        onNameChange={onNameChange}
        onEntityIdChange={onEntityIdChange}
        onResetIdFromName={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "Harbor Watch" },
    });

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onNameChange).toHaveBeenCalledWith("Harbor Watch");
    expect(onEntityIdChange).toHaveBeenCalledWith("harbor_watch", false);
    vi.useRealTimers();
  });

  it("keeps ID draft while typing and commits on blur with idOverride true", () => {
    const onEntityIdChange = vi.fn();

    render(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_entry"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={onEntityIdChange}
        onResetIdFromName={() => {}}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "custom_scene" } });
    expect(onEntityIdChange).not.toHaveBeenCalled();
    expect(idInput).toHaveValue("custom_scene");

    fireEvent.blur(idInput);
    expect(onEntityIdChange).toHaveBeenCalledTimes(1);
    expect(onEntityIdChange).toHaveBeenCalledWith("custom_scene", true);
  });

  it("commits ID on Enter without calling onEntityIdChange on each keystroke", () => {
    const onEntityIdChange = vi.fn();

    render(
      <EntityAttributesGroup
        name="Beat"
        entityId="beat_entry"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={onEntityIdChange}
        onResetIdFromName={() => {}}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "my_beat" } });
    expect(onEntityIdChange).not.toHaveBeenCalled();

    fireEvent.keyDown(idInput, { key: "Enter", code: "Enter" });
    expect(onEntityIdChange).toHaveBeenCalledWith("my_beat", true);
  });

  it("shows inline error for invalid ID pattern on commit without renaming", () => {
    const onEntityIdChange = vi.fn();

    render(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_a"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={onEntityIdChange}
        onResetIdFromName={() => {}}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "Bad-ID" } });
    fireEvent.blur(idInput);

    expect(onEntityIdChange).not.toHaveBeenCalled();
    expect(
      screen.getByText(/use lowercase letters, numbers, and underscores/i),
    ).toBeInTheDocument();
    expect(idInput).toHaveAttribute("aria-invalid", "true");
    expect(idInput).toHaveValue("Bad-ID");
  });

  it("shows duplicate error on commit without calling onEntityIdChange", () => {
    const onEntityIdChange = vi.fn();
    const isEntityIdTaken = vi.fn((id: string) => id === "taken_id");

    render(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_a"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={onEntityIdChange}
        isEntityIdTaken={isEntityIdTaken}
        onResetIdFromName={() => {}}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "taken_id" } });
    fireEvent.blur(idInput);

    expect(isEntityIdTaken).toHaveBeenCalledWith("taken_id");
    expect(onEntityIdChange).not.toHaveBeenCalled();
    expect(screen.getByText(/that id is already in use/i)).toBeInTheDocument();
  });

  it("updates ID input from debounced Name when idOverride is false", () => {
    vi.useFakeTimers();

    render(
      <EntityAttributesGroup
        name="Opening"
        entityId="opening"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onResetIdFromName={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "Harbor Watch" },
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByLabelText(/^id/i)).toHaveValue("harbor_watch");
    vi.useRealTimers();
  });

  it("does not stomp dirty ID draft while Name debounces", () => {
    vi.useFakeTimers();
    const onDebouncedNameCommit = vi.fn();

    render(
      <EntityAttributesGroup
        name="Opening"
        entityId="opening"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onDebouncedNameCommit={onDebouncedNameCommit}
        onResetIdFromName={() => {}}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "custom_id" } });

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "Other Name" },
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(idInput).toHaveValue("custom_id");
    expect(onDebouncedNameCommit).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("clears stale invalid ID draft on Reset ID from Name", () => {
    const onResetIdFromName = vi.fn();
    const { rerender } = render(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_a"
        idOverride={true}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onResetIdFromName={onResetIdFromName}
      />,
    );

    const idInput = screen.getByLabelText(/^id/i);
    fireEvent.change(idInput, { target: { value: "Bad-ID" } });
    fireEvent.blur(idInput);

    expect(
      screen.getByText(/use lowercase letters, numbers, and underscores/i),
    ).toBeInTheDocument();
    expect(idInput).toHaveValue("Bad-ID");

    fireEvent.click(screen.getByRole("button", { name: /reset id from name/i }));
    expect(onResetIdFromName).toHaveBeenCalledTimes(1);
    expect(idInput).toHaveValue("scene_a");
    expect(
      screen.queryByText(/use lowercase letters, numbers, and underscores/i),
    ).not.toBeInTheDocument();
    expect(idInput).not.toHaveAttribute("aria-invalid", "true");

    rerender(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_a"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onResetIdFromName={onResetIdFromName}
      />,
    );
    expect(idInput).toHaveValue("scene_a");
  });

  it("shows Reset ID from Name only when idOverride is true", () => {
    const { rerender } = render(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_a"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onResetIdFromName={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: /reset id from name/i })).not.toBeInTheDocument();

    rerender(
      <EntityAttributesGroup
        name="Scene"
        entityId="scene_a"
        idOverride={true}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onResetIdFromName={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /reset id from name/i })).toBeInTheDocument();
  });

  it("defers structural ID commit until Name blur when configured", () => {
    vi.useFakeTimers();
    const onDebouncedNameCommit = vi.fn();
    const onStructuralEntityIdCommit = vi.fn();

    render(
      <EntityAttributesGroup
        name=""
        entityId="id_initial"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onDebouncedNameCommit={onDebouncedNameCommit}
        deferStructuralEntityIdUntilNameBlur
        onStructuralEntityIdCommit={onStructuralEntityIdCommit}
        onResetIdFromName={() => {}}
      />,
    );

    const nameInput = screen.getByLabelText(/^name/i);
    fireEvent.change(nameInput, { target: { value: "Harbor Watch" } });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onDebouncedNameCommit).toHaveBeenCalledWith("Harbor Watch", "harbor_watch");
    expect(onStructuralEntityIdCommit).not.toHaveBeenCalled();

    fireEvent.blur(nameInput);
    expect(onStructuralEntityIdCommit).toHaveBeenCalledWith("Harbor Watch", "harbor_watch");
    vi.useRealTimers();
  });

  it("uses onDebouncedNameCommit as a single debounced callback when provided", () => {
    vi.useFakeTimers();
    const onDebouncedNameCommit = vi.fn();

    render(
      <EntityAttributesGroup
        name="Opening"
        entityId="opening"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onDebouncedNameCommit={onDebouncedNameCommit}
        onResetIdFromName={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "Harbor Watch" },
    });

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onDebouncedNameCommit).toHaveBeenCalledTimes(1);
    expect(onDebouncedNameCommit).toHaveBeenCalledWith("Harbor Watch", "harbor_watch");
    vi.useRealTimers();
  });

  it("does not call onDebouncedNameCommit when only the callback reference changes", () => {
    vi.useFakeTimers();
    const firstCommit = vi.fn();
    const secondCommit = vi.fn();

    const { rerender } = render(
      <EntityAttributesGroup
        name="Scene 2"
        entityId="story_1_scene_2"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onDebouncedNameCommit={firstCommit}
        onResetIdFromName={() => {}}
      />,
    );

    rerender(
      <EntityAttributesGroup
        name="Scene 2"
        entityId="story_1_scene_2"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={() => {}}
        onDebouncedNameCommit={secondCommit}
        onResetIdFromName={() => {}}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(firstCommit).not.toHaveBeenCalled();
    expect(secondCommit).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("passes pending Name to onEntityIdChange when ID commits before debounce", () => {
    const onDebouncedNameCommit = vi.fn();
    const onEntityIdChange = vi.fn();

    render(
      <EntityAttributesGroup
        name="Pier rail"
        entityId="pier_rail"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={onEntityIdChange}
        onDebouncedNameCommit={onDebouncedNameCommit}
        onResetIdFromName={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "North rail" },
    });
    fireEvent.change(screen.getByLabelText(/^id/i), {
      target: { value: "north_rail" },
    });
    fireEvent.blur(screen.getByLabelText(/^id/i));

    expect(onDebouncedNameCommit).not.toHaveBeenCalled();
    expect(onEntityIdChange).toHaveBeenCalledTimes(1);
    expect(onEntityIdChange).toHaveBeenCalledWith("north_rail", true, {
      pendingName: "North rail",
    });
  });

  it("does not clobber ID when Name yields empty snake_case", () => {
    vi.useFakeTimers();
    const onEntityIdChange = vi.fn();

    render(
      <EntityAttributesGroup
        name="Scene"
        entityId="stable_id"
        idOverride={false}
        onNameChange={() => {}}
        onEntityIdChange={onEntityIdChange}
        onResetIdFromName={() => {}}
      />,
    );

    onEntityIdChange.mockClear();
    fireEvent.change(screen.getByLabelText(/^name/i), {
      target: { value: "日本語" },
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onEntityIdChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^id/i)).toHaveValue("stable_id");
    vi.useRealTimers();
  });
});