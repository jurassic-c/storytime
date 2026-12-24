import { render, type RenderOptions } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { StoryBeatEditorPage } from "@/pages/story-beat-editor-page";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StorySetEditorPage } from "@/pages/story-set-editor-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";

type StoryWorkspaceRoutesProps = {
  initialEntry: string;
  storyIndex?: React.ReactNode;
  beatPage?: React.ReactNode;
  beatEditorPage?: React.ReactNode;
  setEditorPage?: React.ReactNode;
};

export function StoryWorkspaceRoutes({
  initialEntry,
  storyIndex = <StoryWorkspacePage />,
  beatPage = <StoryBeatWorkspacePage />,
  beatEditorPage = <StoryBeatEditorPage />,
  setEditorPage = <StorySetEditorPage />,
}: StoryWorkspaceRoutesProps) {
  return (
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/stories/:storyId" element={<StoryWorkspaceLayout />}>
          <Route index element={storyIndex} />
          <Route path="scenes/:sceneId/beats" element={beatPage} />
          <Route path="scenes/:sceneId/beats/:beatId" element={beatEditorPage} />
          <Route path="scenes/:sceneId/sets/:setId" element={setEditorPage} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

export function renderWithStoryWorkspaceSession(
  ui: React.ReactElement,
  options?: RenderOptions,
) {
  return render(ui, options);
}