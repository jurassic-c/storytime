import { Navigate, Route, Routes } from "react-router-dom";

import { AuthSessionRouting } from "@/auth/auth-session-routing";
import { useAuth } from "@/auth/auth-context";
import { RegisterPage } from "@/pages/register-page";
import { SignInPage } from "@/pages/sign-in-page";
import { StoriesShellPage } from "@/pages/stories-shell-page";
import { StoryBeatEditorPage } from "@/pages/story-beat-editor-page";
import { StoryBeatWorkspacePage } from "@/pages/story-beat-workspace-page";
import { StoryCharacterEditorPage } from "@/pages/story-character-editor-page";
import { StoryLocationEditorPage } from "@/pages/story-location-editor-page";
import { StorySetEditorPage } from "@/pages/story-set-editor-page";
import { StoryWorkspaceLayout } from "@/pages/story-workspace-layout";
import { StorySceneRulesPage } from "@/pages/story-scene-rules-page";
import { StoryWorkspacePage } from "@/pages/story-workspace-page";

function RequireSignedIn({ children }: { children: React.ReactNode }) {
  const { status, sessionExpiryPending } = useAuth();
  if (status === "loading") {
    return null;
  }
  if (status === "unsigned") {
    return (
      <Navigate
        to={sessionExpiryPending ? "/sign-in?expired=1" : "/sign-in"}
        replace
      />
    );
  }
  return <>{children}</>;
}

function UnsignedStoriesGuard() {
  return (
    <RequireSignedIn>
      <StoriesShellPage />
    </RequireSignedIn>
  );
}

function UnsignedStoryWorkspaceLayoutGuard() {
  return (
    <RequireSignedIn>
      <StoryWorkspaceLayout />
    </RequireSignedIn>
  );
}

export function AppRoutes() {
  return (
    <>
      <AuthSessionRouting />
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/" element={<UnsignedStoriesGuard />} />
        <Route path="/stories" element={<UnsignedStoriesGuard />} />
        <Route path="/stories/:storyId" element={<UnsignedStoryWorkspaceLayoutGuard />}>
          <Route index element={<StoryWorkspacePage />} />
          <Route path="scenes/:sceneId/beats" element={<StoryBeatWorkspacePage />} />
          <Route path="scenes/:sceneId/scene-rules" element={<StorySceneRulesPage />} />
          <Route
            path="scenes/:sceneId/beats/:beatId"
            element={<StoryBeatEditorPage />}
          />
          <Route path="scenes/:sceneId/sets/:setId" element={<StorySetEditorPage />} />
          <Route
            path="scenes/:sceneId/sets/:setId/locations/:locationId"
            element={<StoryLocationEditorPage />}
          />
          <Route
            path="scenes/:sceneId/characters/:characterId"
            element={<StoryCharacterEditorPage />}
          />
        </Route>
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    </>
  );
}