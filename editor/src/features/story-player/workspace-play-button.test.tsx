import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WorkspacePlayButton } from "./workspace-play-button";
import { PLAY_DISABLED_COPY } from "./play-disabled-reason";
import { setupUser } from "@/test/setup-user";

const playAction = {
  name: "play",
  method: "GET",
  href: "/api/stories/story-1",
};

describe("WorkspacePlayButton", () => {
  it("renders enabled Play when clean and play action is present", () => {
    render(
      <WorkspacePlayButton
        dirty={false}
        savePhase="idle"
        playAction={playAction}
        validationErrorCount={0}
      />,
    );

    expect(screen.getByRole("button", { name: /play story/i })).toBeEnabled();
  });

  it("uses dirty copy in aria-describedby when unsaved", () => {
    render(
      <WorkspacePlayButton
        dirty
        savePhase="idle"
        playAction={playAction}
        validationErrorCount={0}
      />,
    );

    const play = screen.getByRole("button", { name: /play story/i });
    expect(play).toBeDisabled();
    const describedBy = play.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent(
      PLAY_DISABLED_COPY.dirty,
    );
  });

  it("uses validation error copy when play action is absent", () => {
    render(
      <WorkspacePlayButton
        dirty={false}
        savePhase="idle"
        playAction={null}
        validationErrorCount={2}
      />,
    );

    const play = screen.getByRole("button", { name: /play story/i });
    expect(play).toBeDisabled();
    const describedBy = play.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy!)).toHaveTextContent(
      PLAY_DISABLED_COPY.validationErrors,
    );
  });

  it("does not invoke onPlayClick when disabled", async () => {
    const user = setupUser();
    const onPlayClick = vi.fn();
    render(
      <WorkspacePlayButton
        dirty
        savePhase="idle"
        playAction={playAction}
        validationErrorCount={0}
        onPlayClick={onPlayClick}
      />,
    );

    await user.click(screen.getByRole("button", { name: /play story/i }));
    expect(onPlayClick).not.toHaveBeenCalled();
  });

  it("invokes onPlayClick when enabled", async () => {
    const user = setupUser();
    const onPlayClick = vi.fn();
    render(
      <WorkspacePlayButton
        dirty={false}
        savePhase="idle"
        playAction={playAction}
        validationErrorCount={0}
        onPlayClick={onPlayClick}
      />,
    );

    await user.click(screen.getByRole("button", { name: /play story/i }));
    expect(onPlayClick).toHaveBeenCalledTimes(1);
  });
});