import { authErrorFromResponse } from "@/lib/auth-api-errors";

export type ApiEntryDocument = {
  class: string[];
  properties: Record<string, unknown>;
  links: Array<{ rel: string[]; href: string }>;
  actions: Array<{ name: string; method: string; href: string }>;
};

export type MeDocument = {
  class: string[];
  properties: {
    id: string;
    email: string;
    displayName: string | null;
  };
  links: Array<{ rel: string[]; href: string }>;
  actions: Array<{ name: string; method: string; href: string }>;
};

export type HypermediaAction = {
  name: string;
  method: string;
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
  actions?: HypermediaAction[];
};

export type StoriesCollectionDocument = {
  class: string[];
  properties: {
    count: number;
    items?: StoryCollectionItem[];
  };
  links: Array<{ rel: string[]; href: string }>;
  actions: HypermediaAction[];
};

export type StoryResourceDocument = {
  class: string[];
  properties: {
    id: string;
    title: string;
    version: string;
    updatedAt: string;
    document: Record<string, unknown>;
  };
  links: Array<{ rel: string[]; href: string }>;
  actions: HypermediaAction[];
};

const API_ENTRY_PATH = "/api/";

let sessionExpiredHandler: (() => void) | null = null;

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

function notifySessionExpiredIfUnauthorized(response: Response): void {
  if (response.status === 401) {
    sessionExpiredHandler?.();
  }
}

export class MeFetchError extends Error {
  readonly status: number | null;

  constructor(status: number | null) {
    super(status != null ? `GET /me failed: ${status}` : "GET /me failed");
    this.name = "MeFetchError";
    this.status = status;
  }
}

export function isMeUnauthorizedError(error: unknown): boolean {
  return error instanceof MeFetchError && error.status === 401;
}

export class StoriesFetchError extends Error {
  readonly status: number | null;

  constructor(status: number | null) {
    super(
      status != null ? `GET /stories failed: ${status}` : "GET /stories failed",
    );
    this.name = "StoriesFetchError";
    this.status = status;
  }
}

export function isStoriesUnauthorizedError(error: unknown): boolean {
  return error instanceof StoriesFetchError && error.status === 401;
}

export async function fetchApiEntry(): Promise<ApiEntryDocument> {
  const response = await fetch(API_ENTRY_PATH, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`API entry failed: ${response.status}`);
  }
  return response.json() as Promise<ApiEntryDocument>;
}

export function findHypermediaAction(
  actions: HypermediaAction[],
  name: string,
): HypermediaAction | undefined {
  return actions.find((action) => action.name === name);
}

export function findHypermediaLink(
  links: Array<{ rel: string[]; href: string }>,
  rel: string,
): string | undefined {
  return links.find((link) => link.rel.includes(rel))?.href;
}

export type StoryValidationDocument = {
  class: string[];
  properties: {
    storyId: string;
    errors: Array<{
      code: string;
      message: string;
      beatId?: string;
      edgeId?: string;
      attachmentId?: string;
    }>;
    warnings: Array<{
      code: string;
      message: string;
      beatId?: string;
      edgeId?: string;
      attachmentId?: string;
    }>;
  };
  links: Array<{ rel: string[]; href: string }>;
  actions: HypermediaAction[];
};

export async function fetchStoryValidation(
  href: string,
): Promise<StoryValidationDocument> {
  const response = await fetch(href, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`GET validation failed: ${response.status}`);
  }
  return response.json() as Promise<StoryValidationDocument>;
}

export async function fetchStories(): Promise<StoriesCollectionDocument> {
  let response: Response;
  try {
    response = await fetch("/api/stories", {
      credentials: "include",
    });
  } catch {
    throw new StoriesFetchError(null);
  }
  if (!response.ok) {
    notifySessionExpiredIfUnauthorized(response);
    throw new StoriesFetchError(response.status);
  }
  return response.json() as Promise<StoriesCollectionDocument>;
}

export class StoryCreateError extends Error {
  readonly status: number | null;

  constructor(status: number | null) {
    super(
      status != null ? `POST /stories failed: ${status}` : "POST /stories failed",
    );
    this.name = "StoryCreateError";
    this.status = status;
  }
}

export class StoryFetchError extends Error {
  readonly status: number | null;

