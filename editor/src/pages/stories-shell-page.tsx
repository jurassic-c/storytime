import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { AuthProcessingView } from "@/auth/auth-processing-view";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";
import {
  displayIdentity,
  fetchStories,
  findHypermediaAction,
  isStoriesUnauthorizedError,
  postCreateStory,
  StoryCreateError,
  type HypermediaAction,
  type StoryCollectionItem,
} from "@/lib/api-client";
import {
  CREATE_STORY_FAILURE_COPY,
  OPEN_STORY_FAILURE_COPY,
} from "@/lib/story-failure-copy";
import { formatStoryUpdatedAt } from "@/lib/format-story-updated-at";

const STORIES_LOAD_ERROR_COPY =
  "We couldn’t load your stories right now. Your session is still active — try again.";

type ListPhase = "loading" | "empty" | "populated" | "error";

/**
 * Signed-in story list — create and owned rows (basic-story Phase 01).
 */
type StoriesLocationState = {
  openStoryError?: boolean;
};

export function StoriesShellPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { me, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [listPhase, setListPhase] = useState<ListPhase>("loading");
  const [items, setItems] = useState<StoryCollectionItem[]>([]);
  const [createAction, setCreateAction] = useState<HypermediaAction | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadGeneration, setLoadGeneration] = useState(0);
  const [createErrorVisible, setCreateErrorVisible] = useState(false);
  const [openStoryErrorVisible, setOpenStoryErrorVisible] = useState(
    () => (location.state as StoriesLocationState | null)?.openStoryError === true,
  );

  useEffect(() => {
    document.title = "Your stories — Storytime Editor";
  }, []);

  const loadStories = useCallback(async () => {
    setListPhase("loading");
    try {
      const collection = await fetchStories();
      const nextItems = collection.properties.items ?? [];
      const nextCreate = findHypermediaAction(collection.actions, "createStory") ?? null;
      setItems(nextItems);
      setCreateAction(nextCreate);
      setListPhase(nextItems.length === 0 ? "empty" : "populated");
    } catch (error) {
      if (isStoriesUnauthorizedError(error)) {
        return;
      }
      setItems([]);
      setCreateAction(null);
      setListPhase("error");
    }
  }, []);

  useEffect(() => {
    void loadStories();
  }, [loadStories, loadGeneration]);

  useEffect(() => {
    if ((location.state as StoriesLocationState | null)?.openStoryError) {
      setOpenStoryErrorVisible(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const handleCreateStory = useCallback(async () => {
    if (!createAction || creating) {
      return;
    }
    setCreating(true);
    setCreateErrorVisible(false);
    try {
      await postCreateStory(createAction.href);
      await loadStories();
    } catch (error) {
      if (
        isStoriesUnauthorizedError(error) ||
        (error instanceof StoryCreateError && error.status === 401)
      ) {
        return;
      }
      setCreateErrorVisible(true);
    } finally {
      setCreating(false);
    }
  }, [createAction, creating, loadStories]);

  const identity = me ? displayIdentity(me.properties) : "";
  const identityTitle = me?.properties.email ?? "";
  const newStoryDisabled =
    listPhase === "loading" || creating || createAction == null;
  const showCreating = creating;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4">
        <span className="text-lg font-semibold tracking-tight">Storytime</span>
        <span className="flex-1" />
        {identity ? (
          <span
            className="max-w-[12rem] truncate text-sm text-muted-foreground sm:max-w-none"
            title={identityTitle}
          >
            {identity}
          </span>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11"
          disabled={signingOut}
          aria-busy={signingOut || undefined}
          onClick={() => {
            if (signingOut) {
              return;
            }
            setSigningOut(true);
            void (async () => {
              try {
                await signOut();
                navigate("/sign-in", { replace: true });
              } finally {
                setSigningOut(false);
              }
            })();
          }}
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </Button>
      </header>
      <main
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-6"
        aria-labelledby="stories-heading"
        aria-busy={listPhase === "loading" || showCreating ? true : undefined}
        aria-live={listPhase === "loading" || showCreating ? "polite" : undefined}
      >
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 id="stories-heading" className="text-2xl font-semibold tracking-tight">
            Your stories
          </h1>
          <Button
            type="button"
            variant="secondary"
            className="min-h-11"
            disabled={newStoryDisabled}
            aria-busy={showCreating || undefined}
            onClick={() => {
              void handleCreateStory();
            }}
          >
            {showCreating ? "Creating your story…" : "New story"}
          </Button>
        </div>

        {listPhase === "loading" ? (
          <AuthProcessingView title="Loading your stories…" />
        ) : null}

        {showCreating ? (
          <AuthProcessingView title="Creating your story…" />
        ) : null}

        {createErrorVisible ? (
          <div
            className="mb-6 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            {CREATE_STORY_FAILURE_COPY}
            <div className="mt-3">
              <Button
                type="button"
                className="min-h-11 min-w-32"
                disabled={newStoryDisabled}
                onClick={() => {
                  void handleCreateStory();
                }}
              >
                Try again
              </Button>
            </div>
          </div>
        ) : null}

        {openStoryErrorVisible ? (
          <div
            className="mb-6 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            {OPEN_STORY_FAILURE_COPY}
            <div className="mt-3">
              <Button
                type="button"
                className="min-h-11"
                onClick={() => setOpenStoryErrorVisible(false)}
              >
                Back to your stories
              </Button>
            </div>
          </div>
        ) : null}

        {listPhase === "error" ? (
          <div className="flex flex-col gap-4">
            <div
              className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              {STORIES_LOAD_ERROR_COPY}
            </div>
            <Button
              type="button"
              className="min-h-11 w-auto min-w-32 self-start"
              onClick={() => setLoadGeneration((value) => value + 1)}
            >
              Try again
            </Button>
          </div>
        ) : null}

        {listPhase === "empty" && !showCreating ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center text-muted-foreground">
            <p className="max-w-md">
              You don’t have any stories yet. Create one to start building your narrative
              graph.
            </p>
            <Button
              type="button"
              className="min-h-11 min-w-40"
              disabled={newStoryDisabled}
              aria-busy={showCreating || undefined}
              onClick={() => {
                void handleCreateStory();
              }}
            >
              New story
            </Button>
          </div>
        ) : null}

        {listPhase === "populated" && !showCreating ? (
          <section aria-label="Owned stories">
            <p className="mb-3 text-sm font-medium text-muted-foreground">Owned by you</p>
            <ul className="flex flex-col gap-2">
              {items.map((item) => {
                const openAction = findHypermediaAction(item.actions ?? [], "openStory");
                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">{item.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatStoryUpdatedAt(item.updatedAt)}
                      </p>
                    </div>
                    {openAction ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 self-start sm:self-auto"
                        onClick={() => {
                          navigate(`/stories/${item.id}`);
                        }}
                      >
                        Open
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}