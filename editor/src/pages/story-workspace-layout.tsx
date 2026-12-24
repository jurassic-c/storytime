import { Outlet } from "react-router-dom";

import { StoryWorkspaceSessionProvider } from "@/state/story-workspace-session";

export function StoryWorkspaceLayout() {
  return (
    <StoryWorkspaceSessionProvider>
      <Outlet />
    </StoryWorkspaceSessionProvider>
  );
}