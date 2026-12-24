import type { LeanHypermediaDocument } from "@storytime/schema";

import type { StoryRecord } from "../domain/ports/story-repository.js";
import { buildStoryResourceActions } from "./story-affordance-service.js";
import { apiHref } from "./public-api-href.js";

export type StoryCollectionAction = {
  name: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  href: string;
  type?: string;
  fields?: Array<{ name: string; type: string }>;
};

export type StoryCollectionItem = {
  id: string;
  title: string;
  version: string;
  updatedAt: string;
  links: Array<{ rel: string[]; href: string }>;
  actions: StoryCollectionAction[];
};

export function toIsoTimestamp(date: Date): string {
  return date.toISOString();
}

export function buildStoryCollectionDocument(
  publicApiPrefix: string,
  stories: StoryRecord[],
): LeanHypermediaDocument {
  const items: StoryCollectionItem[] = stories.map((story) => {
    const storyHref = apiHref(publicApiPrefix, `/stories/${story.id}`);
    return {
      id: story.id,
      title: story.title,
      version: story.version,
      updatedAt: toIsoTimestamp(story.updatedAt),
      links: [{ rel: ["self"], href: storyHref }],
      actions: [{ name: "openStory", method: "GET", href: storyHref }],
    };
  });

  return {
    class: ["story-collection"],
    properties: {
      count: items.length,
      items,
    },
    links: [{ rel: ["self"], href: apiHref(publicApiPrefix, "/stories") }],
    actions: [
      {
        name: "createStory",
        method: "POST",
        href: apiHref(publicApiPrefix, "/stories"),
        type: "application/json",
        fields: [{ name: "title", type: "text" }],
      },
    ],
  };
}

export type BuildStoryResourceDocumentOptions = {
  /** When false, omits updateStory (S-11b / non-owner affordances). */
  canUpdate?: boolean;
  /** When true with canUpdate, advertises hypermedia play (persisted document play-ready). */
  playReady?: boolean;
};

export function buildStoryValidationDocument(
  publicApiPrefix: string,
  storyId: string,
  validation: {
    errors: Array<Record<string, unknown>>;
    warnings: Array<Record<string, unknown>>;
  },
): LeanHypermediaDocument {
  return {
    class: ["story-validation"],
    properties: {
      storyId,
      errors: validation.errors,
      warnings: validation.warnings,
    },
    links: [
      {
        rel: ["story"],
        href: apiHref(publicApiPrefix, `/stories/${storyId}`),
      },
    ],
    actions: [],
  };
}

export function buildStoryResourceDocument(
  publicApiPrefix: string,
  story: StoryRecord,
  options: BuildStoryResourceDocumentOptions = {},
): LeanHypermediaDocument {
  const canUpdate = options.canUpdate ?? true;
  const playReady = options.playReady ?? false;
  const storyHref = apiHref(publicApiPrefix, `/stories/${story.id}`);
  return {
    class: ["story"],
    properties: {
      id: story.id,
      title: story.title,
      version: story.version,
      updatedAt: toIsoTimestamp(story.updatedAt),
      document: story.document,
    },
    links: [
      { rel: ["self"], href: storyHref },
      {
        rel: ["validation"],
        href: apiHref(publicApiPrefix, `/stories/${story.id}/validation`),
      },
    ],
    actions: buildStoryResourceActions({
      publicApiPrefix,
      storyId: story.id,
      canUpdate,
      playReady,
    }),
  };
}