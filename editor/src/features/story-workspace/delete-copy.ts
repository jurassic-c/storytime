import type { StoryGraphDocument } from "./story-document-types.js";
import {
  getStoryEntrySceneId,
  isSceneEntryBeat,
} from "./story-graph-mutations.js";

export function sceneDisplayTitle(title: string | undefined): string {
  const trimmed = title?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : "Untitled scene";
}

export function beatDisplayTitle(title: string | undefined): string {
  const trimmed = title?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : "Beat";
}

export const DELETE_LAST_SCENE_REASON = "Every story needs at least one scene.";
export const DELETE_LAST_BEAT_REASON = "Every scene needs at least one beat.";
export const DELETE_SCENE_FAILED_STATUS = "This scene could not be deleted.";
export const DELETE_BEAT_FAILED_STATUS = "This beat could not be deleted.";

export function sceneDeleteConfirmBody(
  document: StoryGraphDocument,
  sceneId: string,
): string {
  const scene = document.scenes.find((item) => item.id === sceneId);
  const displayTitle = sceneDisplayTitle(scene?.title);
  let body = `Delete “${displayTitle}”? All beats in this scene and paths that involve those beats will be removed. This cannot be undone after you Save. Reload without saving to restore the last saved story.`;
  if (sceneId === getStoryEntrySceneId(document)) {
    body += " The story opening will move to another scene.";
  }
  return body;
}

export function beatDeleteConfirmBody(
  document: StoryGraphDocument,
  beatId: string,
): string {
  const beat = document.beats.find((item) => item.id === beatId);
  const displayTitle = beatDisplayTitle(beat?.title);
  let body = `Delete “${displayTitle}”? Paths, attachments, and reactions for this beat will be removed, including paths from other scenes that lead here. Reactions on other beats that go to this beat will be removed. This cannot be undone after you Save. Reload without saving to restore the last saved story.`;
  const sceneEntry = isSceneEntryBeat(document, beatId);
  const storyEntry = document.entry.beatId === beatId;
  if (sceneEntry) {
    body += " Another beat in this scene will become the scene entry.";
  }
  if (storyEntry) {
    body += " The story opening will move to another beat.";
  }
  return body;
}