  constructor(status: number | null) {
    super(
      status != null ? `GET story failed: ${status}` : "GET story failed",
    );
    this.name = "StoryFetchError";
    this.status = status;
  }
}

export function isStoryUnauthorizedError(error: unknown): boolean {
  return readStoryFetchErrorStatus(error) === 401;
}

export function readStoryFetchErrorStatus(error: unknown): number | null {
  if (error instanceof StoryFetchError) {
    return error.status;
  }
  if (!error || typeof error !== "object") {
    return null;
  }
  const candidate = error as { name?: string; status?: number | null };
  if (candidate.name !== "StoryFetchError") {
    return null;
  }
  return candidate.status ?? null;
}

export function isStoryForbiddenOrMissingError(error: unknown): boolean {
  const status = readStoryFetchErrorStatus(error);
  return status === 403 || status === 404;
}

export async function fetchStory(
  href: string,
  init?: Pick<RequestInit, "signal">,
): Promise<StoryResourceDocument> {
  let response: Response;
  try {
    response = await fetch(href, {
      credentials: "include",
      signal: init?.signal,
    });
  } catch {
    throw new StoryFetchError(null);
  }
  if (!response.ok) {
    notifySessionExpiredIfUnauthorized(response);
    throw new StoryFetchError(response.status);
  }
  return response.json() as Promise<StoryResourceDocument>;
}

export class StoryUpdateError extends Error {
  readonly status: number | null;

  constructor(status: number | null) {
    super(
      status != null ? `PUT story failed: ${status}` : "PUT story failed",
    );
    this.name = "StoryUpdateError";
    this.status = status;
  }
}

export function isStoryUpdateUnauthorizedError(error: unknown): boolean {
  return error instanceof StoryUpdateError && error.status === 401;
}

export type UpdateStoryPayload = {
  title?: string;
  document: Record<string, unknown>;
};

export async function putUpdateStory(
  href: string,
  payload: UpdateStoryPayload,
): Promise<StoryResourceDocument> {
  let response: Response;
  try {
    response = await fetch(href, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new StoryUpdateError(null);
  }
  if (!response.ok) {
    notifySessionExpiredIfUnauthorized(response);
    throw new StoryUpdateError(response.status);
  }
  return response.json() as Promise<StoryResourceDocument>;
}

export async function postCreateStory(
  href: string,
  payload?: { title?: string },
): Promise<StoryResourceDocument> {
  let response: Response;
  try {
    response = await fetch(href, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    });
  } catch {
    throw new StoryCreateError(null);
  }
  if (!response.ok) {
    notifySessionExpiredIfUnauthorized(response);
    throw new StoryCreateError(response.status);
  }
  return response.json() as Promise<StoryResourceDocument>;
}

export async function fetchMe(): Promise<MeDocument> {
  let response: Response;
  try {
    response = await fetch("/api/me", {
      credentials: "include",
    });
  } catch {
    throw new MeFetchError(null);
  }
  if (!response.ok) {
    notifySessionExpiredIfUnauthorized(response);
    throw new MeFetchError(response.status);
  }
  return response.json() as Promise<MeDocument>;
}

export type RegisterPayload = {
  email: string;
  password: string;
  confirmPassword: string;
  displayName?: string;
};

export async function postRegister(
  href: string,
  payload: RegisterPayload,
): Promise<ApiEntryDocument> {
  const response = await fetch(href, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await authErrorFromResponse(response, "register");
  }
  return response.json() as Promise<ApiEntryDocument>;
}

export type LoginPayload = {
  email: string;
  password: string;
};

export async function postLogin(
  href: string,
  payload: LoginPayload,
): Promise<ApiEntryDocument> {
  const response = await fetch(href, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await authErrorFromResponse(response, "login");
  }
  return response.json() as Promise<ApiEntryDocument>;
}

export async function postSignOut(href: string): Promise<ApiEntryDocument> {
  const response = await fetch(href, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Sign-out failed: ${response.status}`);
  }
  return response.json() as Promise<ApiEntryDocument>;
}

export function displayIdentity(me: MeDocument["properties"]): string {
  if (me.displayName && me.displayName.trim().length > 0) {
    return me.displayName;
  }
  return me.email;
}