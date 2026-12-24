import type { StoryCollectionAction } from "./story-hypermedia.js";
import { apiHref } from "./public-api-href.js";

export type StoryResourceAffordanceInput = {
  publicApiPrefix: string;
  storyId: string;
  canUpdate: boolean;
  playReady?: boolean;
};

export function buildStoryResourceActions(
  input: StoryResourceAffordanceInput,
): StoryCollectionAction[] {
  const storyHref = apiHref(input.publicApiPrefix, `/stories/${input.storyId}`);
  const actions: StoryCollectionAction[] = [
    {
      name: "openStory",
      method: "GET",
      href: storyHref,
    },
  ];
  if (input.canUpdate) {
    actions.push({
      name: "updateStory",
      method: "PUT",
      href: storyHref,
      type: "application/json",
      fields: [
        { name: "title", type: "text" },
        { name: "document", type: "application/json" },
      ],
    });
    if (input.playReady) {
      actions.push({
        name: "play",
        method: "GET",
        href: storyHref,
      });
    }
  }
  return actions;
}